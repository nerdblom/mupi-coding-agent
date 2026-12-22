import { beforeAll, describe, expect, test, vi } from "vitest";
import { mupiLogoLines, mupiWordmark, supportsMupiLogo } from "../src/modes/interactive/components/mupi-logo.ts";
import { initTheme } from "../src/modes/interactive/theme/theme.ts";
import { stripAnsi } from "../src/utils/ansi.ts";

describe("mupi logo", () => {
	beforeAll(() => initTheme("dark"));

	test("renders the six-line mupi logo padded to a common width", () => {
		const lines = mupiLogoLines().map(stripAnsi);

		expect(lines.map((line) => line.trimEnd())).toEqual([
			"██   ███████",
			"██   ██   ██",
			"██   ██   ██",
			"███████   ██",
			"██",
			"██",
		]);
		expect(new Set(lines.map((line) => line.length))).toEqual(new Set([12]));
	});

	test("falls back to the mupi wordmark on Apple Terminal", () => {
		const previous = process.env.TERM_PROGRAM;
		const platform = vi.spyOn(process, "platform", "get").mockReturnValue("darwin");
		process.env.TERM_PROGRAM = "Apple_Terminal";
		try {
			expect(supportsMupiLogo()).toBe(false);
			expect(stripAnsi(mupiWordmark())).toBe("mupi");
		} finally {
			platform.mockRestore();
			if (previous === undefined) delete process.env.TERM_PROGRAM;
			else process.env.TERM_PROGRAM = previous;
		}
	});
});
