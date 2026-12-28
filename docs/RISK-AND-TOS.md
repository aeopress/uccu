# Risk, telemetry, and Terms of Service notes

No client-side customization can claim zero account risk on a hosted service. Anthropic's server-side abuse detection rules are closed and can change without notice. This document lays out what each layer of `uccu` changes on the wire so you can pick the level of risk you are comfortable with.

## Layered risk overview

| Component | What the server sees | Relative risk | Notes |
|---|---|---|---|
| 6 TUI plugins (`ucc-live-thinking`, `ucc-thinking-inline`, `ucc-tool-calls`, `ucc-create-diff`, `ucc-subagent-prompt`, `ucc-max-effort`) plus `--thinking-display summarized` | Identical API request body and headers to stock Claude Code | Minimal | Pure terminal rendering and local state through official plugin hooks. |
| `ucc-audit` (opt-in) | No wire change | Minimal | Writes only allowlisted identifiers and integers to a local file. |
| `ucc-tool-diet` and `ucc-subagent-models` | Deferred tools omitted until `ToolSearch`; valid API `model` and `output_config.effort` values | Low | Uses standard API fields and official `tool.describe` / `agent.spawn` / `turn.step` hooks. Avoid unattended high-concurrency scripts on consumer subscriptions. |
| `ucc-prompt-lean` (`standard` profile) | Modified `system[]` (`CAL-2`, `CAL-3`, `env_info_simple`, `fork` hint) and compacted `messages[1]` skill list | Low to moderate | Keeps `x-anthropic-billing-header`, `x-cc-atis`, and stock safety/policy sections intact. |
| `ucc-prompt-lean` (`full` profile) plus `CLAUDE_CODE_DISABLE_REFUSAL_FALLBACK=1` | Rewritten `CAL-1` and `CAL-5`, dropped stock sections (`pronouns`, `original_works`, `llm_rnd_capabilities`), no automatic downgrade on refusal | Moderate | More visible divergence from stock system prompts if Anthropic later enforces system-prompt hash verification. |

## Why `uccu` preserves `x-cc-atis` and `x-anthropic-billing-header`

Older community patchers stripped the server-issued `x-cc-atis` header and patched global `JSON.parse` to drop `.atis` in order to opt out of server-side adaptive-thinking display experiments. Removing a server-signed header on every HTTP request creates an obvious client-tampering fingerprint.

`uccu` does not touch `x-cc-atis`, `x-cc-atis-current`, `.atis`, or `x-anthropic-billing-header`. Instead, it passes Claude Code's native `--thinking-display summarized` flag, which takes precedence over remote display defaults without modifying HTTP headers.

## Undocumented internal environment variables

The launcher sets `CLAUDE_CODE_SIMPLE_SYSTEM_PROMPT=1`, `CLAUDE_CODE_BISON_CAIRN=1`, and `CLAUDE_CODE_DISABLE_EXPLORE_INHERIT_CAP=1` by default (and `CLAUDE_CODE_DISABLE_REFUSAL_FALLBACK=1` in `full` mode). These variables exist in Claude Code `2.1.358` but are not part of Anthropic's public stability guarantee. Any of them can be overridden to `0` on the command line or disabled altogether with `UCC_MODS_DISABLE=1`.

## Account hygiene recommendations

- Never extract or forward consumer OAuth tokens to third-party proxies or unofficial API gateways; credential sharing and automated reselling remain the main triggers for sudden account bans.
- Keep unattended high-volume automation and security testing on a separate pay-as-you-go API key rather than a personal subscription.
- If you want zero prompt modification on a primary account, install only the individual TUI plugins or `ucc-tool-diet` through the Marketplace, or run `UCC_DISABLE_PROMPT_LEAN=1 ucce`.
