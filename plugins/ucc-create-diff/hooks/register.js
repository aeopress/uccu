export function register(on) {
  on("ui.render", { component: "ToolResult", props: { tool: "Write" } }, async ($, e, next) => {
    const out = e.props && e.props.output;
    if (
      !e.props.isErrored &&
      out &&
      typeof out === "object" &&
      out.type === "create" &&
      typeof out.content === "string" &&
      out.content.length > 0
    ) {
      const rawLines = out.content.split("\n");
      if (rawLines.length > 1 && rawLines[rawLines.length - 1] === "") rawLines.pop();
      const patchLines = rawLines.map((line) => "+" + line);
      const nextOut = {
        ...out,
        type: "update",
        originalFile: "",
        structuredPatch: [
          {
            oldStart: 1,
            oldLines: 0,
            newStart: 1,
            newLines: patchLines.length,
            lines: patchLines,
          },
        ],
      };
      return next({ ...e, props: { ...e.props, output: nextOut } });
    }
    return next(e);
  });
}
