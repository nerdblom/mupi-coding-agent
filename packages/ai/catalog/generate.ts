#!/usr/bin/env node

import {
	existsSync,
	mkdirSync,
	mkdtempSync,
	readdirSync,
	readFileSync,
	renameSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
	createModelDataManifest,
	groupProviderModelData,
	MODEL_DATA_MANIFEST_FILE,
	type ModelDataStructure,
	validateGeneratedModelData,
	validateModelDataDirectory,
} from "../scripts/model-data.ts";
import type { AnyModel, ModelType } from "../src/types.ts";
import { buildCatalog, type ProviderCatalog } from "./build.ts";
import { PROVIDERS } from "./providers/index.ts";
import { loadCatalogSources } from "./sources/index.ts";

/** A catalog entry with its model type spelled out. */
type CatalogEntry = AnyModel & { type: ModelType };

const packageRoot = join(dirname(fileURLToPath(import.meta.url)), "..");

interface GeneratorOptions {
	strict: boolean;
	pretty: boolean;
	/** Write a preview of the generated catalog here and leave the checked-in data untouched. */
	previewDir: string | undefined;
}

function readGeneratorOptions(args: string[]): GeneratorOptions {
	let strict = false;
	let pretty = false;
	let previewDir: string | undefined;

	for (let index = 0; index < args.length; index++) {
		const arg = args[index];
		if (arg === "--strict") {
			strict = true;
			continue;
		}
		if (arg === "--pretty") {
			pretty = true;
			continue;
		}
		if (arg === "--json-output") {
			const value = args[++index];
			if (!value) throw new Error("--json-output requires a directory");
			previewDir = resolve(value);
			continue;
		}
		throw new Error(`Unknown argument: ${arg}`);
	}

	return { strict, pretty, previewDir };
}

/** Key models by id, keeping the first entry per id, sorted by id. */
function sortedById<T extends { id: string }>(models: readonly T[]): [string, T][] {
	const byId = new Map<string, T>();
	for (const model of models) if (!byId.has(model.id)) byId.set(model.id, model);
	return [...byId].sort(([left], [right]) => left.localeCompare(right));
}

async function generateModels(generatorOptions: GeneratorOptions): Promise<void> {
	const sources = await loadCatalogSources(generatorOptions.strict);
	const catalogs = buildCatalog(PROVIDERS, sources, generatorOptions.strict);
	// Providers without any models are left out, as if they did not exist.
	const providers: Record<string, ProviderCatalog> = Object.fromEntries(
		Object.entries(catalogs).filter(([, catalog]) => catalog.chat.length > 0),
	);

	const sortedProviderIds = Object.keys(providers).sort();
	const allProviders: Record<string, CatalogEntry[]> = {};
	for (const providerId of sortedProviderIds) {
		allProviders[providerId] = [...sortedById(providers[providerId].chat).map(([, model]) => model)];
	}

	const serializeJson = (value: unknown) =>
		`${JSON.stringify(value, null, generatorOptions.pretty ? 2 : undefined)}\n`;
	const writeJson = (path: string, value: unknown) => writeFileSync(path, serializeJson(value));

	if (generatorOptions.previewDir) {
		// `providers/{id}.json` keys the chat models by id; `providers/{id}.all.json` lists every model type.
		const providerOutputDir = join(generatorOptions.previewDir, "providers");
		rmSync(generatorOptions.previewDir, { recursive: true, force: true });
		mkdirSync(providerOutputDir, { recursive: true });
		for (const providerId of sortedProviderIds) {
			writeJson(
				join(providerOutputDir, `${providerId}.json`),
				Object.fromEntries(sortedById(providers[providerId].chat)),
			);
			writeJson(join(providerOutputDir, `${providerId}.all.json`), allProviders[providerId]);
		}
		console.log(`Generated model catalog preview under ${generatorOptions.previewDir}`);
		return;
	}

	// Provider data is grouped by API for type derivation.
	const generatedDataProviders: Record<string, Record<string, Record<string, CatalogEntry>>> = {};
	const modelDataStructure: ModelDataStructure = {};
	for (const providerId of sortedProviderIds) {
		const { groups, structure } = groupProviderModelData(providerId, allProviders[providerId]);
		generatedDataProviders[providerId] = groups;
		modelDataStructure[providerId] = structure;
	}

	const generatedAt = new Date().toISOString();

	// Stage and validate all provider values before replacing the current generated data.
	const providersDir = join(packageRoot, "src/providers");
	const dataDir = join(providersDir, "data");
	const stagingRoot = mkdtempSync(join(providersDir, ".model-generation-"));
	const stagedDataDir = join(stagingRoot, "data");
	const previousDataDir = join(stagingRoot, "previous-data");
	let restoreGeneratedCatalog: (() => void) | undefined;
	try {
		mkdirSync(stagedDataDir, { recursive: true });
		const fileContents: Record<string, string> = {};
		for (const providerId of sortedProviderIds) {
			const filename = `${providerId}.json`;
			const content = serializeJson(generatedDataProviders[providerId]);
			fileContents[filename] = content;
			writeFileSync(join(stagedDataDir, filename), content);
		}
		writeJson(
			join(stagedDataDir, MODEL_DATA_MANIFEST_FILE),
			createModelDataManifest(modelDataStructure, fileContents, generatedAt),
		);
		validateModelDataDirectory(modelDataStructure, stagedDataDir);

		const previousShardContents = new Map(
			readdirSync(providersDir)
				.filter((entry) => entry.endsWith(".models.ts"))
				.map((entry) => [entry, readFileSync(join(providersDir, entry), "utf8")] as const),
		);
		const aggregatorPath = join(packageRoot, "src/models.generated.ts");
		const previousAggregator = readFileSync(aggregatorPath, "utf8");
		restoreGeneratedCatalog = () => {
			for (const entry of readdirSync(providersDir)) {
				if (entry.endsWith(".models.ts")) rmSync(join(providersDir, entry));
			}
			for (const [entry, content] of previousShardContents) {
				writeFileSync(join(providersDir, entry), content);
			}
			writeFileSync(aggregatorPath, previousAggregator);
		};

		const generatedHeader = `// This file is auto-generated by catalog/generate.ts
// Do not edit manually - run 'npm run generate-models' to update

`;
		const catalogConstName = (providerId: string) => `${providerId.toUpperCase().replace(/[^A-Z0-9]+/g, "_")}_MODELS`;
		const generatedShardFiles = new Set<string>();
		for (const providerId of sortedProviderIds) {
			let output = generatedHeader;
			output += `import values from "./data/${providerId}.json" with { type: "json" };\n`;
			output += `import { flattenChatModelCatalog, type ChatModelCatalog } from "../model-catalog.ts";\n\n`;
			output += `export const ${catalogConstName(providerId)}: ChatModelCatalog<typeof values, ${JSON.stringify(providerId)}> =\n`;
			output += `\tflattenChatModelCatalog(${JSON.stringify(providerId)}, values);\n`;
			const filename = `${providerId}.models.ts`;
			generatedShardFiles.add(filename);
			writeFileSync(join(providersDir, filename), output);
		}
		for (const entry of readdirSync(providersDir)) {
			if (entry.endsWith(".models.ts") && !generatedShardFiles.has(entry)) rmSync(join(providersDir, entry));
		}

		let output = generatedHeader;
		for (const providerId of sortedProviderIds) {
			output += `import { ${catalogConstName(providerId)} } from "./providers/${providerId}.models.ts";\n`;
		}
		output += `\nexport const MODELS: {\n`;
		for (const providerId of sortedProviderIds) {
			output += `\treadonly ${JSON.stringify(providerId)}: typeof ${catalogConstName(providerId)};\n`;
		}
		output += `} = {\n`;
		for (const providerId of sortedProviderIds) {
			output += `\t${JSON.stringify(providerId)}: ${catalogConstName(providerId)},\n`;
		}
		output += `};\n`;
		writeFileSync(aggregatorPath, output);
		console.log("Generated provider catalogs and src/models.generated.ts");

		const hadPreviousData = existsSync(dataDir);
		if (hadPreviousData) renameSync(dataDir, previousDataDir);
		try {
			renameSync(stagedDataDir, dataDir);
			validateGeneratedModelData(packageRoot);
		} catch (error) {
			rmSync(dataDir, { recursive: true, force: true });
			if (hadPreviousData && existsSync(previousDataDir)) renameSync(previousDataDir, dataDir);
			throw error;
		}
		restoreGeneratedCatalog = undefined;
		console.log("Generated JSON model values under src/providers/data/");
	} catch (error) {
		restoreGeneratedCatalog?.();
		throw error;
	} finally {
		rmSync(stagingRoot, { recursive: true, force: true });
	}

	// Print statistics
	const chatModels = Object.values(providers).flatMap((catalog) => catalog.chat);
	const totalModels = chatModels.length;
	const reasoningModels = chatModels.filter((model) => model.reasoning).length;

	console.log(`\nModel Statistics:`);
	console.log(`  Total tool-capable models: ${totalModels}`);
	console.log(`  Reasoning-capable models: ${reasoningModels}`);

	for (const [provider, models] of Object.entries(providers)) {
		console.log(`  ${provider}: ${models.chat.length} chat models`);
	}
}

generateModels(readGeneratorOptions(process.argv.slice(2))).catch((error) => {
	console.error(error);
	process.exitCode = 1;
});
