import { describe, expect, it } from "vitest";
import { getModel as getCompatModel } from "../src/compat.ts";
import { createModels, createProvider, hasApi, modelsAreEqual, type Provider } from "../src/models.ts";
import { InMemoryModelsStore, type ModelsStoreEntry } from "../src/models-store.ts";
import { getBuiltinModel } from "../src/providers/all.ts";
import { fauxAssistantMessage, fauxProvider } from "../src/providers/faux.ts";
import type { Api, Model } from "../src/types.ts";
import { AssistantMessageEventStream } from "../src/utils/event-stream.ts";

function chatModel(provider: string, id: string): Model<Api> {
	return {
		id,
		name: id,
		api: "test-chat",
		provider,
		baseUrl: "https://example.test/v1",
		reasoning: false,
		input: ["text"],
		cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
		contextWindow: 1000,
		maxTokens: 100,
	};
}

const noAuth = { apiKey: { name: "Test", resolve: async () => ({ auth: {} }) } };
const chatStreams = {
	stream: () => new AssistantMessageEventStream(),
	streamSimple: () => new AssistantMessageEventStream(),
};

describe("chat models without a type", () => {
	it("work through a handwritten provider", async () => {
		const faux = fauxProvider({ provider: "handwritten" });
		const handwritten: Provider = {
			id: "handwritten",
			name: "Handwritten",
			auth: faux.provider.auth,
			getModels: () => faux.models,
			stream: faux.provider.stream,
			streamSimple: faux.provider.streamSimple,
		};
		const models = createModels();
		models.setProvider(handwritten);

		const model = models.getModel("handwritten", faux.models[0].id);
		expect(model).toBeDefined();
		expect(model?.type).toBeUndefined();
		expect(hasApi(model!, model!.api)).toBe(true);
		expect(modelsAreEqual(model, { ...model!, type: "chat" })).toBe(true);
		expect(models.getModels("handwritten")).toEqual(faux.models);

		faux.setResponses([fauxAssistantMessage("hi")]);
		const result = await models.complete(model!, { messages: [{ role: "user", content: "hi", timestamp: 0 }] });
		expect(result.stopReason).toBe("stop");
	});
});

describe("built-in catalog getters", () => {
	it("return model shapes that can be reassigned within one api", () => {
		// Compile-time regression check: the return type must not carry literal model ids.
		let model = getBuiltinModel("xai", "grok-4.7");
		model = getBuiltinModel("xai", "grok-4.6");
		let compat = getCompatModel("xai", "grok-4.7");
		compat = getCompatModel("xai", "grok-4.6");

		expect(model.id).toBe("grok-4.6");
		expect(compat.id).toBe("grok-4.6");
	});
});

describe("stored and fetched models of unknown types", () => {
	it("are dropped instead of failing the refresh", async () => {
		const modelsStore = new InMemoryModelsStore();
		const stored = {
			models: [
				chatModel("dyn", "stored-chat"),
				{ ...chatModel("dyn", "stored-image"), type: "image" },
				{ ...chatModel("dyn", "stored-classifier"), type: "classifier" },
				{ ...chatModel("dyn", "future-embedding"), type: "embedding" },
				{ ...chatModel("dyn", "future-video"), type: "video" },
			],
		} as unknown as ModelsStoreEntry;
		await modelsStore.write("dyn", stored);

		let fetched: unknown[] = [];
		const models = createModels({ modelsStore });
		models.setProvider(
			createProvider({
				id: "dyn",
				auth: noAuth,
				models: [],
				fetchModels: async () => fetched as Model<Api>[],
				api: chatStreams,
			}),
		);

		const restored = await models.refresh({ providers: ["dyn"], allowNetwork: false });
		expect(restored.errors.size).toBe(0);
		expect(models.getModels("dyn").map((model) => model.id)).toEqual(["stored-chat"]);

		fetched = [chatModel("dyn", "fetched-chat"), { ...chatModel("dyn", "fetched-video"), type: "video" }];
		const refreshed = await models.refresh({ providers: ["dyn"] });
		expect(refreshed.errors.size).toBe(0);
		expect(models.getModels("dyn").map((model) => model.id)).toEqual(["fetched-chat"]);
		expect(await modelsStore.read("dyn")).toMatchObject({ models: [{ id: "fetched-chat" }] });
	});
});
