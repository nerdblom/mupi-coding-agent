import { afterEach, describe, expect, it } from "vitest";
import { findEnvKeys, getEnvApiKey } from "../src/env-api-keys.ts";

const originalZaiCodingCnApiKey = process.env.ZAI_CODING_CN_API_KEY;
const originalDeepSeekApiKey = process.env.DEEPSEEK_API_KEY;

afterEach(() => {
	if (originalZaiCodingCnApiKey === undefined) delete process.env.ZAI_CODING_CN_API_KEY;
	else process.env.ZAI_CODING_CN_API_KEY = originalZaiCodingCnApiKey;
	if (originalDeepSeekApiKey === undefined) delete process.env.DEEPSEEK_API_KEY;
	else process.env.DEEPSEEK_API_KEY = originalDeepSeekApiKey;
});

describe("environment API keys", () => {
	it("resolves ZAI China Coding Plan credentials from ZAI_CODING_CN_API_KEY", () => {
		process.env.ZAI_CODING_CN_API_KEY = "zai-coding-cn-token";

		expect(findEnvKeys("zai-coding-cn")).toEqual(["ZAI_CODING_CN_API_KEY"]);
		expect(getEnvApiKey("zai-coding-cn")).toBe("zai-coding-cn-token");
	});

	it("resolves DeepSeek credentials from DEEPSEEK_API_KEY", () => {
		process.env.DEEPSEEK_API_KEY = "deepseek-token";

		expect(findEnvKeys("deepseek")).toEqual(["DEEPSEEK_API_KEY"]);
		expect(getEnvApiKey("deepseek")).toBe("deepseek-token");
	});

	it("returns no keys for unknown or removed providers", () => {
		process.env.DEEPSEEK_API_KEY = "deepseek-token";
		expect(findEnvKeys("github-copilot")).toBeUndefined();
		expect(getEnvApiKey("anthropic")).toBeUndefined();
	});
});
