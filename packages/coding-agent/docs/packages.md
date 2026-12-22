# Local resource bundles

mupi reads resources from disk. Install, update and remove extensions and their dependencies with your own tools. Startup and `/reload` never run npm or Git to manage extensions.

For example, install a reviewed package in your agent directory. Replace the example name and version with the package you use.

```bash
cd ~/.mupi/agent
npm install --ignore-scripts --save-exact @example/mupi-tools@1.0.0
```

Add the local directory to `~/.mupi/agent/settings.json`. A local Git checkout works the same way.

```json
{
  "packages": ["./node_modules/@example/mupi-tools", "./checkouts/my-tools"]
}
```

Project settings in `.mupi/settings.json` apply only in trusted projects. For a single run use `mupi -e ./local-package` from your working directory.

## Migration

Replace npm and Git sources with local paths. Replace filter objects with explicit paths in `extensions`, `skills`, `prompts` or `themes` to keep loading only selected resources. Remove entries from settings before deleting files.

Relative local paths resolve from the settings file that contains them. A file path loads one extension. A directory follows normal package discovery rules.

## Create a package

The simplest package uses conventional directories:

```text
my-mupi-package/
├── package.json
├── extensions/
├── skills/
├── prompts/
└── themes/
```

Without a `pi` manifest, mupi discovers TypeScript and JavaScript extensions, skill directories, Markdown prompts, and JSON themes from those directories.

Use an explicit manifest when resources live elsewhere or need filtering:

```json
{
  "name": "my-mupi-package",
  "pi": {
    "extensions": ["./src/extension.ts"],
    "skills": ["./resources/skills"],
    "prompts": ["./resources/prompts/*.md"],
    "themes": ["./resources/themes/*.json"]
  }
}
```

Paths are relative to the package root. Arrays accept glob patterns and exclusions. List dot-prefixed or symlinked resource roots directly when traversal through a glob would not discover them.

## Declare dependencies

Install runtime dependencies in the local package directory.

mupi supplies these packages to extensions and skills:

- `@nerdblom/mupi-ai`
- `@nerdblom/mupi-agent-core`
- `@nerdblom/mupi-coding-agent`
- `@nerdblom/mupi-tui`
- `typebox`

Declare host-provided packages in `peerDependencies` with a `"*"` range. Avoid bundling them.
