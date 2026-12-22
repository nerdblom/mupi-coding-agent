import lockfile, { type LockOptions } from "proper-lockfile";

// On Windows, a just-removed lock directory can stay "delete pending" while another process
// (antivirus, indexer, another pi checking the lock) still has it open. mkdir then fails with
// EPERM until that handle closes.
export function getRetryableLockErrorCode(error: unknown): "ELOCKED" | "EPERM" | undefined {
	const code = error instanceof Error && "code" in error ? error.code : undefined;
	if (code === "ELOCKED") return code;
	if (code === "EPERM" && process.platform === "win32") return code;
	return undefined;
}

export function lockSyncWithRetry(path: string, options?: LockOptions): () => void {
	const maxAttempts = 10;
	const delayMs = 20;
	for (let attempt = 1; ; attempt++) {
		try {
			return lockfile.lockSync(path, options);
		} catch (error) {
			if (!getRetryableLockErrorCode(error) || attempt === maxAttempts) throw error;
			const start = Date.now();
			while (Date.now() - start < delayMs) {
				// Sleep synchronously to avoid changing callers to async.
			}
		}
	}
}
