# Changelog

## [Unreleased]

## [0.2.2] - 2026-12-24

## [0.2.1] - 2026-12-22

## [0.2.0] - 2026-12-22

### Breaking Changes

- Trimmed the built-in catalog and API surface to DeepSeek, OpenRouter, Moonshot AI (global and China), Kimi For Coding, Z.AI (global and China), Qwen Token Plan (all four variants), Xiaomi MiMo (API and three Token Plan regions), Mistral, xAI, Meta, and MiniMax (global and China). Removed built-in providers OpenAI, OpenAI Codex, Anthropic, Google, Google AI Ultra, Google Vertex, Azure, Amazon Bedrock, GitHub Copilot, Groq, Cerebras, Cloudflare AI Gateway, Cloudflare Workers AI, Fireworks, Hugging Face, NVIDIA NIM, OpenCode Zen and Go, Together AI, Baseten, Vercel AI Gateway, and Ant Ling
- Removed the `openai-codex-responses`, `azure-openai-responses`, `google-generative-ai`, `google-vertex`, `google-interactions`, and `bedrock-converse-stream` APIs. `KnownApi` now contains only `openai-completions`, `openai-responses`, `anthropic-messages`, and `mistral-conversations`; removed their compat schema types and env key mappings
- Removed the Anthropic, OpenAI ChatGPT, OpenAI Codex, GitHub Copilot, and Google AI Ultra OAuth flows. Kept OpenRouter, Kimi Code, Meta, and xAI OAuth
- Removed the vendor SDK dependencies (`@anthropic-ai/sdk`, `openai`, `@google/genai`, `@aws-sdk/*`, `@smithy/*`, `http-proxy-agent`, `https-proxy-agent`) and rewrote `openai-completions`, `openai-responses`, and `anthropic-messages` to use direct HTTP requests with SSE parsing. `AnthropicOptions.client` is removed; pass a custom transport through `fetch`
- OpenRouter's Anthropic-served models now use `openai-completions` on `https://openrouter.ai/api/v1`; removed `anthropic-messages` support from the OpenRouter provider
- Removed image generation, classification, TypeSafe and model lookups by type. Use `getModel()`, `getModels()` and `getAvailable()` for chat models. Vision input remains supported.

- Removed the Radius provider and its `pi-messages`, `pi-image` and `pi-decision` APIs
- Removed `ModelsStoreEntry.lastModified` and `ModelsStoreEntry.etag` and `getBuiltinModelDataGeneratedAt()`, which only served the hosted pi.dev model catalog overlay
- `npm run build` no longer regenerates model data: it validates and copies the checked-in `src/providers/data/`. Removed `build:offline`, `hydrate-model-data` and `generate-model-catalog`, and the `--data-only`, `--json-only` and `--json-output` options of `catalog/generate.ts`
- Removed request telemetry, the telemetry package and cache warming helpers.
- Removed the `Transport` type, `StreamOptions.transport`, `StreamOptions.websocketConnectTimeoutMs` and WebSocket retry error patterns. Remaining provider APIs use HTTP only
- Removed the unused `@nerdblom/mupi-ai/lazy-oauth` entrypoint (`registerLazyOAuthFlows()`). Bundles that split at dynamic imports load OAuth flows through the existing lazy loaders.
- Removed unused exports: `createAssistantMessageDiagnostic`, `extractDiagnosticError`, `getOverflowPatterns`, `withoutInitialSystemMessage` and `providerHeadersToRecord`, and from `@nerdblom/mupi-ai/compat` `getApiProviders` and the deprecated `streamSimpleAnthropic`, `streamSimpleMistral`, `streamSimpleOpenAICompletions` and `streamSimpleOpenAIResponses`. Use `streamSimple` from the matching `@nerdblom/mupi-ai/api/*` module.

### Changed

- `MUPI_ATTRIBUTION` now names `mupi` and its GitHub repository (`https://github.com/nerdblom/mupi-coding-agent`) instead of `pi` and `https://pi.dev`
- The generated model data under `src/providers/data/` is now committed instead of gitignored. `npm run generate:models` remains the explicit, manual refresh from the public upstream catalogs; see `catalog/README.md`
- The built-in catalog drops from 42 providers and 1,658 models to 20 providers and 516 models, and provider data from 1.1 MB to about 360 KB

### Removed

- Removed the published pi.dev model catalog tooling: catalog publishing, pinning, minimum-version and compatibility scripts, and `scripts/hydrate-model-catalog.ts`
