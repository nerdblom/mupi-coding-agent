# Environment Variables

mupi uses environment variables in three ways:

- Variables such as `MUPI_OFFLINE` configure the mupi process.
- mupi sets process markers so child processes can identify mupi as the launching agent.
- Commands run by the LLM-callable shell tools receive `MUPI_*` variables describing the current session.

Provider API-key variables are documented separately in [Providers](providers.md#use-an-api-key-from-the-environment).

## Process Marker

The CLI entry point sets two process markers:

- `AI_AGENT=pi` is a generic marker that lets tooling identify the agent that launched the process. The value is `pi`, unchanged from the original project.
- `MUPI_CODING_AGENT=true` is mupi-specific and lets child processes detect that they run inside mupi.

Child processes inherit both markers. They are not session-specific and are not set automatically when mupi is embedded through the SDK.

## Shell Tool Session Environment

Commands run by the `bash` and `powershell` tools receive the current mupi session state:

| Variable | Description |
|----------|-------------|
| `MUPI_SESSION_ID` | Current session ID |
| `MUPI_SESSION_FILE` | Absolute path to the current session JSONL file; unset for ephemeral sessions |
| `MUPI_PROVIDER` | Currently selected model provider |
| `MUPI_MODEL` | Currently selected model ID |
| `MUPI_REASONING_LEVEL` | Current effective reasoning level: `off`, `minimal`, `low`, `medium`, `high`, `xhigh`, or `max` |

The values are resolved when each command starts. Switching models or changing the reasoning level therefore affects the next shell command without restarting mupi. `MUPI_PROVIDER` and `MUPI_MODEL` identify the selected mupi model, not a different upstream model that a router may choose internally.

When asked which model or provider is running, inspect these variables instead of inferring the answer from the system prompt:

```bash
printf '%s/%s\n' "$MUPI_PROVIDER" "$MUPI_MODEL"
printf 'reasoning=%s session=%s\n' "$MUPI_REASONING_LEVEL" "$MUPI_SESSION_ID"
```

The session file can be inspected directly when the session is persistent:

```bash
if [ -n "$MUPI_SESSION_FILE" ]; then
  tail -n 1 "$MUPI_SESSION_FILE"
fi
```

These variables are injected into the LLM-callable `bash` and `powershell` tools. They are not injected into user-entered `!` or `!!` commands.

### Custom Shell Tools

Tools created with `createBashTool()` or `createPowerShellTool()` expose the session environment by default when registered with mupi. Injection happens before `spawnHook`, so a hook receives the variables in `ctx.env`:

```typescript
const bashTool = createBashTool(cwd, {
  spawnHook: (ctx) => ({
    ...ctx,
    env: { ...ctx.env, CI: "1" },
  }),
});
```

Disable session metadata independently of the spawn hook:

```typescript
const powershellTool = createPowerShellTool(cwd, {
  exposeSessionEnvironment: false,
  spawnHook: (ctx) => ctx,
});
```

When disabled, mupi removes inherited values for these variables so nested mupi processes do not expose stale parent-session metadata.

## mupi Process Configuration

These variables are read by mupi itself:

| Variable | Description |
|----------|-------------|
| `MUPI_CODING_AGENT_DIR` | Override the config directory; default is `~/.mupi/agent`; overridden by `--agent-dir` |
| `MUPI_CODING_AGENT_SESSION_DIR` | Override session storage; overridden by `--session-dir` |
| `MUPI_PACKAGE_DIR` | Override the package directory, useful for Nix/Guix store paths |
| `MUPI_OFFLINE` | Disable automatic model-list refreshes. Same as `--offline` |
| `MUPI_SELF_UPDATE_COMMAND` | Command `mupi update` runs to update mupi itself, split on whitespace, with `{packageName}`, `{version}`, and `{installSpec}` placeholders. Takes precedence over the `selfUpdateCommand` setting. See [Custom update command](cli.md#custom-update-command) |
| `GITHUB_TOKEN`, `GH_TOKEN` | Authenticate requests to the private `nerdblom/mupi-coding-agent` GitHub Releases for the latest-release check and `mupi update` |
| `MUPI_CACHE_RETENTION` | Set to `long` for extended provider prompt caching where supported |
| `MUPI_CLEAR_ON_SHRINK` | Set to `1` to clear empty rows when rendered content shrinks; the `terminal.clearOnShrink` setting takes precedence. See [Settings](settings.md) |
| `MUPI_HARDWARE_CURSOR` | Set to `1` to show the hardware cursor; see [Terminal setup](terminal-setup.md) |
| `MUPI_CLIPBOARD_OSC52` | Set to `1` to also send copied text to the terminal with OSC 52 after the local clipboard write, as mupi does over SSH. Use it when a remote client reaches mupi without SSH variables, such as a multiplexer attached from another machine or a remote IDE daemon |
| `MUPI_HYPERLINKS` | Override OSC 8 hyperlink detection with `1`, `0`, or `auto` |
| `MUPI_PROGRAM_STATUS` | Override OSC 7501 program status detection: `1` always reports, `0` never reports; otherwise mupi reports only after the terminal confirms support. See [Terminal setup](terminal-setup.md#program-status) |
| `OSC7577_TOKEN` | Set by terminals that support OSC 7577 program resume, not by you. mupi reports how to resume the session and removes the variable from the environment of every process it starts. See [Terminal setup](terminal-setup.md#program-resume) |
| `MUPI_IMAGE_PROTOCOL` | Override inline image detection with `kitty`, `iterm2`, `none`, or `auto` |
| `MUPI_TRUE_COLOR` | Override truecolor detection with `1`, `0`, or `auto` |
| `MUPI_TUI_ESC_TIMEOUT` | How long to wait after a lone ESC before treating it as Escape, in milliseconds; defaults to `100` over SSH and `10` otherwise. Increase if Alt-key input is misread as Escape |
| `VISUAL`, `EDITOR` | External editor fallback when `externalEditor` is unset |
| `HTTP_PROXY`, `HTTPS_PROXY` | Proxy outbound HTTP requests |

Provider credentials such as `DEEPSEEK_API_KEY`, `OPENROUTER_API_KEY`, and provider-specific configuration are listed in [Providers](providers.md#use-an-api-key-from-the-environment).
