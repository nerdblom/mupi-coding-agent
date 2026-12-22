# mupi coding agent

mupi (pronounced "muh-pie") is a lean, standalone, minimal and extensible coding-agent harness: a core agent loop with `read`, `bash`, `edit`, `write` and `questionnaire` tools and session management, extended through extensions, skills, prompt templates, themes and packages. This package is the `mupi` CLI.

mupi has no hosted services: the model catalog is checked into the repository, there is no telemetry, no hosted installer and no cloud share viewer. It does not include MCP, codemode, sub-agents or plan mode; build the last two as an extension. It is derived from [pi](https://github.com/earendil-works/pi) by Mario Zechner (MIT) and runs side by side with it: the binary is `mupi`, user files live in `~/.mupi/agent/`, project files in `.mupi/`, and environment variables use the `MUPI_` prefix.

Customize mupi with [extensions](docs/extensions.md), [skills](docs/skills.md), [prompt templates](docs/prompt-templates.md), and [themes](docs/themes.md). Bundle them as [packages](docs/packages.md) and share them via npm or git.

Use mupi [interactively](docs/usage.md), automate it in [print or JSON mode](docs/cli.md), or build apps with the [TypeScript SDK](docs/sdk.md).

## Getting started

Requires Node.js 22.19 or newer. Install from npm, from source (see the [repository README](../../README.md#install)), or download a standalone binary from the GitHub Releases of `nerdblom/mupi-coding-agent`:

```bash
npm install -g --ignore-scripts @nerdblom/mupi-coding-agent   # provides the `mupi` command
```

To build from a checkout instead:

```bash
git clone https://github.com/nerdblom/mupi-coding-agent
cd mupi
npm install --ignore-scripts
npm run build
cd packages/coding-agent
npm link        # provides the `mupi` command
```

The repository is private, so `mupi update` needs `GITHUB_TOKEN` or `GH_TOKEN` in the environment. Interactive startup skips update checks.

Start mupi in the directory where you want it to work:

```bash
cd /path/to/project
mupi
```

For a built-in AI provider, run `/login` inside mupi to connect a subscription or API key. Then give mupi a task.

See the [documentation](docs/index.md) for full setup and usage instructions.

## Development

From the repository root, run mupi from source and check your changes:

```bash
./mupi-test.sh      # run from sources; can be called from any directory
npm run check       # lint, format, type check
./test.sh           # non-e2e tests for packages/*
```

`mupi-test.sh` preserves the caller's working directory. Read [AGENTS.md](../../AGENTS.md) for repository-specific implementation, testing, dependency, and release rules.

## License

MIT. Derived from [pi](https://github.com/earendil-works/pi) by Mario Zechner.
