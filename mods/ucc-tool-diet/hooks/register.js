// ucc-tool-diet — Official Mod for Claude Code (uccu)
// Default mode ("defer"): moves P0 + P1 zero-call high-footprint built-in tools
// and claude-artifacts MCP tools behind ToolSearch via tool.describe({ isDeferred: true }),
// saving ~45–65 KB upfront while keeping 100% of tools loadable on demand via ToolSearch.
// Optional UCC_TOOL_DIET_MODE=omit hides them via tool.offer({ isOffered: false }).

const P0_TARGETS = [
  "Workflow",
  "ScheduleWakeup",
  "ReportFindings",
  "ListAgents",
];

// Wave 2 high-footprint built-in tools (~31 KB combined)
const P1_TARGETS = [
  "Monitor",
  "RemoteTrigger",
  "SendMessage",
  "EndConversation",
  "EnterWorktree",
  "ExitWorktree",
  "SendToProject",
  "SendToProjectContext",
  "SavePlugin",
  "PushNotification",
];

const ARTIFACTS_MCP_PREFIX = "mcp__claude-artifacts__";

function parseCsvSet(raw) {
  const out = new Set();
  if (typeof raw !== "string" || !raw.trim()) return out;
  const parts = raw.split(",");
  for (let i = 0; i < parts.length; i++) {
    const item = parts[i].trim();
    if (item) out.add(item);
  }
  return out;
}

async function readDietConfig($) {
  const modsOff = (await $.env.get("UCC_MODS_DISABLE")) === "1";
  const preloadOff = (await $.env.get("UCC_PRELOAD_DISABLE")) === "1";
  const dietOff = (await $.env.get("UCC_DISABLE_TOOL_DIET")) === "1";
  if (modsOff || preloadOff || dietOff) {
    return { mode: "off", targets: new Set(), keep: new Set(), deferArtifactsMcp: false, deferAllMcp: false };
  }

  const rawMode = ((await $.env.get("UCC_TOOL_DIET_MODE")) || "defer").trim().toLowerCase();
  if (rawMode === "off" || rawMode === "0" || rawMode === "false") {
    return { mode: "off", targets: new Set(), keep: new Set(), deferArtifactsMcp: false, deferAllMcp: false };
  }
  const mode = rawMode === "omit" ? "omit" : "defer";

  const targets = new Set(P0_TARGETS);
  const disableP1 = (await $.env.get("UCC_DISABLE_TOOL_DIET_P1")) === "1";
  if (!disableP1) {
    for (let i = 0; i < P1_TARGETS.length; i++) targets.add(P1_TARGETS[i]);
  }

  const extra = parseCsvSet(await $.env.get("UCC_TOOL_DIET_EXTRA"));
  for (const name of extra) targets.add(name);

  const keep = parseCsvSet(await $.env.get("UCC_TOOL_DIET_KEEP"));
  for (const name of keep) targets.delete(name);

  const deferArtifactsMcp = (await $.env.get("UCC_KEEP_ARTIFACTS_EAGER")) !== "1";
  const deferAllMcp = (await $.env.get("UCC_DEFER_ALL_MCP")) === "1";

  return { mode, targets, keep, deferArtifactsMcp, deferAllMcp };
}

function shouldTargetTool(toolName, cfg) {
  if (typeof toolName !== "string" || !toolName) return false;
  if (cfg.keep.has(toolName)) return false;
  if (cfg.targets.has(toolName)) return true;
  if (cfg.deferAllMcp && toolName.startsWith("mcp__")) return true;
  if (cfg.deferArtifactsMcp && toolName.startsWith(ARTIFACTS_MCP_PREFIX)) return true;
  return false;
}

export function register(on) {
  on("tool.describe", async ($, e, next) => {
    const cfg = await readDietConfig($);
    const base = await next(e);
    if (cfg.mode !== "defer" || !base || !e || !shouldTargetTool(e.tool, cfg)) {
      return base;
    }
    if (e.isDeferred || base.isDeferred) {
      return base;
    }
    return { description: base.description, isDeferred: true };
  });

  on("tool.offer", { for: "list" }, async ($, e, next) => {
    const cfg = await readDietConfig($);
    if (cfg.mode === "omit" && e && shouldTargetTool(e.tool, cfg)) {
      return { isOffered: false };
    }
    return next(e);
  });
}
