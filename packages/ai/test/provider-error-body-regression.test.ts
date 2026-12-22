// Per-tier provider regression for issues/provider-error-body-passthrough.
//
// Routes a 403-with-body error through the real provider catch path for one
// representative per tier: openai-completions and openai-responses. Each asserts
// the resulting errorMessage carries both the HTTP status and the body reason.

import { describe, expect, it } from "vitest";
import { stream as streamOpenAICompletions } from "../src/api/openai-completions.ts";
import { stream as streamOpenAIResponses } from "../src/api/openai-responses.ts";
import type { FetchFunction, Model } from "../src/types.ts";
import { normalizeContext } from "../src/utils/transcript.ts";

const context = normalizeContext({
	systemPrompt: "",
	messages: [{ role: "user", content: [{ type: "text", text: "hi" }], timestamp: 0 }],
	tools: [],
});

const completionsModel: Model<"openai-completions"> = {
	id: "test-model",
	name: "Test Model",
	api: "openai-completions",
	provider: "openrouter",
	baseUrl: "https://openrouter.ai/api/v1",
	reasoning: false,
	input: ["text"],
	cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
	contextWindow: 1000,
	maxTokens: 100,
};

const responsesModel: Model<"openai-responses"> = {
	id: "gpt-test",
	name: "GPT Test",
	api: "openai-responses",
	provider: "openai",
	baseUrl: "https://api.openai.com/v1",
	reasoning: false,
	input: ["text"],
	cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
	contextWindow: 1000,
	maxTokens: 100,
};

function forbiddenFetch(body: unknown): FetchFunction {
	return async () =>
		new Response(JSON.stringify(body), {
			status: 403,
			headers: { "content-type": "application/json" },
		});
}

async function drainResult(stream: {
	[Symbol.asyncIterator](): AsyncIterator<unknown>;
	result(): Promise<{ errorMessage?: string; stopReason?: string }>;
}) {
	for await (const _event of stream) {
		void _event;
	}
	return stream.result();
}

describe("provider error body passthrough (per-tier regression)", () => {
	it("openai-completions surfaces status + body", async () => {
		const output = await drainResult(
			streamOpenAICompletions(completionsModel, context, {
				apiKey: "test",
				fetch: forbiddenFetch({ error: { message: "blocked by gateway WAF" } }),
			}),
		);

		expect(output.stopReason).toBe("error");
		expect(output.errorMessage).toContain("403");
		expect(output.errorMessage).toContain("blocked by gateway WAF");
		expect(output.errorMessage).not.toBe("403 status code (no body)");
	});

	it("openai-completions does not double-print the OpenRouter metadata.raw extra", async () => {
		const output = await drainResult(
			streamOpenAICompletions(completionsModel, context, {
				apiKey: "test",
				fetch: forbiddenFetch({
					message: "Provider returned error",
					code: 403,
					metadata: { raw: "upstream WAF blocked policy XYZ" },
				}),
			}),
		);

		expect(output.errorMessage).toContain("upstream WAF blocked policy XYZ");
		const occurrences = output.errorMessage?.match(/upstream WAF blocked policy XYZ/g) ?? [];
		expect(occurrences).toHaveLength(1);
	});

	it("openai-responses keeps the prefix and surfaces the body", async () => {
		const output = await drainResult(
			streamOpenAIResponses(responsesModel, context, {
				apiKey: "test",
				fetch: forbiddenFetch({ error: { message: "blocked by gateway WAF" } }),
			}),
		);

		expect(output.stopReason).toBe("error");
		expect(output.errorMessage).toContain("OpenAI API error (403)");
		expect(output.errorMessage).toContain("blocked by gateway WAF");
	});
});
