import { readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { Markdown, type MarkdownTheme } from "@nerdblom/mupi-tui";
import chalk from "chalk";
import {
	APP_NAME,
	detectInstallChange,
	detectInstallMethod,
	getAgentDir,
	getConfiguredSelfUpdateArgv,
	getPackageDir,
	getSelfUpdateCommand,
	getSelfUpdateUnavailableInstruction,
	makeConfiguredSelfUpdateCommand,
	PACKAGE_NAME,
	type SelfUpdateCommand,
	type SelfUpdatePackageTarget,
	VERSION,
} from "./config.ts";
import { SettingsManager } from "./core/settings-manager.ts";
import { runBinarySelfUpdate } from "./utils/binary-self-update.ts";
import { spawnProcess, spawnProcessSync } from "./utils/child-process.ts";
import { getPiUserAgent } from "./utils/pi-user-agent.ts";
import { stripBom } from "./utils/text.ts";
import {
	formatVersionCheckError,
	GITHUB_RELEASE_REPO,
	getLatestPiRelease,
	isNewerPackageVersion,
	type ReleaseAsset,
} from "./utils/version-check.ts";
import {
	cleanupWindowsSelfUpdateQuarantine,
	quarantineWindowsNativeDependencies,
} from "./utils/windows-self-update.ts";

const SELF_UPDATE_NOTE_MARKDOWN_THEME: MarkdownTheme = {
	heading: (text) => chalk.bold(chalk.yellow(text)),
	link: (text) => chalk.cyan(text),
	linkUrl: (text) => chalk.dim(text),
	code: (text) => chalk.yellow(text),
	codeBlock: (text) => chalk.dim(text),
	codeBlockBorder: (text) => chalk.dim(text),
	quote: (text) => chalk.dim(text),
	quoteBorder: (text) => chalk.dim(text),
	hr: (text) => chalk.dim(text),
	listBullet: (text) => chalk.yellow(text),
	bold: (text) => chalk.bold(text),
	italic: (text) => chalk.italic(text),
	strikethrough: (text) => chalk.strikethrough(text),
	underline: (text) => chalk.underline(text),
};

function reportSettingsErrors(settingsManager: SettingsManager, context: string): void {
	const errors = settingsManager.drainErrors();
	for (const { scope, error } of errors) {
		console.error(chalk.yellow(`Warning (${context}, ${scope} settings): ${error.message}`));
		if (error.stack) {
			console.error(chalk.dim(error.stack));
		}
	}
}

function printSelfUpdateUnavailable(
	npmCommand?: string[],
	updatePackageTarget: SelfUpdatePackageTarget = PACKAGE_NAME,
): void {
	console.error(`error: ${APP_NAME} cannot self-update this installation.`);
	console.error(getSelfUpdateUnavailableInstruction(PACKAGE_NAME, npmCommand, updatePackageTarget));
	console.error(
		`To make \`${APP_NAME} update\` run your own update command, set MUPI_SELF_UPDATE_COMMAND or the selfUpdateCommand setting.`,
	);

	const entrypoint = process.argv[1];
	if (entrypoint) {
		console.error("");
		console.error(`Location of ${APP_NAME} executable: ${entrypoint}`);
	}
}

function printSelfUpdateFallback(command: SelfUpdateCommand): void {
	console.error(chalk.dim(`If this keeps failing, run this command yourself: ${command.display}`));
}

function printPnpmSelfUpdateMetadataHint(): void {
	console.error(chalk.yellow("If pnpm reports missing package versions, its cached registry metadata may be stale."));
	console.error(chalk.yellow(`Run \`pnpm store prune\` and retry \`${APP_NAME} update --self\`.`));
}

function printSelfUpdateNote(note: string): void {
	const trimmedNote = note.trim();
	if (!trimmedNote) {
		return;
	}

	console.log();
	console.log(chalk.bold(chalk.yellow("Update note")));
	try {
		const width = Math.max(20, process.stdout.columns ?? 80);
		const renderedLines = new Markdown(trimmedNote, 0, 0, SELF_UPDATE_NOTE_MARKDOWN_THEME)
			.render(width)
			.map((line) => line.trimEnd());
		console.log(renderedLines.join("\n"));
	} catch {
		console.log(trimmedNote);
	}
	console.log();
}

interface SelfUpdatePlan {
	packageName: string;
	installSpec: string;
	version: string;
	shouldRun: boolean;
	note?: string;
	assets?: ReleaseAsset[];
}

async function getSelfUpdatePlan(force: boolean): Promise<SelfUpdatePlan> {
	let latestRelease: Awaited<ReturnType<typeof getLatestPiRelease>>;
	try {
		latestRelease = await getLatestPiRelease(VERSION, { retry: true });
	} catch (error: unknown) {
		throw new Error(`Could not determine latest ${APP_NAME} version: ${formatVersionCheckError(error)}`, {
			cause: error,
		});
	}
	if (!latestRelease) {
		throw new Error(`Could not determine latest ${APP_NAME} version.`);
	}

	const packageName = latestRelease.packageName ?? PACKAGE_NAME;
	const installSpec = `${packageName}@${latestRelease.version}`;
	if (force || packageName !== PACKAGE_NAME || isNewerPackageVersion(latestRelease.version, VERSION)) {
		return {
			packageName,
			installSpec,
			version: latestRelease.version,
			...(latestRelease.note ? { note: latestRelease.note } : {}),
			...(latestRelease.assets ? { assets: latestRelease.assets } : {}),
			shouldRun: true,
		};
	}

	console.log(chalk.green(`${APP_NAME} is already up to date (v${VERSION})`));
	return { packageName, installSpec, version: latestRelease.version, shouldRun: false };
}

async function runSelfUpdate(command: SelfUpdateCommand): Promise<void> {
	console.log(chalk.dim(`Updating ${APP_NAME} with ${command.display}...`));
	for (const step of command.steps ?? [command]) {
		await new Promise<void>((resolve, reject) => {
			const child = spawnProcess(step.command, step.args, {
				stdio: "inherit",
			});
			child.on("error", (error) => {
				reject(error);
			});
			child.on("close", (code, signal) => {
				if (code === 0) {
					resolve();
				} else if (signal) {
					reject(new Error(`${step.display} terminated by signal ${signal}`));
				} else {
					reject(new Error(`${step.display} exited with code ${code ?? "unknown"}`));
				}
			});
		});
	}
}

/** Run the user-configured self-update command, then report the version installed on disk. */
async function runConfiguredSelfUpdate(argv: string[], plan: SelfUpdatePlan): Promise<void> {
	const command = makeConfiguredSelfUpdateCommand(argv, plan);
	if (plan.note) {
		printSelfUpdateNote(plan.note);
	}
	try {
		await runSelfUpdate(command);
	} catch (error: unknown) {
		const message = error instanceof Error ? error.message : "Unknown self-update command error";
		console.error(chalk.red(`Error: ${message}`));
		process.exitCode = 1;
		return;
	}
	// Exit code 0 does not prove an update. Wrappers such as mise or Nix install each version into a
	// new directory and leave this installation untouched, so fall back to the mupi on PATH.
	const change = detectInstallChange();
	const installedVersion =
		change?.kind === "updated" && change.version === plan.version ? change.version : readVersionOnPath();
	if (installedVersion === plan.version) {
		console.log(chalk.green(`Updated ${APP_NAME} from ${VERSION} to ${plan.version}`));
		return;
	}
	console.log(
		chalk.yellow(
			`Ran ${command.display}, but \`${APP_NAME} --version\` reports ${installedVersion ?? "no version"}, not ${plan.version}.`,
		),
	);
}

/** Version printed by `mupi --version` as resolved from PATH, the one the user runs next. */
function readVersionOnPath(): string | undefined {
	// MUPI_PACKAGE_DIR points at this installation and would make the new install report the old version.
	const { MUPI_PACKAGE_DIR: _, ...env } = process.env;
	const result = spawnProcessSync(APP_NAME, ["--version"], {
		encoding: "utf-8",
		stdio: ["ignore", "pipe", "pipe"],
		env,
	});
	return result.status === 0 ? result.stdout.trim() || undefined : undefined;
}

/**
 * Installed launcher (the package's `bin` entry) of the package `packageName` installed next to
 * this one, or undefined when its package.json has none.
 */
function getInstalledLauncherPath(packageName: string): string | undefined {
	const currentPackageDir = getPackageDir();
	// Both packages live under the same node_modules root; scoped names add one directory level.
	const nodeModulesRoot = resolve(currentPackageDir, ...PACKAGE_NAME.split("/").map(() => ".."));
	const packageDir =
		packageName === PACKAGE_NAME ? currentPackageDir : join(nodeModulesRoot, ...packageName.split("/"));
	// package.json is file input: validate the bin field's shape.
	const packageJson: { bin?: unknown } = JSON.parse(stripBom(readFileSync(join(packageDir, "package.json"), "utf8")));
	const bin = packageJson.bin;
	const relativePath =
		typeof bin === "string"
			? bin
			: bin && typeof bin === "object"
				? (bin as Record<string, unknown>)[APP_NAME]
				: undefined;
	return typeof relativePath === "string" ? join(packageDir, relativePath) : undefined;
}

/**
 * The launcher's shebang when the user changed it to run mupi on Bun (`#!/usr/bin/env bun`).
 * A Bun global install keeps the published `#!/usr/bin/env node`, so such users edit it, and
 * `bun install -g` replaces the file on every update.
 */
function readBunLauncherShebang(): string | undefined {
	try {
		const launcherPath = getInstalledLauncherPath(PACKAGE_NAME);
		if (!launcherPath) return undefined;
		const firstLine = readFileSync(launcherPath, "utf8").split("\n", 1)[0].replace(/\r$/, "");
		return /^#!.*[/\s]bun(?:\s|$)/.test(firstLine) ? firstLine : undefined;
	} catch {
		return undefined;
	}
}

/** Put `shebang` back as the first line of the freshly installed launcher of `packageName`. */
function restoreLauncherShebang(packageName: string, shebang: string): void {
	let launcherPath: string | undefined;
	try {
		launcherPath = getInstalledLauncherPath(packageName);
		if (!launcherPath) return;
		const content = readFileSync(launcherPath, "utf8");
		if (!content.startsWith("#!")) return;
		const newlineIndex = content.indexOf("\n");
		const firstLine = (newlineIndex === -1 ? content : content.slice(0, newlineIndex)).replace(/\r$/, "");
		if (firstLine === shebang) return;
		const rest = newlineIndex === -1 ? "\n" : content.slice(newlineIndex);
		// Bun links installed files from its cache (hardlinks on Linux), so writing in place would
		// change the cached copy too. Write a new file and rename it over the launcher instead.
		const temporaryPath = `${launcherPath}.tmp.${process.pid}-${Date.now()}`;
		try {
			writeFileSync(temporaryPath, `${shebang}${rest}`, { mode: statSync(launcherPath).mode & 0o7777 });
			renameSync(temporaryPath, launcherPath);
		} finally {
			rmSync(temporaryPath, { force: true });
		}
		console.log(chalk.dim(`Kept ${shebang} in ${launcherPath}`));
	} catch (error: unknown) {
		const message = error instanceof Error ? error.message : String(error);
		console.error(
			chalk.yellow(
				`Warning: could not restore ${shebang} in ${launcherPath ?? `the ${packageName} launcher`}: ${message}`,
			),
		);
	}
}

function prepareWindowsNpmSelfUpdate(): void {
	if (process.platform !== "win32") {
		return;
	}

	const packageDir = getPackageDir();
	cleanupWindowsSelfUpdateQuarantine(packageDir);
	quarantineWindowsNativeDependencies(packageDir);
}

export async function handleSelfUpdate(args: string[]): Promise<void> {
	const usage = `Usage: ${APP_NAME} update [--self] [--force]`;
	if (args.includes("--help") || args.includes("-h")) {
		console.log(usage);
		console.log("--force  Reinstall even when already up to date");
		return;
	}
	const invalid = args.find((arg) => arg !== "--self" && arg !== "--force");
	if (invalid !== undefined) {
		console.error(`Unexpected update argument: ${invalid}\n${usage}`);
		process.exitCode = 1;
		return;
	}
	const settingsManager = SettingsManager.create(process.cwd(), getAgentDir(), { projectTrusted: false });
	reportSettingsErrors(settingsManager, "self-update");
	const selfUpdateNpmCommand = settingsManager.getGlobalSettings().npmCommand;
	try {
		const configuredSelfUpdateArgv = getConfiguredSelfUpdateArgv(
			settingsManager.getGlobalSettings().selfUpdateCommand,
		);
		const selfUpdatePlan = await getSelfUpdatePlan(args.includes("--force"));
		if (!selfUpdatePlan.shouldRun) {
			return;
		}
		if (configuredSelfUpdateArgv) {
			await runConfiguredSelfUpdate(configuredSelfUpdateArgv, selfUpdatePlan);
			return;
		}
		const installMethod = detectInstallMethod();
		if (installMethod === "bun-binary") {
			if (selfUpdatePlan.note) {
				printSelfUpdateNote(selfUpdatePlan.note);
			}
			try {
				console.log(chalk.dim(`Downloading ${APP_NAME} v${selfUpdatePlan.version} from GitHub Releases...`));
				await runBinarySelfUpdate({
					version: selfUpdatePlan.version,
					assets: selfUpdatePlan.assets,
					userAgent: getPiUserAgent(VERSION),
				});
			} catch (error: unknown) {
				const message = error instanceof Error ? error.message : "Unknown binary update error";
				console.error(chalk.red(`Error: ${message}`));
				console.error(
					chalk.dim(`Download manually from: https://github.com/${GITHUB_RELEASE_REPO}/releases/latest`),
				);
				process.exitCode = 1;
				return;
			}
			console.log(chalk.green(`Updated ${APP_NAME} from ${VERSION} to ${selfUpdatePlan.version}`));
			return;
		}
		if (process.platform === "win32" && installMethod !== "npm" && installMethod !== "pnpm") {
			console.error(chalk.red(`${APP_NAME} self-update on Windows is only supported for npm and pnpm installs.`));
			console.error(chalk.dim(`Detected install method: ${installMethod}. Update ${APP_NAME} manually.`));
			process.exitCode = 1;
			return;
		}
		const selfUpdateTarget = {
			packageName: selfUpdatePlan.packageName,
			installSpec: selfUpdatePlan.installSpec,
		};
		const selfUpdateCommand = getSelfUpdateCommand(PACKAGE_NAME, selfUpdateNpmCommand, selfUpdateTarget);
		if (!selfUpdateCommand) {
			printSelfUpdateUnavailable(selfUpdateNpmCommand, selfUpdateTarget);
			process.exitCode = 1;
			return;
		}
		if (selfUpdatePlan.note) {
			printSelfUpdateNote(selfUpdatePlan.note);
		}
		const bunLauncherShebang = installMethod === "bun" ? readBunLauncherShebang() : undefined;
		try {
			if (installMethod === "npm") {
				prepareWindowsNpmSelfUpdate();
			}
			await runSelfUpdate(selfUpdateCommand);
		} catch (error: unknown) {
			const message = error instanceof Error ? error.message : "Unknown self-update error";
			console.error(chalk.red(`Error: ${message}`));
			if (installMethod === "pnpm") {
				printPnpmSelfUpdateMetadataHint();
			}
			printSelfUpdateFallback(selfUpdateCommand);
			process.exitCode = 1;
			return;
		}
		if (bunLauncherShebang) {
			restoreLauncherShebang(selfUpdatePlan.packageName, bunLauncherShebang);
		}
		console.log(chalk.green(`Updated ${APP_NAME} from ${VERSION} to ${selfUpdatePlan.version}`));
	} catch (error: unknown) {
		const message = error instanceof Error ? error.message : "Unknown self-update error";
		console.error(chalk.red(`Error: ${message}`));
		process.exitCode = 1;
		return;
	}
}
