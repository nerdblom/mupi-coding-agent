#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

# Check for --no-env flag
NO_ENV=false
ARGS=()
for arg in "$@"; do
  if [[ "$arg" == "--no-env" ]]; then
    NO_ENV=true
  else
    ARGS+=("$arg")
  fi
done

if [[ "$NO_ENV" == "true" ]]; then
  # Unset API keys (see packages/ai/src/env-api-keys.ts)
  unset DEEPSEEK_API_KEY
  unset XAI_API_KEY
  unset OPENROUTER_API_KEY
  unset ZAI_API_KEY
  unset ZAI_CODING_CN_API_KEY
  unset MISTRAL_API_KEY
  unset MINIMAX_API_KEY
  unset MINIMAX_CN_API_KEY
  unset MOONSHOT_API_KEY
  unset KIMI_API_KEY
  unset META_API_KEY
  unset XIAOMI_API_KEY
  unset XIAOMI_TOKEN_PLAN_CN_API_KEY
  unset XIAOMI_TOKEN_PLAN_AMS_API_KEY
  unset XIAOMI_TOKEN_PLAN_SGP_API_KEY
  unset QWEN_TOKEN_PLAN_API_KEY
  unset QWEN_TOKEN_PLAN_TEAM_API_KEY
  unset QWEN_TOKEN_PLAN_CN_API_KEY
  unset QWEN_TOKEN_PLAN_TEAM_CN_API_KEY
  unset QWEN_TOKEN_PLAN_INDIVIDUAL_API_KEY
  unset QWEN_TOKEN_PLAN_INDIVIDUAL_CN_API_KEY
  unset GH_TOKEN
  unset GITHUB_TOKEN
  echo "Running without API keys..."
fi

# --import takes a module specifier, so pass the resolver as a file URL (raw paths break on #, ?, %).
RESOLVER_URL="$(node -p 'require("node:url").pathToFileURL(process.argv[1]).href' "$SCRIPT_DIR/packages/coding-agent/src/experimental/source-resolver.ts")"
node --import "$RESOLVER_URL" "$SCRIPT_DIR/packages/coding-agent/src/cli.ts" ${ARGS[@]+"${ARGS[@]}"}
