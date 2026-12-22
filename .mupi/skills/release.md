---
name: release
description: Prepare, publish, verify, and recover mupi releases. Use for release preparation, local release smoke tests, publishing, and failed release CI.
---

# Releasing mupi

Run repository commands from the repo root (two directories above this skill), unless instructed otherwise.

A release is a GitHub Release on `nerdblom/mupi-coding-agent` with standalone binaries (`mupi-<platform>.tar.gz|zip`) and a `SHA256SUMS` file. The npm packages (`@nerdblom/mupi-schema`, `@nerdblom/mupi-ai`, `@nerdblom/mupi-tui`, `@nerdblom/mupi-agent-core`, `@nerdblom/mupi-coding-agent`; never `@nerdblom/mupi-evals`) are published manually, in that order, with `npm publish --access public` from each `packages/<dir>`. There is no hosted version marker or announcement.

**Lockstep versioning**: all packages share one version; every release updates all together. `patch` = fixes + additions, `minor` = breaking changes. No major releases.

1. **Update CHANGELOGs**: ask the user whether they ran the `/cl` prompt on the latest commit on `main`. If not, they must run `/cl` first to audit and update each package's `[Unreleased]` section before releasing.

2. **Local smoke test**: build a standalone binary for the current platform and test it from outside the repo (so it can't resolve workspace files). Valid platforms: `darwin-arm64`, `darwin-x64`, `linux-x64`, `linux-arm64`, `windows-x64`, `windows-arm64`.
   ```bash
   ./scripts/build-binaries.sh --platform linux-x64 --out /tmp/mupi-local-release
   cd /tmp

   /tmp/mupi-local-release/linux-x64/mupi --help
   /tmp/mupi-local-release/linux-x64/mupi --version
   /tmp/mupi-local-release/linux-x64/mupi --list-models
   /tmp/mupi-local-release/linux-x64/mupi -p "Say exactly: ok"
   /tmp/mupi-local-release/linux-x64/mupi
   ```
   Verify startup, model/account listing, interactive startup, and at least one real prompt with the intended default provider. The bare command starts interactive mode; run it in tmux, submit a prompt, and wait for the model reply before considering the interactive smoke test passed. Failures are release blockers unless the user explicitly accepts the risk.

   Load and follow [interactive-testing.md](interactive-testing.md) for the tmux workflow. Start the release binary from `/tmp`, not the repo root.

   `npm run release:local` additionally packs the workspace packages into tarballs and installs them into isolated directories. Its helper script still names the shims `pi`; check that it works before relying on it.

3. **Run the release script**:
   ```bash
   MUPI_ALLOW_LOCKFILE_CHANGE=1 npm_config_min_release_age=0 npm run release:patch    # fixes + additions
   MUPI_ALLOW_LOCKFILE_CHANGE=1 npm_config_min_release_age=0 npm run release:minor    # breaking changes
   ```
   If the test suite already passed and only fails from machine load, `MUPI_RELEASE_SKIP_TESTS=1` skips `./test.sh` in the release script; checks and the packed install check still run. Use it only with the user's approval.

   Use `npm_config_min_release_age=0` only for the release command. The repo's normal npm age gate can otherwise block the release lockfile refresh when the current workspace package version was published recently. Review any lockfile or install lock diffs the release creates before push.

   The release script bumps all package versions, updates changelogs, regenerates the install lock, runs `npm run check`, builds, runs `./test.sh` and the packed install check, commits `Release vX.Y.Z`, adds fresh `## [Unreleased]` changelog sections, commits `Add [Unreleased] section for next cycle`, and pushes `main`. It does not create the tag. Do not rerun the release script for the same version.

4. **Publish with the release branch**: push `main` to the `release` branch:
   ```bash
   git push origin main:release
   ```
   This triggers `.github/workflows/release.yml` (it can also be started with `workflow_dispatch`). The workflow stamps the version (the package version, or the latest release's patch version plus one when the package version is not newer), builds all six binaries, smoke-tests the Linux x64 binary's `--version`, writes `SHA256SUMS`, and creates the GitHub Release `vX.Y.Z` with generated notes. The tag is created by that last step.

5. **Verify**: check the workflow run and the release:
   ```bash
   gh run list --workflow release.yml --limit 3
   gh release view --json tagName,assets --jq '{tag: .tagName, assets: [.assets[].name]}'
   ```
   All six archives and `SHA256SUMS` must be present. The repository is private, so `mupi update` and the startup version check need `GITHUB_TOKEN` or `GH_TOKEN` in the environment; confirm `mupi update --self` from an older binary picks up the new release.

6. **If the workflow fails**: inspect the failed job. The release is created in the last step, so a failure earlier leaves no tag and no release; fix the cause on `main` and push `main:release` again, or rerun the workflow. If `gh release create` itself succeeded but the assets are wrong, delete the release and its tag (`gh release delete vX.Y.Z --cleanup-tag`) only with the user's approval, then rerun. Do not rerun `npm run release:patch` or `npm run release:minor` for the same version.
