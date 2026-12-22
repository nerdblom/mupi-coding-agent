import { MODELS_DEV_URL, type ModelsDevV2Catalog } from "./models-dev.ts";
import { fetchOpenRouterCatalog, type OpenRouterCatalog } from "./openrouter.ts";

/** Everything fetched from upstream before the catalog is built. */
export interface CatalogSources {
	modelsDev: ModelsDevV2Catalog;
	openRouter: OpenRouterCatalog;
}

async function fetchJson<T>(url: string, label: string): Promise<T> {
	const response = await fetch(url);
	if (!response.ok) throw new Error(`${label} returned ${response.status}`);
	return (await response.json()) as T;
}

/**
 * Fetch every upstream source. In strict mode any failure aborts generation;
 * otherwise a failed source contributes nothing.
 */
export async function loadCatalogSources(strict: boolean): Promise<CatalogSources> {
	async function load<T>(label: string, fetcher: () => Promise<T>, fallback: T): Promise<T> {
		try {
			console.log(`Fetching ${label}...`);
			return await fetcher();
		} catch (error) {
			console.error(`Failed to fetch ${label}:`, error);
			if (strict) throw error;
			return fallback;
		}
	}

	const modelsDev = await load(
		"models.dev catalog",
		() => fetchJson<ModelsDevV2Catalog>(MODELS_DEV_URL, "models.dev API"),
		{},
	);
	const openRouter = await load("OpenRouter models", fetchOpenRouterCatalog, {
		chat: [],
	});

	return { modelsDev, openRouter };
}
