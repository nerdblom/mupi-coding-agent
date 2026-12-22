// Every built-in provider catalog. Add new providers here.

import type { ProviderDefinition } from "../define.ts";
import deepseek from "./deepseek.ts";
import kimiCoding from "./kimi-coding.ts";
import meta from "./meta.ts";
import minimax from "./minimax.ts";
import minimaxCn from "./minimax-cn.ts";
import mistral from "./mistral.ts";
import moonshotai from "./moonshotai.ts";
import moonshotaiCn from "./moonshotai-cn.ts";
import openrouter from "./openrouter.ts";
import qwenTokenPlan from "./qwen-token-plan.ts";
import qwenTokenPlanCn from "./qwen-token-plan-cn.ts";
import qwenTokenPlanIndividual from "./qwen-token-plan-individual.ts";
import qwenTokenPlanIndividualCn from "./qwen-token-plan-individual-cn.ts";
import xai from "./xai.ts";
import xiaomi from "./xiaomi.ts";
import xiaomiTokenPlanAms from "./xiaomi-token-plan-ams.ts";
import xiaomiTokenPlanCn from "./xiaomi-token-plan-cn.ts";
import xiaomiTokenPlanSgp from "./xiaomi-token-plan-sgp.ts";
import zai from "./zai.ts";
import zaiCodingCn from "./zai-coding-cn.ts";

export const PROVIDERS: readonly ProviderDefinition[] = [
	deepseek,
	kimiCoding,
	meta,
	minimax,
	minimaxCn,
	mistral,
	moonshotai,
	moonshotaiCn,
	openrouter,
	qwenTokenPlan,
	qwenTokenPlanCn,
	qwenTokenPlanIndividual,
	qwenTokenPlanIndividualCn,
	xai,
	xiaomi,
	xiaomiTokenPlanAms,
	xiaomiTokenPlanCn,
	xiaomiTokenPlanSgp,
	zai,
	zaiCodingCn,
];
