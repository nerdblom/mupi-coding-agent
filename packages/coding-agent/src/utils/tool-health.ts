import { spawnSync } from "child_process";
import { existsSync } from "fs";
import { platform } from "os";
import { join } from "path";
import { getBinDir } from "../config.ts";

export type ExternalTool = "fd" | "rg";

interface ToolConfig {
	/** Human-readable name used in diagnostics. */
	name: string;
	/** Expected executable name. */
	binaryName: string;
	/** Alternative executable names on PATH. */
	systemBinaryNames?: string[];
}

const TOOLS: Record<ExternalTool, ToolConfig> = {
	fd: {
		name: "fd",
		binaryName: "fd",
		systemBinaryNames: ["fd", "fdfind"],
	},
	rg: {
		name: "ripgrep",
		binaryName: "rg",
	},
};

const EXTERNAL_TOOLS: readonly ExternalTool[] = ["fd", "rg"];

const INSTALL_COMMANDS: Record<ExternalTool, string> = {
	fd: "apt install fd-find, dnf install fd-find, brew install fd, or winget install sharkdp.fd",
	rg: "apt install ripgrep, dnf install ripgrep, brew install ripgrep, or winget install BurntSushi.ripgrep.MSVC",
};

// Check if a command exists in PATH by running its version command.
function commandExists(cmd: string): boolean {
	try {
		const result = spawnSync(cmd, ["--version"], {
			stdio: "pipe",
			timeout: 5000,
			windowsHide: true,
		});
		return result.error === undefined && result.status === 0;
	} catch {
		return false;
	}
}

// Get the path to a tool (system-wide or in the tools directory).
// Reads the agent dir: do not call it while modules load, before main() has applied --agent-dir.
export function getToolPath(tool: ExternalTool): string | null {
	const config = TOOLS[tool];

	// Check the agent bin directory first; it is also added to PATH for shell tools.
	const localPath = join(getBinDir(), config.binaryName + (platform() === "win32" ? ".exe" : ""));
	if (existsSync(localPath) && commandExists(localPath)) {
		return localPath;
	}

	// Check system PATH - if found, just return the command name (it's in PATH).
	for (const systemBinaryName of config.systemBinaryNames ?? [config.binaryName]) {
		if (commandExists(systemBinaryName)) {
			return systemBinaryName;
		}
	}

	return null;
}

export function getToolInstallHint(tool: ExternalTool): string {
	const config = TOOLS[tool];
	const executableNames = (config.systemBinaryNames ?? [config.binaryName]).join(" or ");
	const binDir = getBinDir();
	return `Install ${config.name} (${INSTALL_COMMANDS[tool]}) and ensure ${executableNames} is on PATH, or place the executable in ${binDir}.`;
}

export interface ToolHealth {
	tool: ExternalTool;
	/** Human-readable tool name. */
	name: string;
	/** Expected executable name. */
	command: string;
	/** Resolved executable path or command name, when found. */
	path: string | null;
	ok: boolean;
	/** Installation guidance when the tool is missing. */
	installHint: string;
}

/** Check whether an external tool is installed without downloading or installing anything. */
export function checkTool(tool: ExternalTool): ToolHealth {
	const config = TOOLS[tool];
	const path = getToolPath(tool);
	return {
		tool,
		name: config.name,
		command: config.binaryName,
		path,
		ok: path !== null,
		installHint: path === null ? getToolInstallHint(tool) : "",
	};
}

/** Check all external search and autocomplete tools. */
export function checkToolHealth(): ToolHealth[] {
	return EXTERNAL_TOOLS.map(checkTool);
}

export function formatMissingToolError(tool: ExternalTool): string {
	const config = TOOLS[tool];
	return `${config.name} (${config.binaryName}) is not installed. ${getToolInstallHint(tool)}`;
}
