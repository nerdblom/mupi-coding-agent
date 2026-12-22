import type { ImageContent } from "@nerdblom/mupi-ai";
import { beforeEach, expect, test, vi } from "vitest";
import { InteractiveMode } from "../src/modes/interactive/interactive-mode.ts";

const TINY_PNG = new Uint8Array([
	0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
]);

const mocks = vi.hoisted(() => ({
	readClipboardFilePaths: vi.fn<() => Promise<string[] | null>>(),
	readClipboardImage: vi.fn<() => Promise<{ bytes: Uint8Array; mimeType: string } | null>>(),
	readClipboardText: vi.fn<() => Promise<string | null>>(),
}));

vi.mock("../src/utils/clipboard.ts", () => ({
	copyToClipboard: vi.fn(),
	readClipboardFilePaths: mocks.readClipboardFilePaths,
	readClipboardText: mocks.readClipboardText,
}));
vi.mock("../src/utils/clipboard-image.ts", () => ({
	readClipboardImage: mocks.readClipboardImage,
}));

type PasteContext = {
	editor: {
		getText: () => string;
		getCursor: () => { line: number; col: number };
		insertTextAtCursor: (text: string) => void;
	};
	showError: (message: string) => void;
	showStatus: (message: string) => void;
	ui: { requestRender: () => void };
	pastedImages: Map<number, ImageContent>;
	submitGeneration: number;
};

type Entry = { type: "message"; message: { role: "user"; content: Array<{ type: string }> } };

type ImageContext = {
	editor: { getText: () => string };
	pastedImages: Map<number, ImageContent>;
	sessionManager: { getEntries: () => Entry[] };
};

const pasteImage = InteractiveMode.prototype as unknown as {
	handleClipboardPaste(this: PasteContext): Promise<void>;
};
const method = (name: string) => Reflect.get(InteractiveMode.prototype, name);
const imageMethods = {
	getUserMessageText: method("getUserMessageText"),
	getUserMessageImages: method("getUserMessageImages"),
	getSessionImages: method("getSessionImages"),
	nextImageId: method("nextImageId"),
};
const getImagesForText = method("getImagesForText") as (this: ImageContext, text: string) => ImageContent[] | undefined;
const resetPastedImages = method("resetPastedImages") as (this: ImageContext) => void;

function createImageContext(overrides: { text?: string; entries?: Entry[] } = {}): ImageContext {
	return {
		...imageMethods,
		editor: { getText: () => overrides.text ?? "" },
		pastedImages: new Map(),
		sessionManager: { getEntries: () => overrides.entries ?? [] },
	};
}

function userEntry(text: string, ...images: ImageContent[]): Entry {
	const content = [{ type: "text", text }, ...images];
	return { type: "message", message: { role: "user", content } };
}

function createPasteContext(getText: () => string, insertTextAtCursor: (value: string) => void): PasteContext {
	const context = {
		showError: vi.fn(),
		showStatus: vi.fn(),
		ui: { requestRender: vi.fn() },
		...createImageContext(),
		submitGeneration: 0,
	} as unknown as PasteContext;
	context.editor = {
		getText,
		getCursor: () => ({ line: 0, col: getText().length }),
		insertTextAtCursor,
	};
	return context;
}

function image(id: number): ImageContent {
	return { type: "image", data: `image-${id}`, mimeType: "image/png" };
}

beforeEach(() => vi.resetAllMocks());

test("pasting two images inserts numbered markers and registers both attachments", async () => {
	mocks.readClipboardFilePaths.mockResolvedValue(null);
	mocks.readClipboardImage.mockResolvedValue({ bytes: TINY_PNG, mimeType: "image/png" });
	mocks.readClipboardText.mockResolvedValue(null);

	let text = "";
	const inserted: string[] = [];
	const context = createPasteContext(
		() => text,
		(value) => {
			inserted.push(value);
			text += value;
		},
	);

	await pasteImage.handleClipboardPaste.call(context);
	await pasteImage.handleClipboardPaste.call(context);

	expect(inserted).toEqual(["[Image #1]", " [Image #2]"]);
	expect(text).toBe("[Image #1] [Image #2]");
	expect(context.pastedImages.get(1)).toEqual({
		type: "image",
		data: Buffer.from(TINY_PNG).toString("base64"),
		mimeType: "image/png",
	});
	expect(context.pastedImages.get(2)).toEqual({
		type: "image",
		data: Buffer.from(TINY_PNG).toString("base64"),
		mimeType: "image/png",
	});
});

test("removing a marker keeps its number taken and its image available", async () => {
	mocks.readClipboardFilePaths.mockResolvedValue(null);
	mocks.readClipboardImage.mockResolvedValue({ bytes: TINY_PNG, mimeType: "image/png" });

	let text = "";
	const context = createPasteContext(
		() => text,
		(value) => {
			text += value;
		},
	);

	await pasteImage.handleClipboardPaste.call(context);
	text = "";
	await pasteImage.handleClipboardPaste.call(context);

	expect(text).toBe("[Image #2]");
	// Undo or prompt history can bring the first marker back.
	expect(getImagesForText.call(context as unknown as ImageContext, "[Image #1]")).toHaveLength(1);
});

test("a paste that finishes after submit does not insert a marker into the next draft", async () => {
	mocks.readClipboardFilePaths.mockResolvedValue(null);
	let resolveImage: (value: { bytes: Uint8Array; mimeType: string } | null) => void = () => {};
	mocks.readClipboardImage.mockReturnValue(
		new Promise((resolve) => {
			resolveImage = resolve;
		}),
	);
	mocks.readClipboardText.mockResolvedValue(null);

	let text = "";
	const inserted: string[] = [];
	const context = createPasteContext(
		() => text,
		(value) => {
			inserted.push(value);
			text += value;
		},
	);

	const paste = pasteImage.handleClipboardPaste.call(context);
	// The user submits the draft while the clipboard read is still in progress.
	context.submitGeneration++;
	text = "";
	resolveImage({ bytes: TINY_PNG, mimeType: "image/png" });
	await paste;

	expect(inserted).toEqual([]);
	expect(context.pastedImages.size).toBe(0);
	expect(context.showStatus).toHaveBeenCalledOnce();
});

test("markers resolve in order, once each, from the session and from new pastes", () => {
	const context = createImageContext({ entries: [userEntry("[Image #2] then [Image #1]", image(2), image(1))] });
	context.pastedImages.set(3, image(3));

	expect(getImagesForText.call(context, "[Image #3] [Image #1] [Image #3] [Image #9]")).toEqual([image(3), image(1)]);
	expect(getImagesForText.call(context, "no images")).toBeUndefined();
});

test("messages whose markers cannot be paired with their images still reserve the numbers", () => {
	const context = createImageContext({ entries: [userEntry("literal [Image #7] [Image #8]", image(8))] });

	expect(getImagesForText.call(context, "[Image #7]")).toBeUndefined();
	expect((imageMethods.nextImageId as (this: ImageContext) => number).call(context)).toBe(9);
});

test("switching session forgets pasted images except those in the draft", () => {
	const context = createImageContext({ text: "keep [Image #2]" });
	context.pastedImages.set(1, image(1));
	context.pastedImages.set(2, image(2));

	resetPastedImages.call(context);
	expect([...context.pastedImages.keys()]).toEqual([2]);
});

type SubmitContext = {
	defaultEditor: { onSubmit?: (text: string) => void };
	editor: {
		addToHistory: (text: string) => void;
		setText: (text: string) => void;
	};
	session: {
		isCompacting: boolean;
		isStreaming: boolean;
		prompt: (text: string, options?: unknown) => Promise<void>;
	};
	flushPendingBashComponents: () => void;
	pendingUserInputs: Array<{ text: string; images?: ImageContent[] }>;
	onInputCallback?: (input: { text: string; images?: ImageContent[] }) => void;
	pastedImages: Map<number, ImageContent>;
	submitGeneration: number;
	updatePendingMessagesDisplay: () => void;
	ui: { requestRender: () => void };
};

function createSubmitContext(overrides: Partial<SubmitContext> = {}): SubmitContext {
	const context = {
		...createImageContext(),
		getImagesForText,
		defaultEditor: {},
		editor: { addToHistory: vi.fn(), setText: vi.fn() },
		session: {
			isCompacting: false,
			isStreaming: false,
			prompt: vi.fn(async () => {}),
		},
		flushPendingBashComponents: vi.fn(),
		pendingUserInputs: [],
		submitGeneration: 0,
		updatePendingMessagesDisplay: vi.fn(),
		ui: { requestRender: vi.fn() },
		...overrides,
	};
	return context as unknown as SubmitContext;
}

const setupEditorSubmitHandler = Reflect.get(InteractiveMode.prototype, "setupEditorSubmitHandler") as (
	this: SubmitContext,
) => void;

test("streaming submit sends attached images with steer input", async () => {
	const attachment = image(1);
	const context = createSubmitContext({
		session: { isCompacting: false, isStreaming: true, prompt: vi.fn(async () => {}) },
		pastedImages: new Map([[1, attachment]]),
	});
	setupEditorSubmitHandler.call(context);

	await context.defaultEditor.onSubmit?.("look at [Image #1]");

	expect(context.session.prompt).toHaveBeenCalledExactlyOnceWith("look at [Image #1]", {
		streamingBehavior: "steer",
		images: [attachment],
	});
	expect(context.editor.setText).toHaveBeenCalledWith("");
});

test("idle submit hands the images taken from the markers to the main loop", async () => {
	const attachment = image(1);
	const context = createSubmitContext({ pastedImages: new Map([[1, attachment]]) });
	setupEditorSubmitHandler.call(context);

	await context.defaultEditor.onSubmit?.("look at [Image #1]");

	expect(context.pendingUserInputs).toEqual([{ text: "look at [Image #1]", images: [attachment] }]);
});
