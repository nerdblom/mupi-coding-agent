<p align="center">
	<img src=".github/assets/mupi-icon.png" alt="mupi logo" width="128">
</p>

# mupi

mupi (pronounced "muh-pie") is a lean, standalone, minimal and extensible coding-agent harness: a core agent loop with `read`, `bash`, `edit`, `write` and `questionnaire` tools and session management, extended through extensions, skills, prompt templates, themes and packages.

It is derived from [pi](https://github.com/earendil-works/pi) by Mario Zechner (MIT) and keeps that attribution. It runs side by side with the original pi: different binary (`mupi`), different user directory (`~/.mupi/agent/`), different project directory (`.mupi/`), different environment variables (`MUPI_*`).

## What mupi is

- A terminal coding agent you adapt to your workflow with [extensions](packages/coding-agent/docs/extensions.md), [skills](packages/coding-agent/docs/skills.md), [prompt templates](packages/coding-agent/docs/prompt-templates.md) and [themes](packages/coding-agent/docs/themes.md). Bundle them as [packages](packages/coding-agent/docs/packages.md) and share them through npm or git.
- Usable [interactively](packages/coding-agent/docs/usage.md), in [print or JSON mode](packages/coding-agent/docs/cli.md), or embedded through the [TypeScript SDK](packages/coding-agent/docs/sdk.md).
- Self-contained. The model catalog is checked into the repository, builds are offline, and there is no telemetry.

## What mupi deliberately is not

- No hosted services: no hosted installer, no cloud share viewer, no hosted model catalog, no analytics.
- No MCP support, no codemode, no tool search.
- No built-in sub-agents or plan mode. Build them as an extension or install a package that does it your way.
- No built-in permission system. mupi runs with the permissions of the user that launched it; see [Permissions and containerization](#permissions-and-containerization).

## Install

Requires Node.js 22.19 or newer (the `engines` value in `package.json`).

### From npm

```bash
npm install -g --ignore-scripts @nerdblom/mupi-coding-agent
mupi
```

### From source

```bash
git clone https://github.com/nerdblom/mupi-coding-agent
cd mupi
npm install --ignore-scripts
npm run build
node packages/coding-agent/dist/cli.js
```

To get a `mupi` command on your `PATH`, link the built package:

```bash
cd packages/coding-agent
npm link
```

To run from TypeScript sources without building the final bundle, use `./mupi-test.sh` (`mupi-test.bat` and `mupi-test.ps1` on Windows). It can be called from any directory.

### From GitHub Releases

Each release on `nerdblom/mupi-coding-agent` ships standalone binaries: `mupi-darwin-arm64.tar.gz`, `mupi-darwin-x64.tar.gz`, `mupi-linux-x64.tar.gz`, `mupi-linux-arm64.tar.gz`, `mupi-windows-x64.zip` and `mupi-windows-arm64.zip`, plus a `SHA256SUMS` file. Download the archive for your platform, verify it against `SHA256SUMS`, extract it and put `mupi` on your `PATH`.

The repository is private. Set a token for explicit release lookups and downloads with `mupi update`.

```bash
export GITHUB_TOKEN=...   # or GH_TOKEN
mupi update --self
```

Interactive startup skips release and package update checks.

### Nix

`flake.nix` builds mupi from source for `aarch64-darwin`, `aarch64-linux`, `x86_64-darwin` and `x86_64-linux`. From a checkout:

```bash
nix build .   # result/bin/mupi
nix run .
```

The derivation installs the pinned runtime dependency tree in `packages/coding-agent/install-lock/` and replaces the internal packages with tarballs built from your checkout. `mupi update` cannot update a Nix installation.

## Quick start

```bash
cd /path/to/project
mupi
```

For a built-in AI provider, run `/login` inside mupi to connect a subscription or API key, then give mupi a task. See the [documentation](packages/coding-agent/docs/index.md) for setup and usage, and the [quickstart](packages/coding-agent/docs/quickstart.md).

## Packages

This monorepo contains the mupi CLI and its supporting libraries. The packages are published on npm as `@nerdblom/mupi-coding-agent` (the CLI, installing the `mupi` command) and `@nerdblom/mupi-{ai,agent-core,tui,schema}` (libraries).

| Package | Description |
|---------|-------------|
| **[@nerdblom/mupi-schema](packages/schema)** | JSON Schema validation without `eval`, with typed schema builders |
| **[@nerdblom/mupi-ai](packages/ai)** | Unified multi-provider LLM API (OpenAI-compatible, Anthropic-compatible, Mistral and Responses protocols) |
| **[@nerdblom/mupi-tui](packages/tui)** | Terminal UI library with differential rendering |
| **[@nerdblom/mupi-agent-core](packages/agent)** | Agent runtime with tool calling and state management |
| **[@nerdblom/mupi-coding-agent](packages/coding-agent)** | The `mupi` coding agent CLI |
| **[@nerdblom/mupi-evals](packages/evals)** | Private behavioral evals for the coding agent |

## Documentation

The docs live in [packages/coding-agent/docs](packages/coding-agent/docs/index.md). Good starting points:

- [Quickstart](packages/coding-agent/docs/quickstart.md), [usage](packages/coding-agent/docs/usage.md), [providers](packages/coding-agent/docs/providers.md), [settings](packages/coding-agent/docs/settings.md)
- [Extensions](packages/coding-agent/docs/extensions.md), [skills](packages/coding-agent/docs/skills.md), [prompt templates](packages/coding-agent/docs/prompt-templates.md), [themes](packages/coding-agent/docs/themes.md), [packages](packages/coding-agent/docs/packages.md)
- [SDK](packages/coding-agent/docs/sdk.md), [JSON mode](packages/coding-agent/docs/json.md)
- [Environment variables](packages/coding-agent/docs/environment-variables.md)

## Permissions and containerization

mupi does not include a built-in permission system for restricting filesystem, process, network, or credential access. By default it runs with the permissions of the user and process that launched it.

If you need stronger boundaries, containerize or sandbox it. See [packages/coding-agent/docs/containerization.md](packages/coding-agent/docs/containerization.md) for three patterns:

- **Gondolin extension**: keep `mupi` and provider auth on the host while routing built-in tools and `!` commands into a local Linux micro-VM.
- **Plain Docker**: run the whole `mupi` process in a local container for simple isolation.
- **OpenShell**: run the whole `mupi` process in a policy-controlled sandbox.

## Core scope and optional extensions

The core handles coding sessions, the default tools and extension loading. Keep specialized workflows and provider-specific interfaces in optional extensions. A core addition should explain why existing extension APIs are insufficient and how it affects startup and installation size.

From a built checkout, load the optional Mermaid diagram renderer with the following command.

```bash
mupi -e ./packages/coding-agent/examples/extensions/mermaid
```

For persistent use, add absolute paths to the `extensions` array in `~/.mupi/agent/settings.json`. If you copy an extension outside the checkout, install its dependencies in the copied directory with `npm install --ignore-scripts`.

## Development

This is a personal, privately hosted project. See [CONTRIBUTING.md](CONTRIBUTING.md) for how to work on it and [AGENTS.md](AGENTS.md) for the project rules, for both humans and agents.

```bash
npm install --ignore-scripts  # Install dependencies without running lifecycle scripts
npm run build                 # Build all packages (offline)
npm run check                 # Lint, format, and type check (does not run tests)
./test.sh                     # Run the non-e2e tests of packages/*
./mupi-test.sh                # Run mupi from sources (can be run from any directory)
npm run generate:models       # Manually refresh the checked-in model catalog from public upstream catalogs
```

The model catalog lives in `packages/ai/src/providers/data/*.json`. Builds validate it and never touch the network; `npm run generate:models` is the only step that fetches upstream data. See [packages/ai/catalog/README.md](packages/ai/catalog/README.md).

### Using local packages outside the monorepo

Build every public package into one coherent local artifact set:

```bash
npm run pack:packages -- --out .artifacts/pi-packages
```

Then configure an external npm project to consume one package and resolve all of its mupi dependencies from the same artifact set:

```bash
node scripts/use-local-packages.mjs \
  --manifest .artifacts/pi-packages/manifest.json \
  --consumer ../my-project \
  --package @nerdblom/mupi-agent-core
cd ../my-project
npm install --ignore-scripts
```

Repeat `--package` for each direct dependency. The command updates the consumer's `package.json` with content-addressed local `file:` references and writes transitive overrides to `package.json`. Keep the artifact directory available while installing or updating the consumer. Re-run both commands after changing mupi source.

### Building standalone binaries

```bash
./scripts/build-binaries.sh --platform linux-x64 --out "$PWD/out"
```

The script needs [Bun](https://bun.sh) and runs `npm ci --ignore-scripts` unless you pass `--skip-install`. It builds the executable with its runtime assets and writes `mupi-<platform>.tar.gz` (`.zip` on Windows). Without `--platform` it builds all six platforms. `.github/workflows/release.yml` runs it and publishes the archives and `SHA256SUMS` as a GitHub Release.

## Supply-chain hardening

npm dependency changes are reviewed as code changes.

- Direct external dependencies are pinned to exact versions. Internal workspace packages remain version-ranged.
- `.npmrc` sets `save-exact=true` and `min-release-age=2` to avoid same-day dependency releases during npm resolution.
- `package-lock.json` is the dependency ground truth. Pre-commit blocks accidental lockfile commits unless `MUPI_ALLOW_LOCKFILE_CHANGE=1` is set.
- `npm run check` verifies pinned direct deps, native TypeScript import compatibility, and the generated coding-agent install lock.
- `packages/coding-agent/install-lock/` is generated from the root lockfile and pins the coding agent's transitive dependencies for the Nix build.
- Documented installs use `--ignore-scripts` where supported.
- Install lock generation has an explicit allowlist for dependency lifecycle scripts; new lifecycle-script deps fail checks until reviewed.

## License

MIT. mupi is derived from [pi](https://github.com/earendil-works/pi) by Mario Zechner; `LICENSE` keeps the original copyright notice.
