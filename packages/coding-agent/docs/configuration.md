# Configuration

mupi supports user-level and project configuration. User-level configuration lives in the agent directory, which defaults to `~/.mupi/agent`. Project configuration lives in `.mupi` under the working directory and loads after [project trust](security.md#understand-project-trust) is granted. The only exception is `sessionDir`, which mupi reads before resolving trust so it can locate sessions.

In interactive mode, use `/settings` to change common preferences. For other options, ask mupi to update the configuration or edit the relevant files directly. Run `/reload` after manually changing settings, keybindings, instructions, or resources.

## Agent directory

The agent directory is shown as `<agent-dir>` below. Set its location with the `MUPI_CODING_AGENT_DIR` environment variable or the SDK's [`agentDir`](sdk.md) option.

| Path | Responsibility |
|---|---|
| `<agent-dir>/settings.json` | User-level [settings](settings.md), including preferences, defaults, resource paths, and package declarations. |
| `<agent-dir>/keybindings.json` | Custom terminal UI and application [keybindings](keybindings.md). |
| `<agent-dir>/models.json` | [Compatible endpoints, models, and model overrides](models.md#configure-a-compatible-endpoint). |
| `<agent-dir>/auth.json` | Saved API keys and OAuth credentials. |
| `<agent-dir>/AGENTS.override.md`, `AGENTS.md`, `AGENTS.MD`, `CLAUDE.md`, or `CLAUDE.MD` | User instructions applied across working directories. |
| `<agent-dir>/SYSTEM.md` | Replaces mupi’s default system prompt. |
| `<agent-dir>/APPEND_SYSTEM.md` | Adds instructions to mupi’s system prompt. |
| `<agent-dir>/extensions/` | User [extensions](extensions.md). |
| `<agent-dir>/skills/` | User [skills](skills.md) and supporting files. |
| `<agent-dir>/prompts/` | User [prompt templates](prompt-templates.md) exposed as slash commands. |
| `<agent-dir>/themes/` | User [theme](themes.md) files. |

## Project `.mupi` directory

| Path | Responsibility |
|---|---|
| `.mupi/settings.json` | Project-level [settings](settings.md), resource paths, and package declarations. |
| `.mupi/SYSTEM.md` | Replaces the system prompt for the project. |
| `.mupi/APPEND_SYSTEM.md` | Adds project-specific instructions to the system prompt. |
| `.mupi/extensions/` | Project extensions. |
| `.mupi/skills/` | Project skills and supporting files. |
| `.mupi/prompts/` | Project prompt templates exposed as slash commands. |
| `.mupi/themes/` | Project theme files. |

For `SYSTEM.md` and `APPEND_SYSTEM.md`, the trusted project file takes precedence over the corresponding agent-directory file. Files with the same name are not combined.

## Context files

Context files are separate from project `.mupi` configuration. mupi loads them from the agent directory, the working directory, and its parent directories. A context file applies whenever mupi runs in its directory or anywhere below it.

An `AGENTS.override.md` replaces `AGENTS.md` or `CLAUDE.md` only in the same directory. It does not suppress context files from the agent directory or other directories.

Context-file discovery does not require project trust.

## External tools

File autocomplete uses `fd`, and the `find` and `grep` tools use `fd` and `ripgrep` (`rg`). mupi does not download or install them. It checks for them at startup and when a tool runs, and reports install instructions when one is missing.

Install them with your package manager, for example `apt install fd-find ripgrep`, `brew install fd ripgrep`, or `winget install sharkdp.fd BurntSushi.ripgrep.MSVC`. mupi finds them on `PATH` or in `<agent-dir>/bin`.
