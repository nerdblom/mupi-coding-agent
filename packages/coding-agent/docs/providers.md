# Providers

Built-in providers connect with an API key or, where supported, an OAuth account sign-in.

Use `/login [provider]` to see the methods a provider supports. To use a subscription plan you already pay for, see [Subscriptions](subscriptions.md).

## Authenticate interactively

Run `/login` and select a provider. mupi guides you through its OAuth or API-key flow and saves the resulting credential in [`auth.json`](configuration.md#agent-directory).

On a remote or headless machine, an OAuth callback may not reach the local process. When prompted, paste the final redirect URL or authorization code back into mupi.

Run `/logout` and select a provider to remove its stored credential. This does not unset environment variables, remove authentication from `models.json`, or revoke the credential at the provider.

`auth.json` can contain API keys and OAuth tokens. Keep it private and do not commit it.

## Use an API key from the environment

Environment variables are useful in CI and anywhere mupi should not store the key. Set the variable before starting mupi:

```bash
export DEEPSEEK_API_KEY=sk-...
mupi
```

| Provider | Environment variable |
|---|---|
| DeepSeek | `DEEPSEEK_API_KEY` |
| OpenRouter | `OPENROUTER_API_KEY` |
| Moonshot AI (Global and China) | `MOONSHOT_API_KEY` |
| Kimi For Coding | `KIMI_API_KEY` |
| ZAI Coding Plan (Global) | `ZAI_API_KEY` |
| ZAI Coding Plan (China) | `ZAI_CODING_CN_API_KEY` |
| Qwen Token Plan Team | `QWEN_TOKEN_PLAN_TEAM_API_KEY` |
| Qwen Token Plan Team (China) | `QWEN_TOKEN_PLAN_TEAM_CN_API_KEY` |
| Qwen Token Plan Individual | `QWEN_TOKEN_PLAN_INDIVIDUAL_API_KEY` |
| Qwen Token Plan Individual (China) | `QWEN_TOKEN_PLAN_INDIVIDUAL_CN_API_KEY` |
| Xiaomi MiMo | `XIAOMI_API_KEY` |
| Xiaomi MiMo Token Plan (China) | `XIAOMI_TOKEN_PLAN_CN_API_KEY` |
| Xiaomi MiMo Token Plan (Amsterdam) | `XIAOMI_TOKEN_PLAN_AMS_API_KEY` |
| Xiaomi MiMo Token Plan (Singapore) | `XIAOMI_TOKEN_PLAN_SGP_API_KEY` |
| Mistral | `MISTRAL_API_KEY` |
| xAI | `XAI_API_KEY` |
| Meta | `META_API_KEY` |
| MiniMax | `MINIMAX_API_KEY` |
| MiniMax (China) | `MINIMAX_CN_API_KEY` |

The plan-specific providers above are described under [Subscriptions](subscriptions.md).

## Load an API key from a command

To use a secret manager without writing the resolved key to disk, set a provider's `key` in `auth.json` to a command prefixed with `!`:

```json
{
  "deepseek": {
    "type": "api_key",
    "key": "!security find-generic-password -ws 'deepseek'"
  }
}
```

mupi runs the command when the key is first needed and caches its standard output for the process lifetime. Empty output, a timeout, or a nonzero exit leaves the key unresolved: `/login` shows the provider as `stored key did not resolve`. To retry, for example after signing in to the secret manager, enter the same `!command` again in `/login`, or restart mupi.

## OpenRouter

Authenticate with `/login openrouter` or `OPENROUTER_API_KEY`.

With a key, mupi lists only the OpenRouter chat models that key may use, with the key's context size, max output, and prices. These come from OpenRouter's `/models/user` endpoint and reflect guardrails and provider restrictions set in OpenRouter.

mupi refreshes the list in the background at startup in interactive mode, when `/model` opens, and after `/login`, unless `MUPI_OFFLINE` is set. The last list is saved and used offline and in `mupi -p`. After switching keys outside `/login`, the previous key's list stays until the next refresh.

Regional endpoints filter models to their region. To use one, set the base URL in [`models.json`](models.md#configure-a-compatible-endpoint):

```json
{
  "providers": {
    "openrouter": { "baseUrl": "https://us.openrouter.ai/api/v1" }
  }
}
```

If the base URL rejects the key at `/models/user` or does not have that endpoint, for example a proxy configured as the OpenRouter base URL, mupi lists every OpenRouter model.

## Other compatible endpoints

Any OpenAI-compatible endpoint can be added under `providers` in [`models.json`](models.md#configure-a-compatible-endpoint) with `api: "openai-completions"`, a `baseUrl`, and its models. MiniMax-compatible endpoints can use `api: "anthropic-messages"`, and xAI/Meta-compatible endpoints `api: "openai-responses"`.
