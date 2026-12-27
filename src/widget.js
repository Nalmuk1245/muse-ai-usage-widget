import { STRINGS, clock, describe, resetOf, rowsOf, strings, toneOf } from "./core.js";
import { ICONS } from "./icons.js";

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const u = (n) => `calc(${n}*var(--u))`;
const at = (o) => Object.entries(o).map(([k, v]) => `${k}:${typeof v === "number" ? u(v) : v}`).join(";");
const text = (c, style, html) => `<div class="abs ${c}" style="${at(style)}">${html}</div>`;
export const pct = (r) => (r.left === null ? `<span class="none">—</span>` : `${r.left}<small>%</small>`);
const demo = (data, left, top) => (data.demo ? text("demo", { left, top, "font-size": 7.6 }, "DEMO") : "");
export const bar = (r) => `<i style="width:${r.left ?? 0}%"></i>`;
export const glyph = (rows, style = "") => `<div class="glyph" aria-hidden="true" style="${style}">${rows.slice(0, 3).map((r) => `<b class="${toneOf(r)}">${bar(r)}</b>`).join("")}</div>`;
const staleClass = (r) => (r.state === "stale" ? "stale" : "");

// The full source stays in the accessible label. Keep compact flags visible even when stale.
function label(r, s) {
  if (r.left === null) return s[r.state];
  const ko = s === STRINGS.ko;
  const source = r.manual || r.source === "manual" ? s.manual : /experimental|실험/i.test(r.source) ? (ko ? "실험" : "exp.") :
    !(typeof r.source === "string" && r.source.trim()) ? (ko ? "출처?" : "source?") : "";
  return [source, r.state === "stale" ? s.stale : ""].filter(Boolean).join(" · ");
}

function medium(data, o) {
  const { now, s, icons } = o, rows = rowsOf(data, ["sevenDay"], now).slice(0, 3);
  const five = rowsOf(data, ["fiveHour"], now);
  return glyph(rows, at({ left: 18.3, top: 63, width: 42, height: 27 })) +
    text("title", { left: 18.3, top: 110, "font-size": 12.6 }, esc(s.title)) + text("sub", { left: 18.3, top: 123.8, "font-size": 9.2 }, esc(s.sorted)) + demo(data, 18.3, 40.3) +
    text("head r", { right: 61, top: 23.7, "font-size": 9 }, esc(s.left)) + text("head r", { right: 18.3, top: 23.7, "font-size": 9 }, esc(s.resets)) +
    rows.map((r, i) => { const y = 40.3 + i * 34.7; return `<div class="${toneOf(r)}" role="img" aria-label="${esc(describe(r, now, s))}">` +
      text("logo", { left: 99.7, top: y, width: 14.6, height: 14.6 }, icons[r.id] ?? "") +
      text("name stacked", { left: 120, top: y, "font-size": 11.7 }, `${esc(r.name)}<small class="${staleClass(r)}">${esc(label(r, s) || s.sevenDay)}</small>`) +
      text("bar", { left: 195.3, top: y, width: 60.3 }, bar(r)) +
      text("pct r", { right: 61, top: y, "font-size": 13.4 }, pct(r)) + text("reset r", { right: 18.3, top: y + 0.8, "font-size": 9.9 }, resetOf(r, now, s)) + `</div>`; }).join("") +
    (five.length ? text("more", { left: 99.7, top: 144.6, "font-size": 10.4 }, `<span>${esc(s.fiveHour)}</span>&ensp;` + five.map((r) => `${esc(r.name)} ${r.left === null ? "—" : `${r.left}%`}${r.state === "stale" ? ` <span class="stale">${esc(s.stale)}</span>` : ""}`).join(`<span> · </span>`)) : "");
}

function large(data, o) {
  const { now, s, icons } = o, rows = rowsOf(data, ["sevenDay", "fiveHour"], now).slice(0, 6);
  const seen = rows.map((r) => r.seen).filter(Number.isFinite), oldest = Math.min(...seen);
  const first = 92.2 + (6 - rows.length) * 2, pitch = Math.min(64, (323 - first) / Math.max(1, rows.length - 1));
  return glyph(rows.filter((r) => r.kind === "sevenDay"), at({ left: 18.3, top: 37, width: 42, height: 27 })) +
    text("title", { left: 80, top: 38.6, "font-size": 15.2 }, esc(s.title)) + text("sub", { left: 80, top: 54.8, "font-size": 10 }, esc(s.sorted)) + demo(data, 150, 38.6) +
    text("head r", { right: 76, top: 65.8, "font-size": 9 }, esc(s.left)) + text("head r", { right: 18.3, top: 65.8, "font-size": 9 }, esc(s.resets)) +
    rows.map((r, i) => { const y = first + i * pitch, note = label(r, s); return `<div class="${toneOf(r)}" role="img" aria-label="${esc(describe(r, now, s))}">` +
      text("logo", { left: 18.3, top: y, width: 20.6, height: 20.6 }, icons[r.id] ?? "") +
      text("name", { left: 49.5, top: y - 6, "font-size": 13 }, esc(r.name)) +
      text("sub", { left: 49.5, top: y + 8, "font-size": 9.1 }, `${esc(s[r.kind])}${note ? ` · <span class="${staleClass(r)}">${esc(note)}</span>` : ""}`) +
      text("bar", { left: 151.6, top: y, width: 65 }, bar(r)) +
      text("pct r", { right: 76, top: y, "font-size": 17.4 }, pct(r)) + text("reset r", { right: 18.3, top: y, "font-size": 11 }, resetOf(r, now, s)) + `</div>` +
      (i < rows.length - 1 ? `<div class="line" style="${at({ left: 18.3, right: 18.3, top: y + pitch / 2 })}"></div>` : ""); }).join("") +
    // The oldest reading, so the footer never makes an old value look fresh.
    text("sub", { left: 18.3, top: 359.5, "font-size": 9 }, esc(!seen.length ? s.never : (oldest === Math.max(...seen) ? s.updated : s.since)(clock(oldest, o.locale, o.timeZone))));
}

function small(data, o) {
  const { now, s, icons } = o, rows = rowsOf(data, ["sevenDay"], now).slice(0, 3);
  return text("title", { left: 16, top: 23, "font-size": 13 }, esc(s.title)) + demo(data, 75, 23) + text("head r", { right: 16, top: 23.6, "font-size": 9 }, esc(s.weeklyLeft)) +
    rows.map((r, i) => { const y = 52.5 + i * 41, note = label(r, s); return `<div class="${toneOf(r)}" role="img" aria-label="${esc(describe(r, now, s))}">` +
      text("logo", { left: 16, top: y, width: 14.6, height: 14.6 }, icons[r.id] ?? "") +
      text(note ? "name stacked" : "name", { left: 36, top: note ? y - 2 : y, "font-size": 11.7 }, `${esc(r.name)}${note ? `<small class="${staleClass(r)}">${esc(note)}</small>` : ""}`) +
      text("pct r", { right: 16, top: y, "font-size": 14.4 }, pct(r)) +
      text("bar", { left: 16, right: 16, top: y + 15 }, bar(r)) + `</div>`; }).join("");
}

/** `fill`: use the height of `el` too. Set it when the widget area has a fixed size.
 *  `icons` values are inserted as SVG markup: pass only markup you trust. */
export function renderUsageWidget(el, data, { size = "medium", theme = "light", now = Date.now(), locale = "ko", timeZone, icons, fill = false } = {}) {
  const draw = { small, medium, large }[size];
  if (!draw) throw new Error(`unknown size: ${size}`);
  el.classList.add("uw-host");
  el.classList.toggle("uw-fill", fill);
  el.innerHTML = `<section class="uw" data-size="${size}" data-theme="${theme === "dark" ? "dark" : "light"}" aria-label="${esc(strings(locale).title)}">${draw(data, { now, s: strings(locale), locale, timeZone, icons: { ...ICONS, ...icons } })}</section>`;
}
