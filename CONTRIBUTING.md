# Contributing to mupi

mupi is a personal, privately hosted fork of the pi coding agent. It is not accepting outside contributions. This file describes how to work on it.

## Principles

- Keep the core minimal. Features that do not belong in the core should be extensions.
- Understand every change you make. AI-assisted code is fine; code nobody can explain is not.
- If you use an agent, run it from the repository root so it picks up `AGENTS.md`. It must follow the rules in that file.

## Development setup

```bash
npm install --ignore-scripts
npm run build
```

Before committing:

```bash
npm run check   # format, lint, type check (does not run tests)
./test.sh       # non-e2e tests for packages/*
```

Both must pass. Do not run the full vitest suite directly: it includes e2e tests that need provider credentials.

## Code style

`AGENTS.md` is the authority. The essentials:

- No `any` unless unavoidable, no inline or dynamic imports, erasable TypeScript syntax only.
- Do not hardcode key checks; add defaults to the keybinding tables.
- Add changelog entries under `## [Unreleased]` in the affected `packages/*/CHANGELOG.md`.
- Commit messages: `{feat,fix,docs}[(ai,tui,agent,coding-agent)]: <message>`.

## Licensing

The project is MIT licensed; see `LICENSE`, which keeps the original copyright notice.
