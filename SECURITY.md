# Security Policy

## Supported versions

Only the latest release on `main` is actively maintained.

| Version | Supported |
| --- | --- |
| `0.2.x` | Yes |
| `< 0.2.0` | No |

## Scope and boundaries

`uccu` is a local plugin suite and launcher built strictly on Claude Code CLI's official `--plugin-dir` hooks API and environment variables.

- **In scope**:
  - `ucc-secret-guard` path-matching bypasses (for example, path traversal, Windows/POSIX separator normalization bugs, or high-risk default credential files missed on `Read`, `Grep`, or `Glob`).
  - `ucc-audit` zero-content invariant violations (any case where prompt text, replies, file paths, or secrets enter `audit.jsonl`).
  - Launcher command-injection, environment-stripping (`--oauth`), or cross-platform shell-safety issues in `bin/`, `lib/`, or `install.sh`.
- **Out of scope**:
  - Arbitrary shell commands executed through `Bash` (`ucc-secret-guard` intentionally does not hook `Bash`; use Claude Code's own `permissions.deny` and OS sandboxing for shell-level isolation).
  - Claude Desktop (`app.asar` / `ion-dist.asar`), Claude mobile apps, or Anthropic's server-side classifiers and API logging. See [docs/RISK-AND-TOS.md](docs/RISK-AND-TOS.md) for the full boundary and hardening checklist.

## Reporting a vulnerability

- **Sensitive bypasses or security bugs**: Use GitHub's private vulnerability reporting (**Security** tab -> **Report a vulnerability**), if enabled on this repository, or open a minimal issue requesting a private channel without posting working exploit details or real secrets.
- **Non-sensitive missing secret filenames or false positives**: Use the [`ucc-secret-guard` pattern issue template](.github/ISSUE_TEMPLATE/secret-guard-pattern.yml) with generic filenames only. Never include real API keys, tokens, or private key material.
