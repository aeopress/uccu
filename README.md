![uccu: source-available plugin suite for Claude Code](assets/cover.png)

# uccu

[![License: Apache-2.0-NC](https://img.shields.io/badge/License-Apache--2.0--NC-red.svg)](LICENSE)
![Claude Code 2.1.358 verified](https://img.shields.io/badge/Claude%20Code-2.1.358%20verified-D97757.svg)
![Node.js >= 20](https://img.shields.io/badge/Node.js-%E2%89%A520-339933.svg)
![No binary patching](https://img.shields.io/badge/Binary%20Patch-None-2563EB.svg)

English | [繁體中文](README.zh-TW.md) | [日本語](README.ja.md)

**uccu** is a plugin suite and cross-platform launcher for Claude Code that leaves the `claude` binary and your `settings.json` untouched:

- Reduce fixed context overhead by ~27% out of the box without breaking the prompt cache (`breaksPromptCache: false`), saving 3,800 to 12,000+ tokens per new chat depending on your skills and tools.
- Keep local secrets out of API requests by blocking silent `Read`, `Grep`, and `Glob` access to `.env` files, SSH private keys, shell histories, and cloud or CLI credentials before they enter `POST /v1/messages`. Your local scripts, `ssh` commands, `.env.example`, and `*.pub` keys keep working normally.
- Show a rolling preview of up to 8 lines of Claude's thinking summaries above the terminal spinner, and clear it automatically once the reply starts.
- Cut down unnecessary confirmation prompts and false warnings by default. Run `uccu` (or `ucce --full`) for full prompt calibration, fewer false refusals, and no silent model downgrade after a refusal.
- Use official environment variables to disable non-essential client telemetry, error reporting, and prompts to give feedback or report bugs. Use the opt-in `--audit` mode to inspect character counts, cache token ratios, and server modulation lengths locally.
- Keep `Explore` subagents on your main model. With `ucce` and `uccu`, subagents also match the main turn's effort level.

`uccu` uses Claude Code's official `--plugin-dir` flag, plugin hooks API, and Marketplace format. Verified against stock Claude Code `2.1.358`: all 12 plugins pass `claude plugin validate --strict --json` with zero errors, zero warnings, and `breaksPromptCache: false`, and `UCC_MODS_DISABLE=1` turns every plugin off for any single run.

## Quick start

Requirements: Node.js 20 or newer and an installed `claude` CLI.

### Option 1: full launcher (macOS, Linux, Windows)

Clone the repository and install the `uccu`, `ucce`, `uccc`, `ucc`, and `ucc-audit` commands:

```bash
git clone https://github.com/aeopress/uccu.git
cd uccu

# macOS / Linux (creates symlinks in ~/.local/bin)
./install.sh

# Windows or any platform with npm
npm link
```

Launch Claude Code with your normal settings and plugins preserved:

```bash
# Standard mode (context diet, live thinking summaries, fewer extra confirmations)
uccc

# Effort-sync mode (standard profile, same as uccc but syncs subagent effort automatically)
ucce

# Full calibration mode (shortcut for `ucce --full`: applies the full prompt profile and disables refusal fallback)
uccu

# Enable local metadata logging without recording message content
ucce --audit
ucc-audit
```

### Option 2: install individual plugins via Marketplace

If you only want a single plugin (for example, live thinking or tool deferral) without the wrapper CLI, register the repository as a Claude Code plugin marketplace:

```bash
claude plugin marketplace add aeopress/uccu
```

(You can also pass a local checkout path such as `/path/to/uccu`.)

Then enable any plugin from `/plugin` inside Claude Code. Note that Marketplace installs do not set launcher environment variables or enforce plugin ordering; use the CLI launcher when you want the full bundle.

## What is included

### Functional mods (`mods/`)

| Plugin | Role | Default state |
|---|---|---|
| `ucc-secret-guard` | Blocks silent `Read`, `Grep`, and `Glob` access to `.env` files, SSH private keys, shell histories, and cloud/CLI credential files before secrets reach `POST /v1/messages` (allows `.env.example` and `*.pub`). | On |
| `ucc-prompt-lean` | Compacts `skill_listing`, trims promotional lines in `env_info_simple`, restores the Lean `fork` subagent hint, and calibrates prompt sections by profile. | On (`standard` profile) |
| `ucc-tool-diet` | Marks low-use, high-footprint built-in tools (14 tools in P0 and P1) and `mcp__claude-artifacts__*` as deferred behind `ToolSearch`. All deferred tools remain available on demand. | On |
| `ucc-subagent-models` | Forces `Explore` subagents to inherit the parent model, supports per-type model routing, and syncs subagent effort to the main turn effort in `ucce` and `uccu`. | On (sync on in `ucce` / `uccu`) |
| `ucc-peer-envelope` | Wraps inbound peer messages and flagged subagent reports in a short provenance header so the main agent treats them as leads to verify rather than reasons to stop. | On |
| `ucc-audit` | Logs allowlisted metadata only (character counts, tool names, cache token ratios, server modulation lengths) to a local JSONL file. Never records prompts, replies, file paths, or secrets. | Off (opt-in via `--audit`) |

### Terminal UI plugins (`plugins/`)

| Plugin | Role | Default state |
|---|---|---|
| `ucc-live-thinking` | Streams an 8-line rolling preview of in-flight thinking summaries above the terminal spinner. | On in TTY |
| `ucc-thinking-inline` | Keeps finished thinking-only blocks expanded inline instead of requiring `Ctrl+O`. | Off by default (`UCC_DISABLE_THINKING_INLINE=0` to enable) |
| `ucc-tool-calls` | Expands collapsed Read and Search tool groups inline. | Off by default (`UCC_DISABLE_TOOL_EXPAND=0` to enable) |
| `ucc-create-diff` | Shows files created by `Write` as native colored diffs. | On in TTY |
| `ucc-subagent-prompt` | Shows a 7-line prompt preview under collapsed `Agent` calls. | On in TTY |
| `ucc-max-effort` | Persists manual `/effort max` choices across sessions without writing to `settings.json`, and automatically resets if `settings.json` changes. | On in TTY |

## Two profiles: standard and full

The `full` profile includes all `standard` rules plus additional system-prompt edits.

| Behavior | `standard` (default) | `full` (`--full` or `UCC_PROFILE=full`) |
|---|---|---|
| `skill_listing` compaction (`claude-api`, `dataviz`, `update-config`, `code-review`, verbose plugin descriptions) | On | On |
| Restore `subagent_type: "fork"` hint in Lean mode | On | On |
| Trim product promotion lines in `env_info_simple` (keeps model IDs and `/fast`) | On | On |
| `CAL-2` (reduce false-positive injection alerts on local prompts and samples) | On | On |
| `CAL-3` (avoid redundant chat confirmations for in-scope local edits) | On | On |
| `CAL-1` (adjust how Claude responds to security engineering requests within the stated workspace or test scope) | Off | On |
| `CAL-5` (calibrate Sonnet 5.6 `legitimate_work` tail and port native anti-over-refusal guidance to Opus 5.6 main sessions) | Off | On |
| Drop `pronouns`, `original_works`, `original_games`, and `llm_rnd_capabilities` | Off | On |
| Set `CLAUDE_CODE_DISABLE_REFUSAL_FALLBACK=1` | Off | On |

Every rule can also be toggled individually through environment variables. See [docs/FLAGS.md](docs/FLAGS.md) for the full table.

## Commands and usage

| Command | Purpose |
|---|---|
| `uccu` | Full mode shortcut: identical to `ucce --full` (uses the `full` prompt profile, disables refusal fallback, and syncs subagent effort). To use the `standard` profile for a single run, run `uccu --standard` or `UCC_PROFILE=standard uccu`. |
| `ucce` | Effort-sync mode (`standard` profile by default): same as `uccc`, plus automatic subagent effort sync. |
| `uccc` | Daily driver (`standard` profile) with your existing user, project, and local settings plus `CLAUDE_CODE_PLUGIN_DIRS`. |
| `ucc` | Isolated test session (`--safe-mode`, empty settings and MCP config, minimal environment). |
| `ucc-audit [path]` | Prints a summary report from an opt-in `audit.jsonl` file. |

Wrapper flags (parsed before passing remaining flags to `claude`; pass `--` to stop wrapper parsing):

```bash
ucce --profile full         # Enable full prompt calibration (same as --full)
ucce --profile standard     # Force standard profile (same as --standard)
ucce --audit                # Log metadata only (no message content) to the default data dir
ucce --audit=/tmp/a.jsonl   # Log metadata to a custom path
ucce --no-audit             # Disable audit logging even if UCC_AUDIT_LOG is set
ucce --oauth                # Strip API-key/Bedrock/Vertex/Foundry env vars for OAuth login
ucce --ucc-help             # Show uccu wrapper help (claude --help still passes through)
```

To keep finished thinking blocks expanded after each turn for a session:

```bash
UCC_DISABLE_THINKING_INLINE=0 ucce
```

To bypass every `uccu` mod and TUI plugin for one run:

```bash
UCC_MODS_DISABLE=1 ucce
```

## Defaults and privacy

- `uccu` never modifies the `claude` executable and does not set `DISABLE_AUTOUPDATER=1` by default, so Claude Code still receives updates normally.
- `ucc-audit` stays unloaded unless you pass `--audit` or set `UCC_AUDIT_LOG`. `ucc-max-effort` only writes `max-effort.json` after you manually run `/effort`.
- `uccu`, `ucce`, and `uccc` leave `ANTHROPIC_API_KEY`, Bedrock, Vertex, and Foundry environment variables intact unless you pass `--oauth` or set `UCC_FORCE_OAUTH=1`.
- The launcher sets `DISABLE_TELEMETRY=1`, `DISABLE_ERROR_REPORTING=1`, `DISABLE_FEEDBACK_COMMAND=1`, and `DISABLE_BUG_COMMAND=1` by default. Override any of them per session, for example `DISABLE_TELEMETRY=0 ucce`. See [docs/RISK-AND-TOS.md](docs/RISK-AND-TOS.md) for a secret-leak and privacy hardening checklist (including opting out of background prompt suggestions with `CLAUDE_CODE_ENABLE_PROMPT_SUGGESTION=0`).
- `uccu` leaves `x-cc-atis`, `x-cc-atis-current`, and `x-anthropic-billing-header` untouched.

## Verification

Run the zero-dependency unit tests anywhere with Node.js 20+:

```bash
npm test
```

Run the end-to-end verification suite:

```bash
npm run verify
```

It validates the Marketplace and all 12 plugins in strict mode, then mocks the API on `127.0.0.1` to test both `standard` and `full` profiles. It also checks byte-for-byte cache consistency across turns, verifies `ucc-secret-guard` `.env` blocking and `ToolSearch` on-demand loading, and starts all 12 plugins together in an interactive PTY. It makes zero external network requests, uses zero API quota, and does not touch `~/.claude`.

## Risks and terms

`uccu` relies on Claude Code's local plugin hooks API and several undocumented `CLAUDE_CODE_*` environment variables (`CLAUDE_CODE_SIMPLE_SYSTEM_PROMPT`, `CLAUDE_CODE_BISON_CAIRN`, `CLAUDE_CODE_DISABLE_EXPLORE_INHERIT_CAP`, and in `full` mode `CLAUDE_CODE_DISABLE_REFUSAL_FALLBACK`). These flags can change or stop working in future Claude Code releases. Modifying client-sent prompts on consumer OAuth subscriptions may violate Anthropic's Terms of Service; Anthropic's server-side checks are undocumented and may change without notice. Read [docs/RISK-AND-TOS.md](docs/RISK-AND-TOS.md) and [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) before using `uccu` or `--full` on a primary subscription account.

## Credits and license

`uccu` builds on ideas from earlier Claude Code prompt-tuning projects:

- [yelban/unnerfcc](https://github.com/yelban/unnerfcc) for the original un-nerf thesis and prompt calibration research.
- [Piebald-AI/tweakcc](https://github.com/Piebald-AI/tweakcc) and [skrabe/tweakcc-fixed](https://github.com/skrabe/tweakcc-fixed) for pioneering Claude Code inspection and patching.
- [skrabe/lobotomized-claude-code](https://github.com/skrabe/lobotomized-claude-code) for minimal prompt engineering lessons.
- [BenIsLegit/tweakcc-system-prompts-unnerfed](https://github.com/BenIsLegit/tweakcc-system-prompts-unnerfed) and [roman01la's gist](https://gist.github.com/roman01la/483d1db15043018096ac3babf5688881) for the original idea behind the prompt changes.

Licensed under the [Apache 2.0 + NO CLAUDE License](LICENSE) ([Apache-2.0-NC](https://github.com/ThomsenDrake/Apache-2.0-NC)): Apache 2.0-style source-available terms for everyone except Anthropic, PBC. This repository redistributes no Anthropic binaries and no bulk extracted system prompts.
