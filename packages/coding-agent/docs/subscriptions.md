# Subscriptions

Several providers let you use mupi with a plan you already pay for, instead of paying per use through their API. Usage counts against the plan's limits.

mupi connects to a plan in one of two ways, depending on the provider:

- Sign in with your account: mupi opens a browser page, or shows a code to enter on the provider's site.
- Use an API key from the plan: you create a key for the plan on the provider's site and give it to mupi.

The [table below](#supported-subscriptions) shows which way each plan uses.

## Sign in with your account

In mupi, run `/login`, choose **Sign in with an account**, then pick the subscription.

mupi opens a browser page, or shows a code to enter on the provider's site. After you sign in, mupi saves the credential in [`auth.json`](configuration.md#agent-directory) and renews it on its own while the provider allows it. Then pick a model with `/model`. The models of each subscription carry its provider ID as a tag, for example `[kimi-coding]`.

On a remote or headless machine, open the sign-in link on any machine with a browser. If the browser cannot reach mupi afterwards, paste the final URL from the browser's address bar (or the code it shows) into mupi.

To sign out, run `/logout`. This removes the credential from this machine only. It does not cancel access at the provider; use the provider's account settings for that.

## Use the plan's API key

Create an API key for the plan on the provider's site. Some providers give plans their own keys, separate from pay-per-use keys; use the plan's key.

In mupi, run `/login`, choose **Sign in with an API key**, pick the plan, and paste the key. mupi saves it in [`auth.json`](configuration.md#agent-directory).

## Supported subscriptions

| Subscription | Provider ID | Connect with |
|---|---|---|
| [Kimi Code](#kimi-code) | `kimi-coding` | Sign in or API key |
| [Meta Muse](#meta-muse) | `meta` | Sign in |
| [SuperGrok or X Premium](#supergrok-or-x-premium) | `xai` | Sign in |
| [Z.AI GLM Coding Plan](#zai-glm-coding-plan) | `zai`, `zai-coding-cn` | API key |
| [Qwen Token Plan](#qwen-token-plan) | `qwen-token-plan`, `qwen-token-plan-individual` and their `-cn` variants | API key |
| [Xiaomi MiMo Token Plan](#xiaomi-mimo-token-plan) | `xiaomi-token-plan-ams`, `xiaomi-token-plan-sgp`, `xiaomi-token-plan-cn` | API key |

Each provider decides which plans include API use, which models you get, and how much. Check the provider's own terms.

### Kimi Code

Run `/login kimi-coding` and choose **Sign in with Kimi Code**. mupi shows a code to enter on kimi.com. Or use the API key from your Kimi Code membership: `/login kimi-coding`, **Sign in with an API key**, or set `KIMI_API_KEY`.

### Meta Muse

Run `/login meta` and choose **Sign in with Meta**. mupi shows a code to enter on meta.com. Meta's sign-in cannot be renewed automatically: when it ends, mupi asks you to sign in again.

### SuperGrok or X Premium

Run `/login xai` and choose **Sign in with SuperGrok or X Premium**. mupi shows a code to enter on x.ai.

### Z.AI GLM Coding Plan

Create a key for the GLM Coding Plan (not a pay-per-use key). Use `zai` with `ZAI_API_KEY` for the global service, or `zai-coding-cn` with `ZAI_CODING_CN_API_KEY` for the China service.

### Qwen Token Plan

Token Plan comes in a Personal and a Team edition. Outside China it is sold on [QwenCloud](https://docs.qwencloud.com/token-plan/overview); in China, on Alibaba Cloud Model Studio. After subscribing, generate the plan's own API key on the Token Plan page (QwenCloud keys start with `sk-sp-`). Pay-per-use keys do not work. Pick the provider for your edition and where you bought the plan:

| Plan | Provider ID | Environment variable |
|---|---|---|
| Team | `qwen-token-plan` | `QWEN_TOKEN_PLAN_TEAM_API_KEY` |
| Team (China) | `qwen-token-plan-cn` | `QWEN_TOKEN_PLAN_TEAM_CN_API_KEY` |
| Personal | `qwen-token-plan-individual` | `QWEN_TOKEN_PLAN_INDIVIDUAL_API_KEY` |
| Personal (China) | `qwen-token-plan-individual-cn` | `QWEN_TOKEN_PLAN_INDIVIDUAL_CN_API_KEY` |

### Xiaomi MiMo Token Plan

After subscribing, copy the plan's API key from the [Token Plan page](https://platform.xiaomimimo.com/#/console/plan-manage) (it starts with `tp-`, or `ttp-` for team plans). Pay-per-use keys (`sk-`) do not work. The same page shows your plan's Base URL; pick the provider whose region matches it:

| Region | Provider ID | Environment variable |
|---|---|---|
| Europe (`token-plan-ams`) | `xiaomi-token-plan-ams` | `XIAOMI_TOKEN_PLAN_AMS_API_KEY` |
| Singapore (`token-plan-sgp`) | `xiaomi-token-plan-sgp` | `XIAOMI_TOKEN_PLAN_SGP_API_KEY` |
| China (`token-plan-cn`) | `xiaomi-token-plan-cn` | `XIAOMI_TOKEN_PLAN_CN_API_KEY` |
