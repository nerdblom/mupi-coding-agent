# Model catalog

The built-in model catalog is local and checked in. Building never touches the network.

- `src/providers/data/<provider>.json`: model values grouped by API, plus `.manifest.json` (committed)
- `src/providers/<provider>.models.ts` and `src/models.generated.ts`: typed wrappers (committed, generated)

`npm run build` validates the checked-in data (`npm run check:model-data`) and copies it into `dist/`. It does not regenerate anything.

## Refreshing the data

`node catalog/generate.ts` (`npm run generate-models` in `packages/ai`, or `npm run generate:models` from the repository root) is the explicit, manual refresh. It fetches the public upstream catalogs (models.dev and OpenRouter) and rewrites the data files and typed wrappers. Review and commit the resulting diff. Options:

- `--strict`: abort when an upstream source fails or returns unusable data instead of falling back (the npm script passes it)
- `--pretty`: indent the JSON data files

Generation is staged: all provider files are written to a temporary `.model-generation-*` directory (ignored), validated, and only then replace the current data. A failed run leaves the checked-in files unchanged.

## Layout

| Path | Contents |
| --- | --- |
| `sources/` | Upstream fetchers. `models-dev.ts` normalizes the [models.dev v2](https://models.dev/experimental/v2.0/api.json) catalog; `openrouter.ts` fetches the OpenRouter list. Both sources are fetched before anything is built. |
| `providers/<id>.ts` | One file per built-in provider: where its models come from, its API and base URL, compat defaults, corrections, and models upstream does not list. Register new files in `providers/index.ts`. |
| `families/` | Facts about a model family that hold on every host, such as Claude effort levels or GPT-6 thinking levels. They apply to every provider's models. |
| `define.ts` | `defineProvider()` and the helpers provider files use. |
| `build.ts` | Runs the provider definitions in a fixed order. |

## Build order

For each provider:

1. `models(ctx)` returns its chat models: upstream entries mapped to pi models, data corrections (limits, prices), and authored models. `ctx.providerModels(id)` returns another provider's models from this step.
2. `compat` defaults for each API are merged under each model's own compat. Then the shared rules run: models.dev effort levels for APIs that send them natively, and the rules in `families/`.
3. `finalize(model, ctx)` applies provider-specific behavior. It runs after the shared rules, so its values win.
4. Image input limits get the default resize profile, then `finalizeAll(models, ctx)` runs cross-model logic such as Anthropic's allowed fallback models.

## Adding a provider

Most providers are a models.dev provider served on one API:

```ts
import { defineProvider, modelsDevModels } from "../define.ts";

export default defineProvider({
	id: "example",
	models: (ctx) =>
		modelsDevModels(ctx, "example", { api: "openai-completions", baseUrl: "https://api.example.com/v1" }),
	compat: { "openai-completions": { supportsStore: false } },
});
```

`modelsDevModels()` keeps tool-capable chat models and maps names, input modalities, costs (including context tiers), and limits. Use its `include` and `map` options for provider-specific filtering and fields. Prefer fixing wrong upstream data in models.dev; keep local corrections small and say why they exist.

## Checking changes

After a refresh, `git diff --stat packages/ai/src` shows which providers changed. `npm run check:model-data` validates that the data files, their manifest, and the typed wrappers agree.
