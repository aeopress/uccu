#!/usr/bin/env node
/**
 * audit-summary.mjs - Zero-content metadata profiler summary for uccu audit logs.
 */
import { readFileSync, existsSync } from "node:fs";
import { resolveDefaultAuditLogPath } from "./launch-helper.mjs";

export function analyzeAuditRows(rows) {
  const tally = (list) => {
    const m = new Map();
    for (const item of list) m.set(item, (m.get(item) || 0) + 1);
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  };
  const avg = (arr) => (arr.length ? Math.round(arr.reduce((a, b) => a + b, 0) / arr.length) : 0);

  const mainRows = rows.filter((r) => r.role === "main");
  const subRows = rows.filter((r) => r.role === "subagent");
  const sessions = new Set(
    rows.map((r) =>
      r.sessionId ? `s:${r.sessionId}` : `p:${r.pid || 0}:${(r.ts || "").slice(0, 10)}`
    )
  ).size;
  const totalToolErrors = rows.reduce((s, r) => s + (r.prevToolErrors || 0), 0);
  const serverModTurns = mainRows.filter((r) => (r.serverModChars || 0) > 0).length;
  const unknownSectionTurns = mainRows.filter((r) => (r.unknownSectionChars || 0) > 0).length;

  const unknownSecAcc = new Map();
  for (const r of mainRows) {
    if (!r.unknownSectionSizes || typeof r.unknownSectionSizes !== "object") continue;
    for (const [id, sz] of Object.entries(r.unknownSectionSizes)) {
      if (typeof sz !== "number" || sz <= 0) continue;
      if (!unknownSecAcc.has(id)) unknownSecAcc.set(id, []);
      unknownSecAcc.get(id).push(sz);
    }
  }
  const unknownSectionTable = [...unknownSecAcc.entries()]
    .map(([id, arr]) => ({ id, turns: arr.length, avgChars: avg(arr) }))
    .sort((a, b) => b.avgChars - a.avgChars || b.turns - a.turns);

  const versions = tally(rows.map((r) => r.v || "unknown"));
  const modelsEffort = tally(rows.map((r) => `${r.role || "main"} | ${r.model || "unknown"} | effort=${r.effort || "none"}`));
  const rulesHit = tally(rows.flatMap((r) => r.rulesHit || []));

  const toolCallsList = tally(rows.flatMap((r) => r.prevTools || []));
  const toolCalls = new Map(toolCallsList);
  const toolSizeAcc = new Map();
  const deferredSet = new Set();

  for (const r of rows) {
    if (Array.isArray(r.deferredToolNames)) {
      for (const n of r.deferredToolNames) deferredSet.add(n);
    }
    if (!r.toolSizes || typeof r.toolSizes !== "object") continue;
    for (const [name, sz] of Object.entries(r.toolSizes)) {
      if (typeof sz !== "number") continue;
      if (!toolSizeAcc.has(name)) toolSizeAcc.set(name, []);
      toolSizeAcc.get(name).push(sz);
    }
  }

  const toolTable = [...toolSizeAcc.entries()].map(([name, arr]) => {
    const avgChars = avg(arr);
    const calls = toolCalls.get(name) || 0;
    const isDeferred = deferredSet.has(name);
    const totalPaid = isDeferred ? 0 : avgChars * Math.max(mainRows.length, 1);
    const wasteScore = avgChars / (1 + calls * 2);
    return { name, avgChars, calls, isDeferred, totalPaid, wasteScore };
  }).sort((a, b) => b.wasteScore - a.wasteScore || b.avgChars - a.avgChars);

  const skillCallsList = tally(rows.flatMap((r) => r.prevSkills || []));
  const skillCalls = new Map(skillCallsList);
  const skillSizeAcc = new Map();
  for (const r of rows) {
    if (!r.envSkillSizes || typeof r.envSkillSizes !== "object") continue;
    for (const [name, sz] of Object.entries(r.envSkillSizes)) {
      if (typeof sz !== "number") continue;
      if (!skillSizeAcc.has(name)) skillSizeAcc.set(name, []);
      skillSizeAcc.get(name).push(sz);
    }
  }

  const skillTable = [...skillSizeAcc.entries()].map(([name, arr]) => {
    const avgChars = avg(arr);
    const triggers = skillCalls.get(name) || 0;
    const totalPaid = avgChars * Math.max(mainRows.length, 1);
    const wasteScore = avgChars / (1 + triggers * 2);
    return { name, avgChars, triggers, totalPaid, wasteScore };
  }).sort((a, b) => b.wasteScore - a.wasteScore || b.avgChars - a.avgChars);

  const secSamples = rows.filter((r) => r.envSectionSizes && typeof r.envSectionSizes === "object");
  const envSectionAvg = {};
  if (secSamples.length > 0) {
    const allKeys = new Set();
    for (const r of secSamples) for (const k of Object.keys(r.envSectionSizes)) allKeys.add(k);
    for (const k of [...allKeys].sort()) {
      envSectionAvg[k] = avg(secSamples.map((r) => r.envSectionSizes[k] || 0));
    }
  }

  const usageRows = rows.filter((r) => r.usage && typeof r.usage === "object");
  let cacheSummary = null;
  if (usageRows.length > 0) {
    const sumIn = usageRows.reduce((s, r) => s + (r.usage.input || 0), 0);
    const sumRead = usageRows.reduce((s, r) => s + (r.usage.cacheRead || 0), 0);
    const sumCreate = usageRows.reduce((s, r) => s + (r.usage.cacheCreate || 0), 0);
    const sumOut = usageRows.reduce((s, r) => s + (r.usage.output || 0), 0);
    const totalPrompt = sumIn + sumRead + sumCreate;
    cacheSummary = {
      turns: usageRows.length,
      cacheReadRatio: totalPrompt > 0 ? Math.round((sumRead * 1000) / totalPrompt) / 10 : 0,
      input: sumIn,
      cacheRead: sumRead,
      cacheCreate: sumCreate,
      output: sumOut,
    };
  }

  return {
    totalTurns: rows.length,
    sessions,
    mainCount: mainRows.length,
    subagentCount: subRows.length,
    avgSystemChars: avg(mainRows.map((r) => r.systemChars || 0)),
    avgEnvTurnChars: avg(mainRows.map((r) => r.envTurnChars || 0)),
    avgToolsChars: avg(mainRows.map((r) => r.toolsChars || 0)),
    totalToolErrors,
    serverModTurns,
    unknownSectionTurns,
    unknownSectionTable,
    versions,
    modelsEffort,
    rulesHit,
    toolCallsList,
    toolTable,
    skillCallsList,
    skillTable,
    agentsList: tally(rows.flatMap((r) => r.prevAgents || [])),
    envSectionSamples: secSamples.length,
    envSectionAvg,
    cacheSummary,
  };
}

export function formatAuditReport(stats, logPath) {
  const lines = [];
  lines.push(`=== uccu Audit Summary (${stats.totalTurns} turns, ~${stats.sessions} sessions) ===`);
  lines.push(`Source: ${logPath}`);
  lines.push(
    `Roles: main=${stats.mainCount}, subagent=${stats.subagentCount}, tool_errors=${stats.totalToolErrors}, server_mod_turns=${stats.serverModTurns}, unknown_section_turns=${stats.unknownSectionTurns || 0}`
  );
  lines.push(`Versions: ${stats.versions.map(([k, n]) => `${k}=${n}`).join(", ")}`);
  lines.push(
    `Avg main chars/turn: system=${stats.avgSystemChars}, envTurn=${stats.avgEnvTurnChars}, tools=${stats.avgToolsChars}`
  );
  if (stats.cacheSummary) {
    const c = stats.cacheSummary;
    lines.push(
      `Prompt cache (${c.turns} mod turns): hitRatio=${c.cacheReadRatio}% (read=${c.cacheRead}, create=${c.cacheCreate}, uncached=${c.input}, out=${c.output})`
    );
  }
  if (stats.envSectionSamples > 0) {
    const parts = Object.entries(stats.envSectionAvg).map(([k, v]) => `${k}=${v}c`);
    lines.push(`Avg attachment/env breakdown (${stats.envSectionSamples} samples): ${parts.join(", ")}`);
  }

  if (stats.unknownSectionTable && stats.unknownSectionTable.length > 0) {
    lines.push("\n[Watch] Unrecognized prompt sections (possible new server/runtime additions):");
    for (const u of stats.unknownSectionTable) {
      const unit = u.turns === 1 ? "turn" : "turns";
      lines.push(`  ${u.id.padEnd(28)} ${String(u.avgChars).padStart(7)}c  (${u.turns} ${unit})`);
    }
    lines.push("  Tip: to strip any listed section for a session, set UCC_STRIP_EXTRA_SECTIONS=<id1,id2>");
  }

  lines.push("\nModels x Effort:");
  for (const [k, n] of stats.modelsEffort) lines.push(`  ${String(n).padStart(4)}  ${k}`);

  if (stats.rulesHit.length > 0) {
    lines.push("\nLegacy preload rules hit:");
    for (const [k, n] of stats.rulesHit) lines.push(`  ${String(n).padStart(4)}  ${k}`);
  }

  if (stats.toolTable.length > 0) {
    lines.push("\n[Priority 1] tools[] Footprint x Actual Calls (high overhead / low use first):");
    lines.push("  Tool                     AvgChars  Calls  Status    EstMainChars");
    for (const t of stats.toolTable) {
      const status = t.isDeferred ? "deferred" : "active  ";
      lines.push(
        `  ${t.name.padEnd(24)} ${String(t.avgChars).padStart(7)}c  ${String(t.calls).padStart(5)}  ${status}  ${String(t.totalPaid).padStart(11)}c`
      );
    }
  } else if (stats.toolCallsList.length > 0) {
    lines.push("\nObserved Tool Calls (no toolSizes breakdown recorded in these rows):");
    for (const [k, n] of stats.toolCallsList) lines.push(`  ${String(n).padStart(4)}  ${k}`);
  }

  if (stats.skillTable.length > 0) {
    lines.push("\n[Priority 2] messages[1] Skills Footprint x Triggers (high overhead / low use first):");
    lines.push("  Skill                    AvgChars  Triggers  EstMainChars");
    for (const s of stats.skillTable) {
      lines.push(
        `  ${s.name.padEnd(24)} ${String(s.avgChars).padStart(7)}c  ${String(s.triggers).padStart(8)}  ${String(s.totalPaid).padStart(11)}c`
      );
    }
  }

  lines.push("\nTriggered Skills:");
  if (stats.skillCallsList.length === 0) lines.push("  (none)");
  for (const [k, n] of stats.skillCallsList) lines.push(`  ${String(n).padStart(4)}  ${k}`);

  lines.push("\nSpawned Subagent Types:");
  if (stats.agentsList.length === 0) lines.push("  (none)");
  for (const [k, n] of stats.agentsList) lines.push(`  ${String(n).padStart(4)}  ${k}`);

  return lines.join("\n");
}

export function runAuditCli(argv = process.argv.slice(2), env = process.env) {
  const envPath = env.UCC_AUDIT_LOG;
  const envLogPath = envPath && envPath !== "0" && envPath !== "false" ? envPath : "";
  const logPath = argv[0] || envLogPath || resolveDefaultAuditLogPath(env);

  if (!logPath || !existsSync(logPath)) {
    console.error(`No audit log found at: ${logPath || "(unset)"}`);
    console.error("Run ucce --audit (or set UCC_AUDIT_LOG=<path>) to collect opt-in metadata.");
    process.exit(1);
  }
  const lines = readFileSync(logPath, "utf8").split("\n").filter(Boolean);
  const rows = [];
  for (const line of lines) {
    try { rows.push(JSON.parse(line)); } catch {}
  }
  if (rows.length === 0) {
    console.log("Audit log is empty.");
    process.exit(0);
  }
  console.log(formatAuditReport(analyzeAuditRows(rows), logPath));
}
