# mupi

mupi (pronounced "muh-pie") is a lean, standalone, minimal and extensible coding-agent harness. It has a core agent loop with `read`, `bash`, `edit`, `write`, and `questionnaire` tools and session management, and you extend it through extensions, skills, prompt templates, themes, and packages. Give it a goal and a working folder, and it can inspect files, run commands, edit content, and work through multi-step tasks.

mupi has no hosted services: the model catalog is checked into the repository, there is no telemetry, no hosted installer, and no cloud share viewer. It is derived from [pi](https://github.com/earendil-works/pi) by Mario Zechner (MIT) and keeps that attribution. It runs side by side with the original pi: mupi uses its own binary (`mupi`), user directory (`~/.mupi/agent/`), project directory (`.mupi/`), and environment variables (`MUPI_*`).

Use mupi for software development, research notes, writing projects, data files, or hobby work. You can use it as is, prompt it to adapt itself to your workflow, or build other applications powered by it using the SDK.

## Start using mupi

New to mupi? Follow the [Quickstart](quickstart.md) to install mupi, connect a model, and complete your first task.

If mupi is already installed, choose what you want to do:

- [Use mupi interactively](usage.md) to add files, run commands, direct ongoing work, and export results.
- [Choose a model](models.md) or connect a subscription, API key, local model, or compatible endpoint.
- [Continue or branch a session](sessions.md) to resume work or explore another approach without losing history.
- [Configure mupi](configuration.md) for your preferences, working folders, instructions, and reusable resources.
- [Understand how mupi works](how-pi-works.md), including tools, context, sessions, and the agent loop.

## Customize mupi

mupi can reuse prompts, load specialized instructions, add executable integrations, change its terminal interface, connect model services, and distribute these resources as packages.
Use the [Quickstart customization chooser](quickstart.md#choose-how-to-customize-mupi) to select the smallest mechanism that meets your need.

## Automate or embed mupi

- Use [print mode](cli.md#invocation-and-output) for one-off and scripted tasks.
- Use [JSON event stream mode](json.md) to consume structured events from one run.
- Use the [TypeScript SDK](sdk.md) to run mupi inside an application.

## Find reference and setup information

Use the reference pages to look up [CLI options](cli.md), [settings](settings.md), [providers](providers.md), [keybindings](keybindings.md), and [environment variables](environment-variables.md).

For platform-specific help, see [Terminal Setup](terminal-setup.md), [Windows](windows.md), [tmux](tmux.md), or [Containerization](containerization.md).

## Work safely

mupi's tools and extensions run with the permissions of the mupi process. Project trust controls which project resources mupi loads, but it does not sandbox tool calls. Review [Security](security.md) before using untrusted files, repositories, extensions, or unattended automation.
