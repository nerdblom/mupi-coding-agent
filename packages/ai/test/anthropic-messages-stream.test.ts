import { describe, expect, it } from "vitest";
import { stream, streamSimple } from "../src/api/anthropic-messages.ts";
import { getBuiltinModel } from "../src/providers/all.ts";
import type { FetchFunction, Model } from "../src/types.ts";
import { normalizeContext } from "../src/utils/transcript.ts";

function sse(events: Array<{ event: string; data: unknown }>): string {
	return `${events.map(({ event, data }) => `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`).join("")}`;
}

function responseFrom(events: Array<{ event: string; data: unknown }>): Response {
	return new Response(sse(events), { status: 200, headers: { "content-type": "text/event-stream" } });
}

const minimaxModel = getBuiltinModel("minimax", "MiniMax-M4");
const context = normalizeContext({
	systemPrompt: "Be terse.",
	messages: [{ role: "user", content: "Hello", timestamp: 1 }],
	tools: [{ name: "echo", description: "Echo", parameters: { type: "object", properties: {} } }],
});

describe("anthropic-messages fetch transport", () => {
	it("streams text, tool calls and usage through MiniMax's Anthropic endpoint", async () => {
		const calls: Array<{ url: string; headers: Headers; body: Record<string, unknown> }> = [];
		const fetch: FetchFunction = async (input, init) => {
			const headers = new Headers(init?.headers);
			calls.push({
				url: String(input),
				headers,
				body: JSON.parse(String(init?.body)) as Record<string, unknown>,
			});
			return responseFrom([
				{
					event: "message_start",
					data: {
						type: "message_start",
						message: {
							id: "msg_1",
							model: "MiniMax-M4",
							usage: { input_tokens: 10, output_tokens: 0 },
						},
					},
				},
				{
					event: "content_block_start",
					data: { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } },
				},
				{
					event: "content_block_delta",
					data: { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: "Hello" } },
				},
				{ event: "content_block_stop", data: { type: "content_block_stop", index: 0 } },
				{
					event: "content_block_start",
					data: {
						type: "content_block_start",
						index: 1,
						content_block: { type: "tool_use", id: "tool_1", name: "echo", input: {} },
					},
				},
				{
					event: "content_block_delta",
					data: {
						type: "content_block_delta",
						index: 1,
						delta: { type: "input_json_delta", partial_json: '{"value":' },
					},
				},
				{
					event: "content_block_delta",
					data: {
						type: "content_block_delta",
						index: 1,
						delta: { type: "input_json_delta", partial_json: '"hi"}' },
					},
				},
				{ event: "content_block_stop", data: { type: "content_block_stop", index: 1 } },
				{
					event: "message_delta",
					data: {
						type: "message_delta",
						delta: { stop_reason: "tool_use" },
						usage: { input_tokens: 10, output_tokens: 5 },
					},
				},
				{ event: "message_stop", data: { type: "message_stop" } },
			]);
		};

		const events = [];
		const streamResult = stream(minimaxModel, context, {
			apiKey: "minimax-key",
			fetch,
			headers: { "anthropic-beta": "custom-beta-a,custom-beta-b" },
		});
		for await (const event of streamResult) events.push(event);
		const message = await streamResult.result();

		expect(message.stopReason).toBe("toolUse");
		expect(message.responseId).toBe("msg_1");
		expect(message.usage).toMatchObject({ input: 10, output: 5 });
		expect(message.content).toEqual([
			{ type: "text", text: "Hello" },
			{ type: "toolCall", id: "tool_1", name: "echo", arguments: { value: "hi" } },
		]);
		expect(events.some((event) => event.type === "toolcall_end")).toBe(true);

		expect(calls).toHaveLength(1);
		expect(calls[0].url).toBe("https://api.minimax.io/anthropic/v1/messages?beta=true");
		expect(calls[0].headers.get("x-api-key")).toBe("minimax-key");
		expect(calls[0].headers.get("anthropic-version")).toBe("2023-06-01");
		expect(calls[0].headers.get("anthropic-beta")).toBe("custom-beta-a,custom-beta-b");
		expect(calls[0].body).toMatchObject({ model: "MiniMax-M4", stream: true });
		expect(calls[0].body).not.toHaveProperty("betas");
	});

	it("requests adaptive thinking for models with forceAdaptiveThinking", async () => {
		let body: Record<string, unknown> | undefined;
		const fetch: FetchFunction = async (_input, init) => {
			body = JSON.parse(String(init?.body)) as Record<string, unknown>;
			return responseFrom([
				{
					event: "message_start",
					data: {
						type: "message_start",
						message: { id: "msg_2", model: "MiniMax-M4", usage: { input_tokens: 1, output_tokens: 0 } },
					},
				},
				{
					event: "content_block_start",
					data: { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } },
				},
				{ event: "content_block_stop", data: { type: "content_block_stop", index: 0 } },
				{
					event: "message_delta",
					data: {
						type: "message_delta",
						delta: { stop_reason: "end_turn" },
						usage: { input_tokens: 1, output_tokens: 0 },
					},
				},
				{ event: "message_stop", data: { type: "message_stop" } },
			]);
		};

		const message = await streamSimple(minimaxModel, context, {
			apiKey: "minimax-key",
			fetch,
			reasoning: "high",
		}).result();

		expect(message.stopReason).toBe("stop");
		expect(body?.thinking).toEqual({ type: "adaptive", display: "summarized" });
		expect(body?.output_config).toEqual({ effort: "high" });
	});

	it("surfaces Anthropic-style HTTP errors", async () => {
		const model: Model<"anthropic-messages"> = { ...minimaxModel, id: "MiniMax-M4" };
		const fetch: FetchFunction = async () =>
			new Response(
				JSON.stringify({
					type: "error",
					error: { type: "invalid_request_error", message: "invalid model" },
				}),
				{ status: 400, headers: { "content-type": "application/json" } },
			);

		const message = await stream(model, context, { apiKey: "minimax-key", fetch, maxRetries: 0 }).result();

		expect(message.stopReason).toBe("error");
		expect(message.errorMessage).toContain("400");
		expect(message.errorMessage).toContain("invalid model");
	});
});
