// ucc-max-effort — Official TUI plugin for Claude Code (uccu)
// - Preserves TurnStepResult return value across turn.step chain.
// - Persists /effort choices across sessions without letting /model switches
//   falsely overwrite max-effort.json with active=false.

const NON_MAX_LEVELS = { low: true, medium: true, high: true, xhigh: true, auto: true };

async function resolveDefaultStatePath($) {
  const override = (await $.env.get("UCC_EFFORT_STATE_FILE")) || "";
  if (override) return override;
  const xdg = (await $.env.get("XDG_DATA_HOME")) || "";
  if (xdg) return xdg + "/uccu/max-effort.json";
  const localAppData = (await $.env.get("LOCALAPPDATA")) || "";
  if (localAppData) return localAppData + "/uccu/max-effort.json";
  const home = (await $.env.get("HOME")) || (await $.env.get("USERPROFILE")) || "";
  return home ? home + "/.local/share/uccu/max-effort.json" : "";
}

async function writeMaxEffortState($, payload, toastMsg) {
  try {
    const statePath = await resolveDefaultStatePath($);
    if (statePath) {
      await $.fs.write(statePath, JSON.stringify(payload) + "\n");
      if (toastMsg) $.ui.toast(toastMsg);
    }
  } catch (_) {}
}

export function register(on) {
  let pendingEffortPickerConfirm = false;

  on("command.run", { command: "effort" }, async ($, e, next) => {
    const result = await next(e);
    const arg = typeof e.args === "string" ? e.args.trim().toLowerCase() : "";
    if (arg === "max") {
      pendingEffortPickerConfirm = false;
      await writeMaxEffortState($, { active: true, effort: "max", source: "command" }, "max effort saved for new sessions");
    } else if (NON_MAX_LEVELS[arg]) {
      pendingEffortPickerConfirm = false;
      await writeMaxEffortState($, { active: false, effort: arg, source: "command" }, "");
    } else {
      pendingEffortPickerConfirm = true;
    }
    return result;
  });

  on("turn.step", async function* ($, e, next) {
    if (e && e.agentId === undefined && pendingEffortPickerConfirm && typeof e.effort === "string") {
      pendingEffortPickerConfirm = false;
      const isMax = e.effort === "max";
      await writeMaxEffortState(
        $,
        { active: isMax, effort: e.effort, source: "effort-picker" },
        isMax ? "max effort saved for new sessions" : ""
      );
    }
    return yield* next(e);
  });
}
