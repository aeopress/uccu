// ucc-audit — Official Mod Opt-in zero-content metadata profiler (uccu)
// Strict zero-content invariant: records ONLY allowlisted identifiers and integers
// (zero prompts, zero message text, zero file paths, zero secrets).
// Listed FIRST in MOD_SPECS so it wraps ucc-prompt-lean and ucc-tool-diet as the
// outermost onion layer and records actual post-transform wire sizes, plus 2.1.356+
// server-supplied prompt modulation lengths (brook_heron / heron_brook / willow_tern).

const ENGINE_VERSION = "uccu-0.2.1";
const SERVER_MOD_SECTIONS = new Set(["brook_heron", "heron_brook", "willow_tern"]);
// Verified stock engine section IDs from Claude Code 2.1.358 (prompt.section + prompt.compose + SDK types).
// Plugin-namespaced sections (<plugin>:<name>) are ignored by design.
export const KNOWN_STOCK_SECTIONS = new Set([
  "bare",
  "lean_body",
  "intro",
  "system",
  "doing_tasks",
  "actions",
  "tools",
  "tone",
  "act_dont_rederive",
  "action_caution",
  "autonomy_append",
  "bg-session",
  "brief",
  "communication",
  "context_management",
  "delivering_work",
  "delivering_work_max",
  "endconv_deferred_hint",
  "env_info",
  "env_info_model",
  "env_info_simple",
  "env_info_static",
  "fable_identity",
  "finishing_work",
  "first_model_guidance",
  "focus_mode",
  "language",
  "last_model_guidance",
  "legitimate_work",
  "llm_rnd_capabilities",
  "mcp_instructions",
  "memory",
  "memory_static",
  "model_guidance",
  "notes_and_feedback",
  "opus5_reduced_delegation",
  "original_games",
  "original_works",
  "output_style",
  "overcorrection",
  "presses_guidance",
  "pronouns",
  "repl_working",
  "scratchpad",
  "send_user_msg",
  "session_guidance",
  "subagent_steer_delegation",
  "task_continuity",
  "tool_param_json",
  "user_privacy",
]);

export function isUnknownEngineSection(id) {
  if (typeof id !== "string" || !id || id.includes(":")) return false;
  return !KNOWN_STOCK_SECTIONS.has(id) && !SERVER_MOD_SECTIONS.has(id);
}
const MAX_READ_BYTES = 3500000;
const CAS_RETRIES = 4;

function safeIdent(val) {
  if (typeof val !== "string") return null;
  const cleaned = val.trim().slice(0, 64);
  return /^[A-Za-z0-9_.:/@-]+$/.test(cleaned) ? cleaned : null;
}

function parseSkillListingSizes(text) {
  const sizes = {};
  if (typeof text !== "string" || !text) return sizes;
  const re = /(?:^|\n)- ([A-Za-z0-9_.:/@-]+):/g;
  const found = [];
  let m;
  while ((m = re.exec(text)) !== null) {
    const start = m[0].startsWith("\n") ? m.index + 1 : m.index;
    found.push({ name: m[1], start });
  }
  for (let i = 0; i < found.length; i++) {
    const sName = safeIdent(found[i].name);
    if (!sName) continue;
    const end = i + 1 < found.length ? found[i + 1].start : text.length;
    sizes[sName] = Math.max(0, end - found[i].start);
  }
  return sizes;
}

async function readAuditPath($) {
  const modsOff = (await $.env.get("UCC_MODS_DISABLE")) === "1";
  const preloadOff = (await $.env.get("UCC_PRELOAD_DISABLE")) === "1";
  const auditOff = (await $.env.get("UCC_DISABLE_AUDIT")) === "1";
  if (modsOff || preloadOff || auditOff) return "";
  const raw = ((await $.env.get("UCC_AUDIT_LOG")) || "").trim();
  if (!raw || raw === "0" || raw === "false") return "";
  return raw;
}

async function getSessionShortId($) {
  try {
    const id = await $.session.id();
    return safeIdent(typeof id === "string" ? id.slice(0, 16) : "") || "unknown";
  } catch (_) {
    return "unknown";
  }
}

async function appendJsonlAtomic($, basePath, line) {
  let targetPath = basePath;
  for (let attempt = 0; attempt < CAS_RETRIES; attempt++) {
    let version = 0;
    let existing = "";
    try {
      const st = await $.fs.stat(targetPath);
      if (st && st.kind === "file") {
        if (st.size > MAX_READ_BYTES && targetPath === basePath) {
          const ym = new Date().toISOString().slice(0, 7);
          targetPath = `${basePath}.${ym}`;
          continue;
        }
        version = typeof st.version === "number" ? st.version : 0;
        if (st.size > 0) {
          existing = await $.fs.read(targetPath);
        }
      }
    } catch (_) {
      version = 0;
      existing = "";
    }

    const prefix = existing && !existing.endsWith("\n") ? existing + "\n" : existing;
    const nextContent = prefix + line + "\n";
    try {
      const res = await $.fs.write(targetPath, nextContent, { ifVersion: version });
      if (res && res.isSet) return;
    } catch (_) {
      // Retry on contention / lock race
    }
  }
}

export function register(on) {
  let writeChain = Promise.resolve();
  let seq = 0;
  let breakdownEmitted = false;
  let lastSystemChars = 0;
  let serverModChars = 0;
  let unknownSectionChars = 0;

  const toolSizes = {};
  const deferredTools = new Set();
  const envSectionSizes = {};
  const serverSectionSizes = {};
  const unknownSectionSizes = {};
  let envSkillSizes = {};
  let attachmentCharsMain = 0;

  function recomputeUnknownChars() {
    let sum = 0;
    for (const v of Object.values(unknownSectionSizes)) sum += v;
    unknownSectionChars = sum;
  }

  // Per-loop pending tool/skill/agent tallies since previous turn.step
  const pendingByLoop = new Map();

  function getPending(agentId) {
    const key = agentId || "__main__";
    if (!pendingByLoop.has(key)) {
      pendingByLoop.set(key, { tools: [], skills: [], agents: [], errors: 0 });
    }
    return pendingByLoop.get(key);
  }

  on("prompt.section", async ($, e, next) => {
    const base = await next(e);
    if (e && SERVER_MOD_SECTIONS.has(e.name)) {
      const len = base && typeof base.text === "string" ? base.text.length : 0;
      serverSectionSizes[e.name] = len;
      serverModChars =
        (serverSectionSizes.brook_heron || 0) +
        (serverSectionSizes.heron_brook || 0) +
        (serverSectionSizes.willow_tern || 0);
    } else if (e && isUnknownEngineSection(e.name)) {
      const len = base && typeof base.text === "string" ? base.text.length : 0;
      const safeId = safeIdent(e.name);
      if (safeId) {
        if (len > 0) unknownSectionSizes[safeId] = len;
        else delete unknownSectionSizes[safeId];
        recomputeUnknownChars();
      }
    }
    return base;
  });

  on("prompt.compose", async ($, e, next) => {
    const base = await next(e);
    if (base && Array.isArray(base.sections)) {
      let total = 0;
      const seenUnknown = new Set();
      for (let i = 0; i < base.sections.length; i++) {
        const s = base.sections[i];
        const len = s && typeof s.text === "string" ? s.text.length : 0;
        total += len;
        if (s && SERVER_MOD_SECTIONS.has(s.id)) {
          serverSectionSizes[s.id] = len;
        } else if (s && isUnknownEngineSection(s.id) && len > 0) {
          const safeId = safeIdent(s.id);
          if (safeId) {
            unknownSectionSizes[safeId] = len;
            seenUnknown.add(safeId);
          }
        }
      }
      for (const k of Object.keys(unknownSectionSizes)) {
        if (!seenUnknown.has(k)) delete unknownSectionSizes[k];
      }
      lastSystemChars = total;
      serverModChars =
        (serverSectionSizes.brook_heron || 0) +
        (serverSectionSizes.heron_brook || 0) +
        (serverSectionSizes.willow_tern || 0);
      recomputeUnknownChars();
    }
    return base;
  });

  on("prompt.attachment", async ($, e, next) => {
    const base = await next(e);
    const txt = base && typeof base.text === "string" ? base.text : "";
    if (!e || e.agentId === undefined) {
      const secName = safeIdent((e && e.type) || "other") || "other";
      envSectionSizes[secName] = (envSectionSizes[secName] || 0) + txt.length;
      attachmentCharsMain += txt.length;
      if (e && e.type === "skill_listing" && txt) {
        envSkillSizes = parseSkillListingSizes(txt);
      }
    }
    return base;
  });

  on("tool.describe", async ($, e, next) => {
    const base = await next(e);
    const tName = safeIdent(e && e.tool);
    if (tName && base && typeof base.description === "string") {
      toolSizes[tName] = base.description.length;
      const isDef = base.isDeferred !== undefined ? !!base.isDeferred : !!(e && e.isDeferred);
      if (isDef) deferredTools.add(tName);
      else deferredTools.delete(tName);
    }
    return base;
  });

  on("tool.call", async ($, e, next) => {
    const res = await next(e);
    const loop = getPending(e && e.agentId);
    const tn = safeIdent(e && e.tool);
    if (tn) loop.tools.push(tn);
    if (tn === "Skill" && e && typeof e.skill === "string") {
      const sk = safeIdent(e.skill);
      if (sk) loop.skills.push(sk);
    }
    if (tn === "Agent" && e) {
      const ag = safeIdent(e.subagent_type) || "default";
      loop.agents.push(ag);
    }
    if (res && (res.isError === true || typeof res.deny === "string")) {
      loop.errors += 1;
    }
    return res;
  }).catch(($, e, next) => next(e));

  on("agent.spawn", async ($, e, next) => {
    const res = await next(e);
    if (e && !e.resume) {
      const loop = getPending(e.parentAgentId);
      const ag = safeIdent(e.subagentType) || "default";
      if (!loop.agents.includes(ag)) {
        loop.agents.push(ag);
      }
    }
    return res;
  }).catch(($, e, next) => next(e));

  on("turn.step", async function* ($, e, next) {
    const logPath = await readAuditPath($);
    const res = yield* next(e);
    if (!logPath || !e) {
      return res;
    }

    const isSubagent = e.agentId !== undefined;
    const curSeq = ++seq;
    const loop = getPending(e.agentId);
    const prevTools = loop.tools.splice(0);
    const prevSkills = loop.skills.splice(0);
    const prevAgents = loop.agents.splice(0);
    const prevToolErrors = loop.errors;
    loop.errors = 0;

    let activeToolsChars = 0;
    let activeToolsCount = 0;
    const allToolNames = Object.keys(toolSizes);
    for (let i = 0; i < allToolNames.length; i++) {
      const name = allToolNames[i];
      if (!deferredTools.has(name)) {
        activeToolsCount += 1;
        activeToolsChars += toolSizes[name];
      }
    }

    const usage = res && res.usage ? {
      input: Number(res.usage.input_tokens) || 0,
      cacheRead: Number(res.usage.cache_read_input_tokens) || 0,
      cacheCreate: Number(res.usage.cache_creation_input_tokens) || 0,
      output: Number(res.usage.output_tokens) || 0,
    } : null;

    const sessionId = await getSessionShortId($);
    const entry = {
      ts: new Date().toISOString(),
      v: ENGINE_VERSION,
      source: "mod",
      sessionId,
      seq: curSeq,
      role: isSubagent ? "subagent" : "main",
      model: safeIdent(e.model) || "unknown",
      effort: safeIdent(typeof e.effort === "string" ? e.effort : "") || "none",
      systemChars: isSubagent ? 0 : lastSystemChars,
      serverModChars: isSubagent ? 0 : serverModChars,
      unknownSectionChars: isSubagent ? 0 : unknownSectionChars,
      envTurnChars: isSubagent ? 0 : attachmentCharsMain,
      toolsChars: activeToolsChars,
      toolsCount: activeToolsCount,
      deferredToolsCount: deferredTools.size,
      msgCount: typeof e.messageCount === "number" ? e.messageCount : 0,
      prevTools,
      prevSkills,
      prevAgents,
      prevToolErrors,
      usage,
    };

    const hasToolSizes = allToolNames.length > 0;
    const hasSkillSizes = Object.keys(envSkillSizes).length > 0;
    if (!isSubagent && !breakdownEmitted && (hasToolSizes || hasSkillSizes)) {
      breakdownEmitted = true;
      entry.toolSizes = { ...toolSizes };
      entry.deferredToolNames = [...deferredTools].sort();
      if (hasSkillSizes) entry.envSkillSizes = { ...envSkillSizes };
      if (Object.keys(envSectionSizes).length > 0) {
        entry.envSectionSizes = { ...envSectionSizes };
      }
    }

    if (!isSubagent && Object.keys(unknownSectionSizes).length > 0) {
      entry.unknownSectionSizes = { ...unknownSectionSizes };
    }

    const serialized = JSON.stringify(entry);
    writeChain = writeChain
      .then(() => appendJsonlAtomic($, logPath, serialized))
      .catch(() => {});
    await writeChain;

    return res;
  });
}
