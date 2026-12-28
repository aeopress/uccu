export function register(on) {
  on("ui.render", { component: "ToolUse", surface: "terminal", props: { tool: "Agent" } }, async ($, e, next) => {
    const base = await next(e);
    if (e.props.isExpanded) return base;
    const input = e.props && e.props.input;
    const prompt = input && typeof input === "object" ? input.prompt : "";
    if (typeof prompt !== "string" || !prompt.trim()) return base;
    const lines = prompt.trim().split("\n");
    const maxLines = 7;
    const shown = lines.length > maxLines
      ? lines.slice(0, maxLines).join("\n") + "\n... (+" + (lines.length - maxLines) + " lines)"
      : lines.join("\n");
    const ui = $.ui.resolve(e);
    return ui.Box({
      flexDirection: "column",
      children: [
        base,
        ui.Box({
          flexDirection: "column",
          paddingLeft: 2,
          children: [
            ui.Text({ color: "success", weight: "bold", children: "Prompt:" }),
            ui.Box({
              paddingLeft: 2,
              children: ui.Markdown({ text: shown }),
            }),
          ],
        }),
      ],
    });
  });
}
