import { createElement, useEffect, useRef } from "react";
import { fromDashboard } from "./core.js";
import { renderUsageMeter } from "./meter.js";
import { renderUsageWidget } from "./widget.js";

/** Page. Pass stable `actions` and `icons` objects (module scope or useMemo); a new one rebuilds the page. */
export function UsageMeter({ dashboard, actions, theme, locale, timeZone, badge, scheduled, icons, onDashboard }) {
  const ref = useRef(null), meter = useRef(null), latest = useRef(dashboard);
  const callback = useRef(onDashboard);
  useEffect(() => { callback.current = onDashboard; }, [onDashboard]);

  // Remember action results even if the parent has not yet echoed them as props.
  useEffect(() => {
    const prev = latest.current;
    if (dashboard === prev) return;
    if (dashboard && prev?.scope === dashboard.scope && Number.isSafeInteger(prev?.revision)
        && (!Number.isSafeInteger(dashboard.revision) || dashboard.revision <= prev.revision)) return;
    latest.current = dashboard;
    meter.current?.update(dashboard);
  }, [dashboard]);
  useEffect(() => {
    const instance = renderUsageMeter(ref.current, latest.current, {
      actions: actions ?? {}, theme: theme ?? "auto", locale: locale ?? "ko", timeZone, badge, scheduled, icons,
      onDashboard(next) { latest.current = next; callback.current?.(next); },
    });
    meter.current = instance;
    return () => { instance.destroy(); meter.current = null; };
  }, [actions, theme, locale, timeZone, badge, scheduled, icons, dashboard?.scope]);
  return createElement("div", { ref });
}

/** Widget. Read-only: no buttons, no timers. `fill` fits it into a parent with a fixed height. */
export function UsageWidget({ dashboard, size, theme, locale, timeZone, fill, icons }) {
  const ref = useRef(null);
  useEffect(() => { renderUsageWidget(ref.current, fromDashboard(dashboard), { size, theme, locale, timeZone, fill, icons }); }, [dashboard, size, theme, locale, timeZone, fill, icons]);
  return createElement("div", { ref });
}
