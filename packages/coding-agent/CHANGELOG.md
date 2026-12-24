# Changelog

## [Unreleased]

## [0.2.2] - 2026-12-24

### New Features

- `write` no longer replaces a non-empty file the model has not read in the running session, or that changed since it saw it. See [Usage](docs/usage.md#follow-mupis-work).
- Automatic compaction first shortens old tool results longer than 8,192 characters, and skips the summary when that frees enough context. See [Compaction](docs/compaction.md#shortening-old-tool-results-first).
- Repeating a tool call with the same arguments adds a reminder to its result at 3, 5 and 8 calls in a row, then every 8 calls.
- New extension examples: `background-jobs.ts` (shell commands in the background), `goal.ts` (keep working until an objective is done) and `lsp.ts` (query a language server). See [Examples Reference](docs/extensions.md#examples-reference).

### Added

- Added a reminder to the result of a tool call that the model repeats with the same arguments: at 3, 5 and 8 calls in a row, then every 8 calls.
- Added the `background-jobs.ts`, `goal.ts` and `lsp.ts` extension examples.

### Changed

- The model can no longer overwrite a non-empty file with `write` unless it has read, written or edited its current content in the running session. This keeps changes made outside mupi. The check is off when the `read` tool is not active.
- Automatic compaction at the token threshold first shortens old tool results longer than 8,192 characters. When that frees enough context, no summary is made and `session_before_compact` does not fire. The session file keeps the full results.

## [0.2.1] - 2026-12-22

### Fixed

- Fixed `mupi update` failing with HTTP 404 for release binaries: it now downloads through the GitHub API, which private repositories require. Binaries of 0.2.0 and older need one manual download.

## [0.2.0] - 2026-12-22

### Breaking Changes

- Replaced the `compaction.reserveTokens` setting and the `reserveTokens` field of `compaction.modelOverrides` with `compaction.modelOverrides.<provider>/<modelId>.compactAtTokens`. Without an override, automatic compaction still starts 16,384 tokens below the model's context window.
- Removed the built-in providers OpenAI, OpenAI Codex, Anthropic, Google, Google AI Ultra, Google Vertex, Azure, Amazon Bedrock, GitHub Copilot, Groq, Cerebras, Cloudflare AI Gateway, Cloudflare Workers AI, Fireworks, Hugging Face, NVIDIA NIM, OpenCode Zen and Go, Together AI, Baseten, Vercel AI Gateway, and Ant Ling, together with their `/login` and `/logout` flows. Remaining built-in providers: DeepSeek, OpenRouter, Moonshot AI (global and China), Kimi For Coding, Z.AI (global and China), Qwen Token Plan (all four variants), Xiaomi MiMo (API and three Token Plan regions), Mistral, xAI, Meta, MiniMax (global and China)
- Removed the `warnings.anthropicExtraUsage` setting and the Anthropic subscription auth warning; remove `warnings` from `settings.json`
- Removed the `custom-provider-anthropic` example
- Removed the `git-checkpoint`, `shutdown-command`, `questionnaire`, `gondolin` and `mac-system-theme` extension examples. The `questionnaire` tool is now built in, and `/quit` already was.
- Removed package installation, removal, listing, configuration and extension updates from the CLI and SDK. Use local paths in `packages` or the individual resource settings. See [migration instructions](docs/packages.md#migration). `mupi update` and `mupi update --self` update only mupi.
- Renamed the npm packages: `@earendil-works/pi-coding-agent` is now `@nerdblom/mupi-coding-agent` (the binary is `mupi`), and `@earendil-works/pi-{ai,tui,schema}` and `pi-agent-core` are `@nerdblom/mupi-{ai,tui,schema}` and `@nerdblom/mupi-agent-core`. Extensions import from `@nerdblom/mupi-coding-agent`, `@nerdblom/mupi-ai`, `@nerdblom/mupi-agent-core` and `@nerdblom/mupi-tui`; the `@mariozechner/*` and `@earendil-works/*` import names are no longer aliased
- Removed MCP support: the built-in `mcp` extension, `pi mcp`, `--no-mcp`, `mcp.json`, the `registerMcpServer`/`unregisterMcpServer`/`getMcpServers` extension API and the `mcp_servers_change` event
- Removed codemode and tool search: the `codemode` and `tool_search` tools, the `codemode` settings and the `codemode` and `deferred` tool exposure values (`ToolExposure` is now `direct`, `model-only` or `hidden`)
- Removed the Radius provider, `/login` for Radius, `RADIUS_API_KEY`, `PI_RADIUS_GATEWAY`, `"oauth": "radius"` in `models.json`, the `/bug` command and the `sessionShareDestination` setting
- Removed the hosted pi.dev model catalog overlay and `pi update --models`. Built-in models come only from the bundled, checked-in catalog; providers that list models live (OpenRouter for the signed-in key, extension providers) still refresh at startup and in `/model`. The model store no longer keeps `lastModified` and `etag`
- Removed the pi.dev installer and managed installs: `mupi update` no longer reads `PI_INSTALLER_API_BASE`, `MUPI_MANAGED_INSTALL_ROOT` or a `managed-install.json` marker, and no longer suggests the pi.dev install scripts after an npm update. Standalone binaries update from GitHub Releases; other installs update through their package manager
- Removed automatic cache warming, its settings and extension events. Provider prompt caching remains available.
- Removed HTML export from the CLI, RPC, SDK and themes. Remove the `export` field from custom themes. The `/export` command now writes JSONL.
- Removed the llama.cpp extension and its router commands. Remove `builtin:llama.cpp` from your settings.
- Removed image generation and classification from the model registry and extension API. Remove `cost.imageOutput` from custom models. Chat models still accept image attachments when supported.
- Removed virtual models, automatic per-request model routing and the `registerVirtualModel` and `unregisterVirtualModel` extension APIs.
- Moved Mermaid to an optional extension in the source checkout. Remove `markdown.mermaid`. Removed the Mermaid settings accessors and `getExamplesPath()` from the SDK.
- Removed `/share`, `/changelog`, startup changelogs, built-in Google AI Ultra sign-in, Easter eggs and game examples.
- Removed RPC mode: `--mode rpc`, the `./rpc-entry` package export, `runRpcMode`, `RpcClient` and its wire types, the RPC docs and examples, the `"rpc"` extension mode and input source values, and the internal `preflightResult` hook of `AgentSession.prompt()`
- Removed the `transport`, `websocketConnectTimeoutMs` and legacy `websockets` settings and the Transport row of the settings menu. No remaining provider implements WebSocket transport
- Removed startup migrations and legacy settings forms: `oauth.json` and `settings.json` `apiKeys` to `auth.json`, old session locations, `commands/` to `prompts/`, managed binaries, keybinding renames, and the `queueMode`, `showCacheMissNotices`, `retry.maxDelayMs` and object-form `skills` settings
- Removed Termux support: Termux-specific clipboard handling, tool installation hints, the TUI height-resize workaround and `docs/termux.md`

### Added

- Added the built-in `questionnaire` tool, enabled by default: several questions at once, single or multiple choice, and free-text answers in the interactive UI. Disable it with `"defaultTools": ["-questionnaire"]`.
- Added `/compact-at <tokens|percent|default>` to set or clear the automatic compaction trigger for the current model. The footer shows an overridden trigger as `(auto 500k)`.
- Pasting images in interactive mode now attaches them to the message instead of inserting a temporary file path. Each image gets a marker (`[Image #1]`, `[Image #2]`) that keeps its number for the whole session, and writing the marker again attaches the same image.

### Changed

- The startup header now shows the six-line mupi block logo.
- The project is now named mupi (pronounced "muh-pie"), with versioning restarted at 0.1.0 in a fresh repository at `github.com/nerdblom/mupi-coding-agent`.
- Markdown messages no longer render LaTeX math to Unicode; math delimiters appear as plain text.
- Removed startup release and package update checks. Use `mupi update` explicitly. Examples are available in the repository and excluded from npm and binary releases.
- JSON schemas under `schemas/` use relative `$id`s, and the built-in themes no longer carry a `$schema` URL; the `models.json` reference documents the packaged schema path
- mupi no longer downloads `fd` and `rg`. It checks for them at startup and in the `find` and `grep` tools and reports install instructions when they are missing.

### Fixed

- Fixed the `file-trigger.ts` extension example failing when its trigger file did not exist, and `provider-payload.ts` failing in projects without a `.mupi` directory. Both now use files in the agent directory.
- Fixed the `ssh.ts` extension example leaving the local working directory in the system prompt instead of the remote one.
- Fixed a crash while saving credentials leaving a truncated `auth.json`: it is now replaced atomically. Saving needs a writable directory, and custom ownership and ACLs of the file are not kept.
- Fixed saving settings and project trust failing on Windows when a just-released lock was still being deleted.
- Shell tool prompts now name the `MUPI_*` session environment variables instead of `PI_*`.
- Session files are created with owner-only permissions (`0600`), and session directories are created with `0700`.
- Updated `minimatch` to 11.0.19 and `semver` to 7.8.6 to fix reported vulnerabilities (GHSA-3924-r96c-gp9w, GHSA-rfgr-cjwv-66j6).
- Fixed slow rendering of long transcripts and of non-ASCII text. A frame of a 50,000-line transcript takes about 8 ms instead of 57 ms ([#6665](https://github.com/earendil-works/pi/issues/6665)).
