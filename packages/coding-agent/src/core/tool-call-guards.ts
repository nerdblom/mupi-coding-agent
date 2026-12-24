import type { Stats } from "node:fs";
import { stat } from "node:fs/promises";
import { isDeepStrictEqual } from "node:util";
import { resolveReadPathAsync, resolveToCwd } from "./tools/path-utils.ts";

/** Whether to remind the model at this many identical calls in a row: early, then as long as it goes on. */
function isReminderCount(count: number): boolean {
	return count === 3 || count === 5 || count % 8 === 0;
}

interface FileVersion {
	mtimeMs: number;
	size: number;
}

function isSameVersion(a: FileVersion | undefined, b: FileVersion | undefined): boolean {
	return a !== undefined && b !== undefined && a.mtimeMs === b.mtimeMs && a.size === b.size;
}

async function getFileVersion(path: string): Promise<FileVersion | undefined> {
	let stats: Stats;
	try {
		stats = await stat(path);
	} catch {
		// Missing or unreadable: nothing to protect here, the tool reports the error.
		return undefined;
	}
	return stats.isFile() ? { mtimeMs: stats.mtimeMs, size: stats.size } : undefined;
}

/**
 * Checks on the model's own tool calls:
 * - `write` may not replace a file whose current content the model has not seen.
 * - Repeating one call with the same arguments adds a reminder to its result. It never blocks the call.
 *
 * Paths are checked by tool name, so this also covers extensions that replace `read` or `write`.
 */
export class ToolCallGuards {
	private readonly cwd: string;
	/** Files the model has seen, at the version it saw. */
	private readonly seenFiles = new Map<string, FileVersion>();
	/** File calls being executed, by tool call ID. `version` is what the call makes seen; writes take it afterwards. */
	private readonly runningFileCalls = new Map<string, { path: string; version?: FileVersion }>();
	private lastCall: { name: string; args: unknown } | undefined;
	private repeatCount = 0;

	constructor(cwd: string) {
		this.cwd = cwd;
	}

	/** A new user message makes repeating an earlier call legitimate. */
	resetRepeats(): void {
		this.lastCall = undefined;
	}

	/** Count the call. Returns a reminder when it was repeated too often. */
	countCall(name: string, args: unknown): string | undefined {
		const isRepeat = this.lastCall?.name === name && isDeepStrictEqual(this.lastCall.args, args);
		this.repeatCount = isRepeat ? this.repeatCount + 1 : 1;
		this.lastCall = { name, args };
		if (!isReminderCount(this.repeatCount)) return undefined;
		return `[Reminder: this is call ${this.repeatCount} in a row to ${name} with the same arguments. Check the earlier results, then change approach or finish.]`;
	}

	/** Note a file call before it runs. Returns why a `write` must not run. */
	async beforeFileCall(id: string, name: string, args: Record<string, unknown>): Promise<string | undefined> {
		// Tools replaced by extensions can have other parameters.
		if ((name !== "read" && name !== "edit" && name !== "write") || typeof args.path !== "string") return undefined;
		const path =
			name === "read" ? await resolveReadPathAsync(args.path, this.cwd) : resolveToCwd(args.path, this.cwd);
		const version = await getFileVersion(path);
		if (name === "read") {
			// The version before reading: a change during the read must count as unseen.
			if (version) this.runningFileCalls.set(id, { path, version });
			return undefined;
		}
		const seen = this.seenFiles.get(path);
		const isCurrent = isSameVersion(seen, version);
		if (name === "write" && version && version.size > 0 && !isCurrent) {
			return seen
				? `Cannot overwrite ${args.path}: it changed since you last read or wrote it. Read it again, then retry.`
				: `Cannot overwrite ${args.path}: it already exists and you have not read it in this session. Read it, then retry.`;
		}
		// An edit leaves the rest of a file unseen, so it only updates a version that was current.
		if (name === "write" || isCurrent) this.runningFileCalls.set(id, { path });
		return undefined;
	}

	async afterFileCall(id: string, isError: boolean): Promise<void> {
		const call = this.runningFileCalls.get(id);
		if (!call) return;
		this.runningFileCalls.delete(id);
		if (isError) return;
		const version = call.version ?? (await getFileVersion(call.path));
		if (version) this.seenFiles.set(call.path, version);
	}
}
