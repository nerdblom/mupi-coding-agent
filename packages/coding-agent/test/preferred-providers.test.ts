import { describe, expect, it } from "vitest";
import { compareProviders, isPreferredProvider, PREFERRED_PROVIDER_IDS } from "../src/core/preferred-providers.ts";

describe("compareProviders", () => {
	it("orders the preferred partner first, then the rest by name", () => {
		const providers = [
			{ id: "zai", name: "Z.AI" },
			{ id: "openrouter", name: "OpenRouter" },
			{ id: "anthropic", name: "Anthropic" },
			{ id: "google", name: "Google" },
		];

		expect(PREFERRED_PROVIDER_IDS).toEqual(["openrouter"]);
		expect(providers.sort(compareProviders).map((provider) => provider.id)).toEqual([
			"openrouter",
			"anthropic",
			"google",
			"zai",
		]);
	});
});

describe("isPreferredProvider", () => {
	it("recognizes only the preferred partner", () => {
		expect(isPreferredProvider("openrouter")).toBe(true);
		expect(isPreferredProvider("anthropic")).toBe(false);
	});
});
