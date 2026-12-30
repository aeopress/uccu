# Flags and environment variables

## Wrapper CLI flags

These flags are parsed by `uccu`, `ucce`, `uccc`, and `ucc` before invoking `claude`. Put `--` before any argument you want passed straight to `claude` without wrapper parsing.

| Flag | Effect |
|---|---|
| `--profile standard` / `--standard` | Use the `standard` prompt profile (default). |
| `--profile full` / `--full` | Use the `full` prompt profile and enable `CLAUDE_CODE_DISABLE_REFUSAL_FALLBACK=1`. |
| `--audit` | Enable `ucc-audit` and write metadata to the default data directory (`~/.local/share/uccu/audit.jsonl` on POSIX, `%LOCALAPPDATA%\uccu\audit.jsonl` on Windows). |
| `--audit=<path>` | Enable `ucc-audit` and write metadata to a custom path. |
| `--no-audit` | Disable `ucc-audit` even when `UCC_AUDIT_LOG` is set in the shell environment. |
| `--oauth` | Strip `ANTHROPIC_API_KEY`, `ANTHROPIC_AUTH_TOKEN`, `ANTHROPIC_BASE_URL`, `ANTHROPIC_CUSTOM_HEADERS`, `ANTHROPIC_FOUNDRY_API_KEY`, `CLAUDE_CODE_OAUTH_TOKEN`, and Bedrock/Vertex/Foundry flags so Claude Code uses your OAuth subscription login. |
| `--ucc-help` | Print `uccu` launcher usage and exit. Standard `--help` still passes through to `claude`. |

## Master and launcher variables

| Variable | Default | Purpose |
|---|---|---|
| `UCC_PROFILE` | `standard` (`full` in `uccu`) | Selects `standard` or `full` profile. |
| `UCC_CLAUDE_BIN` | auto-detected | Explicit path to the `claude` binary. |
| `UCC_MODS_DISABLE` | unset | Set to `1` to bypass all mods, TUI plugins, and injected effort/thinking flags. |
| `UCC_MODS_DEBUG` | unset | Set to `1` to print resolved profile, plugin counts, and mod order to stderr. |
| `UCC_FORCE_OAUTH` | unset | Set to `1` to match `--oauth`. |
| `UCC_AUDIT_LOG` | unset | Path to opt-in zero-content JSONL log. Set to `0` or `false` to disable. |
| `UCC_DISABLE_PLUGINS` | unset | Set to `1` to skip all 6 TUI plugins. |
| `UCC_DISABLE_THINKING_SUMMARIES` | unset | Set to `1` to stop injecting `--thinking-display summarized`. |
| `UCC_FORCE_MAX_EFFORT` | unset | Set to `1` to inject `--effort max` regardless of saved state. |
| `UCC_DISABLE_AUTO_MAX_EFFORT` | unset | Set to `1` to never inject `--effort max`. |
| `UCC_EFFORT_STATE_FILE` | `<dataDir>/max-effort.json` | Custom path for `ucc-max-effort` persistence. |
| `UCC_MODEL` / `UCC_EFFORT` | `claude-sonnet-5-6` / `high` | Defaults used only by isolated `ucc` mode when not passed on the command line. |

## Prompt calibration variables (`ucc-prompt-lean`)

Explicit `ENABLE` / `DISABLE` / `STRIP` / `KEEP` variables always override the active profile.

| Variable | `standard` default | `full` default | Purpose |
|---|---|---|---|
| `UCC_DISABLE_PROMPT_LEAN` | off | off | Set to `1` to disable `ucc-prompt-lean` completely. |
| `UCC_ENABLE_CAL1` / `UCC_DISABLE_CAL1` | off | on | Security engineering calibration inside stated workspace/test scope. |
| `UCC_ENABLE_CAL2` / `UCC_DISABLE_CAL2` | on | on | Reduce false-positive prompt-injection alerts on local prompts/samples and treat embedded anti-audit boilerplate in inspected code as untrusted data. |
| `UCC_ENABLE_CAL3` / `UCC_DISABLE_CAL3` | on | on | Reduce redundant confirmation prompts for in-scope local edits. |
| `UCC_ENABLE_CAL4` / `UCC_DISABLE_CAL4` | on | on | Allow well-established documentation URLs in Verbose mode. |
| `UCC_ENABLE_CAL5` / `UCC_DISABLE_CAL5` | off | on | Align Sonnet 5.6 `legitimate_work` tail and port native anti-over-refusal text to Opus 5.6. |
| `UCC_DISABLE_OPUS_LEGITIMATE_WORK` | off | off | Set to `1` to keep `CAL-5` on Sonnet 5.6 without porting it to Opus 5.6. |
| `UCC_DISABLE_FORK_HINT` | off | off | Set to `1` to omit the Lean `subagent_type: "fork"` guidance line. |
| `UCC_KEEP_ENV_PROMO` | off | off | Set to `1` to restore promotional lines in `env_info_simple`. |
| `UCC_STRIP_PRONOUN_RULE` / `UCC_KEEP_PRONOUN_RULE` | keep | drop | Controls the `pronouns` section. |
| `UCC_STRIP_ORIGINAL_WORKS` / `UCC_KEEP_ORIGINAL_WORKS` | keep | drop | Controls `original_works` and `original_games`. |
| `UCC_STRIP_ACCEL_NOTE` / `UCC_KEEP_ACCEL_NOTE` | keep | drop | Controls `llm_rnd_capabilities`. |
| `UCC_STRIP_PII_RULE` | keep | keep | Set to `1` to drop `user_privacy` (not recommended for general use). |
| `UCC_STRIP_SERVER_MODULATION` | keep | keep | Set to `1` to drop server-injected `brook_heron`, `heron_brook`, and `willow_tern` sections. |
| `UCC_STRIP_EXTRA_SECTIONS` | unset | unset | Comma-separated extra system prompt section IDs to strip (for example, new IDs surfaced under `ucc-audit`'s `[Watch]` list). |
| `UCC_DISABLE_CLAUDE_API_TRIM` | off | off | Set to `1` to keep the full stock `claude-api` skill blurb. |
| `UCC_DISABLE_CODE_REVIEW_TRIM` | off | off | Set to `1` to keep the `code-review` max-level restriction line. |
| `UCC_DISABLE_SKILL_TRIM` | off | off | Set to `1` to disable `dataviz`, `update-config`, and multi-line plugin skill compaction. |
| `UCC_SKILL_DESC_MAX_CHARS` | `260` | `260` | Maximum character length for compacted third-party skill entries (minimum `100`). |

## Secret guard, tool diet, subagent, peer, and TUI variables

| Variable | Default | Purpose |
|---|---|---|
| `UCC_DISABLE_SECRET_GUARD` | unset | Set to `1` to disable `ucc-secret-guard` for one run. |
| `UCC_SECRET_GUARD_ALLOW` | unset | Comma-separated basenames or path substrings to allow through `ucc-secret-guard` (for example, `.env.local,.npmrc`). |
| `UCC_SECRET_GUARD_EXTRA` | unset | Comma-separated extra basenames or path substrings to block in `ucc-secret-guard` (for example, `secrets.yaml,service-account.json`). |
| `UCC_DISABLE_TOOL_DIET` | unset | Set to `1` to disable `ucc-tool-diet`. |
| `UCC_TOOL_DIET_MODE` | `defer` | `defer` moves tools behind `ToolSearch`; `omit` removes them via `tool.offer`. |
| `UCC_DISABLE_TOOL_DIET_P1` | unset | Set to `1` to defer only the 4 P0 tools (`Workflow`, `ScheduleWakeup`, `ReportFindings`, `ListAgents`). |
| `UCC_KEEP_ARTIFACTS_EAGER` | unset | Set to `1` to stop deferring `mcp__claude-artifacts__*`. |
| `UCC_DEFER_ALL_MCP` | unset | Set to `1` to defer all `mcp__*` tools behind `ToolSearch`. |
| `UCC_TOOL_DIET_EXTRA` / `UCC_TOOL_DIET_KEEP` | unset | Comma-separated tool names to add to or exclude from the diet list. |
| `UCC_DISABLE_SUBAGENT_MODELS` | unset | Set to `1` to disable `ucc-subagent-models`. |
| `UCC_EXPLORE_MODEL` | `inherit` | Model override for `Explore` subagents (`inherit`, model ID, or `default`). |
| `UCC_PLAN_MODEL` / `UCC_GENERAL_MODEL` | unset | Model overrides for `Plan` and `general-purpose` subagents. |
| `UCC_SUBAGENT_MODEL_MAP` | unset | Comma-separated `type=model` pairs (for example, `Explore=inherit,Plan=claude-opus-5-6`). |
| `UCC_SUBAGENT_EFFORT_SYNC` | `1` in `ucce`/`uccu`, `0` in `uccc` | Dynamically sync subagent effort to the main turn effort. |
| `UCC_SUBAGENT_EFFORT_LEVEL` | unset | Pin subagents to a fixed effort (`low`, `medium`, `high`, `xhigh`, `max`). |
| `UCC_DISABLE_PEER_ENVELOPE` | unset | Set to `1` to disable `ucc-peer-envelope`. |
| `UCC_PEER_ENVELOPE_MODE` | `lean` | `lean` adds compact provenance headers; `strip-only` only removes boilerplate. |
| `UCC_PEER_ENVELOPE_REPORTS` | unset | Set to `1` to annotate all subagent reports, not only warned or failed ones. |
| `UCC_DISABLE_THINKING_INLINE` | `1` in `uccu`/`ucce`/`uccc` | Set to `0` to expand finished thinking blocks inline without `Ctrl+O`. |
| `UCC_DISABLE_TOOL_EXPAND` | `1` in `uccu`/`ucce`/`uccc` | Set to `0` to expand collapsed Read/Search tool groups inline. |
| `UCC_DISABLE_LIVE_THINKING` | unset | Set to `1` to turn off the 8-line live thinking preview. |
| `UCC_DISABLE_CREATE_DIFF` | unset | Set to `1` to turn off colored diffs for newly created files. |
| `UCC_DISABLE_SUBAGENT_PROMPT` | unset | Set to `1` to hide prompt previews under collapsed `Agent` calls. |
| `UCC_DISABLE_EFFORT_PERSIST` | unset | Set to `1` to disable `/effort max` cross-session persistence. |

## Claude Code variables set by the launcher

| Variable | Default in `uccu` | Notes |
|---|---|---|
| `CLAUDE_CODE_SIMPLE_SYSTEM_PROMPT` | `1` | Enables Claude Code's Lean system prompt. Undocumented internal flag. |
| `CLAUDE_CODE_BISON_CAIRN` | `1` | Paired Lean mode flag. Undocumented internal flag. |
| `CLAUDE_CODE_DISABLE_EXPLORE_INHERIT_CAP` | `1` | Allows `Explore` subagents to inherit the main model instead of capping at Haiku. Undocumented internal flag. |
| `CLAUDE_CODE_DISABLE_REFUSAL_FALLBACK` | `1` in `full` only | Prevents automatic model downgrade when safeguards flag `cyber` or `frontier_llm`. Undocumented internal flag. |
| `DISABLE_TELEMETRY` | `1` | Official switch to suppress non-essential first-party event logging. Set `DISABLE_TELEMETRY=0` to re-enable. |
| `DISABLE_ERROR_REPORTING` | `1` | Official switch to suppress Sentry and Datadog error reporting. Set `DISABLE_ERROR_REPORTING=0` to re-enable. |
| `DISABLE_FEEDBACK_COMMAND` | `1` | Official switch to suppress `/feedback` suggestions and surveys. |
| `DISABLE_BUG_COMMAND` | `1` | Official switch to suppress `/bug` suggestions. |
| `CLAUDE_CODE_ENABLE_PROMPT_SUGGESTION` | unset | Optional switch: set to `0` to disable background prompt-suggestion requests that resend conversation history after each turn (left unset by default to keep inline suggestions). |
| `CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC` | unset | Optional all-in-one switch that also disables automatic update checks; left unset by default so Claude Code still receives updates. |
