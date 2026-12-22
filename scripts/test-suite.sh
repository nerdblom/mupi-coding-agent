#!/usr/bin/env bash
# Runs one of CI's test suites: coding-agent (that workspace's tests), or other (the scripts' tests
# and every other workspace, so new packages are tested without editing the workflow).
set -euo pipefail

suite="${1:?usage: scripts/test-suite.sh <coding-agent|other>}"
if [[ "$suite" != other ]]; then
	exec npm run test --workspace "packages/$suite"
fi
args=()
for dir in packages/*/; do
	case "$dir" in packages/coding-agent/) continue ;; esac
	args+=(--workspace "${dir%/}")
done
npm run test:scripts
npm run test --if-present "${args[@]}"
