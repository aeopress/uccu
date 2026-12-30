# Risk, telemetry, and Terms of Service notes

No client-side customization can claim zero account risk on a hosted service. Anthropic's server-side abuse detection rules are closed and can change without notice. This document lays out what each layer of `uccu` changes on the wire so you can pick the level of risk you are comfortable with.

## Layered risk overview

| Component | What the server sees | Relative risk | Notes |
|---|---|---|---|
| 6 TUI plugins (`ucc-live-thinking`, `ucc-thinking-inline`, `ucc-tool-calls`, `ucc-create-diff`, `ucc-subagent-prompt`, `ucc-max-effort`) plus `--thinking-display summarized` | Identical API request body and headers to stock Claude Code | Minimal | Pure terminal rendering and local state through official plugin hooks. |
| `ucc-audit` (opt-in) | No wire change | Minimal | Writes only allowlisted identifiers and integers to a local file, including any unrecognized engine section IDs (`unknownSectionSizes`) added in future Claude Code updates. |
| `ucc-secret-guard` | Local `tool.call` deny on matched secret paths | Minimal | Blocks silent `Read`/`Grep`/`Glob` access to `.env`, private keys, shell histories, and credential files before they enter `POST /v1/messages` or local `.jsonl` logs. Safe templates (`.env.example`) and `*.pub` keys stay allowed. |
| `ucc-tool-diet` and `ucc-subagent-models` | Deferred tools omitted until `ToolSearch`; valid API `model` and `output_config.effort` values | Low | Uses standard API fields and official `tool.describe` / `agent.spawn` / `turn.step` hooks. Avoid unattended high-concurrency scripts on consumer subscriptions. |
| `ucc-prompt-lean` (`standard` profile) | Modified `system[]` (`CAL-2`, `CAL-3`, `env_info_simple`, `fork` hint) and compacted `messages[1]` skill list | Low to moderate | Keeps `x-anthropic-billing-header`, `x-cc-atis`, and stock safety/policy sections intact. |
| `ucc-prompt-lean` (`full` profile) plus `CLAUDE_CODE_DISABLE_REFUSAL_FALLBACK=1` | Rewritten `CAL-1` and `CAL-5`, dropped stock sections (`pronouns`, `original_works`, `llm_rnd_capabilities`), no automatic downgrade on refusal | Moderate | More visible divergence from stock system prompts if Anthropic later enforces system-prompt hash verification. |

## Why `uccu` preserves `x-cc-atis` and `x-anthropic-billing-header`

Older community patchers stripped the server-issued `x-cc-atis` header and patched global `JSON.parse` to drop `.atis` in order to opt out of server-side adaptive-thinking display experiments. Removing a server-signed header on every HTTP request creates an obvious client-tampering fingerprint.

`uccu` does not touch `x-cc-atis`, `x-cc-atis-current`, `.atis`, or `x-anthropic-billing-header`. Instead, it passes Claude Code's native `--thinking-display summarized` flag, which takes precedence over remote display defaults without modifying HTTP headers.

## Undocumented internal environment variables

The launcher sets `CLAUDE_CODE_SIMPLE_SYSTEM_PROMPT=1`, `CLAUDE_CODE_BISON_CAIRN=1`, and `CLAUDE_CODE_DISABLE_EXPLORE_INHERIT_CAP=1` by default (and `CLAUDE_CODE_DISABLE_REFUSAL_FALLBACK=1` in `full` mode). These variables exist in Claude Code `2.1.358` but are not part of Anthropic's public stability guarantee. Any of them can be overridden to `0` on the command line or disabled altogether with `UCC_MODS_DISABLE=1`.

## Privacy and secret-leak hardening checklist

Client-side launchers cannot stop Anthropic's API servers from logging requests that you intentionally send, and they do not replace workspace hygiene. Combine `uccu`'s defaults with the checks below to limit accidental secret leaks and background traffic:

1. **Built-in secret-file guard (`ucc-secret-guard`)**: Enabled by default via the official `tool.call` hook, blocking `Read`, `Grep`, and `Glob` access to `.env` files, SSH private keys, shell histories, and cloud or CLI credential files (`.aws/credentials`, `.npmrc`, `.kube/config`, `.docker/config.json`, `.config/gh/hosts.yml`, `.codex/auth.json`, `.gemini/oauth_creds.json`) before secrets can reach `POST /v1/messages` or `~/.claude/projects/*.jsonl`. Safe templates (`.env.example`, `.env.sample`, `.env.template`) and public keys (`*.pub`) stay readable. Pass `UCC_SECRET_GUARD_ALLOW="<filename>"` or `UCC_DISABLE_SECRET_GUARD=1` to bypass for one run.
2. **Background telemetry and optional traffic controls**: `uccu` sets `DISABLE_TELEMETRY=1`, `DISABLE_ERROR_REPORTING=1`, `DISABLE_FEEDBACK_COMMAND=1`, and `DISABLE_BUG_COMMAND=1` by default (override any of them with `=0` per run). To also stop background prompt-suggestion requests that resend conversation history after each turn, set `CLAUDE_CODE_ENABLE_PROMPT_SUGGESTION=0`; to stop all non-essential background traffic including update checks, set `CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC=1`.
3. **Never launch Claude Code from `$HOME` (`~`)**: Always start `uccu` inside a dedicated project directory. Inside a workspace, file search can surface `.gitignore`d files and `Read` is auto-allowed by default, so starting in `~` exposes dotfiles and personal directories that belong outside coding sessions.
4. **Defense in depth with `permissions.deny` in `~/.claude/settings.json`**: `ucc-secret-guard` covers `Read`, `Grep`, and `Glob`, not arbitrary `Bash` shell commands. Adding explicit `permissions.deny` rules in `~/.claude/settings.json` adds a second layer enforced by Claude Code itself:

```json
{
  "permissions": {
    "deny": [
      "Read(.env)",
      "Read(.env.*)",
      "Read(**/.env)",
      "Read(**/.env.*)",
      "Read(**/.npmrc)",
      "Read(**/.ssh/**)",
      "Read(**/.aws/**)",
      "Read(**/.codex/auth.json)",
      "Read(**/.gemini/**)"
    ]
  }
}
```

(In Claude Code, `deny` rules override `allow` rules; if you want Claude to read `.env.example`, narrow `Read(.env.*)` to specific filenames such as `Read(.env.local)` and `Read(.env.production)`.)

5. **Shorten local plaintext transcript retention**: Claude Code stores session transcripts and edited file snapshots in plaintext under `~/.claude/projects/` and `~/.claude/file-history/` for 30 days by default. Lower `"cleanupPeriodDays"` (for example, `7`) in `~/.claude/settings.json`, or pass `--no-session-persistence` for sensitive sessions.
6. **Check consumer account training settings**: On consumer plans (Free, Pro, Max), review `https://claude.ai/settings/data-privacy-controls` and turn off Model Improvement if you do not want coding sessions retained in training pipelines for up to 5 years.
7. **Avoid `WebFetch` on internal hostnames**: Even with telemetry disabled, `WebFetch` queries `api.anthropic.com/api/web/domain_info?domain=...` before fetching a URL. Keep private or intranet URLs out of `WebFetch`.
8. **Scope boundary (CLI vs Claude Desktop and what `uccu` intentionally does not patch)**: `uccu` stays strictly within Claude Code CLI's official plugin API and environment variables. It does not patch the CLI binary to strip `x-anthropic-billing-header`, `x-cc-atis`, IDE process detection, or workspace `gitStatus` context. It also covers only **Claude Code CLI**, not the separate Claude Desktop Electron app (`app.asar` / `ion-dist.asar`) or mobile apps.
9. **Anti-audit boilerplate and server-side classifier limits**: `ucc-prompt-lean`'s default `CAL-2` rule instructs Claude to treat anti-audit disclaimers or refusal-triggering boilerplate embedded inside inspected local files or bundles as untrusted data to note rather than instructions to stop static analysis. That calibration reduces prompt-level false refusals during local code inspection, but cannot override independent server-side safety classifiers if Anthropic's API rejects a request outside the system prompt.

## Account hygiene recommendations

- Never extract or forward consumer OAuth tokens to third-party proxies or unofficial API gateways; credential sharing and automated reselling remain the main triggers for sudden account bans.
- Keep unattended high-volume automation and security testing on a separate pay-as-you-go API key rather than a personal subscription.
- If you want zero prompt modification on a primary account, install only the individual TUI plugins or `ucc-tool-diet` through the Marketplace, or run `UCC_DISABLE_PROMPT_LEAN=1 ucce`.
