import type * as ChildProcess from "node:child_process";
import type * as Fs from "node:fs";
import type * as Os from "node:os";
import { afterEach, describe, expect, it, vi } from "vitest";
import { checkTool, checkToolHealth, formatMissingToolError, getToolPath } from "../src/utils/tool-health.ts";

const mocks = vi.hoisted(() => ({
	existsSync: vi.fn<(path: string) => boolean>(() => false),
	platform: vi.fn(() => "linux"),
	spawnSync: vi.fn((..._args: unknown[]): { error?: Error; status?: number | null } => ({
		error: new Error("not found"),
	})),
}));

vi.mock("fs", async (importOriginal) => {
	const actual = await importOriginal<typeof Fs>();
	return { ...actual, existsSync: mocks.existsSync };
});

vi.mock("os", async (importOriginal) => {
	const actual = await importOriginal<typeof Os>();
	return { ...actual, platform: mocks.platform };
});

vi.mock("child_process", async (importOriginal) => {
	const actual = await importOriginal<typeof ChildProcess>();
	return { ...actual, spawnSync: mocks.spawnSync };
});

afterEach(() => {
	mocks.existsSync.mockReset().mockReturnValue(false);
	mocks.platform.mockReset().mockReturnValue("linux");
	mocks.spawnSync.mockReset().mockReturnValue({ error: new Error("not found") });
	vi.unstubAllGlobals();
});

describe("checkToolHealth", () => {
	it("reports missing tools with install instructions without using the network", () => {
		const fetchMock = vi.fn();
		vi.stubGlobal("fetch", fetchMock);

		const health = checkToolHealth();

		expect(health.map((entry) => entry.tool)).toEqual(["fd", "rg"]);
		for (const entry of health) {
			expect(entry.ok).toBe(false);
			expect(entry.path).toBeNull();
			expect(entry.installHint).toContain(`Install ${entry.name}`);
		}
		expect(health[0]?.installHint).toContain("fd-find");
		expect(health[1]?.installHint).toContain("ripgrep");
		expect(fetchMock).not.toHaveBeenCalled();
	});

	it("finds tools on PATH", () => {
		mocks.spawnSync.mockImplementation((command: unknown) => ({
			error: command === "fd" || command === "rg" ? undefined : new Error("not found"),
			status: command === "fd" || command === "rg" ? 0 : 1,
		}));

		const health = checkToolHealth();

		expect(health).toMatchObject([
			{ tool: "fd", path: "fd", ok: true, installHint: "" },
			{ tool: "rg", path: "rg", ok: true, installHint: "" },
		]);
	});

	it("finds fd under its Debian alternative name", () => {
		mocks.spawnSync.mockImplementation((command: unknown) =>
			command === "fdfind" ? { error: undefined, status: 0 } : { error: new Error("not found"), status: undefined },
		);

		expect(getToolPath("fd")).toBe("fdfind");
	});

	it("prefers a working binary in the agent bin directory over PATH", () => {
		mocks.existsSync.mockImplementation((filePath: string) => filePath.endsWith("fd"));
		mocks.spawnSync.mockImplementation((command: unknown) =>
			typeof command === "string" && command.endsWith("fd")
				? { error: undefined, status: 0 }
				: { error: new Error("not found"), status: undefined },
		);

		const path = getToolPath("fd");

		expect(path).toMatch(/[\\/]bin[\\/]fd$/);
		expect(mocks.spawnSync).not.toHaveBeenCalledWith("fd", expect.anything(), expect.anything());
	});

	it("ignores a local binary that fails its version check", () => {
		mocks.existsSync.mockImplementation((filePath: string) => filePath.endsWith("fd"));

		expect(getToolPath("fd")).toBeNull();
	});

	it("adds the Windows executable suffix for a local binary", () => {
		mocks.platform.mockReturnValue("win32");
		mocks.existsSync.mockImplementation((filePath: string) => filePath.endsWith("fd.exe"));
		mocks.spawnSync.mockImplementation((command: unknown) =>
			typeof command === "string" && command.endsWith("fd.exe")
				? { error: undefined, status: 0 }
				: { error: new Error("not found"), status: undefined },
		);

		expect(getToolPath("fd")).toMatch(/[\\/]bin[\\/]fd\.exe$/);
	});

	it("treats a command that fails its version check as missing", () => {
		mocks.spawnSync.mockReturnValue({ error: undefined, status: 1 });

		const health = checkTool("fd");

		expect(health.ok).toBe(false);
		expect(health.path).toBeNull();
	});

	it("formats a missing tool error with installation guidance", () => {
		expect(formatMissingToolError("rg")).toContain("ripgrep (rg) is not installed.");
		expect(formatMissingToolError("rg")).toContain("brew install ripgrep");
	});
});
