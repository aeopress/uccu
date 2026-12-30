# Architecture

## Why zero binary patching

Earlier Claude Code patchers unpacked the Bun single-file executable, rewrote bundled JavaScript strings, rebuilt Mach-O or ELF segments with `node-lief`, and re-signed the binary. Starting with Bun AOT bytecode builds (Claude Code `2.1.346+`), that workflow breaks easily across minor releases, requires re-patching after every auto-update, and forces repositories to mirror thousands of Anthropic prompt files.

`uccu` replaces binary surgery with Claude Code's official `--plugin-dir` hooks SDK. All 12 plugins run against stock `claude` binaries, pass `claude plugin validate --strict --json`, and survive automatic updates as long as the public hook contracts hold.

## Hook onion ordering

Claude Code runs plugin hooks in nested onion order based on the sequence of `--plugin-dir` flags. The first plugin wraps the rest.

`lib/launch-helper.mjs` enforces this exact order in `MOD_SPECS`:

1. `ucc-audit` (only loaded when `--audit` or `UCC_AUDIT_LOG` is set)
2. `ucc-secret-guard`
3. `ucc-prompt-lean`
4. `ucc-tool-diet`
5. `ucc-subagent-models`
6. `ucc-peer-envelope`

Placing `ucc-audit` at index 0 guarantees that its `await next(e)` return values reflect the post-transform sizes produced by `ucc-prompt-lean` and `ucc-tool-diet`, not the unmodified stock sizes.

## Prompt cache stability

Prompt caching breaks if a hook alters `system[]`, `tools[]`, or `messages[1]` non-deterministically between turns. Every `uccu` hook follows three rules:

1. Keep transforms deterministic: prompt calibration, section drops, skill compaction, and tool deferral depend only on environment flags and static inputs, never on timestamps or per-turn counters.
2. Preserve section scope ordering: `ucc-prompt-lean` keeps `shared` sections ahead of `session` sections so Anthropic's shared prefix stays cacheable.
3. Verify with both static and live checks: `npm run verify` checks `breaksPromptCache: false` from `claude plugin validate --strict` and byte-for-byte identity of `system[]`, `tools[]`, and `messages[0..1]` across multi-turn loopback runs.

## Cross-platform launcher

`bin/{uccu,ucce,uccc,ucc,ucc-audit}.mjs` are pure Node.js ESM entrypoints with zero external dependencies:

- `lib/launch-helper.mjs` parses `uccu` wrapper flags, resolves `XDG_DATA_HOME` / `LOCALAPPDATA` / `~/.local/share/uccu`, checks `settings.json` effort drift against `max-effort.json`, injects `--thinking-display summarized`, and assembles ordered `--plugin-dir` flags.
- `lib/run-claude.mjs` locates the `claude` binary dynamically via `UCC_CLAUDE_BIN`, `PATH`, or common platform locations, builds the child environment according to the chosen variant (`full`, `complete`, `standard`, `isolated`) and profile (`standard`, `full`), and spawns `claude` with inherited stdio.
- `lib/audit-summary.mjs` aggregates opt-in JSONL logs into per-tool and per-skill footprint tables ranked by overhead relative to actual call counts.

Because the launcher never edits `~/.claude/settings.json` or overwrites `CLAUDE_CODE_PLUGIN_DIRS`, any existing user plugins coexist cleanly alongside `uccu`.
