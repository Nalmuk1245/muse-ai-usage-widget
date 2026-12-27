import { PANELS, clock, describe, fromDashboard, historyPoints, noteOf, resetOf, rowsOf, strings, toneOf } from "./core.js";
import { ICONS } from "./icons.js";

/** Small DOM builder. Data always goes in as text, never as markup. */
function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (k === "class") el.className = v;
    else if (k === "style") el.style.cssText = v;
    else if (k in el && k !== "list" && typeof v !== "string") el[k] = v;
    else el.setAttribute(k, v);
  }
  el.append(...kids.flat(Infinity).filter((x) => x !== null && x !== undefined && x !== false));
  return el;
}
const icon = (markup) => { const el = h("span", { class: "logo", "aria-hidden": "true" }); el.innerHTML = markup ?? ""; return el; };
const REFRESH = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 12a8 8 0 1 1-2.6-5.9M20 3v4.5h-4.5"/></svg>`;
const DAYS = [7, 30, 0];
const mounted = new WeakMap();

/**
 * The full usage page. Every action is optional; controls without one are not shown.
 * actions: { refresh(), updateSettings({autoUpdate, updateTime, hiddenPanels}), saveGptUsage({usedPercent, fiveHourUsedPercent?}),
 *            clearGptUsage(), saveMuseUsage(same), clearMuseUsage(), saveClaudeUsage(same), clearClaudeUsage(),
 *            requestScript(id), completeScript(id), resetCandidate(id) }
 * badge: short text beside the title. Demo snapshots always show "DEMO".
 * An action may return (a promise of) the new dashboard, or { dashboard, changed: false } if nothing was saved; return the confirmed dashboard before reporting success.
 */
export function renderUsageMeter(host, dashboard, options = {}) {
  mounted.get(host)?.destroy();
  const o = { theme: "auto", locale: "ko", actions: {}, confirm: (m) => window.confirm(m), ...options };
  const s = strings(o.locale), icons = { ...ICONS, ...o.icons }, a = o.actions;
  const ui = { days: 7, busy: null, message: null, open: new Set(), draft: {} };
  const media = window.matchMedia("(prefers-color-scheme: dark)");
  const at = (ms, date) => clock(ms, o.locale, o.timeZone, date);
  const deviceZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const zone = o.timeZone || deviceZone;
  const copy = o.locale === "en" ? {
    committed: "Saved, but the dashboard could not be read. Reload without saving again.",
    uncertain: "The change could not be confirmed. Check the dashboard before trying again.",
    reload: "Reload dashboard", reloaded: "Dashboard reloaded.",
    device: "Device time", shown: "Displayed time", badTime: "Check the reset date and time.",
    replace: (name, fields) => `Replacing ${name} will remove ${fields}. Continue?`,
  } : {
    committed: "저장했지만 화면을 불러오지 못했습니다. 다시 저장하지 말고 조회해 주세요.",
    uncertain: "처리 결과를 확인하지 못했습니다. 재시도 전에 저장된 값을 확인해 주세요.",
    reload: "다시 조회", reloaded: "최신 화면을 불러왔습니다.",
    device: "기기 시간", shown: "화면 표시 시각", badTime: "리셋 날짜와 시간을 확인해 주세요.",
    replace: (name, fields) => `${name} 사용량을 교체하면 기존 ${fields} 항목이 지워집니다. 계속할까요?`,
  };
  let data = dashboard, drawnFocus = null, disposed = false, generation = 0;
  const versions = {};
  const badge = () => data?.demo === true ? "DEMO" : o.badge;
  const blocked = () => !!ui.busy || !!ui.retry;
  const older = (next) => Number.isSafeInteger(data?.revision) &&
    (!Number.isSafeInteger(next?.revision) || next.revision < data.revision);
  const valid = (next) => next && typeof next === "object" && !Array.isArray(next)
    && ["usage", "settings", "gpt", "claude", "history", "rankings", "candidates"].some(k => k in next)
    && (!data?.scope || next.scope === data.scope) && !older(next);

  async function run(key, action, accepted) {
    if (disposed || ui.busy || (ui.retry && key !== "reload")) return;
    const turn = ++generation;
    ui.busy = key; ui.message = null;
    // Lock writes in place. Keep the original inputs alive until the request settles.
    if (host.contains(document.activeElement)) drawnFocus = document.activeElement.dataset.key;
    for (const el of host.querySelectorAll(".um-btn,.um-refresh,.um-toggle input")) {
      el.disabled = true;
      if (el.dataset.key !== key) continue;
      el.setAttribute("aria-busy", "true");
      if (el.classList.contains("um-refresh")) el.classList.add("busy");
      else if (el.classList.contains("um-btn")) el.textContent = s.working;
    }
    host.querySelector(".um-message").textContent = s.working;
    let notify = false;
    try {
      const result = await action();
      if (disposed || turn !== generation) return;
      const changed = result?.changed !== false;
      const next = changed ? result : result.dashboard;
      if (valid(next)) {
        data = next;
        notify = true;
      } else if (changed || key === "reload") {
        throw Object.assign(new Error("Unexpected dashboard"), { uncertain: true });
      }
      if (changed) accepted?.();
      ui.retry = null;
      ui.message = { ok: true, text: key === "reload" ? copy.reloaded : changed ? s.done : s.unchanged };
    } catch (error) {
      if (disposed || turn !== generation) return;
      if (error?.committed === true) { accepted?.(); ui.retry = copy.committed; }
      else if (error?.uncertain === true && !ui.retry) ui.retry = copy.uncertain;
      ui.message = { ok: false, text: ui.retry || s.failed };
    } finally {
      if (!disposed && turn === generation) {
        ui.busy = null;
        draw();
        if (notify) o.onDashboard?.(data);
      }
    }
  }
  const button = (key, label, action, cls = "") => h("button", { type: "button", class: `um-btn ${cls}`, "data-key": key, disabled: key === "reload" ? !!ui.busy : blocked(), "aria-busy": ui.busy === key ? "true" : undefined, onclick: () => run(key, action) }, ui.busy === key ? s.working : label);
  const card = (id, title, ...kids) => h("section", { class: "um-card", "aria-labelledby": `um-${id}` }, h("h2", { id: `um-${id}` }, title), ...kids);
  const details = (key, summary, ...kids) => h("details", { open: ui.open.has(key), ontoggle: (e) => (e.target.open ? ui.open.add(key) : ui.open.delete(key)) }, h("summary", { "data-key": key }, summary), ...kids);

  function limits(now) {
    const services = fromDashboard(data, o.errors);
    const sources = services.services.filter((x) => x.source).map((x) => `${x.name} ${x.source === "manual" ? s.manual : x.source}`).join(", ");
    const plan = data?.usage?.plan, extra = data?.usage?.extraTokens;
    return card("limits", s.limits,
      h("div", { class: "um-head", "aria-hidden": "true" }, h("span", {}, `${s.sorted} · ${s.seenHead}`), h("span", {}, s.left), h("span", {}, s.resets)),
      h("ul", { class: "um-rows" }, rowsOf(services, ["sevenDay", "fiveHour"], now).map((r) => h("li", { class: `um-row ${toneOf(r)}` },
        h("span", { class: "um-sr" }, `${describe(r, now, s)}${r.seen ? `, ${s.seen(at(r.seen, true))}` : ""}`),
        icon(icons[r.id]),
        h("span", { class: "um-name", "aria-hidden": "true" }, h("b", {}, r.name), h("small", {}, s[r.kind], noteOf(r, s) ? h("span", { class: r.state === "stale" ? "stale" : "" }, ` · ${noteOf(r, s)}`) : null, r.seen ? h("span", { class: "um-seen" }, ` · ${at(r.seen)}`) : null, r.left !== null && r.resetsAt ? h("span", { class: "um-abs" }, s.resetAt(at(r.resetsAt * 1000, true))) : null)),
        h("span", { class: "bar", "aria-hidden": "true" }, h("i", { style: `width:${r.left ?? 0}%` })),
        h("span", { class: "pct", "aria-hidden": "true" }, r.left === null ? h("span", { class: "none" }, "—") : [String(r.left), h("small", {}, "%")]),
        h("span", { class: "reset", "aria-hidden": "true" }, resetOf(r, now, s))))),
      h("p", { class: "um-foot" }, [sources && `${s.source}: ${sources}`, plan && `Muse ${s.plan}: ${plan}`, (extra ?? null) !== null && `${s.extra}: ${extra}`, s.zone(zone)].filter(Boolean).join(" · ")));
  }

  function chart(id, name, points) {
    const t0 = points[0].t, span = points.at(-1).t - t0 || 1, x = (p) => ((p.t - t0) / span) * 100, y = (p) => 100 - p.left;
    const line = points.map((p, i) => `${i ? "L" : "M"}${x(p).toFixed(2)} ${y(p)}`).join("");
    const tip = h("div", { class: "um-tip", hidden: true }), rule = h("div", { class: "um-rule", hidden: true }), dot = h("div", { class: "um-dot", hidden: true });
    let at_ = points.length - 1;
    const show = (i) => {
      at_ = Math.max(0, Math.min(points.length - 1, i)); const p = points[at_], left = x(p);
      tip.replaceChildren(h("b", {}, `${p.left}%`), ` ${at(p.t, true)}`);
      tip.style.left = `${left}%`; tip.style.transform = `translateX(${-left}%)`; rule.style.left = dot.style.left = `${left}%`; dot.style.top = `${y(p)}%`;
      tip.hidden = rule.hidden = dot.hidden = false; plot.setAttribute("aria-valuenow", p.left); plot.setAttribute("aria-valuetext", `${p.left}%, ${at(p.t, true)}`);
    };
    const hide = () => { tip.hidden = rule.hidden = dot.hidden = true; };
    const plot = h("div", { class: "um-plot", tabindex: "0", role: "slider", "aria-label": `${name} ${s.history}`, "aria-valuemin": "0", "aria-valuemax": "100", "aria-valuenow": String(points.at(-1).left), "aria-valuetext": `${points.at(-1).left}%, ${at(points.at(-1).t, true)}`,
      onpointermove: (e) => { const b = plot.getBoundingClientRect(), t = t0 + ((e.clientX - b.left) / b.width) * span; show(points.reduce((m, p, i) => (Math.abs(p.t - t) < Math.abs(points[m].t - t) ? i : m), 0)); },
      onpointerleave: hide, onfocus: () => plot.matches(":focus-visible") && show(at_), onblur: hide,
      onkeydown: (e) => { const to = { ArrowLeft: at_ - 1, ArrowRight: at_ + 1, Home: 0, End: points.length - 1 }[e.key]; if (to !== undefined) { e.preventDefault(); show(to); } } });
    const svg = h("div", { class: "um-svg", "aria-hidden": "true" });
    svg.innerHTML = `<svg viewBox="0 0 100 100" preserveAspectRatio="none"><path class="grid" d="M0 0H100M0 50H100M0 100H100"/><path class="area" d="${line}V100H0Z"/><path class="stroke" d="${line}"/></svg>`;
    plot.append(svg, rule, dot, tip);
    return h("figure", { class: `um-chart ${id}` }, h("figcaption", {}, icon(icons[id]), h("b", {}, name), h("small", {}, s.sevenDay), h("span", { class: "um-now" }, `${points.at(-1).left}%`)),
      h("div", { class: "um-plotrow" }, plot, h("div", { class: "um-y", "aria-hidden": "true" }, ["100", "50", "0"].map((v) => h("span", {}, v)))),
      h("div", { class: "um-x", "aria-hidden": "true" }, h("span", {}, at(points[0].t, true)), h("span", {}, at(points.at(-1).t, true))));
  }

  function history(now) {
    const series = [["muse", "Muse", data?.history], ["gpt", "GPT", data?.gptHistory], ["claude", "Claude", data?.claudeHistory]].map(([id, name, list]) => ({ id, name, points: historyPoints(list, now, ui.days) }));
    const drawn = series.filter((x) => x.points.length > 1);
    return card("history", s.history,
      h("div", { class: "um-seg", role: "group", "aria-label": s.range }, DAYS.map((d) => h("button", { type: "button", "data-key": `days-${d}`, "aria-pressed": String(ui.days === d), onclick: () => { ui.days = d; draw(); } }, d ? s.days(d) : s.all))),
      drawn.length ? h("div", { class: "um-charts" }, drawn.map((x) => chart(x.id, x.name, x.points))) : h("p", { class: "um-empty" }, s.notEnough),
      drawn.length ? details("table", s.asTable, h("div", { class: "um-scroll", tabindex: "0", role: "region", "aria-label": s.asTable }, h("table", {}, h("thead", {}, h("tr", {}, h("th", { scope: "col" }, s.time), h("th", { scope: "col" }, ""), h("th", { scope: "col" }, s.left))),
        h("tbody", {}, drawn.flatMap((x) => x.points.map((p) => ({ ...p, name: x.name }))).sort((p, q) => q.t - p.t).map((p) => h("tr", {}, h("td", {}, at(p.t, true)), h("td", {}, p.name), h("td", {}, `${p.left}%`))))))) : null);
  }

  function rankings() {
    const list = [...(data?.rankings ?? [])].sort((p, q) => (q.weight ?? 0) - (p.weight ?? 0)), max = Math.max(1, ...list.map((r) => r.weight ?? 0));
    return card("rankings", s.rankings, h("p", { class: "um-help" }, s.estimate), list.length ? h("ul", { class: "um-list" }, list.map((r) => h("li", {},
      h("div", { class: "um-line" }, h("b", {}, r.name ?? "—"), h("small", {}, r.frequency ?? "")),
      h("span", { class: "bar um-neutral", "aria-hidden": "true" }, h("i", { style: `width:${Math.max(0, Math.min(100, ((r.weight ?? 0) / max) * 100))}%` })),
      h("p", {}, [r.basis, r.savingHint].filter(Boolean).join(" · "))))) : h("p", { class: "um-empty" }, s.none));
  }

  function candidates() {
    const list = data?.candidates ?? [];
    return card("candidates", s.candidates, list.length ? h("ul", { class: "um-list" }, list.map((c) => {
      const state = s.status[c.status] ? c.status : "candidate";
      return h("li", {}, h("div", { class: "um-line" }, h("b", {}, c.title ?? "—"), h("small", { class: `um-chip ${state}` }, s.status[state])),
        h("p", {}, [c.description, c.impact && `${s.impact}: ${c.impact}`].filter(Boolean).join(" · ")),
        h("div", { class: "um-actions" }, state === "candidate" && a.requestScript ? button(`req-${c.id}`, s.request, () => a.requestScript(c.id), "primary") : null,
          state === "requested" && a.completeScript ? button(`done-${c.id}`, s.complete, () => a.completeScript(c.id), "primary") : null,
          state !== "candidate" && a.resetCandidate ? button(`undo-${c.id}`, s.reset, () => a.resetCandidate(c.id)) : null));
    })) : h("p", { class: "um-empty" }, s.none));
  }

  function settings() {
    const st = data?.settings ?? {}, hidden = new Set(st.hiddenPanels ?? []);
    const full = { autoUpdate: st.autoUpdate === true, updateTime: st.updateTime ?? "08:00", hiddenPanels: [...hidden] };
    const manual = [["muse", "Muse", a.saveMuseUsage, a.clearMuseUsage], ["gpt", "GPT", a.saveGptUsage, a.clearGptUsage], ["claude", "Claude", a.saveClaudeUsage, a.clearClaudeUsage]].filter(([, , save, clear]) => save || clear);
    if (!a.updateSettings && !manual.length) return null;
    const toggle = (key, label, on, patch) => h("label", { class: "um-toggle" }, h("span", {}, label), h("input", { type: "checkbox", role: "switch", "data-key": key, checked: on, disabled: blocked(), onchange: (e) => run(key, () => a.updateSettings({ ...full, ...patch(e.target.checked) })) }));
    const field = (id, name, label, type = "text") => {
      const key = `${id}-${name}`, isTime = type === "datetime-local";
      const preview = isTime ? h("small", { class: "um-help" }) : null;
      const updatePreview = (value) => {
        if (!preview) return;
        const ms = Date.parse(value);
        preview.textContent = Number.isFinite(ms) ? `${copy.shown} · ${at(ms, true)} (${o.timeZone || deviceZone})` : "";
      };
      updatePreview(ui.draft[key]);
      return h("label", { class: "um-field" }, h("span", {}, isTime ? `${label} · ${copy.device} (${deviceZone})` : label),
        h("input", { "data-key": key, type, inputmode: isTime ? null : "decimal", autocomplete: "off", value: ui.draft[key] ?? "",
          oninput: (e) => {
            ui.draft[key] = e.target.value;
            versions[id] = (versions[id] ?? 0) + 1;
            updatePreview(e.target.value);
          } }), preview);
    };
    const parse = (v = "") => (v.trim() === "" ? null : /^\d+(\.\d+)?$/.test(v.trim()) && Number(v) <= 100 ? Number(v) : NaN);
    return card("settings", s.settings,
      a.updateSettings ? [o.scheduled === true ? [toggle("auto", s.auto, st.autoUpdate === true, (on) => ({ autoUpdate: on })),
        h("label", { class: "um-toggle" }, h("span", {}, s.autoTime), h("input", { type: "time", "data-key": "time", value: st.updateTime ?? "", disabled: blocked() || st.autoUpdate !== true, onchange: (e) => e.target.value && run("time", () => a.updateSettings({ ...full, updateTime: e.target.value })) }))] : null,
        h("h3", {}, s.panels), Object.entries(PANELS).map(([name, id]) => toggle(`panel-${name}`, s[name], !hidden.has(id), (on) => ({ hiddenPanels: on ? [...hidden].filter((x) => x !== id) : [...hidden, id] })))] : null,
      manual.map(([id, name, save, clear]) => details(`manual-${id}`, s.manualEntry(name), h("form", { onsubmit: (e) => {
        e.preventDefault();
        if (disposed || !save || blocked()) return;
        const when = (k) => {
          const v = ui.draft[`${id}-${k}`];
          if (!v) return undefined;
          const date = new Date(v);
          // Reject nonexistent wall times that Date would move across a DST gap.
          const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
          if (!Number.isFinite(date.getTime()) || local.toISOString().slice(0, 16) !== v.slice(0, 16)) throw new RangeError();
          return date.toISOString();
        };
        const usedPercent = parse(ui.draft[`${id}-weekly`]), five = parse(ui.draft[`${id}-five`]);
        if (usedPercent === null || Number.isNaN(usedPercent) || Number.isNaN(five) || (five === null && ui.draft[`${id}-fiveReset`])) {
          ui.message = { ok: false, text: s.badPercent }; return draw();
        }
        const payload = { usedPercent };
        try {
          payload.resetAt = when("reset");
          if (five !== null) { payload.fiveHourUsedPercent = five; payload.fiveHourResetAt = when("fiveReset"); }
        } catch { ui.message = { ok: false, text: copy.badTime }; return draw(); }
        const old = data?.[id === "muse" ? "usage" : id];
        const removed = Object.entries({ resetAt: s.resetWeekly, fiveHourUsedPercent: s.usedFive,
          fiveHourResetAt: s.resetFive, plan: s.plan, extraTokens: s.extra })
          .filter(([k]) => old?.[k] != null && payload[k] == null).map(([, label]) => label);
        if (removed.length) {
          if (!o.confirm(copy.replace(name, removed.join(", ")))) return;
          payload.confirmReplace = true;
        }
        const version = versions[id];
        run(`save-${id}`, () => save(payload), () => {
          if (versions[id] === version) for (const k of ["weekly", "reset", "five", "fiveReset"]) delete ui.draft[`${id}-${k}`];
        });
      } }, save ? [field(id, "weekly", s.usedWeekly), field(id, "reset", s.resetWeekly, "datetime-local"), id === "muse" ? null : [field(id, "five", s.usedFive), field(id, "fiveReset", s.resetFive, "datetime-local")]] : null,
        h("div", { class: "um-actions" }, save ? h("button", { class: "um-btn primary", "data-key": `save-${id}`, disabled: blocked() }, ui.busy === `save-${id}` ? s.working : s.save) : null,
          clear ? h("button", { type: "button", class: "um-btn", "data-key": `clear-${id}`, disabled: blocked(), onclick: () => o.confirm(s.clearConfirm(name)) && run(`clear-${id}`, clear) }, s.clear) : null)))));
  }

  function glyph(now) {
    const weekly = rowsOf(fromDashboard(data, o.errors), ["sevenDay"], now);
    return h("div", { class: "glyph", "aria-hidden": "true" }, weekly.map((r) =>
      h("b", { class: toneOf(r) }, h("i", { style: `width:${r.left ?? 0}%` }))));
  }

  function draw() {
    if (disposed) return;
    const now = o.now ?? Date.now(), dark = o.theme === "dark" || (o.theme !== "light" && media.matches), hidden = new Set(data?.settings?.hiddenPanels ?? []);
    const show = (name) => !hidden.has(PANELS[name]);
    drawnFocus = host.contains(document.activeElement) ? document.activeElement.dataset.key : drawnFocus;
    const refresh = a.refresh ? h("button", { type: "button", class: `um-refresh${ui.busy === "refresh" ? " busy" : ""}`, "data-key": "refresh", "aria-label": s.refresh, disabled: blocked(), onclick: () => run("refresh", () => a.refresh()) }) : null;
    if (refresh) refresh.innerHTML = REFRESH;
    host.replaceChildren(h("div", { class: "uw um", "data-theme": dark ? "dark" : "light", lang: o.locale },
      h("header", { class: "um-top" }, glyph(now), h("h1", {}, s.title, badge() ? h("span", { class: "um-badge" }, badge()) : null), refresh),
      h("p", { class: `um-message${ui.message && !ui.message.ok ? " bad" : ""}`, role: "status" }, ui.message?.text ?? "",
        ui.retry && a.reload ? button("reload", copy.reload, () => a.reload()) : null),
      h("main", { class: "um-grid" }, limits(now), history(now), show("rankings") ? rankings() : null, show("candidates") ? candidates() : null, settings())));
    if (drawnFocus && !ui.busy) { host.querySelector(`[data-key="${CSS.escape(drawnFocus)}"]`)?.focus({ preventScroll: true }); drawnFocus = null; }
  }

  draw();
  media.addEventListener("change", draw);
  // Only time-sensitive limits and their glyph change while a field or chart has focus.
  function tick() {
    if (disposed || document.hidden) return;
    const now = o.now ?? Date.now();
    host.querySelector(".um-top .glyph")?.replaceWith(glyph(now));
    host.querySelector('.um-card[aria-labelledby="um-limits"]')?.replaceWith(limits(now));
  }
  const timer = o.now === undefined ? setInterval(tick, 60e3) : undefined;
  document.addEventListener("visibilitychange", tick);
  window.addEventListener("pageshow", tick);
  const handle = {
    update(next) {
      if (disposed || next === data) return;
      // Rebind actions and mount a new meter to move between scopes.
      if (next && data?.scope && next.scope !== data.scope) return;
      if (next && (older(next) || (Number.isSafeInteger(data?.revision) && next.revision === data.revision))) return;
      generation++;
      ui.busy = null;
      ui.message = ui.retry = null;
      if (!next) { ui.draft = {}; ui.open.clear(); }
      data = next;
      draw();
    },
    destroy() {
      if (disposed) return;
      disposed = true;
      generation++;
      clearInterval(timer);
      media.removeEventListener("change", draw);
      document.removeEventListener("visibilitychange", tick);
      window.removeEventListener("pageshow", tick);
      mounted.delete(host);
      host.replaceChildren();
    },
  };
  mounted.set(host, handle);
  return handle;
}
