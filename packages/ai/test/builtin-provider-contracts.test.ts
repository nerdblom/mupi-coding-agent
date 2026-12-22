import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AuthContext } from "../src/auth/types.ts";
import { findEnvKeys, getEnvApiKey } from "../src/env-api-keys.ts";
import { builtinProviders, getBuiltinProviders } from "../src/providers/all.ts";
import type { Api } from "../src/types.ts";

type ProviderContract = {
	id: string;
	name: string;
	baseUrl: string;
	api: Api;
	env: readonly string[];
	oauth: boolean;
};

const PROVIDER_CONTRACTS: readonly ProviderContract[] = [
	{
		id: "deepseek",
		name: "DeepSeek",
		baseUrl: "https://api.deepseek.com",
		api: "openai-completions",
		env: ["DEEPSEEK_API_KEY"],
		oauth: false,
	},
	{
		id: "kimi-coding",
		name: "Kimi For Coding",
		baseUrl: "https://api.kimi.com/coding/v1",
		api: "openai-completions",
		env: ["KIMI_API_KEY"],
		oauth: true,
	},
	{
		id: "meta",
		name: "Meta",
		baseUrl: "https://api.meta.ai/v1",
		api: "openai-responses",
		env: ["META_API_KEY"],
		oauth: true,
	},
	{
		id: "minimax",
		name: "MiniMax",
		baseUrl: "https://api.minimax.io/anthropic",
		api: "anthropic-messages",
		env: ["MINIMAX_API_KEY"],
		oauth: false,
	},
	{
		id: "minimax-cn",
		name: "MiniMax CN",
		baseUrl: "https://api.minimaxi.com/anthropic",
		api: "anthropic-messages",
		env: ["MINIMAX_CN_API_KEY"],
		oauth: false,
	},
	{
		id: "mistral",
		name: "Mistral",
		baseUrl: "https://api.mistral.ai",
		api: "mistral-conversations",
		env: ["MISTRAL_API_KEY"],
		oauth: false,
	},
	{
		id: "moonshotai",
		name: "Moonshot AI",
		baseUrl: "https://api.moonshot.ai/v1",
		api: "openai-completions",
		env: ["MOONSHOT_API_KEY"],
		oauth: false,
	},
	{
		id: "moonshotai-cn",
		name: "Moonshot AI CN",
		baseUrl: "https://api.moonshot.cn/v1",
		api: "openai-completions",
		env: ["MOONSHOT_API_KEY"],
		oauth: false,
	},
	{
		id: "openrouter",
		name: "OpenRouter",
		baseUrl: "https://openrouter.ai/api/v1",
		api: "openai-completions",
		env: ["OPENROUTER_API_KEY"],
		oauth: true,
	},
	{
		id: "qwen-token-plan",
		name: "Qwen Token Plan Team",
		baseUrl: "https://token-plan.maas.qwencloudapi.com/compatible-mode/v1",
		api: "openai-completions",
		env: ["QWEN_TOKEN_PLAN_TEAM_API_KEY", "QWEN_TOKEN_PLAN_API_KEY"],
		oauth: false,
	},
	{
		id: "qwen-token-plan-cn",
		name: "Qwen Token Plan Team CN",
		baseUrl: "https://token-plan.maas.qianwenaiapi.com/compatible-mode/v1",
		api: "openai-completions",
		env: ["QWEN_TOKEN_PLAN_TEAM_CN_API_KEY", "QWEN_TOKEN_PLAN_CN_API_KEY"],
		oauth: false,
	},
	{
		id: "qwen-token-plan-individual",
		name: "Qwen Token Plan Individual",
		baseUrl: "https://token-plan.maas.qwencloudapi.com/compatible-mode/v1",
		api: "openai-completions",
		env: ["QWEN_TOKEN_PLAN_INDIVIDUAL_API_KEY", "QWEN_TOKEN_PLAN_API_KEY"],
		oauth: false,
	},
	{
		id: "qwen-token-plan-individual-cn",
		name: "Qwen Token Plan Individual CN",
		baseUrl: "https://token-plan.maas.qianwenaiapi.com/compatible-mode/v1",
		api: "openai-completions",
		env: ["QWEN_TOKEN_PLAN_INDIVIDUAL_CN_API_KEY", "QWEN_TOKEN_PLAN_CN_API_KEY"],
		oauth: false,
	},
	{
		id: "xai",
		name: "xAI",
		baseUrl: "https://api.x.ai/v1",
		api: "openai-responses",
		env: ["XAI_API_KEY"],
		oauth: true,
	},
	{
		id: "xiaomi",
		name: "Xiaomi",
		baseUrl: "https://api.xiaomimimo.com/v1",
		api: "openai-completions",
		env: ["XIAOMI_API_KEY"],
		oauth: false,
	},
	{
		id: "xiaomi-token-plan-ams",
		name: "Xiaomi Token Plan AMS",
		baseUrl: "https://token-plan-ams.xiaomimimo.com/v1",
		api: "openai-completions",
		env: ["XIAOMI_TOKEN_PLAN_AMS_API_KEY"],
		oauth: false,
	},
	{
		id: "xiaomi-token-plan-cn",
		name: "Xiaomi Token Plan CN",
		baseUrl: "https://token-plan-cn.xiaomimimo.com/v1",
		api: "openai-completions",
		env: ["XIAOMI_TOKEN_PLAN_CN_API_KEY"],
		oauth: false,
	},
	{
		id: "xiaomi-token-plan-sgp",
		name: "Xiaomi Token Plan SGP",
		baseUrl: "https://token-plan-sgp.xiaomimimo.com/v1",
		api: "openai-completions",
		env: ["XIAOMI_TOKEN_PLAN_SGP_API_KEY"],
		oauth: false,
	},
	{
		id: "zai",
		name: "Z.AI",
		baseUrl: "https://api.z.ai/api/coding/paas/v4",
		api: "openai-completions",
		env: ["ZAI_API_KEY"],
		oauth: false,
	},
	{
		id: "zai-coding-cn",
		name: "Z.AI Coding CN",
		baseUrl: "https://open.bigmodel.cn/api/coding/paas/v4",
		api: "openai-completions",
		env: ["ZAI_CODING_CN_API_KEY"],
		oauth: false,
	},
];

const REMOVED_PROVIDERS = [
	"amazon-bedrock",
	"anthropic",
	"ant-ling",
	"azure",
	"baseten",
	"cerebras",
	"cloudflare-ai-gateway",
	"cloudflare-workers-ai",
	"fireworks",
	"github-copilot",
	"google",
	"google-ai-ultra",
	"google-vertex",
	"groq",
	"huggingface",
	"nvidia",
	"openai",
	"openai-codex",
	"opencode",
	"opencode-go",
	"together",
	"vercel-ai-gateway",
] as const;

const ALL_ENV_NAMES = [...new Set(PROVIDER_CONTRACTS.flatMap((contract) => contract.env))];
const signal = new AbortController().signal;

function fakeAuthContext(env: Record<string, string>): AuthContext {
	return {
		env: async (name) => env[name],
		fileExists: async () => false,
	};
}

beforeEach(() => {
	for (const name of ALL_ENV_NAMES) vi.stubEnv(name, "");
});

afterEach(() => {
	vi.unstubAllEnvs();
});

describe("built-in provider contracts", () => {
	it("registers exactly the providers in the model catalog", () => {
		const providerIds = builtinProviders().map((provider) => provider.id);
		const catalogIds = [...getBuiltinProviders()];

		expect(new Set(providerIds).size).toBe(providerIds.length);
		expect(providerIds.sort()).toEqual(catalogIds.sort());
		expect(providerIds).toEqual(PROVIDER_CONTRACTS.map((contract) => contract.id).sort());
	});

	for (const contract of PROVIDER_CONTRACTS) {
		it(`${contract.id} exposes its catalog, metadata, auth and environment keys`, async () => {
			const provider = builtinProviders().find((candidate) => candidate.id === contract.id);
			expect(provider, contract.id).toBeDefined();
			if (!provider) return;

			expect(provider.name).toBe(contract.name);
			expect(provider.baseUrl).toBe(contract.baseUrl);
			expect(Boolean(provider.auth.oauth)).toBe(contract.oauth);
			const apiKeyAuth = provider.auth.apiKey;
			expect(apiKeyAuth, `${contract.id} apiKey auth`).toBeDefined();
			if (!apiKeyAuth) return;

			const models = provider.getModels();
			expect(models.length, `${contract.id} models`).toBeGreaterThan(0);
			const modelIds = new Set<string>();
			for (const model of models) {
				expect(model.provider, model.id).toBe(contract.id);
				expect(model.api, model.id).toBe(contract.api);
				expect(model.baseUrl, model.id).toBe(contract.baseUrl);
				expect(modelIds.has(model.id), `${contract.id}/${model.id} duplicate`).toBe(false);
				modelIds.add(model.id);
				expect(model.contextWindow, `${contract.id}/${model.id} contextWindow`).toBeGreaterThan(0);
				expect(model.maxTokens, `${contract.id}/${model.id} maxTokens`).toBeGreaterThan(0);
				expect(model.maxTokens, `${contract.id}/${model.id} maxTokens > contextWindow`).toBeLessThanOrEqual(
					model.contextWindow,
				);
				expect(model.input.length, `${contract.id}/${model.id} input`).toBeGreaterThan(0);
				expect(model.cost.input, `${contract.id}/${model.id} input cost`).toBeGreaterThanOrEqual(0);
				expect(model.cost.output, `${contract.id}/${model.id} output cost`).toBeGreaterThanOrEqual(0);
				expect(model.cost.cacheRead, `${contract.id}/${model.id} cacheRead cost`).toBeGreaterThanOrEqual(0);
				expect(model.cost.cacheWrite, `${contract.id}/${model.id} cacheWrite cost`).toBeGreaterThanOrEqual(0);
			}

			expect(await apiKeyAuth.resolve({ ctx: fakeAuthContext({}), signal })).toBeUndefined();
			for (const envVar of contract.env) {
				const resolved = await apiKeyAuth.resolve({ ctx: fakeAuthContext({ [envVar]: "key-value" }), signal });
				expect(resolved, `${contract.id} resolves ${envVar}`).toMatchObject({
					auth: { apiKey: "key-value" },
					source: envVar,
				});
			}
			const wrapped = await apiKeyAuth.resolve({
				ctx: fakeAuthContext({}),
				credential: { type: "api_key", key: "stored-key" },
				signal,
			});
			expect(wrapped).toMatchObject({
				auth: { apiKey: "stored-key" },
				source: "stored credential",
			});

			expect(findEnvKeys(contract.id)).toBeUndefined();
			expect(getEnvApiKey(contract.id)).toBeUndefined();
			for (const envVar of contract.env) {
				const env = { [envVar]: "env-value" };
				expect(findEnvKeys(contract.id, env), `${contract.id} ${envVar}`).toEqual([envVar]);
				expect(getEnvApiKey(contract.id, env), `${contract.id} ${envVar}`).toBe("env-value");
			}
		});
	}

	for (const providerId of REMOVED_PROVIDERS) {
		it(`does not expose credentials for removed provider ${providerId}`, () => {
			const env = { OPENAI_API_KEY: "openai-key", ANTHROPIC_API_KEY: "anthropic-key" };
			expect(findEnvKeys(providerId, env)).toBeUndefined();
			expect(getEnvApiKey(providerId, env)).toBeUndefined();
		});
	}
});
