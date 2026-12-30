#!/usr/bin/env node
/**
 * run-claude.mjs - Cross-platform Claude Code launcher core for uccu / ucce / uccc / ucc.
 *
 * Variants:
 *   - full (uccu)     : complete mode + full profile default (equivalent to ucce --full)
 *   - complete (ucce) : standard mode + dynamic subagent effort sync (UCC_SUBAGENT_EFFORT_SYNC=1)
 *   - standard (uccc) : preserves user/project/local settings and CLAUDE_CODE_PLUGIN_DIRS
 *   - isolated (ucc)  : clean sandboxed test session (--safe-mode, empty settings/MCP)
 *
 * Profiles (--profile standard|full, or UCC_PROFILE):
 *   - standard (default) : efficiency/diet + TUI + CAL-2/CAL-3 + fork hint + env promo trim
 *   - full (--full)      : adds CAL-1, CAL-5, section drops (pronouns/original_works/llm_rnd),
 *                          and CLAUDE_CODE_DISABLE_REFUSAL_FALLBACK=1
 */
import { existsSync, accessSync, constants as fsConstants } from "node:fs";
import { spawn } from "node:child_process";
import { homedir } from "node:os";
import { delimiter, join } from "node:path";
import {
  PACKAGE_VERSION,
  parseWrapperArgs,
  resolveDefaultAuditLogPath,
  resolveLaunchPlan,
  hasExplicitModel,
  hasExplicitEffort,
  isInfoOrSubcmd,
  DEFAULT_MODS_ROOT,
  DEFAULT_TUI_PLUGINS_ROOT,
} from "./launch-helper.mjs";

const OAUTH_STRIP_ENV_KEYS = [
  "ANTHROPIC_API_KEY",
  "ANTHROPIC_AUTH_TOKEN",
  "ANTHROPIC_BASE_URL",
  "ANTHROPIC_CUSTOM_HEADERS",
  "ANTHROPIC_FOUNDRY_API_KEY",
  "CLAUDE_CODE_OAUTH_TOKEN",
  "CLAUDE_CODE_USE_BEDROCK",
  "CLAUDE_CODE_USE_VERTEX",
  "CLAUDE_CODE_USE_FOUNDRY",
];

const ISOLATED_KEEP_ENV_KEYS = [
  "PATH", "HOME", "USERPROFILE", "HOMEDRIVE", "HOMEPATH",
  "USER", "USERNAME", "LOGNAME", "SHELL", "COMSPEC", "SystemRoot",
  "TMPDIR", "TEMP", "TMP", "LANG", "LC_ALL", "TERM", "COLORTERM",
  "XDG_DATA_HOME", "XDG_CONFIG_HOME", "LOCALAPPDATA", "APPDATA",
  "HTTP_PROXY", "HTTPS_PROXY", "NO_PROXY", "http_proxy", "https_proxy", "no_proxy",
  "NODE_EXTRA_CA_CERTS", "SSL_CERT_FILE",
];

function isExecutable(p, platform) {
  try {
    if (!existsSync(p)) return false;
    if (platform === "win32") return true;
    accessSync(p, fsConstants.X_OK);
    return true;
  } catch (_) {
    return false;
  }
}

export function findClaudeBinary(
  env = process.env,
  { existsFn = null, homeDir = homedir(), platform = process.platform } = {}
) {
  const check = existsFn || ((p) => isExecutable(p, platform));
  const e = env || {};
  if (e.UCC_CLAUDE_BIN && check(e.UCC_CLAUDE_BIN)) {
    return e.UCC_CLAUDE_BIN;
  }

  const names = platform === "win32" ? ["claude.exe", "claude.cmd", "claude"] : ["claude"];
  const pathVal = e.PATH || e.Path || "";
  if (pathVal) {
    for (const dir of pathVal.split(delimiter)) {
      if (!dir) continue;
      for (const name of names) {
        const cand = join(dir, name);
        if (check(cand)) return cand;
      }
    }
  }

  const home = e.HOME || e.USERPROFILE || homeDir || "";
  const fallbacks =
    platform === "win32"
      ? [
          e.LOCALAPPDATA ? join(e.LOCALAPPDATA, "Programs", "claude", "claude.exe") : "",
          home ? join(home, ".local", "bin", "claude.exe") : "",
        ]
      : [
          home ? join(home, ".local", "bin", "claude") : "",
          "/opt/homebrew/bin/claude",
          "/usr/local/bin/claude",
        ];

  for (const cand of fallbacks) {
    if (cand && check(cand)) return cand;
  }
  return platform === "win32" ? "claude.exe" : "claude";
}

export function formatUsage(commandName) {
  return [
    `${commandName} (uccu v${PACKAGE_VERSION}) - zero-binary-patch Claude Code launcher`,
    "",
    "Usage:",
    `  ${commandName} [uccu-flags] [claude-code-args...]`,
    "",
    "uccu wrapper flags (stripped before calling claude; pass -- to stop parsing):",
    "  --profile standard|full   Select ucc-prompt-lean profile (default: standard)",
    "  --full                    Shorthand for --profile full",
    "  --standard                Shorthand for --profile standard",
    "  --audit[=<path>]          Enable zero-content metadata logging (opt-in)",
    "  --no-audit                Disable metadata logging even if UCC_AUDIT_LOG is set",
    "  --oauth                   Strip provider/API-key env vars to force OAuth login",
    "  --ucc-help                Show this launcher help (claude --help still passes through)",
    "",
    "Variants:",
    "  uccu       Full mode (equivalent to ucce --full; --standard overrides)",
    "  ucce       Complete mode (uccc + dynamic subagent effort sync, standard profile)",
    "  uccc       Standard mode (keeps user/project/local settings and plugins)",
    "  ucc        Isolated test mode (--safe-mode, empty settings/MCP)",
    "  ucc-audit  Summarize an opt-in audit.jsonl log",
  ].join("\n");
}

function setDefault(envObj, key, fallback) {
  if (envObj[key] === undefined || envObj[key] === "") {
    envObj[key] = fallback;
  }
}

export function buildExecutionSpec({
  variant = "standard",
  rawArgs = [],
  env = process.env,
  isTTY = Boolean(process.stdout && process.stdout.isTTY),
  homeDir = homedir(),
  platform = process.platform,
  existsFn = existsSync,
  readFileFn,
  writeFileFn,
  modsRoot = DEFAULT_MODS_ROOT,
  pluginsRoot = DEFAULT_TUI_PLUGINS_ROOT,
} = {}) {
  const parsed = parseWrapperArgs(rawArgs);
  const srcEnv = env || {};

  if (parsed.showUccHelp) {
    const commandName =
      variant === "isolated" ? "ucc" : variant === "full" ? "uccu" : variant === "complete" ? "ucce" : "uccc";
    return { showHelp: true, commandName };
  }

  const defaultProfile = variant === "full" ? "full" : "standard";
  const envProfileRaw = (srcEnv.UCC_PROFILE || "").trim().toLowerCase();
  const envProfile =
    envProfileRaw === "full" ? "full" : envProfileRaw === "standard" ? "standard" : null;
  const profile = parsed.profile || envProfile || defaultProfile;

  const forceOauth = parsed.forceOauth || srcEnv.UCC_FORCE_OAUTH === "1";

  // Build child environment
  let childEnv;
  if (variant === "isolated") {
    childEnv = {};
    for (const k of ISOLATED_KEEP_ENV_KEYS) {
      if (srcEnv[k] !== undefined) childEnv[k] = srcEnv[k];
    }
    for (const [k, v] of Object.entries(srcEnv)) {
      if (
        k.startsWith("UCC_") ||
        k.startsWith("DISABLE_") ||
        k.startsWith("CLAUDE_CODE_") ||
        (!forceOauth && k.startsWith("ANTHROPIC_"))
      ) {
        childEnv[k] = v;
      }
    }
    if (forceOauth) {
      for (const k of OAUTH_STRIP_ENV_KEYS) delete childEnv[k];
    }
    delete childEnv.CLAUDE_CODE_SAFE_MODE;
    delete childEnv.CLAUDE_CODE_SIMPLE;
  } else {
    childEnv = { ...srcEnv };
    if (forceOauth) {
      for (const k of OAUTH_STRIP_ENV_KEYS) delete childEnv[k];
    }
    delete childEnv.CLAUDE_CODE_SAFE_MODE;
    delete childEnv.CLAUDE_CODE_SIMPLE;
  }

  // Profile & core restrained defaults (always overridable by user env)
  childEnv.UCC_PROFILE = profile;
  setDefault(childEnv, "CLAUDE_CODE_SIMPLE_SYSTEM_PROMPT", "1");
  setDefault(childEnv, "CLAUDE_CODE_BISON_CAIRN", "1");
  setDefault(childEnv, "CLAUDE_CODE_DISABLE_EXPLORE_INHERIT_CAP", "1");
  setDefault(childEnv, "DISABLE_TELEMETRY", "1");
  setDefault(childEnv, "DISABLE_ERROR_REPORTING", "1");
  setDefault(childEnv, "DISABLE_FEEDBACK_COMMAND", "1");
  setDefault(childEnv, "DISABLE_BUG_COMMAND", "1");

  // Refusal fallback suppression is enabled by default only in full profile
  if (profile === "full") {
    setDefault(childEnv, "CLAUDE_CODE_DISABLE_REFUSAL_FALLBACK", "1");
  }

  // Audit logging is strictly opt-in (--audit or explicit UCC_AUDIT_LOG)
  if (parsed.auditMode === false) {
    delete childEnv.UCC_AUDIT_LOG;
  } else if (typeof parsed.auditMode === "string") {
    childEnv.UCC_AUDIT_LOG = parsed.auditMode;
  } else if (parsed.auditMode === true) {
    childEnv.UCC_AUDIT_LOG = resolveDefaultAuditLogPath(childEnv, homeDir, platform);
  }

  // Collapse finished thinking & tool groups by default (live 8-line thinking remains active)
  if (variant !== "isolated") {
    setDefault(childEnv, "UCC_DISABLE_THINKING_INLINE", "1");
    setDefault(childEnv, "UCC_DISABLE_TOOL_EXPAND", "1");
  }

  // Subagent effort sync: on by default for ucce (complete) and uccu (full), off for uccc/ucc
  if (childEnv.UCC_SUBAGENT_EFFORT_SYNC === undefined) {
    if (childEnv.UCC_SUBAGENT_MAX_EFFORT !== undefined) {
      childEnv.UCC_SUBAGENT_EFFORT_SYNC = childEnv.UCC_SUBAGENT_MAX_EFFORT;
    } else {
      childEnv.UCC_SUBAGENT_EFFORT_SYNC = variant === "complete" || variant === "full" ? "1" : "0";
    }
  }

  // Compose base args for variant
  const infoSubcmd = isInfoOrSubcmd(parsed.cliArgs);
  const isolatedBaseArgs = [];
  if (variant === "isolated" && !infoSubcmd) {
    isolatedBaseArgs.push(
      "--safe-mode",
      "--setting-sources", "",
      "--strict-mcp-config",
      "--mcp-config", '{"mcpServers":{}}'
    );
    if (!hasExplicitModel(parsed.cliArgs)) {
      isolatedBaseArgs.push("--model", childEnv.UCC_MODEL || "claude-sonnet-5-6");
    }
    if (!hasExplicitEffort(parsed.cliArgs, childEnv)) {
      isolatedBaseArgs.push("--effort", childEnv.UCC_EFFORT || "high");
    }
  }

  const effectiveCliArgs = [...isolatedBaseArgs, ...parsed.cliArgs];
  const plan = resolveLaunchPlan({
    variant: variant === "isolated" ? "standard" : variant === "full" ? "complete" : variant,
    cliArgs: effectiveCliArgs,
    env: childEnv,
    isTTY,
    homeDir,
    platform,
    existsFn,
    readFileFn,
    writeFileFn,
    modsRoot,
    pluginsRoot,
  });

  const finalArgs =
    variant === "isolated" || infoSubcmd
      ? [...plan.extraArgs, ...effectiveCliArgs]
      : [...plan.extraArgs, "--setting-sources", "user,project,local", ...parsed.cliArgs];

  return {
    showHelp: false,
    variant,
    profile,
    args: finalArgs,
    env: childEnv,
    plan,
  };
}

export function runClaude(variant, rawArgs = process.argv.slice(2)) {
  const spec = buildExecutionSpec({
    variant,
    rawArgs,
    env: process.env,
    isTTY: Boolean(process.stdout && process.stdout.isTTY),
  });

  if (spec.showHelp) {
    console.log(formatUsage(spec.commandName));
    process.exit(0);
  }

  if (spec.env.UCC_MODS_DEBUG === "1" || spec.env.UCC_PRELOAD_DEBUG === "1") {
    process.stderr.write(
      `__UCCU_READY__ version=${PACKAGE_VERSION} variant=${spec.variant} profile=${spec.profile} ` +
      `splicedEffort=${spec.plan.splicedEffort} splicedThinking=${spec.plan.splicedThinking} ` +
      `mods=${spec.plan.mods.length} tuiPlugins=${spec.plan.tuiPlugins.length}\n` +
      `__UCCU_MODS_ORDER__ ${spec.plan.mods.map((m) => m.split(/[\\/]/).pop()).join(",")}\n`
    );
  }

  const claudeBin = findClaudeBinary(spec.env);
  const child = spawn(claudeBin, spec.args, {
    env: spec.env,
    stdio: "inherit",
  });

  child.on("error", (err) => {
    if (err && err.code === "ENOENT") {
      console.error(`uccu: could not find "${claudeBin}". Install Claude Code or set UCC_CLAUDE_BIN.`);
      process.exit(127);
    }
    console.error(`uccu: failed to launch claude: ${err.message}`);
    process.exit(1);
  });

  child.on("exit", (code, signal) => {
    if (signal) {
      process.kill(process.pid, signal);
    } else {
      process.exit(code ?? 0);
    }
  });
}
