import { createHash } from "node:crypto";
import {
	accessSync,
	constants,
	existsSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	realpathSync,
	renameSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { basename, dirname, join } from "node:path";
import { spawnProcessSync } from "./child-process.ts";
import { fetchWithRetry } from "./management-http.ts";
import { GITHUB_RELEASE_REPO, type ReleaseAsset } from "./version-check.ts";

export function getBinaryReleaseAssetName(
	platform: NodeJS.Platform = process.platform,
	arch: string = process.arch,
): string | undefined {
	if (platform === "darwin" && arch === "arm64") return "mupi-darwin-arm64.tar.gz";
	if (platform === "darwin" && arch === "x64") return "mupi-darwin-x64.tar.gz";
	if (platform === "linux" && arch === "arm64") return "mupi-linux-arm64.tar.gz";
	if (platform === "linux" && arch === "x64") return "mupi-linux-x64.tar.gz";
	if (platform === "win32" && arch === "x64") return "mupi-windows-x64.zip";
	if (platform === "win32" && arch === "arm64") return "mupi-windows-arm64.zip";
	return undefined;
}

export function parseSha256Sums(content: string): Map<string, string> {
	const sums = new Map<string, string>();
	for (const line of content.split(/\r?\n/)) {
		const match = /^([0-9a-fA-F]{64})\s+\*?(.+)$/.exec(line.trim());
		if (match) {
			sums.set(match[2].trim(), match[1].toLowerCase());
		}
	}
	return sums;
}

function getAuthHeaders(userAgent?: string): Record<string, string> {
	const token = process.env.GITHUB_TOKEN?.trim() || process.env.GH_TOKEN?.trim();
	return {
		...(userAgent ? { "User-Agent": userAgent } : {}),
		...(token ? { Authorization: `Bearer ${token}` } : {}),
	};
}

async function downloadBuffer(url: string, label: string, userAgent?: string): Promise<Buffer> {
	const response = await fetchWithRetry(
		url,
		// The GitHub asset API returns JSON metadata unless the binary is requested.
		{ headers: { ...getAuthHeaders(userAgent), accept: "application/octet-stream" } },
		{ maxRetries: 2, timeoutMs: 60_000 },
	);
	if (!response.ok) {
		throw new Error(`Could not download ${label} from ${url}: HTTP ${response.status}`);
	}
	return Buffer.from(await response.arrayBuffer());
}

function extractArchive(archivePath: string, extractDir: string, platform: NodeJS.Platform): string {
	mkdirSync(extractDir, { recursive: true });
	if (archivePath.endsWith(".zip")) {
		const result = spawnProcessSync(
			"powershell.exe",
			[
				"-NoProfile",
				"-NonInteractive",
				"-Command",
				`Expand-Archive -LiteralPath '${archivePath.replace(/'/g, "''")}' -DestinationPath '${extractDir.replace(/'/g, "''")}' -Force`,
			],
			{ encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] },
		);
		if (result.error || result.status !== 0) {
			const reason = result.error?.message || result.stderr.trim() || `exit code ${result.status ?? "unknown"}`;
			throw new Error(`Failed to extract ${basename(archivePath)}: ${reason}`);
		}
		return extractDir;
	}

	const result = spawnProcessSync("tar", ["-xzf", archivePath, "-C", extractDir], {
		encoding: "utf8",
		stdio: ["ignore", "pipe", "pipe"],
	});
	if (result.error || result.status !== 0) {
		const reason = result.error?.message || result.stderr.trim() || `exit code ${result.status ?? "unknown"}`;
		throw new Error(`Failed to extract ${basename(archivePath)}: ${reason}`);
	}

	const wrappedDir = join(extractDir, "mupi");
	if (platform !== "win32" && existsSync(join(wrappedDir, "mupi"))) {
		return wrappedDir;
	}
	return extractDir;
}

function verifyExtractedBinary(extractedRoot: string, expectedVersion: string, platform: NodeJS.Platform): void {
	const binaryName = platform === "win32" ? "mupi.exe" : "mupi";
	const binaryPath = join(extractedRoot, binaryName);
	if (!existsSync(binaryPath) || !existsSync(join(extractedRoot, "package.json"))) {
		throw new Error(`Downloaded archive is missing ${binaryName} or package.json.`);
	}

	const result = spawnProcessSync(binaryPath, ["--version"], {
		encoding: "utf8",
		stdio: ["ignore", "pipe", "pipe"],
	});
	if (result.error || result.status !== 0) {
		const reason = result.error?.message || result.stderr.trim() || `exit code ${result.status ?? "unknown"}`;
		throw new Error(`Could not verify downloaded mupi v${expectedVersion}: ${reason}`);
	}
	const actualVersion = result.stdout.trim();
	if (actualVersion !== expectedVersion) {
		throw new Error(`Downloaded binary reported version ${actualVersion}; expected ${expectedVersion}.`);
	}
}

export interface BinarySelfUpdateOptions {
	version: string;
	assets?: ReleaseAsset[];
	installDir?: string;
	platform?: NodeJS.Platform;
	arch?: string;
	userAgent?: string;
	skipSmokeTest?: boolean;
}

export async function runBinarySelfUpdate(options: BinarySelfUpdateOptions): Promise<void> {
	const platform = options.platform ?? process.platform;
	const arch = options.arch ?? process.arch;
	const assetName = getBinaryReleaseAssetName(platform, arch);
	if (!assetName) {
		throw new Error(`No release binary available for ${platform}-${arch}.`);
	}

	const installDir = options.installDir ?? dirname(realpathSync(process.execPath));
	const parentDir = dirname(installDir);
	if (basename(installDir) === "bin" || !existsSync(join(installDir, "package.json"))) {
		throw new Error(
			`Cannot self-update ${installDir}: expected a dedicated install directory containing package.json (e.g. ~/.local/share/mupi).`,
		);
	}
	try {
		accessSync(installDir, constants.W_OK);
		accessSync(parentDir, constants.W_OK);
	} catch {
		throw new Error(`Install directory is not writable: ${installDir}`);
	}

	const assetUrl =
		options.assets?.find((asset) => asset.name === assetName)?.downloadUrl ??
		`https://github.com/${GITHUB_RELEASE_REPO}/releases/download/v${options.version}/${assetName}`;
	const sumsUrl = options.assets?.find((asset) => asset.name === "SHA256SUMS")?.downloadUrl;

	const stageDir = mkdtempSync(join(parentDir, ".mupi-update-"));
	try {
		const archiveData = await downloadBuffer(assetUrl, assetName, options.userAgent);
		if (sumsUrl) {
			const sumsData = await downloadBuffer(sumsUrl, "SHA256SUMS", options.userAgent);
			const expectedHash = parseSha256Sums(sumsData.toString("utf8")).get(assetName);
			if (!expectedHash) {
				throw new Error(`SHA256SUMS does not contain an entry for ${assetName}.`);
			}
			const actualHash = createHash("sha256").update(archiveData).digest("hex");
			if (actualHash !== expectedHash) {
				throw new Error(`SHA256 mismatch for ${assetName}: expected ${expectedHash}, got ${actualHash}.`);
			}
		}

		const archivePath = join(stageDir, assetName);
		writeFileSync(archivePath, archiveData);
		const extractedRoot = extractArchive(archivePath, join(stageDir, "extracted"), platform);
		if (!options.skipSmokeTest) {
			verifyExtractedBinary(extractedRoot, options.version, platform);
		} else {
			const pkg = JSON.parse(readFileSync(join(extractedRoot, "package.json"), "utf8")) as { version?: unknown };
			if (pkg.version !== options.version) {
				throw new Error(
					`Downloaded package.json reported version ${String(pkg.version)}; expected ${options.version}.`,
				);
			}
		}

		const backupDir = join(parentDir, `.mupi-backup-${process.pid}-${Date.now()}`);
		renameSync(installDir, backupDir);
		try {
			renameSync(extractedRoot, installDir);
		} catch (error) {
			try {
				renameSync(backupDir, installDir);
			} catch {
				// Best-effort rollback
			}
			throw error;
		}
		try {
			rmSync(backupDir, { force: true, recursive: true });
		} catch {
			// Best-effort cleanup (Windows may keep old executable locked until exit)
		}
	} finally {
		rmSync(stageDir, { force: true, recursive: true });
	}
}
