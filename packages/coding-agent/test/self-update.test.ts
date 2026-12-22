import { chmodSync, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ENV_AGENT_DIR, PACKAGE_NAME, VERSION } from "../src/config.ts";
import { handleSelfUpdate } from "../src/self-update.ts";
import { allowNetwork } from "./test-network-env.ts";

describe("self-update", () => {
	let tempDir: string;
	let agentDir: string;
	let projectDir: string;
	let originalCwd: string;
	let originalAgentDir: string | undefined;
	let originalPiPackageDir: string | undefined;
	let originalPath: string | undefined;
	let originalExitCode: typeof process.exitCode;
	let originalExecPath: string;

	function getNewerPatchVersion(): string {
		const [major = "0", minor = "0", patch = "0"] = VERSION.split(".");
		return `${major}.${minor}.${Number.parseInt(patch, 10) + 1}`;
	}

	beforeEach(() => {
		allowNetwork();
		tempDir = join(tmpdir(), `pi-package-commands-${Date.now()}-${Math.random().toString(36).slice(2)}`);
		agentDir = join(tempDir, "agent");
		projectDir = join(tempDir, "project");
		mkdirSync(agentDir, { recursive: true });
		mkdirSync(projectDir, { recursive: true });

		originalCwd = process.cwd();
		originalAgentDir = process.env[ENV_AGENT_DIR];
		originalPiPackageDir = process.env.MUPI_PACKAGE_DIR;
		originalPath = process.env.PATH;
		originalExitCode = process.exitCode;
		originalExecPath = process.execPath;
		process.exitCode = undefined;
		vi.spyOn(process, "exit").mockImplementation(((code?: string | number | null) => {
			if (code === undefined || code === null || Number(code) === 0) {
				process.exitCode = undefined;
			} else {
				process.exitCode = code;
			}
			return undefined as never;
		}) as typeof process.exit);
		process.env[ENV_AGENT_DIR] = agentDir;
		process.chdir(projectDir);
	});

	afterEach(() => {
		vi.unstubAllGlobals();
		vi.unstubAllEnvs();
		vi.restoreAllMocks();
		process.chdir(originalCwd);
		process.exitCode = originalExitCode;
		if (originalAgentDir === undefined) {
			delete process.env[ENV_AGENT_DIR];
		} else {
			process.env[ENV_AGENT_DIR] = originalAgentDir;
		}
		if (originalPiPackageDir === undefined) {
			delete process.env.MUPI_PACKAGE_DIR;
		} else {
			process.env.MUPI_PACKAGE_DIR = originalPiPackageDir;
		}
		if (originalPath === undefined) {
			delete process.env.PATH;
		} else {
			process.env.PATH = originalPath;
		}
		Object.defineProperty(process, "execPath", { value: originalExecPath, configurable: true });
		rmSync(tempDir, { recursive: true, force: true });
	});

	it.each(["--extensions", "--all", "--extension", "npm:foo"])(
		"rejects removed update target %s before fetching",
		async (target) => {
			const fetchMock = vi.fn();
			vi.stubGlobal("fetch", fetchMock);
			vi.spyOn(console, "error").mockImplementation(() => {});
			await handleSelfUpdate([target]);
			expect(process.exitCode).toBe(1);
			expect(fetchMock).not.toHaveBeenCalled();
		},
	);
	it("checks for releases on explicit self-update", async () => {
		const fetchMock = vi.fn(async () => Response.json({ version: VERSION }));
		vi.stubGlobal("fetch", fetchMock);
		const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});
		const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

		try {
			await expect(handleSelfUpdate(["--self"])).resolves.toBeUndefined();

			expect(fetchMock).toHaveBeenCalledOnce();
			expect(logSpy.mock.calls.map(([message]) => String(message)).join("\n")).toContain(
				`mupi is already up to date (v${VERSION})`,
			);
			expect(errorSpy).not.toHaveBeenCalled();
			expect(process.exitCode).toBeUndefined();
		} finally {
			logSpy.mockRestore();
			errorSpy.mockRestore();
		}
	});

	it("retries a transient self-update version check", async () => {
		const fetchMock = vi
			.fn()
			.mockRejectedValueOnce(new Error("fetch failed"))
			.mockRejectedValueOnce(new Error("fetch failed"))
			.mockResolvedValueOnce(Response.json({ version: VERSION }));
		vi.stubGlobal("fetch", fetchMock);
		const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});
		const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

		try {
			await expect(handleSelfUpdate(["--self"])).resolves.toBeUndefined();
			expect(fetchMock).toHaveBeenCalledTimes(3);
			expect(errorSpy).not.toHaveBeenCalled();
		} finally {
			logSpy.mockRestore();
			errorSpy.mockRestore();
		}
	});

	function writeNodeShim(binDir: string, name: string, scriptPath: string): void {
		const shimPath = join(binDir, process.platform === "win32" ? `${name}.cmd` : name);
		writeFileSync(
			shimPath,
			process.platform === "win32"
				? `@echo off\r\n"${originalExecPath}" "${scriptPath}" %*\r\n`
				: `#!/bin/sh\nexec "${originalExecPath}" "${scriptPath}" "$@"\n`,
		);
		chmodSync(shimPath, 0o755);
	}

	/** Put a `pi-wrapper` update command and a `mupi` that prints `piVersion` first on PATH. */
	function prepareSelfUpdateCommand(piVersion: string, exitCode = 0): { scriptPath: string; recordPath: string } {
		const binDir = join(tempDir, "self-update-bin");
		const scriptPath = join(tempDir, "self-update.cjs");
		const piScriptPath = join(tempDir, "fake-pi.cjs");
		const recordPath = join(tempDir, "self-update-record.json");
		mkdirSync(binDir, { recursive: true });
		writeFileSync(
			scriptPath,
			`require("node:fs").writeFileSync(${JSON.stringify(recordPath)}, JSON.stringify(process.argv.slice(2)));
process.exit(${exitCode});
`,
		);
		writeFileSync(piScriptPath, `console.log(${JSON.stringify(piVersion)});\n`);
		writeNodeShim(binDir, "pi-wrapper", scriptPath);
		writeNodeShim(binDir, "mupi", piScriptPath);
		process.env.PATH = `${binDir}${delimiter}${originalPath ?? ""}`;
		return { scriptPath, recordPath };
	}

	it("runs MUPI_SELF_UPDATE_COMMAND instead of the selfUpdateCommand setting", async () => {
		const targetVersion = getNewerPatchVersion();
		const { scriptPath, recordPath } = prepareSelfUpdateCommand(targetVersion);
		const settingRecordPath = join(tempDir, "setting-record.json");
		writeFileSync(
			join(agentDir, "settings.json"),
			JSON.stringify({ selfUpdateCommand: [originalExecPath, scriptPath, settingRecordPath] }),
		);
		vi.stubEnv("MUPI_SELF_UPDATE_COMMAND", "pi-wrapper upgrade {installSpec} {version}");
		vi.stubGlobal(
			"fetch",
			vi.fn(async () => Response.json({ packageName: "@new-scope/pi", version: targetVersion, note: "Read me" })),
		);
		const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});
		const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

		await expect(handleSelfUpdate(["--self"])).resolves.toBeUndefined();

		expect(JSON.parse(readFileSync(recordPath, "utf8")) as string[]).toEqual([
			"upgrade",
			`@new-scope/pi@${targetVersion}`,
			targetVersion,
		]);
		const stdout = logSpy.mock.calls.map(([message]) => String(message)).join("\n");
		expect(stdout).toContain("Read me");
		// Like mise, the command leaves this installation untouched; the mupi on PATH reports the new version.
		expect(stdout).toContain(`Updated mupi from ${VERSION} to ${targetVersion}`);
		expect(errorSpy).not.toHaveBeenCalled();
		expect(process.exitCode).toBeUndefined();
	});

	it("runs the global selfUpdateCommand setting only when a newer release exists", async () => {
		const targetVersion = getNewerPatchVersion();
		const { scriptPath, recordPath } = prepareSelfUpdateCommand(targetVersion);
		const projectRecordPath = join(tempDir, "project-record.json");
		writeFileSync(
			join(agentDir, "settings.json"),
			JSON.stringify({ selfUpdateCommand: [originalExecPath, scriptPath, "{packageName}"] }),
		);
		mkdirSync(join(projectDir, ".mupi"), { recursive: true });
		writeFileSync(
			join(projectDir, ".mupi", "settings.json"),
			JSON.stringify({ selfUpdateCommand: [originalExecPath, scriptPath, projectRecordPath] }),
		);
		vi.stubEnv("MUPI_SELF_UPDATE_COMMAND", "");
		const fetchMock = vi.fn(async () => Response.json({ version: VERSION }));
		vi.stubGlobal("fetch", fetchMock);
		const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});
		vi.spyOn(console, "error").mockImplementation(() => {});

		await expect(handleSelfUpdate(["--self"])).resolves.toBeUndefined();
		expect(existsSync(recordPath)).toBe(false);
		expect(logSpy.mock.calls.map(([message]) => String(message)).join("\n")).toContain(
			`mupi is already up to date (v${VERSION})`,
		);

		fetchMock.mockImplementation(async () => Response.json({ version: targetVersion }));
		await expect(handleSelfUpdate(["--self"])).resolves.toBeUndefined();
		expect(JSON.parse(readFileSync(recordPath, "utf8")) as string[]).toEqual([PACKAGE_NAME]);
		expect(process.exitCode).toBeUndefined();
	});

	it("warns when the mupi on PATH does not report the new version", async () => {
		const targetVersion = getNewerPatchVersion();
		prepareSelfUpdateCommand(VERSION);
		vi.stubEnv("MUPI_SELF_UPDATE_COMMAND", "pi-wrapper upgrade");
		vi.stubGlobal(
			"fetch",
			vi.fn(async () => Response.json({ version: targetVersion })),
		);
		const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});

		await expect(handleSelfUpdate(["--self"])).resolves.toBeUndefined();

		const stdout = logSpy.mock.calls.map(([message]) => String(message)).join("\n");
		expect(stdout).toContain(
			`Ran pi-wrapper upgrade, but \`mupi --version\` reports ${VERSION}, not ${targetVersion}.`,
		);
		expect(stdout).not.toContain("Updated mupi from");
		expect(process.exitCode).toBeUndefined();
	});

	it("fails when the configured self-update command fails", async () => {
		prepareSelfUpdateCommand(VERSION, 23);
		vi.stubEnv("MUPI_SELF_UPDATE_COMMAND", "pi-wrapper upgrade");
		vi.stubGlobal(
			"fetch",
			vi.fn(async () => Response.json({ version: getNewerPatchVersion() })),
		);
		const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});
		const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

		await expect(handleSelfUpdate(["--self"])).resolves.toBeUndefined();

		expect(errorSpy.mock.calls.map(([message]) => String(message)).join("\n")).toContain(
			"pi-wrapper upgrade exited with code 23",
		);
		expect(logSpy.mock.calls.map(([message]) => String(message)).join("\n")).not.toContain("Ran pi-wrapper");
		expect(process.exitCode).toBe(1);
	});

	it("uses the current package name when the update check omits packageName", async () => {
		const globalPrefix = join(tempDir, "global-prefix");
		const selfPackageDir = join(globalPrefix, "lib", "node_modules", "@mariozechner", "pi-coding-agent");
		const fakeNpmPath = join(tempDir, "fake-npm.cjs");
		const recordPath = join(tempDir, "self-update.json");
		mkdirSync(selfPackageDir, { recursive: true });
		writeFileSync(
			fakeNpmPath,
			`const fs=require("node:fs"),path=require("node:path"),args=process.argv.slice(2),prefix=args[args.indexOf("--prefix")+1];
if(args.includes("root")) console.log(path.join(prefix,"lib","node_modules"));
else fs.writeFileSync(${JSON.stringify(recordPath)},JSON.stringify(args));
`,
		);
		writeFileSync(
			join(agentDir, "settings.json"),
			JSON.stringify({ npmCommand: [originalExecPath, fakeNpmPath, "--prefix", globalPrefix] }, null, 2),
		);
		process.env.MUPI_PACKAGE_DIR = selfPackageDir;
		Object.defineProperty(process, "execPath", {
			value: join(selfPackageDir, "dist", "cli.js"),
			configurable: true,
		});
		const targetVersion = getNewerPatchVersion();
		const fetchMock = vi.fn(async () => Response.json({ version: targetVersion }));
		vi.stubGlobal("fetch", fetchMock);

		const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});
		const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

		try {
			await expect(handleSelfUpdate(["--self"])).resolves.toBeUndefined();

			expect(process.exitCode).toBeUndefined();
			expect(errorSpy).not.toHaveBeenCalled();
			expect(fetchMock).toHaveBeenCalledOnce();
			const stdout = logSpy.mock.calls.map(([message]) => String(message)).join("\n");
			const recordedArgs = JSON.parse(readFileSync(recordPath, "utf-8")) as string[];
			expect(recordedArgs).toContain(`${PACKAGE_NAME}@${targetVersion}`);
			expect(recordedArgs).not.toContain(PACKAGE_NAME);
			expect(stdout).toContain(`Updated mupi from ${VERSION} to ${targetVersion}`);
		} finally {
			logSpy.mockRestore();
			errorSpy.mockRestore();
		}
	});

	it("installs the active package name from the update check during self-update", async () => {
		const globalPrefix = join(tempDir, "global-prefix");
		const selfPackageDir = join(globalPrefix, "lib", "node_modules", "@mariozechner", "pi-coding-agent");
		const fakeNpmPath = join(tempDir, "fake-npm.cjs");
		const recordPath = join(tempDir, "self-update.json");
		mkdirSync(selfPackageDir, { recursive: true });
		writeFileSync(
			fakeNpmPath,
			`const fs=require("node:fs"),path=require("node:path"),args=process.argv.slice(2),prefix=args[args.indexOf("--prefix")+1];
if(args.includes("root")) console.log(path.join(prefix,"lib","node_modules"));
else {
	const records=fs.existsSync(${JSON.stringify(recordPath)})?JSON.parse(fs.readFileSync(${JSON.stringify(recordPath)},"utf-8")):[];
	records.push(args);
	fs.writeFileSync(${JSON.stringify(recordPath)},JSON.stringify(records));
}
`,
		);
		writeFileSync(
			join(agentDir, "settings.json"),
			JSON.stringify({ npmCommand: [originalExecPath, fakeNpmPath, "--prefix", globalPrefix] }, null, 2),
		);
		process.env.MUPI_PACKAGE_DIR = selfPackageDir;
		Object.defineProperty(process, "execPath", {
			value: join(selfPackageDir, "dist", "cli.js"),
			configurable: true,
		});
		const activePackageName = PACKAGE_NAME === "@new-scope/pi" ? "@newer-scope/pi" : "@new-scope/pi";
		vi.stubGlobal(
			"fetch",
			vi.fn(async () => Response.json({ packageName: activePackageName, version: "0.73.0" })),
		);

		const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});
		const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

		try {
			await expect(handleSelfUpdate(["--self"])).resolves.toBeUndefined();

			expect(process.exitCode).toBeUndefined();
			expect(errorSpy).not.toHaveBeenCalled();
			const recordedCalls = JSON.parse(readFileSync(recordPath, "utf-8")) as string[][];
			expect(recordedCalls).toEqual([
				expect.arrayContaining(["uninstall", "-g", PACKAGE_NAME]),
				expect.arrayContaining(["install", "-g", `${activePackageName}@0.73.0`]),
			]);
		} finally {
			logSpy.mockRestore();
			errorSpy.mockRestore();
		}
	});

	it.skipIf(process.platform === "win32")("keeps a Bun shebang in the launcher across a bun self-update", async () => {
		const bunHome = join(tempDir, "bun-home");
		const globalRoot = join(bunHome, "install", "global", "node_modules");
		const selfPackageDir = join(globalRoot, ...PACKAGE_NAME.split("/"));
		const launcherPath = join(selfPackageDir, "dist", "bundle", "cli.js");
		const cachedLauncherPath = join(tempDir, "bun-cache-cli.js");
		const fakeBinDir = join(tempDir, "bin");
		const recordPath = join(tempDir, "bun-record.json");
		mkdirSync(join(selfPackageDir, "dist", "bundle"), { recursive: true });
		mkdirSync(fakeBinDir, { recursive: true });
		writeFileSync(
			join(selfPackageDir, "package.json"),
			JSON.stringify({ name: PACKAGE_NAME, version: VERSION, bin: { mupi: "dist/bundle/cli.js" } }),
		);
		writeFileSync(launcherPath, "#!/usr/bin/env bun\nold();\n");
		chmodSync(launcherPath, 0o755);
		// The fake reinstall hardlinks the launcher from a cache file, as bun does on Linux.
		const fakeBunPath = join(fakeBinDir, "bun");
		writeFileSync(
			fakeBunPath,
			`#!/bin/sh
if [ "$1" = "pm" ]; then printf '%s\\n' '${join(bunHome, "bin")}'; exit 0; fi
printf '%s' "$*" > '${recordPath}'
printf '#!/usr/bin/env node\\nnew();\\n' > '${cachedLauncherPath}'
chmod 755 '${cachedLauncherPath}'
rm -f '${launcherPath}'
ln '${cachedLauncherPath}' '${launcherPath}'
`,
		);
		chmodSync(fakeBunPath, 0o755);
		process.env.PATH = `${fakeBinDir}${delimiter}${process.env.PATH ?? ""}`;
		process.env.MUPI_PACKAGE_DIR = selfPackageDir;
		Object.defineProperty(process, "execPath", { value: join(selfPackageDir, "node"), configurable: true });
		const targetVersion = getNewerPatchVersion();
		vi.stubGlobal(
			"fetch",
			vi.fn(async () => Response.json({ version: targetVersion })),
		);

		const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});
		const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

		try {
			await expect(handleSelfUpdate(["--self"])).resolves.toBeUndefined();

			expect(process.exitCode).toBeUndefined();
			expect(errorSpy).not.toHaveBeenCalled();
			expect(readFileSync(recordPath, "utf-8")).toContain(`install -g`);
			expect(readFileSync(launcherPath, "utf-8")).toBe("#!/usr/bin/env bun\nnew();\n");
			expect(statSync(launcherPath).mode & 0o777).toBe(0o755);
			expect(readFileSync(cachedLauncherPath, "utf-8")).toBe("#!/usr/bin/env node\nnew();\n");
			const stdout = logSpy.mock.calls.map(([message]) => String(message)).join("\n");
			expect(stdout).toContain(`Kept #!/usr/bin/env bun in ${launcherPath}`);
			expect(stdout).toContain(`Updated mupi from ${VERSION} to ${targetVersion}`);
		} finally {
			logSpy.mockRestore();
			errorSpy.mockRestore();
		}
	});

	it("prints a pnpm metadata hint when self-update fails", async () => {
		const globalRoot = join(tempDir, "pnpm", "global", "v11");
		const selfPackageDir = join(globalRoot, "node_modules", "@nerdblom/mupi-coding-agent");
		const fakeBinDir = join(tempDir, "bin");
		const fakePnpmPath = join(fakeBinDir, process.platform === "win32" ? "pnpm.cmd" : "pnpm");
		mkdirSync(selfPackageDir, { recursive: true });
		mkdirSync(fakeBinDir, { recursive: true });
		writeFileSync(join(selfPackageDir, "package.json"), JSON.stringify({ name: PACKAGE_NAME, version: VERSION }));
		const fakePnpmScript =
			process.platform === "win32"
				? `@echo off\r\nif "%1"=="root" if "%2"=="-g" (echo ${globalRoot} & exit /b 0)\r\nexit /b 23\r\n`
				: `#!/bin/sh\nif [ "$1" = "root" ] && [ "$2" = "-g" ]; then\n\tprintf '%s\\n' '${globalRoot.replaceAll("'", "'\\''")}'\n\texit 0\nfi\nexit 23\n`;
		writeFileSync(fakePnpmPath, fakePnpmScript);
		chmodSync(fakePnpmPath, 0o755);
		process.env.PATH = `${fakeBinDir}${process.env.PATH ? `${delimiter}${process.env.PATH}` : ""}`;
		process.env.MUPI_PACKAGE_DIR = selfPackageDir;
		Object.defineProperty(process, "execPath", {
			value: join(tempDir, "pnpm", "bin", "node"),
			configurable: true,
		});
		vi.stubGlobal(
			"fetch",
			vi.fn(async () => Response.json({ version: getNewerPatchVersion() })),
		);

		const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});
		const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

		try {
			await expect(handleSelfUpdate(["--self"])).resolves.toBeUndefined();

			expect(process.exitCode).toBe(1);
			const stdout = logSpy.mock.calls.map(([message]) => String(message)).join("\n");
			const stderr = errorSpy.mock.calls.map(([message]) => String(message)).join("\n");
			expect(stdout).not.toContain("Updated mupi");
			expect(stderr).toContain("exited with code 23");
			expect(stderr).toContain("If pnpm reports missing package versions");
			expect(stderr).toContain("Run `pnpm store prune` and retry `mupi update --self`.");
		} finally {
			logSpy.mockRestore();
			errorSpy.mockRestore();
		}
	});

	it("fails self-update when renamed npm package installation fails", async () => {
		const globalPrefix = join(tempDir, "global-prefix");
		const selfPackageDir = join(globalPrefix, "lib", "node_modules", "@mariozechner", "pi-coding-agent");
		const fakeNpmPath = join(tempDir, "fake-npm-fail.cjs");
		const recordPath = join(tempDir, "self-update-fail.json");
		mkdirSync(selfPackageDir, { recursive: true });
		writeFileSync(
			fakeNpmPath,
			`const fs=require("node:fs"),path=require("node:path"),args=process.argv.slice(2),prefix=args[args.indexOf("--prefix")+1];
if(args.includes("root")) {
	console.log(path.join(prefix,"lib","node_modules"));
	process.exit(0);
}
const records=fs.existsSync(${JSON.stringify(recordPath)})?JSON.parse(fs.readFileSync(${JSON.stringify(recordPath)},"utf-8")):[];
records.push(args);
fs.writeFileSync(${JSON.stringify(recordPath)},JSON.stringify(records));
if(args.includes("install")) process.exit(23);
`,
		);
		writeFileSync(
			join(agentDir, "settings.json"),
			JSON.stringify({ npmCommand: [originalExecPath, fakeNpmPath, "--prefix", globalPrefix] }, null, 2),
		);
		process.env.MUPI_PACKAGE_DIR = selfPackageDir;
		Object.defineProperty(process, "execPath", {
			value: join(selfPackageDir, "dist", "cli.js"),
			configurable: true,
		});
		const activePackageName = PACKAGE_NAME === "@new-scope/pi" ? "@newer-scope/pi" : "@new-scope/pi";
		vi.stubGlobal(
			"fetch",
			vi.fn(async () => Response.json({ packageName: activePackageName, version: "0.73.0" })),
		);

		const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});
		const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

		try {
			await expect(handleSelfUpdate(["--self"])).resolves.toBeUndefined();

			expect(process.exitCode).toBe(1);
			const stdout = logSpy.mock.calls.map(([message]) => String(message)).join("\n");
			const stderr = errorSpy.mock.calls.map(([message]) => String(message)).join("\n");
			expect(stdout).not.toContain(`Updated mupi`);
			expect(stderr).toContain("exited with code 23");
			const recordedCalls = JSON.parse(readFileSync(recordPath, "utf-8")) as string[][];
			expect(recordedCalls).toEqual([
				expect.arrayContaining(["uninstall", "-g", PACKAGE_NAME]),
				expect.arrayContaining(["install", "-g", `${activePackageName}@0.73.0`]),
			]);
		} finally {
			logSpy.mockRestore();
			errorSpy.mockRestore();
		}
	});
});
