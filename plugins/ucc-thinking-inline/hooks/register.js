export function register(on) {
  on("ui.render", { component: "ToolGroup", props: { isExpanded: false } }, async ($, e, next) => {
    if (Array.isArray(e.props.calls) && e.props.calls.length === 0) {
      return next({ ...e, props: { ...e.props, isExpanded: true } });
    }
    return next(e);
  });
}
