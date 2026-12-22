import type { ImageContent } from "@nerdblom/mupi-ai";
import { Container, getCapabilities, Image, Markdown, type MarkdownTheme, Spacer } from "@nerdblom/mupi-tui";
import type { MarkdownTransformer } from "../../../core/extensions/types.ts";
import { ensurePngTranscoder } from "../../../utils/image-convert.ts";
import { getMarkdownTheme, theme } from "../theme/theme.ts";
import { createMarkdownTransform } from "./markdown-transform.ts";

const OSC133_ZONE_START = "\x1b]133;A\x07";
const OSC133_ZONE_END = "\x1b]133;B\x07";
const OSC133_ZONE_FINAL = "\x1b]133;C\x07";

export interface UserMessageOptions {
	images?: readonly ImageContent[];
	showImages?: boolean;
	imageWidthCells?: number;
	requestRender?: () => void;
}

/**
 * Component that renders a user message
 */
export class UserMessageComponent extends Container {
	private text: string;
	private markdownTheme: MarkdownTheme;
	private outputPad: number;
	private markdownTransformers: readonly MarkdownTransformer[];
	private messageId?: string;
	private timestamp?: string;
	private images: readonly ImageContent[];
	private showImages: boolean;
	private imageWidthCells: number;
	private requestRender?: () => void;
	private pngTranscoderRequested = false;
	private zoneLines?: { source: readonly string[]; lines: string[] };

	constructor(
		text: string,
		markdownTheme: MarkdownTheme = getMarkdownTheme(),
		outputPad = 1,
		markdownTransformers: readonly MarkdownTransformer[] = [],
		messageId?: string,
		timestamp?: string,
		options: UserMessageOptions = {},
	) {
		super();
		this.text = text;
		this.markdownTheme = markdownTheme;
		this.outputPad = outputPad;
		this.markdownTransformers = markdownTransformers;
		this.messageId = messageId;
		this.timestamp = timestamp;
		this.images = options.images ?? [];
		this.showImages = options.showImages ?? true;
		this.imageWidthCells = options.imageWidthCells ?? 60;
		this.requestRender = options.requestRender;
		this.rebuild();
	}

	setOutputPad(padding: number): void {
		this.outputPad = padding;
		this.rebuild();
	}

	private rebuild(): void {
		this.clear();
		// The Markdown pads and colors its own background: a Box around it would keep a second full-width copy of every
		// line, with identical output.
		if (this.text.length > 0) {
			this.addChild(
				new Markdown(
					this.text,
					this.outputPad,
					1,
					this.markdownTheme,
					{
						color: (content: string) => theme.fg("userMessageText", content),
						bgColor: (content: string) => theme.bg("userMessageBg", content),
					},
					{
						preserveOrderedListMarkers: true,
						preserveBackslashEscapes: true,
						transform: createMarkdownTransform(
							"user",
							() => false,
							this.markdownTransformers,
							this.messageId,
							this.timestamp,
						),
					},
				),
			);
		}

		if (this.images.length > 0 && this.showImages && getCapabilities().images) {
			if (!this.pngTranscoderRequested && this.images.some((image) => image.mimeType !== "image/png")) {
				this.pngTranscoderRequested = true;
				ensurePngTranscoder(() => {
					this.invalidate();
					this.requestRender?.();
				});
			}
			for (const image of this.images) {
				this.addChild(new Spacer(1));
				this.addChild(
					new Image(
						image.data,
						image.mimeType,
						{ fallbackColor: (text: string) => theme.fg("userMessageText", text) },
						{ maxWidthCells: this.imageWidthCells },
					),
				);
			}
		}
	}

	setShowImages(show: boolean): void {
		this.showImages = show;
		this.rebuild();
	}

	setImageWidthCells(width: number): void {
		this.imageWidthCells = width;
		this.rebuild();
	}

	override render(width: number): readonly string[] {
		const lines = super.render(width);
		if (lines.length === 0) {
			return lines;
		}

		// Container output is shared across frames; copy it once per change instead of mutating it.
		if (this.zoneLines?.source !== lines) {
			const zoned = [...lines];
			zoned[0] = OSC133_ZONE_START + zoned[0];
			zoned[zoned.length - 1] = OSC133_ZONE_END + OSC133_ZONE_FINAL + zoned[zoned.length - 1];
			this.zoneLines = { source: lines, lines: zoned };
		}
		return this.zoneLines.lines;
	}
}
