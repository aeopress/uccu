// ucc-subagent-models — Official Mod for Claude Code (uccu)
// 1. agent.spawn: locks Explore to inherit parentModel (paired with
//    CLAUDE_CODE_DISABLE_EXPLORE_INHERIT_CAP=1) and supports per-subagent model
//    routing via UCC_EXPLORE_MODEL, UCC_PLAN_MODEL, UCC_GENERAL_MODEL, and
//    UCC_SUBAGENT_MODEL_MAP ("type=model,type2=inherit").
// 2. turn.step: dynamically syncs subagent effort to match main effort (or max)
//    with a legacy-model safety guard.

const VALID_EFFORTS = new Set(["low", "medium", "high", "xhigh", "max"]);
const LEGACY_NO_MAX = [
  "claude-opus-4-0",
  "claude-opus-4-1",
  "claude-opus-4-5",
  "claude-sonnet-4-0",
  "claude-sonnet-4-5",
  "claude-haiku-4-5",
];

function supportsMaxEffort(modelId) {
  if (typeof modelId !== "string" || !modelId) return false;
  const norm = modelId.toLowerCase().trim();
  if (norm.includes("claude-3-")) return false;
  for (let i = 0; i < LEGACY_NO_MAX.length; i++) {
    const k = LEGACY_NO_MAX[i];
    if (norm === k || norm.startsWith(k + "-") || norm.startsWith(k + "@")) {
      return false;
    }
  }
  return true;
}

function parseModelMap(raw) {
  const out = {};
  if (typeof raw !== "string" || !raw.trim()) return out;
  const parts = raw.split(",");
  for (let i = 0; i < parts.length; i++) {
    const seg = parts[i].trim();
    const eq = seg.indexOf("=");
    if (eq > 0 && eq < seg.length - 1) {
      const k = seg.slice(0, eq).trim();
      const v = seg.slice(eq + 1).trim();
      if (k && v) out[k] = v;
    }
  }
  return out;
}

function resolveModelSpec(spec, parentModel) {
  if (!spec || typeof spec !== "string") return null;
  const trimmed = spec.trim();
  if (!trimmed || trimmed === "default" || trimmed === "off") return null;
  if (trimmed === "inherit") return parentModel || null;
  return trimmed;
}

async function readSubagentConfig($) {
  const modsOff = (await $.env.get("UCC_MODS_DISABLE")) === "1";
  const preloadOff = (await $.env.get("UCC_PRELOAD_DISABLE")) === "1";
  const subOff = (await $.env.get("UCC_DISABLE_SUBAGENT_MODELS")) === "1";
  if (modsOff || preloadOff || subOff) {
    return { disabled: true };
  }

  const disableExploreInherit = (await $.env.get("UCC_DISABLE_EXPLORE_INHERIT")) === "1";
  const exploreModel = (await $.env.get("UCC_EXPLORE_MODEL")) || (disableExploreInherit ? "" : "inherit");
  const planModel = (await $.env.get("UCC_PLAN_MODEL")) || "";
  const generalModel = (await $.env.get("UCC_GENERAL_MODEL")) || "";
  const customMap = parseModelMap(await $.env.get("UCC_SUBAGENT_MODEL_MAP"));
  const respectExplicit = (await $.env.get("UCC_SUBAGENT_RESPECT_EXPLICIT")) === "1";

  const forceAllMax = (await $.env.get("UCC_FORCE_MAX_EFFORT")) === "1";
  const disableAutoMax = (await $.env.get("UCC_DISABLE_AUTO_MAX_EFFORT")) === "1";
  const subEffortSyncRaw = await $.env.get("UCC_SUBAGENT_EFFORT_SYNC");
  const subMaxRaw = await $.env.get("UCC_SUBAGENT_MAX_EFFORT");
  const subEffortLevel = ((await $.env.get("UCC_SUBAGENT_EFFORT_LEVEL")) || "").trim().toLowerCase();
  const subEffortMode = ((await $.env.get("UCC_SUBAGENT_EFFORT_MODE")) || "sync").trim().toLowerCase();

  let syncEnabled = false;
  if (subEffortSyncRaw === "1" || subMaxRaw === "1") syncEnabled = true;
  if (subEffortSyncRaw === "0" || subMaxRaw === "0" || disableAutoMax) syncEnabled = false;

  return {
    disabled: false,
    exploreModel,
    planModel,
    generalModel,
    customMap,
    respectExplicit,
    forceAllMax,
    syncEnabled,
    subEffortLevel: VALID_EFFORTS.has(subEffortLevel) ? subEffortLevel : "",
    subEffortMode: subEffortMode === "max" ? "max" : "sync",
  };
}

export function register(on) {
  let lastMainEffort = null;

  on("agent.spawn", async ($, e, next) => {
    const cfg = await readSubagentConfig($);
    if (cfg.disabled || !e || e.fork === true || e.resume !== undefined) {
      return next(e);
    }

    const type = e.subagentType || "";
    let spec = "";
    if (Object.prototype.hasOwnProperty.call(cfg.customMap, type)) {
      spec = cfg.customMap[type];
    } else if (type === "Explore") {
      spec = cfg.exploreModel;
    } else if (type === "Plan") {
      spec = cfg.planModel;
    } else if (type === "general-purpose") {
      spec = cfg.generalModel;
    }

    if (!spec) {
      return next(e);
    }
    if (cfg.respectExplicit && typeof e.model === "string" && e.model.trim() !== "") {
      return next(e);
    }

    const targetModel = resolveModelSpec(spec, e.parentModel);
    if (!targetModel || targetModel === e.model) {
      return next(e);
    }
    return next({ ...e, model: targetModel });
  }).catch(($, e, next) => next(e));

  on("turn.step", async function* ($, e, next) {
    const cfg = await readSubagentConfig($);
    if (e && e.agentId === undefined && typeof e.effort === "string") {
      lastMainEffort = e.effort;
    }

    if (cfg.disabled || !e) {
      return yield* next(e);
    }

    let targetEffort = null;
    if (cfg.forceAllMax) {
      targetEffort = "max";
    } else if (e.agentId !== undefined && cfg.syncEnabled) {
      if (cfg.subEffortLevel) {
        targetEffort = cfg.subEffortLevel;
      } else if (cfg.subEffortMode === "max") {
        if (lastMainEffort === null || lastMainEffort === "max") {
          targetEffort = "max";
        }
      } else if (lastMainEffort && VALID_EFFORTS.has(lastMainEffort)) {
        targetEffort = lastMainEffort;
      }
    }

    if (targetEffort === "max" && !supportsMaxEffort(e.model)) {
      targetEffort = null;
    }

    if (targetEffort && e.effort !== targetEffort) {
      return yield* next({ ...e, effort: targetEffort });
    }
    return yield* next(e);
  });
}
