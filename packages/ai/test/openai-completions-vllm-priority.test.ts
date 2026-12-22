import { beforeEach, describe, expect, it } from "vitest";
import { stream as streamOpenAICompletions } from "../src/api/openai-completions.ts";
import { normalizeContext } from "../src/compat.ts";
import type { Model } from "../src/types.ts";
import { installChatCompletionsFetchMock } from "./chat-completions-fetch.ts";
import { openAICompletionsModel } from "./model-fixtures.ts";

interface CapturedCompletionsPayload {
	priority?: number;
	[key: string]: unknown;
}

const mockState = {
	lastParams: undefined as CapturedCompletionsPayload | undefined,
};
installChatCompletionsFetchMock(mockState);

function createModel(overrides: Partial<Model<"openai-completions">> = {}): Model<"openai-completions"> {
	return openAICompletionsModel(overrides);
}

async function captureRequest(model: Model<"openai-completions">) {
	await streamOpenAICompletions(
		model,
		normalizeContext({
			systemPrompt: "sys",
			messages: [{ role: "user", content: "hi", timestamp: Date.now() }],
		}),
		{ apiKey: "test-key" },
	).result();

	return mockState.lastParams;
}

describe("openai-completions vllm priority", () => {
	beforeEach(() => {
		mockState.lastParams = undefined;
	});

	it("sends compat.vllmPriority as the top-level priority request field", async () => {
		const payload = await captureRequest(
			createModel({ compat: { vllmPriority: 10 } as Model<"openai-completions">["compat"] }),
		);

		expect(payload?.priority).toBe(10);
	});

	it("omits priority when vllmPriority is not set", async () => {
		const payload = await captureRequest(createModel());

		expect(payload?.priority).toBeUndefined();
	});
});
