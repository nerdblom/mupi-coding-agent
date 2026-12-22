# Quickstart

mupi is a lean, standalone, minimal and extensible coding-agent harness: a core agent loop with `read`, `bash`, `edit`, `write`, and `questionnaire` tools and session management, extended through extensions, skills, prompt templates, themes, and packages. It has no hosted services: the model catalog is checked into the repository, and there is no telemetry, no hosted installer, and no cloud share viewer. It is derived from [pi](https://github.com/earendil-works/pi) by Mario Zechner (MIT) and keeps that attribution.

mupi runs in your terminal and works with files on your machine. To use it, you need access to a model through a supported provider. This can be a subscription, an API key, or a local model.

For native Windows setup, read [Windows Setup](windows.md).

## 1. Install mupi

mupi requires Node.js 22.19 or newer when you build it from source. The release binaries bundle their own runtime.

### Build from source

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

mupi does not need dependency lifecycle scripts, so `--ignore-scripts` is safe for a normal installation. The packages are also published on npm: `npm install -g --ignore-scripts @nerdblom/mupi-coding-agent` installs the `mupi` command without a checkout.

### Download a release binary

Each release on [GitHub Releases](https://github.com/nerdblom/mupi-coding-agent/releases) provides `mupi-darwin-arm64.tar.gz`, `mupi-darwin-x64.tar.gz`, `mupi-linux-x64.tar.gz`, `mupi-linux-arm64.tar.gz`, `mupi-windows-x64.zip`, and `mupi-windows-arm64.zip`, plus a `SHA256SUMS` file. The repository is private, so downloading requires access to it. With the GitHub CLI, for example on Linux x64:

```bash
gh release download --repo nerdblom/mupi-coding-agent --pattern 'mupi-linux-x64.tar.gz' --pattern SHA256SUMS
sha256sum --check --ignore-missing SHA256SUMS
mkdir -p ~/.local/share
tar -xzf mupi-linux-x64.tar.gz -C ~/.local/share
export PATH="$HOME/.local/share/mupi:$PATH"   # add this line to your shell profile
```

The archive extracts to a `mupi` directory that holds the `mupi` executable next to its `package.json`, themes, and docs. Keep it in a dedicated directory such as `~/.local/share/mupi`, not in a shared `bin` directory, because `mupi update` replaces its contents in place, and put that directory on your `PATH`. On Windows, extract the zip into its own folder and add that folder to `PATH`.

### Build with Nix

With Nix on macOS or Linux, build from a checkout of the repository:

```bash
nix build .   # result/bin/mupi
```

`mupi update` cannot update a Nix installation.

### Check the installation

```bash
mupi --version
```

### Update mupi

`mupi update` downloads the latest release from GitHub Releases when you run a release binary. The repository is private, so release lookups need a token in the environment:

```bash
export GITHUB_TOKEN=...   # or GH_TOKEN
mupi update
```

For a source checkout, pull and rebuild instead: `git pull && npm install --ignore-scripts && npm run build`. See [Command Line](cli.md#update-mupi) for update options.

mupi runs side by side with the original pi. It uses its own binary name, `~/.mupi/agent/` for configuration, `.mupi/` for project files, and `MUPI_*` environment variables, so an existing pi installation and its configuration stay untouched.

## 2. Start mupi

Change to the folder you want mupi to work with, then start it:

```bash
cd /path/to/folder
mupi
```

The working folder helps mupi discover relevant files, instructions, and configuration. mupi also uses it to group saved sessions.

<p align="center"><img src="images/interactive-mode.png" alt="mupi running in a terminal with a conversation, input editor, and status footer" width="750"></p>

The interface shows your conversation, an editor for prompts and commands, and a footer with the current folder, model, and session status. See [Use mupi in the terminal](usage.md) to learn how to add files, run commands, direct ongoing work, and manage results.

## 3. Choose a model

A **model** generates mupi's responses. A **provider** is the service or account mupi uses to access that model.

In mupi, run:

```text
/login
```

Choose a provider, then follow the prompts to use a subscription or store an API key. Run `/model` afterward if you want to select a different available model.

See [Choose a model and provider](models.md) for supported providers, environment-variable authentication, local models, and custom endpoints.

## 4. Give mupi a task

mupi shows each file read, search, command, and edit it performs. It does not ask before every tool call.

Enter a task that matches your work, for example:

```text
Summarize @meeting-notes.md and save the action items to action-items.md.
```

```text
Explain how this repository is structured and how to run its checks.
```

```text
Compare @previous.csv with @current.csv and summarize the important changes.
```

Type `@` in the editor to search for a file instead of entering its full path. When mupi finishes, review its response and any changed files. Use version control or backups for important work. For untrusted or unattended work, use a container or another sandbox. See [Security](security.md).

## Continue later

mupi saves sessions automatically. Exit mupi, then resume the most recent session for the same working folder with:

```bash
mupi --continue
```

Use `/resume` to choose another saved session. See [Continue or branch a session](sessions.md) for session naming, branching, compaction, export, and sharing.

## Next steps

- [Use mupi interactively](usage.md) to learn input, commands, shortcuts, and queued messages.
- [Add instructions](configuration.md#context-files) that mupi should follow whenever it works in a folder.
- [Choose a model and provider](models.md).

### Choose how to customize mupi

Start with the least powerful mechanism that meets your need:

| Need | Start with |
|---|---|
| Give mupi persistent instructions for a folder | [`AGENTS.md`](configuration.md#context-files) |
| Reuse a prompt from the `/` menu | [Prompt template](prompt-templates.md) |
| Add task-specific instructions and supporting files | [Skill](skills.md) |
| Add executable tools, commands, or event handlers | [Extension](extensions.md) |
| Build a custom terminal component | [Terminal UI](tui.md) |
| Connect an unsupported model service | [Custom provider](custom-provider.md) |
| Install or distribute several resources | [mupi package](packages.md) |

## Uninstall mupi

If you built mupi from source and linked it with `npm link`, run:

```bash
npm unlink -g mupi
```

If you installed a release binary, delete its install directory (for example `~/.local/share/mupi`) and remove it from `PATH`. If you built it with Nix, remove the `result` link.

None of these methods removes configuration, credentials, sessions, or installed packages from `~/.mupi/agent/`.
