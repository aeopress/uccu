// ucc-live-thinking — Official TUI plugin for Claude Code (uccu)
// - Preserves TurnStepResult return value across turn.step chain (critical for
//   coexistence with other turn.step hooks such as ucc-audit)
// - Tracks isOpen across engine retry/boundary chunks so stream retries never
//   concatenate stale thinking text onto a new thinking block
// - Ignores empty keepalive thinking deltas (Opus 5.6 / Sonnet 5.6 summarized)

const STATE_REF = { plugin: "ucc-live-thinking", key: "live" };
const MAX_LINES = 8;

function charWidth(cp) {
  if (cp >= 0x1100 && (
    cp <= 0x115f ||
    cp === 0x2329 || cp === 0x232a ||
    (cp >= 0x2e80 && cp <= 0xa4cf && cp !== 0x303f) ||
    (cp >= 0xac00 && cp <= 0xd7a3) ||
    (cp >= 0xf900 && cp <= 0xfaff) ||
    (cp >= 0xfe10 && cp <= 0xfe19) ||
    (cp >= 0xfe30 && cp <= 0xfe6f) ||
    (cp >= 0xff00 && cp <= 0xff60) ||
    (cp >= 0xffe0 && cp <= 0xffe6) ||
    (cp >= 0x1f300 && cp <= 0x1faff) ||
    (cp >= 0x20000 && cp <= 0x2fffd)
  )) {
    return 2;
  }
  return 1;
}

function wrapParagraph(paragraph, maxCols) {
  const out = [];
  let line = "";
  let width = 0;
  let lastBreakIdx = -1;
  let lastBreakWidth = 0;

  for (const ch of paragraph) {
    const cp = ch.codePointAt(0) || 0;
    const w = charWidth(cp);
    if (width + w > maxCols && line.length > 0) {
      if (lastBreakIdx > 0 && width - lastBreakWidth <= Math.floor(maxCols * 0.45)) {
        const head = line.slice(0, lastBreakIdx).trimEnd();
        const tail = line.slice(lastBreakIdx).trimStart();
        if (head) out.push(head);
        line = tail;
        width = 0;
        for (const t of line) width += charWidth(t.codePointAt(0) || 0);
        lastBreakIdx = -1;
        lastBreakWidth = 0;
        if (ch === " " && line.length === 0) continue;
        if (width + w > maxCols && line.length > 0) {
          out.push(line);
          line = "";
          width = 0;
        }
      } else {
        out.push(line.trimEnd());
        line = "";
        width = 0;
        lastBreakIdx = -1;
        lastBreakWidth = 0;
        if (ch === " ") continue;
      }
    }
    if (ch === " " && line.length === 0) continue;
    line += ch;
    width += w;
    if (ch === " ") {
      lastBreakIdx = line.length;
      lastBreakWidth = width;
    }
  }
  if (line.trim().length > 0) out.push(line.trimEnd());
  return out;
}

function formatRollingLines(text, maxCols, maxLines) {
  const normalized = String(text || "").replace(/\r\n?/g, "\n").trim();
  if (!normalized) return { lines: [], truncated: false };
  const rawParas = normalized.split("\n");
  const wrapped = [];
  for (let i = 0; i < rawParas.length; i++) {
    const para = rawParas[i].replace(/\s+/g, " ").trim();
    if (!para) continue;
    const parts = wrapParagraph(para, maxCols);
    for (let j = 0; j < parts.length; j++) wrapped.push(parts[j]);
  }
  if (wrapped.length <= maxLines) {
    return { lines: wrapped, truncated: false };
  }
  return {
    lines: wrapped.slice(wrapped.length - maxLines),
    truncated: true,
  };
}

async function publishLiveState($, state) {
  try {
    await $.state.set(STATE_REF, state);
  } catch (_) {
    try { $.ui.invalidate("ui.render"); } catch (_) {}
  }
}

export function register(on) {
  let seq = 0;
  let memState = { id: null, text: "", placed: false };

  on("turn.step", async function* ($, e, next) {
    if (e.agentId !== undefined) {
      return yield* next(e);
    }

    let activeIndex = -1;
    let activeId = null;
    let buf = "";
    let isOpen = false;
    let hasPublished = false;

    const gen = next(e);
    try {
      while (true) {
        const step = await gen.next();
        if (step.done) {
          return step.value;
        }
        const chunk = step.value;
        if (chunk && chunk.kind === "thinking") {
          const piece = typeof chunk.text === "string" ? chunk.text : "";
          if (!isOpen || chunk.index !== activeIndex) {
            seq += 1;
            activeIndex = chunk.index;
            activeId = "live-" + seq;
            buf = piece;
            isOpen = true;
          } else if (piece.length > 0) {
            buf += piece;
          }
          if (buf.length > 0) {
            memState = { id: activeId, text: buf, placed: false };
            hasPublished = true;
            await publishLiveState($, memState);
          }
          yield chunk;
        } else if (chunk && chunk.kind === "engine") {
          // Boundary or retry marker: close current thinking block so any
          // retried thinking delta starts a fresh buffer rather than appending.
          isOpen = false;
          yield chunk;
        } else {
          if (isOpen || hasPublished || activeIndex !== -1) {
            isOpen = false;
            activeIndex = -1;
            activeId = null;
            buf = "";
            hasPublished = false;
            memState = { id: null, text: "", placed: false };
            await publishLiveState($, memState);
          }
          yield chunk;
        }
      }
    } finally {
      if (isOpen || hasPublished || activeIndex !== -1) {
        memState = { id: null, text: "", placed: false };
        await publishLiveState($, memState);
      }
    }
  });

  on("ui.render", { component: "Spinner", surface: "terminal" }, async ($, e, next) => {
    const base = await next(e);
    if (e.requestId && e.requestId !== "main") {
      return base;
    }
    let st = memState;
    try {
      const read = await $.state.get(STATE_REF);
      if (read && read.value) st = read.value;
    } catch (_) {}
    if (!st || !st.text) {
      return base;
    }
    const cols = e.viewport && typeof e.viewport.columns === "number" ? e.viewport.columns : 80;
    const contentCols = Math.max(32, cols - 6);
    const { lines, truncated } = formatRollingLines(st.text, contentCols, MAX_LINES);
    if (lines.length === 0) {
      return base;
    }
    const ui = $.ui.resolve(e);
    const rows = lines.map((line, idx) =>
      ui.Text({
        dimColor: true,
        wrap: "truncate-end",
        children: (idx === 0 ? (truncated ? "\u2234 \u2026 " : "\u2234 ") : "  ") + line,
      })
    );
    return ui.Box({
      flexDirection: "column",
      children: [
        ui.Box({
          flexDirection: "column",
          marginTop: 1,
          children: rows,
        }),
        base,
      ],
    });
  });
}
