import { beforeEach, describe, expect, it } from "vitest";
import { streamSimple } from "../src/compat.ts";
import type { Context, Model } from "../src/types.ts";
import { installChatCompletionsFetchMock } from "./chat-completions-fetch.ts";
import { openAICompletionsModel } from "./model-fixtures.ts";

// Empty tools arrays must NOT be serialized as `tools: []` — some OpenAI-compatible
// backends (e.g. DashScope / Aliyun Qwen via compatible-mode) reject the request with
// `"[] is too short - 'tools'"` (HTTP 400) when `--no-tools` produces an empty array.
// Regression for https://github.com/earendil-works/pi/issues/3649

const mockState = {
	lastParams: undefined as unknown,
	lastClientOptions: undefined as unknown,
};
installChatCompletionsFetchMock(mockState);

describe("openai-completions empty tools handling", () => {
	beforeEach(() => {
		mockState.lastParams = undefined;
		mockState.lastClientOptions = undefined;
	});

	it("omits tools field when context.tools is an empty array", async () => {
		const model = openAICompletionsModel();

		await streamSimple(
			model,
			{
				messages: [{ role: "user", content: "hi", timestamp: Date.now() }],
				tools: [],
			},
			{ apiKey: "test" },
		).result();

		const params = mockState.lastParams as { tools?: unknown };
		expect("tools" in (params as object)).toBe(false);
	});

	it("omits tools field when context.tools is undefined", async () => {
		const model = openAICompletionsModel();

		await streamSimple(
			model,
			{
				messages: [{ role: "user", content: "hi", timestamp: Date.now() }],
			},
			{ apiKey: "test" },
		).result();

		const params = mockState.lastParams as { tools?: unknown };
		expect("tools" in (params as object)).toBe(false);
	});

	it("sends default maxTokens", async () => {
		const model = openAICompletionsModel();

		await streamSimple(
			model,
			{
				messages: [{ role: "user", content: "hi", timestamp: Date.now() }],
			},
			{ apiKey: "test" },
		).result();

		const params = mockState.lastParams as { max_tokens?: number; max_completion_tokens?: number };
		expect(params.max_tokens).toBeUndefined();
		expect(params.max_completion_tokens).toBe(model.maxTokens);
	});

	it("sends explicit maxTokens", async () => {
		const model = openAICompletionsModel();

		await streamSimple(
			model,
			{
				messages: [{ role: "user", content: "hi", timestamp: Date.now() }],
			},
			{ apiKey: "test", maxTokens: 1234 },
		).result();

		const params = mockState.lastParams as { max_tokens?: number; max_completion_tokens?: number };
		expect(params.max_tokens).toBeUndefined();
		expect(params.max_completion_tokens).toBe(1234);
	});

	it("clamps default maxTokens to remaining context", async () => {
		const model = openAICompletionsModel({ contextWindow: 10000, maxTokens: 8000 });

		await streamSimple(
			model,
			{
				messages: [{ role: "user", content: "x".repeat(8000), timestamp: Date.now() }],
			},
			{ apiKey: "test" },
		).result();

		const params = mockState.lastParams as { max_tokens?: number; max_completion_tokens?: number };
		expect(params.max_tokens).toBeUndefined();
		expect(params.max_completion_tokens).toBe(3618);
	});

	it("clamps explicit maxTokens to remaining context", async () => {
		const model = openAICompletionsModel({ contextWindow: 10000, maxTokens: 8000 });

		await streamSimple(
			model,
			{
				messages: [{ role: "user", content: "x".repeat(8000), timestamp: Date.now() }],
			},
			{ apiKey: "test", maxTokens: 7000 },
		).result();

		const params = mockState.lastParams as { max_tokens?: number; max_completion_tokens?: number };
		expect(params.max_tokens).toBeUndefined();
		expect(params.max_completion_tokens).toBe(3618);
	});

	describe("tool history without tools", () => {
		const toolHistoryContext: Context = {
			messages: [
				{ role: "user", content: "use the tool", timestamp: Date.now() },
				{
					role: "assistant",
					content: [{ type: "toolCall", id: "t1", name: "noop", arguments: {} }],
					stopReason: "toolUse",
					usage: {
						input: 0,
						output: 0,
						cacheRead: 0,
						cacheWrite: 0,
						totalTokens: 0,
						cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 },
					},
					api: "openai-completions",
					provider: "openai",
					model: "gpt-4o-mini",
					timestamp: Date.now(),
				},
				{
					role: "toolResult",
					toolCallId: "t1",
					toolName: "noop",
					content: [{ type: "text", text: "done" }],
					isError: false,
					timestamp: Date.now(),
				},
			],
			tools: [],
		};

		// Regression for https://github.com/earendil-works/pi/issues/11843
		it("omits tools by default", async () => {
			const model = openAICompletionsModel();

			await streamSimple(model, toolHistoryContext, { apiKey: "test" }).result();

			const params = mockState.lastParams as { tools?: unknown[] };
			expect(params.tools).toBeUndefined();
		});

		it("sends tools: [] when compat.requiresToolsWithToolHistory is set", async () => {
			const model: Model<"openai-completions"> = openAICompletionsModel({
				compat: { requiresToolsWithToolHistory: true },
			});

			await streamSimple(model, toolHistoryContext, { apiKey: "test" }).result();

			const params = mockState.lastParams as { tools?: unknown[] };
			expect(params.tools).toEqual([]);
		});
	});
});
