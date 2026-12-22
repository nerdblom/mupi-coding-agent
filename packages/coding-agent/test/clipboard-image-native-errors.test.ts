import type * as Tui from "@nerdblom/mupi-tui";
import { expect, test, vi } from "vitest";
import { InteractiveMode } from "../src/modes/interactive/interactive-mode.ts";

const readClipboardText = vi.hoisted(() => vi.fn<() => Promise<string | null>>());
vi.mock("@nerdblom/mupi-tui", async (importOriginal) => ({
	...(await importOriginal<typeof Tui>()),
	getNativeClipboard: () => ({
		async getImage() {
			throw new Error("Native clipboard operation failed");
		},
	}),
}));
vi.mock("../src/utils/clipboard.ts", () => ({
	copyToClipboard: vi.fn(),
	readClipboardFilePaths: vi.fn(async () => null),
	readClipboardText,
}));
vi.mock("../src/utils/clipboard-command.ts", () => ({ runClipboardCommand: vi.fn(async () => undefined) }));
test("native image errors abort paste without reading text or changing the editor", async () => {
	const context = {
		editor: { insertTextAtCursor: vi.fn() },
		showError: vi.fn(),
		ui: { requestRender: vi.fn() },
	};
	const prototype = InteractiveMode.prototype as unknown as {
		handleClipboardPaste(this: typeof context): Promise<void>;
	};
	await prototype.handleClipboardPaste.call(context);
	expect(readClipboardText).not.toHaveBeenCalled();
	expect(context.editor.insertTextAtCursor).not.toHaveBeenCalled();
	expect(context.ui.requestRender).not.toHaveBeenCalled();
	expect(context.showError).toHaveBeenCalledExactlyOnceWith(
		"Failed to paste from clipboard: Native clipboard operation failed",
	);
});
