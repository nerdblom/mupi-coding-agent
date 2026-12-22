import { createHash } from "node:crypto";
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getBinaryReleaseAssetName, parseSha256Sums, runBinarySelfUpdate } from "../src/utils/binary-self-update.ts";
import { spawnProcessSync } from "../src/utils/child-process.ts";
import { allowNetwork } from "./test-network-env.ts";

describe("binary self-update", () => {
	let tempRoot: string;

	beforeEach(() => {
		allowNetwork();
		tempRoot = mkdtempSync(join(tmpdir(), "mupi-binary-update-"));
	});

	afterEach(() => {
		vi.unstubAllGlobals();
		rmSync(tempRoot, { force: true, recursive: true });
	});

	it("maps supported platforms and architectures to release archive names", () => {
		expect(getBinaryReleaseAssetName("linux", "x64")).toBe("mupi-linux-x64.tar.gz");
		expect(getBinaryReleaseAssetName("linux", "arm64")).toBe("mupi-linux-arm64.tar.gz");
		expect(getBinaryReleaseAssetName("darwin", "arm64")).toBe("mupi-darwin-arm64.tar.gz");
		expect(getBinaryReleaseAssetName("darwin", "x64")).toBe("mupi-darwin-x64.tar.gz");
		expect(getBinaryReleaseAssetName("win32", "x64")).toBe("mupi-windows-x64.zip");
		expect(getBinaryReleaseAssetName("win32", "arm64")).toBe("mupi-windows-arm64.zip");
		expect(getBinaryReleaseAssetName("freebsd", "x64")).toBeUndefined();
	});

	it("parses SHA256SUMS entries", () => {
		const hashA = "a".repeat(64);
		const hashB = "B".repeat(64);
		const sums = parseSha256Sums(`${hashA}  mupi-linux-x64.tar.gz\n${hashB} *mupi-darwin-arm64.tar.gz\n`);
		expect(sums.get("mupi-linux-x64.tar.gz")).toBe(hashA);
		expect(sums.get("mupi-darwin-arm64.tar.gz")).toBe("b".repeat(64));
	});

	it("downloads, verifies SHA256, smoke-tests, and atomically replaces the install directory", async () => {
		if (process.platform === "win32") return;

		const installDir = join(tempRoot, "mupi");
		mkdirSync(installDir, { recursive: true });
		writeFileSync(join(installDir, "package.json"), JSON.stringify({ version: "1.9.1" }));
		writeFileSync(join(installDir, "mupi"), "#!/bin/sh\necho 1.9.1\n");
		chmodSync(join(installDir, "mupi"), 0o755);

		// Build a fake mupi-linux-x64.tar.gz archive
		const payloadRoot = join(tempRoot, "payload", "mupi");
		mkdirSync(payloadRoot, { recursive: true });
		writeFileSync(join(payloadRoot, "package.json"), JSON.stringify({ version: "1.9.2" }));
		writeFileSync(join(payloadRoot, "mupi"), "#!/bin/sh\necho 1.9.2\n");
		chmodSync(join(payloadRoot, "mupi"), 0o755);
		const archivePath = join(tempRoot, "mupi-linux-x64.tar.gz");
		const tarResult = spawnProcessSync("tar", ["-czf", archivePath, "-C", join(tempRoot, "payload"), "mupi"], {
			encoding: "utf8",
		});
		expect(tarResult.status).toBe(0);

		const archiveBytes = readFileSync(archivePath);
		const sha = createHash("sha256").update(archiveBytes).digest("hex");
		const sumsText = `${sha}  mupi-linux-x64.tar.gz\n`;

		vi.stubGlobal(
			"fetch",
			vi.fn(async (input: string | URL | Request) => {
				const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
				if (url === "https://example.test/mupi-linux-x64.tar.gz") {
					return new Response(archiveBytes, { status: 200 });
				}
				if (url === "https://example.test/SHA256SUMS") {
					return new Response(sumsText, { status: 200 });
				}
				return new Response("not found", { status: 404 });
			}),
		);

		await runBinarySelfUpdate({
			version: "1.9.2",
			installDir,
			platform: "linux",
			arch: "x64",
			assets: [
				{ name: "mupi-linux-x64.tar.gz", downloadUrl: "https://example.test/mupi-linux-x64.tar.gz" },
				{ name: "SHA256SUMS", downloadUrl: "https://example.test/SHA256SUMS" },
			],
		});

		expect(fetch).toHaveBeenCalledTimes(2);
		for (const [, init] of vi.mocked(fetch).mock.calls) {
			expect(new Headers(init?.headers).get("accept")).toBe("application/octet-stream");
		}
		expect(JSON.parse(readFileSync(join(installDir, "package.json"), "utf8"))).toEqual({ version: "1.9.2" });
	});

	it("rejects mismatched SHA256 checksums without modifying the install directory", async () => {
		const installDir = join(tempRoot, "mupi");
		mkdirSync(installDir, { recursive: true });
		writeFileSync(join(installDir, "package.json"), JSON.stringify({ version: "1.9.1" }));

		vi.stubGlobal(
			"fetch",
			vi.fn(async (input: string | URL | Request) => {
				const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
				if (url === "https://example.test/mupi-linux-x64.tar.gz") {
					return new Response(Buffer.from("corrupted"), { status: 200 });
				}
				if (url === "https://example.test/SHA256SUMS") {
					return new Response(`${"0".repeat(64)}  mupi-linux-x64.tar.gz\n`, { status: 200 });
				}
				return new Response("not found", { status: 404 });
			}),
		);

		await expect(
			runBinarySelfUpdate({
				version: "1.9.2",
				installDir,
				platform: "linux",
				arch: "x64",
				assets: [
					{ name: "mupi-linux-x64.tar.gz", downloadUrl: "https://example.test/mupi-linux-x64.tar.gz" },
					{ name: "SHA256SUMS", downloadUrl: "https://example.test/SHA256SUMS" },
				],
			}),
		).rejects.toThrow(/SHA256 mismatch/);

		expect(JSON.parse(readFileSync(join(installDir, "package.json"), "utf8"))).toEqual({ version: "1.9.1" });
	});
});
