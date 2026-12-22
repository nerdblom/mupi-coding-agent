import type { AnyModel, Provider, RefreshModelsContext } from "@nerdblom/mupi-ai";

/** Replaces the catalog with a credential-specific model list. */
export type PersonalizeCatalog = (
	catalog: readonly AnyModel[],
	context: RefreshModelsContext,
) => Promise<readonly AnyModel[]>;

/**
 * Wrap a static built-in provider so that each network refresh passes its built-in models through
 * `personalize` and saves the result. The saved list replaces the built-in models, including offline.
 * An empty saved list falls back to the built-in models.
 */
export function withPersonalizedCatalog(provider: Provider, personalize: PersonalizeCatalog): Provider {
	let personalModels: readonly AnyModel[] = [];

	return {
		...provider,
		getModels: () => (personalModels.length ? personalModels : provider.getModels()),
		refreshModels: async (context) => {
			const restored = (context.stored?.models ?? []).filter((model) => model.provider === provider.id);
			if (
				!(await context.publish({
					update: () => {
						personalModels = restored;
					},
				}))
			) {
				return;
			}
			if (!context.allowNetwork || context.signal.aborted) return;

			const personalized = await personalize(provider.getModels(), context);
			if (context.signal.aborted) return;
			await context.publish({
				persist: { models: personalized, checkedAt: Date.now() },
				update: () => {
					personalModels = personalized;
				},
			});
		},
	};
}
