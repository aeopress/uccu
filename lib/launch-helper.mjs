#!/usr/bin/env node
/**
 * launch-helper.mjs - Cross-platform launch argument and wrapper flag resolver for uccu.
 *
 * Computes extra CLI arguments (--effort, --thinking-display, --plugin-dir) for stock
 * Claude Code without modifying ~/.claude/settings.json or CLAUDE_CODE_PLUGIN_DIRS.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const PACKAGE_VERSION = "0.2.1";
export const PACKAGE_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
export const DEFAULT_MODS_ROOT = join(PACKAGE_ROOT, "mods");
export const DEFAULT_TUI_PLUGINS_ROOT = join(PACKAGE_ROOT, "plugins");

// ucc-audit MUST come first (index 0) so it sits as the outermost onion layer
// and measures post-transform prompt/skill/tool sizes after ucc-prompt-lean and ucc-tool-diet.
export const MOD_SPECS = [
  { id: "ucc-audit", disableEnv: "UCC_DISABLE_AUDIT" },
  { id: "ucc-secret-guard", disableEnv: "UCC_DISABLE_SECRET_GUARD" },
  { id: "ucc-prompt-lean", disableEnv: "UCC_DISABLE_PROMPT_LEAN" },
  { id: "ucc-tool-diet", disableEnv: "UCC_DISABLE_TOOL_DIET" },
  { id: "ucc-subagent-models", disableEnv: "UCC_DISABLE_SUBAGENT_MODELS" },
  { id: "ucc-peer-envelope", disableEnv: "UCC_DISABLE_PEER_ENVELOPE" },
];

export const TUI_PLUGIN_SPECS = [
  { id: "ucc-thinking-inline", disableEnv: "UCC_DISABLE_THINKING_INLINE" },
  { id: "ucc-live-thinking", disableEnv: "UCC_DISABLE_LIVE_THINKING" },
  { id: "ucc-tool-calls", disableEnv: "UCC_DISABLE_TOOL_EXPAND" },
  { id: "ucc-create-diff", disableEnv: "UCC_DISABLE_CREATE_DIFF" },
  { id: "ucc-subagent-prompt", disableEnv: "UCC_DISABLE_SUBAGENT_PROMPT" },
  { id: "ucc-max-effort", disableEnv: "UCC_DISABLE_EFFORT_PERSIST" },
];

const SUBCMDS = new Set([
  "-v", "-V", "--version", "-h", "--help",
  "auth", "doctor", "plugin", "plugins", "mcp",
  "update", "upgrade", "install", "migrate-installer",
  "setup-token", "config", "agents", "sandbox",
]);

export function resolveDataDir(env = process.env, home = homedir(), platform = process.platform) {
  const e = env || {};
  if (e.XDG_DATA_HOME) return join(e.XDG_DATA_HOME, "uccu");
  if (platform === "win32" && e.LOCALAPPDATA) return join(e.LOCALAPPDATA, "uccu");
  const h = e.HOME || e.USERPROFILE || home || "";
  return h ? join(h, ".local", "share", "uccu") : "";
}

export function resolveStateFilePath(env = process.env, home = homedir(), platform = process.platform) {
  const e = env || {};
  if (e.UCC_EFFORT_STATE_FILE) return e.UCC_EFFORT_STATE_FILE;
  const dir = resolveDataDir(e, home, platform);
  return dir ? join(dir, "max-effort.json") : "";
}

export function resolveDefaultAuditLogPath(env = process.env, home = homedir(), platform = process.platform) {
  const dir = resolveDataDir(env, home, platform);
  return dir ? join(dir, "audit.jsonl") : "";
}

export function resolveSettingsFilePath(env = process.env, home = homedir()) {
  const e = env || {};
  const cfgDir = e.CLAUDE_CONFIG_DIR || (e.HOME || e.USERPROFILE || home ? join(e.HOME || e.USERPROFILE || home, ".claude") : "");
  return cfgDir ? join(cfgDir, "settings.json") : "";
}

/**
 * Strips uccu-specific wrapper flags before passing remaining arguments to claude.
 * Stops parsing wrapper flags once "--" is encountered.
 */
export function parseWrapperArgs(rawArgs = []) {
  const cliArgs = [];
  let profile = null;
  let auditMode = null; // null = unset, false = --no-audit, true = --audit (default path), string = --audit=<path>
  let forceOauth = false;
  let showUccHelp = false;
  let passthrough = false;

  for (let i = 0; i < rawArgs.length; i++) {
    const a = rawArgs[i];
    if (passthrough) {
      cliArgs.push(a);
      continue;
    }
    if (a === "--") {
      passthrough = true;
      cliArgs.push(a);
      continue;
    }
    if (a === "--ucc-help") {
      showUccHelp = true;
      continue;
    }
    if (a === "--full") {
      profile = "full";
      continue;
    }
    if (a === "--standard") {
      profile = "standard";
      continue;
    }
    if (a === "--profile" && rawArgs[i + 1]) {
      const val = rawArgs[++i].trim().toLowerCase();
      if (val === "full" || val === "standard") profile = val;
      continue;
    }
    if (a.startsWith("--profile=")) {
      const val = a.slice(10).trim().toLowerCase();
      if (val === "full" || val === "standard") profile = val;
      continue;
    }
    if (a === "--audit") {
      auditMode = true;
      continue;
    }
    if (a.startsWith("--audit=")) {
      auditMode = a.slice(8).trim() || true;
      continue;
    }
    if (a === "--no-audit") {
      auditMode = false;
      continue;
    }
    if (a === "--oauth") {
      forceOauth = true;
      continue;
    }
    cliArgs.push(a);
  }

  return { cliArgs, profile, auditMode, forceOauth, showUccHelp };
}

export function isInfoOrSubcmd(cliArgs) {
  const args = cliArgs || [];
  if (args.length > 0 && SUBCMDS.has(args[0])) return true;
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === "-v" || a === "-V" || a === "--version" || a === "-h" || a === "--help") return true;
  }
  return false;
}

export function isHeadless(cliArgs) {
  const args = cliArgs || [];
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (
      a === "-p" || a === "--print" || a === "--bg" || a === "--background" ||
      a === "--output-format" || a.startsWith("--output-format=")
    ) {
      return true;
    }
  }
  return false;
}

export function hasBare(cliArgs) {
  return (cliArgs || []).includes("--bare");
}

export function hasExplicitModel(cliArgs) {
  const args = cliArgs || [];
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === "--model" || a.startsWith("--model=")) return true;
  }
  return false;
}

export function hasExplicitEffort(cliArgs, env) {
  if (env && env.CLAUDE_CODE_EFFORT_LEVEL) return true;
  const args = cliArgs || [];
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === "--effort" || a.startsWith("--effort=")) return true;
  }
  return false;
}

export function hasExplicitThinkingDisplay(cliArgs) {
  const args = cliArgs || [];
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (
      a === "--thinking-display" || a.startsWith("--thinking-display=") ||
      a === "--thinking=disabled"
    ) {
      return true;
    }
    if (a === "--thinking" && args[i + 1] === "disabled") return true;
  }
  return false;
}

export function extractSettingsEffortSignature(settingsJsonStr) {
  if (typeof settingsJsonStr !== "string" || !settingsJsonStr) return "";
  try {
    const obj = JSON.parse(settingsJsonStr);
    if (!obj || typeof obj !== "object") return "";
    const snap = {
      effortLevel: typeof obj.effortLevel === "string" ? obj.effortLevel : null,
      models: {},
    };
    if (obj.modelSettings && typeof obj.modelSettings === "object") {
      for (const k of Object.keys(obj.modelSettings).sort()) {
        const entry = obj.modelSettings[k];
        if (entry && typeof entry === "object" && typeof entry.effortLevel === "string") {
          snap.models[k] = entry.effortLevel;
        }
      }
    }
    return JSON.stringify(snap);
  } catch (_) {
    return "";
  }
}

export function decideLaunchMaxEffort(variant, cliArgs, env, persistedState, currentSettingsSig) {
  const e = env || {};
  if (
    e.UCC_MODS_DISABLE === "1" ||
    e.UCC_PRELOAD_DISABLE === "1" ||
    e.UCC_DISABLE_AUTO_MAX_EFFORT === "1"
  ) {
    return { splice: false, nextState: null };
  }
  if (isInfoOrSubcmd(cliArgs) || hasBare(cliArgs) || hasExplicitEffort(cliArgs, e)) {
    return { splice: false, nextState: null };
  }
  if (e.UCC_FORCE_MAX_EFFORT === "1") {
    return { splice: true, nextState: null };
  }
  if (e.UCC_DISABLE_EFFORT_PERSIST === "1") {
    return { splice: false, nextState: null };
  }

  if (persistedState && typeof persistedState === "object" && typeof persistedState.active === "boolean") {
    if (!persistedState.active) {
      return { splice: false, nextState: null };
    }
    if (
      typeof persistedState.settingsSig === "string" &&
      currentSettingsSig &&
      persistedState.settingsSig !== currentSettingsSig
    ) {
      return {
        splice: false,
        nextState: {
          active: false,
          effort: "settings-drift",
          source: "drift-detect",
          settingsSig: currentSettingsSig,
        },
      };
    }
    if (typeof persistedState.settingsSig !== "string" && currentSettingsSig) {
      return {
        splice: true,
        nextState: { ...persistedState, settingsSig: currentSettingsSig },
      };
    }
    return { splice: true, nextState: null };
  }

  return { splice: false, nextState: null };
}

export function shouldSpliceThinkingDisplay(cliArgs, env) {
  const e = env || {};
  if (
    e.UCC_MODS_DISABLE === "1" ||
    e.UCC_PRELOAD_DISABLE === "1" ||
    e.UCC_DISABLE_THINKING_SUMMARIES === "1"
  ) {
    return false;
  }
  if (isInfoOrSubcmd(cliArgs) || hasBare(cliArgs) || hasExplicitThinkingDisplay(cliArgs)) {
    return false;
  }
  return true;
}

function collectAlreadyPassedPluginDirs(cliArgs) {
  const already = new Set();
  const args = cliArgs || [];
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--plugin-dir" && args[i + 1]) already.add(resolve(args[i + 1]));
    else if (args[i].startsWith("--plugin-dir=")) already.add(resolve(args[i].slice(13)));
  }
  return already;
}

export function resolveActiveMods(cliArgs, env, existsFn = existsSync, modsRoot = DEFAULT_MODS_ROOT) {
  const e = env || {};
  if (e.UCC_MODS_DISABLE === "1" || e.UCC_PRELOAD_DISABLE === "1") return [];
  if (isInfoOrSubcmd(cliArgs) || hasBare(cliArgs)) return [];
  const root = e.UCC_MODS_DIR || modsRoot;
  if (!root) return [];

  const already = collectAlreadyPassedPluginDirs(cliArgs);
  const dirs = [];
  for (const spec of MOD_SPECS) {
    if (e[spec.disableEnv] === "1") continue;
    if (spec.id === "ucc-audit") {
      const logVal = (e.UCC_AUDIT_LOG || "").trim();
      if (!logVal || logVal === "0" || logVal === "false") continue;
    }
    const full = resolve(join(root, spec.id));
    if (already.has(full)) continue;
    if (typeof existsFn === "function" && !existsFn(full)) continue;
    dirs.push(full);
  }
  return dirs;
}

export function resolveActiveTuiPlugins(
  cliArgs,
  env,
  isTTY,
  existsFn = existsSync,
  pluginsRoot = DEFAULT_TUI_PLUGINS_ROOT
) {
  const e = env || {};
  if (e.UCC_MODS_DISABLE === "1" || e.UCC_PRELOAD_DISABLE === "1" || e.UCC_DISABLE_PLUGINS === "1") {
    return [];
  }
  if (!isTTY || isHeadless(cliArgs) || isInfoOrSubcmd(cliArgs) || hasBare(cliArgs)) return [];
  const root = e.UCC_PLUGINS_DIR || pluginsRoot;
  if (!root) return [];

  const already = collectAlreadyPassedPluginDirs(cliArgs);
  const dirs = [];
  for (const spec of TUI_PLUGIN_SPECS) {
    if (e[spec.disableEnv] === "1") continue;
    const full = resolve(join(root, spec.id));
    if (already.has(full)) continue;
    if (typeof existsFn === "function" && !existsFn(full)) continue;
    dirs.push(full);
  }
  return dirs;
}

export function resolveLaunchPlan({
  variant = "standard",
  cliArgs = [],
  env = process.env,
  isTTY = false,
  homeDir = homedir(),
  platform = process.platform,
  existsFn = existsSync,
  readFileFn = (p) => readFileSync(p, "utf8"),
  writeFileFn = (p, data) => {
    mkdirSync(dirname(p), { recursive: true });
    writeFileSync(p, data);
  },
  modsRoot = DEFAULT_MODS_ROOT,
  pluginsRoot = DEFAULT_TUI_PLUGINS_ROOT,
} = {}) {
  const extraArgs = [];
  const infoSubcmd = isInfoOrSubcmd(cliArgs);
  const statePath = resolveStateFilePath(env, homeDir, platform);
  const settingsPath = resolveSettingsFilePath(env, homeDir);

  let persistedState = null;
  let settingsSig = "";
  if (!infoSubcmd && !hasBare(cliArgs)) {
    if (statePath && existsFn(statePath)) {
      try { persistedState = JSON.parse(readFileFn(statePath)); } catch (_) {}
    }
    if (settingsPath && existsFn(settingsPath)) {
      try { settingsSig = extractSettingsEffortSignature(readFileFn(settingsPath)); } catch (_) {}
    }
  }

  const effortDecision = decideLaunchMaxEffort(variant, cliArgs, env, persistedState, settingsSig);
  if (effortDecision.nextState && statePath) {
    try { writeFileFn(statePath, JSON.stringify(effortDecision.nextState) + "\n"); } catch (_) {}
  }
  if (effortDecision.splice) {
    extraArgs.push("--effort", "max");
  }

  const splicedThinking = shouldSpliceThinkingDisplay(cliArgs, env);
  if (splicedThinking) {
    extraArgs.push("--thinking-display", "summarized");
  }

  const mods = resolveActiveMods(cliArgs, env, existsFn, modsRoot);
  for (const d of mods) {
    extraArgs.push("--plugin-dir", d);
  }

  const tuiPlugins = resolveActiveTuiPlugins(cliArgs, env, isTTY, existsFn, pluginsRoot);
  for (const d of tuiPlugins) {
    extraArgs.push("--plugin-dir", d);
  }

  return {
    extraArgs,
    splicedEffort: effortDecision.splice,
    splicedThinking,
    mods,
    tuiPlugins,
    nextState: effortDecision.nextState,
  };
}
