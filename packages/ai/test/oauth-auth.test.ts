import { afterEach, describe, expect, it, vi } from "vitest";
import { InMemoryCredentialStore } from "../src/auth/credential-store.ts";
import { kimiCodingOAuth } from "../src/auth/oauth/kimi-coding.ts";
import { metaOAuth } from "../src/auth/oauth/meta.ts";
import { openRouterOAuth } from "../src/auth/oauth/openrouter.ts";
import { xaiOAuth } from "../src/auth/oauth/xai.ts";
import { createModels } from "../src/models.ts";
import * as extensionOAuthCompatibility from "../src/oauth.ts";
import { openrouterProvider } from "../src/providers/openrouter.ts";

const neverAbortedSignal = new AbortController().signal;

describe.sequential("OAuthAuth adapters", () => {
	it("keeps the extension OAuth barrel free of built-in flow implementations", () => {
		expect(extensionOAuthCompatibility).not.toHaveProperty("openRouterOAuth");
		expect(extensionOAuthCompatibility).not.toHaveProperty("loginOpenRouter");
	});

	afterEach(() => {
		vi.unstubAllGlobals();
	});

	it("identifies only subscription-backed OAuth flows as subscriptions", () => {
		for (const oauth of [kimiCodingOAuth, metaOAuth, xaiOAuth]) {
			expect(oauth.isSubscription).toBe(true);
		}
		expect(openRouterOAuth.isSubscription).not.toBe(true);
	});

	it("openrouter derives the api key and keeps the permanent credential on refresh", async () => {
		const credential = { type: "oauth" as const, access: "token", refresh: "", expires: Number.MAX_SAFE_INTEGER };
		expect(await openRouterOAuth.toAuth(credential)).toEqual({ apiKey: "token" });
		expect(await openRouterOAuth.refresh(credential, neverAbortedSignal)).toBe(credential);
	});

	it("xAI toAuth derives the api key from the access token", async () => {
		const auth = await xaiOAuth.toAuth({ type: "oauth", access: "token", refresh: "r", expires: 0 });
		expect(auth).toEqual({ apiKey: "token" });
	});
});

describe("OAuth through Models.getAuth (lazy load chain)", () => {
	it("resolves stored openrouter oauth credentials via the lazy flow import", async () => {
		const credentials = new InMemoryCredentialStore();
		await credentials.modify("openrouter", async () => ({
			type: "oauth",
			access: "oauth-access-token",
			refresh: "r",
			// Keep this beyond getAuth()'s refresh window.
			expires: Date.now() + 10 * 60_000,
		}));
		const models = createModels({ credentials });
		models.setProvider(openrouterProvider());

		const model = models.getModels("openrouter")[0];
		const result = await models.getAuth(model.provider);
		expect(result?.auth.apiKey).toBe("oauth-access-token");
		expect(result?.source).toBe("OAuth");
	});
});
