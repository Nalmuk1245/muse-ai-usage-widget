// Browser checks are offline. Set CAPTURE_DIR to write preview images outside the source tree.
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import a from "node:assert/strict";

const require = createRequire(import.meta.url), { chromium } = require("playwright");
const axe = process.env.SKIP_AXE === "1" ? null : fs.readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");
if (!axe) console.warn("SKIP_AXE=1 — accessibility audit skipped");
const root = fileURLToPath(new URL("..", import.meta.url)), captures = process.env.CAPTURE_DIR;
if (captures) fs.mkdirSync(captures, { recursive: true });
const base = "https://fixture.invalid/demo/index.html";
const originURL = new URL(base).origin;
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ["--disable-background-networking"] });
let failed = 0;
const page = async (query, width, height, run) => {
  const p = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 2, timezoneId: "Asia/Seoul", serviceWorkers: "block" }), errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.setDefaultTimeout(10000);
  await p.route("**/*", (route) => {
    const { origin, pathname } = new URL(route.request().url());
    if (origin !== originURL || !/^\/(demo|src|server)\/[\w.-]+\.(html|js|css|json)$/.test(pathname)) {
      errors.push(`Unexpected request ${pathname}`);
      return route.abort();
    }
    return route.fulfill({ path: path.join(root, pathname) });
  });
  try { await p.goto(base + query); await p.waitForSelector(".uw"); await run(p); a.deepEqual(errors, []); console.log("ok  ", query || "(page)", width); } catch (e) { failed++; console.log("FAIL", query, width, e.message, ...errors); } finally { await p.close(); }
};
const audit = async (p) => {
  a.equal(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll(".um")].every(e => e.scrollWidth <= e.clientWidth)), true, "content overflows");
  if (!axe) return;
  await p.evaluate(axe);
  const v = await p.evaluate(() => axe.run(document, { runOnly: ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"] }).then((r) => r.violations.map((x) => `${x.id}: ${x.nodes.slice(0, 3).map((n) => n.target + " " + (n.any[0]?.message ?? "")).join(" | ")}`)));
  a.deepEqual(v, []);
};
const shot = (p, name) => captures && p.screenshot({ path: path.join(captures, name), fullPage: true });

// Compare actual element boundaries as well as the rendered percentage bars.
function layoutIssues(widgets) {
  return widgets.flatMap((w) => {
    const W = w.getBoundingClientRect(), els = [...w.querySelectorAll(".abs")].map((e) => ({ t: e.textContent || e.className, r: e.getBoundingClientRect() })), out = [];
    w.querySelectorAll(".bar").forEach((b) => {
      const n = parseInt(b.parentElement.querySelector(".pct").textContent) || 0;
      const f = 100 * b.firstElementChild.getBoundingClientRect().width / b.getBoundingClientRect().width;
      if (Math.abs(n - f) > 0.5) out.push(`bar ${f} is not ${n}%`);
    });
    els.forEach((x, i) => {
      if (x.r.left < W.left + 8 || x.r.right > W.right - 8 || x.r.top < W.top || x.r.bottom > W.bottom - 4) out.push(`outside ${x.t}`);
      els.slice(i + 1).forEach((y) => {
        if (Math.min(x.r.right, y.r.right) - Math.max(x.r.left, y.r.left) > 1 && Math.min(x.r.bottom, y.r.bottom) - Math.max(x.r.top, y.r.top) > 2) out.push(`overlap ${x.t}|${y.t}`);
      });
    });
    return out.map(issue => (w.dataset.case ?? w.dataset.size) + ' ' + issue);
  });
}
const jobs = [];
for (const theme of ["light", "dark"]) {
  jobs.push(page(`?theme=${theme}`, 390, 844, async (p) => { await audit(p); await shot(p, `page-mobile-${theme}.png`); }));
  jobs.push(page(`?theme=${theme}`, 1200, 900, async (p) => { await audit(p); await shot(p, `page-wide-${theme}.png`); }));
  jobs.push(page(`?theme=${theme}&lang=en`, 320, 700, audit), page(`?theme=${theme}&state=empty`, 390, 844, async (p) => { await audit(p); await shot(p, `page-empty-${theme}.png`); }));
  jobs.push(page(`?view=widget&theme=${theme}`, 404, 860, async (p) => {
    a.deepEqual(await p.$$eval(".uw", layoutIssues), []);
    a.equal(await p.locator(".uw .demo").count(), 3);
    await audit(p);
    await shot(p, `widget-${theme}.png`); }));
}
jobs.push(page("?view=widget&lang=en", 404, 860, async (p) => { a.match(await p.textContent(".uw"), /7d left/); }));
jobs.push(page("?state=empty", 390, 844, async (p) => { // no other service or chat app needed: refresh and typing both work from nothing
  a.equal(await p.locator(".um-badge").textContent(), "DEMO"); await p.locator('[data-key="refresh"]').click(); await p.locator(".um-row.muse:not(.off)").waitFor();
  await p.locator('[data-key="manual-claude"]').click(); await p.locator('[data-key="claude-weekly"]').fill("12.5"); await p.locator('[data-key="claude-reset"]').fill("2099-01-01T09:00"); await p.locator('[data-key="save-claude"]').click(); await p.locator(".um-row.claude", { hasText: "88%" }).waitFor(); a.match(await p.locator(".um-row.claude .um-abs").textContent(), /1\. 1\./); }));
jobs.push(page("?view=widget", 404, 860, async (p) => {
  await p.evaluate(async () => {
    const { renderUsageWidget, fromDashboard } = await import("../src/index.js"), { shiftMock } = await import("./mock.js");
    const now = Date.now(), mock = shiftMock(await (await fetch("mock.json")).json(), now);
    const add = (size, w, h, state, data, theme = "light", locale = "ko") => {
      const el = document.createElement("div");
      el.style.cssText = `width:${w}px;height:${h}px`;
      const inner = document.createElement("div");
      el.append(inner); document.body.append(el);
      renderUsageWidget(inner, fromDashboard(data), { size, theme, locale, fill: true, now });
      const box = inner.querySelector(".uw");
      box.dataset.case = [state, size, w, h, theme, locale].join(" ");
      if (box.offsetWidth !== w || box.offsetHeight !== h) throw Error(box.dataset.case);
    };
    for (const [size, w, h] of [["small", 170, 150], ["medium", 364, 150], ["large", 338, 354], ["large", 364, 340], ["large", 329, 345]]) add(size, w, h, "short", mock);
    const sizes = [["small", 158, 158], ["medium", 338, 158], ["large", 360, 360]];
    for (const state of ["mock", "expired", "empty", "full", "stale", "manual", "unknown"]) {
      const data = structuredClone(mock);
      data.demo = true;
      for (const id of ["gpt", "claude", "usage"]) {
        const b = data[id];
        if (state === "expired") b.fiveHourResetAt = b.resetAt = new Date(now - 1).toISOString();
        if (state === "empty") data[id] = null;
        if (state === "full") b.usedPercent = 0;
        if (state === "stale" || state === "unknown") b.checkedAt = new Date(now - 91 * 60000).toISOString();
        if (state === "manual") b.source = "manual";
        if (state === "unknown") delete b.source;
      }
      for (const theme of ["light", "dark"]) for (const locale of ["ko", "en"]) for (const [size, w, h] of sizes) add(size, w, h, state, data, theme, locale);
    }
  });
  const bad = await p.$$eval(".uw[data-case]", layoutIssues);
  a.deepEqual(bad.slice(0, 15), []);
}));
jobs.push(page("?state=empty&lang=en", 320, 700, async (p) => {
  await p.emulateMedia({ reducedMotion: "reduce" });
  a.equal(await p.locator('[data-key="auto"]').evaluate(el => getComputedStyle(el, "::after").transitionDuration), "0s");
  await p.evaluate(() => window.meter.update({ usage: { source: "s".repeat(60), plan: "p".repeat(60) } }));
  a.equal(await p.locator(".um").evaluate(e => e.scrollWidth <= e.clientWidth), true);
}));
jobs.push(page("?state=readonly", 390, 844, async (p) => { a.equal(await p.locator(".um-refresh, .um-btn, #um-settings").count(), 0); }));
jobs.push(page("", 390, 844, async (p) => {
  const said = (t) => p.locator(".um-message", { hasText: t }).waitFor(), key = (k) => p.locator(`[data-key="${k}"]`);
  await key("refresh").click(); await said("반영했어요");
  await key("req-1").click(); await key("done-1").waitFor(); await key("done-1").click(); await key("done-1").waitFor({ state: "detached" }); await key("undo-1").click(); await key("req-1").waitFor();
  await key("days-30").click(); a.equal(await key("days-30").getAttribute("aria-pressed"), "true");
  await key("panel-rankings").click(); await p.locator("#um-rankings").waitFor({ state: "detached" }); await key("panel-rankings").click(); await p.locator("#um-rankings").waitFor();
  a.equal(await key("auto").isChecked(), false); await key("auto").click(); await p.waitForFunction(() => !document.querySelector('[data-key="time"]').disabled && !document.querySelector('[data-key="auto"]').disabled);
  await key("manual-gpt").click(); await key("gpt-weekly").fill("140"); await key("save-gpt").click(); await said("0에서 100"); a.equal(await key("gpt-weekly").inputValue(), "140");
  await key("gpt-weekly").fill("25"); await key("gpt-five").fill("10"); p.once("dialog", (d) => d.accept()); await key("save-gpt").click(); await said("반영했어요"); await p.locator(".um-row", { hasText: "수동" }).first().waitFor(); a.equal(await key("gpt-weekly").inputValue(), "");
  p.once("dialog", (d) => d.dismiss()); await key("clear-gpt").click(); a.equal(await p.locator(".um-row.gpt.off").count(), 0);
  p.once("dialog", (d) => d.accept()); await key("clear-gpt").click(); await p.locator(".um-row.gpt.off").waitFor();
  const plot = p.locator(".um-plot").first(); await plot.hover({ position: { x: 100, y: 40 } }); await p.locator(".um-tip:not([hidden])").first().waitFor(); await plot.focus(); await p.keyboard.press("Home"); await p.keyboard.press("ArrowRight"); a.match(await plot.getAttribute("aria-valuetext"), /%/);
  await key("table").click(); a.ok(await p.locator(".um-scroll tbody tr").count() > 10);
}));
jobs.push(page("", 390, 844, async (p) => { // hostile text stays text; a failing action is reported
  await p.evaluate(async () => { const { renderUsageMeter, renderUsageWidget, fromDashboard } = await import("../src/index.js"), x = '<img src=x onerror="window.hit=1">'; const d = { rankings: [{ name: x, frequency: x, basis: x, weight: 5 }], candidates: [{ id: 1, title: x, description: x, impact: x }], usage: { plan: x } };
    renderUsageMeter(document.getElementById("app"), d, { actions: { refresh: () => Promise.reject(new Error("no")) } }); const el = document.createElement("div"); const s = fromDashboard(d); s.services[0].name = x; renderUsageWidget(el, s); if (el.querySelector("img")) window.hit = 1; });
  a.equal(await p.locator("#app img").count(), 0); a.equal(await p.evaluate(() => window.hit), undefined); await p.locator('[data-key="refresh"]').click(); await p.locator(".um-message.bad").waitFor();
  await p.evaluate(async () => { const { renderUsageMeter } = await import("../src/index.js"); renderUsageMeter(document.getElementById("app"), {}, { actions: { refresh: async () => ({ dashboard: {}, changed: false }) } }); }); a.equal(await p.locator(".um-badge").count(), 0); await p.locator('[data-key="refresh"]').click(); await p.locator(".um-message", { hasText: "새로 저장된 값이 없어요" }).waitFor(); }));
jobs.push(page("?state=empty", 390, 844, async p => {
  const result = await p.evaluate(async () => {
    const { renderUsageMeter, createActions } = await import("../src/index.js");
    const host = document.getElementById("app"), key = k => host.querySelector('[data-key="' + k + '"]');
    const pct = () => host.querySelector(".um-row.muse .pct").textContent;
    const input = (k, value) => { key(k).value = value; key(k).dispatchEvent(new Event("input")); };
    const t = Date.now(), step = () => new Promise(r => setTimeout(r, 0));
    const snap = (usedPercent, revision = 1) => ({ scope: "same", revision, demo: false, gpt: null, claude: null, history: [], claudeHistory: [], gptHistory: [], rankings: [], candidates: [], settings: { hiddenPanels: [] },
      usage: { usedPercent, checkedAt: new Date(t).toISOString(), resetAt: new Date(t + 30000).toISOString() } });
    const result = [];
    let resolve, m;
    for (const remount of [false, true]) {
      m = renderUsageMeter(host, snap(30), { actions: { refresh: () => new Promise(r => { resolve = r; }) } });
      key("refresh").click();
      if (remount) { m.destroy(); m = renderUsageMeter(host, snap(20, 2)); }
      else m.update(snap(20, 2));
      resolve(snap(90)); await step(); result.push(pct()); m.destroy();
    }
    m = renderUsageMeter(host, {}, { timeZone: "UTC", actions: { saveMuseUsage: () => new Promise(r => { resolve = r; }) } });
    key("manual-muse").click(); await step();
    input("muse-weekly", "33"); input("muse-reset", "2030-01-01T09:00");
    result.push(key("muse-reset").parentElement.textContent.includes("Asia/Seoul") && key("muse-reset").parentElement.textContent.includes("UTC"));
    key("save-muse").click(); input("muse-weekly", "77"); resolve(snap(33)); await step();
    result.push(key("muse-weekly").value); m.destroy();
    let writes = 0, reads = 0;
    const actions = createActions(async name => {
      if (name !== "getdashboard") { writes++; return {saved: true}; }
      if (++reads === 1) throw Error("offline");
      return snap(15, 2);
    }, snap(20));
    m = renderUsageMeter(host, snap(20), { actions });
    key("refresh").click(); await step(); key("reload").click(); await step();
    result.push(writes, reads, pct()); m.destroy();
    const oldNow = Date.now; Date.now = () => t;
    try {
      m = renderUsageMeter(host, snap(20));
      key("days-30").focus(); Date.now = () => t + 61000;
      window.dispatchEvent(new Event("pageshow"));
      result.push(pct(), document.activeElement.dataset.key);
    } finally { Date.now = oldNow; m.destroy(); }
    return result;
  });
  a.deepEqual(result, ["80%", "80%", true, "77", 1, 2, "85%", "—", "days-30"]);
}));
jobs.push(page("", 390, 844, async p => { // the same local icons reach the page and the widget, through plain JS and the React wrappers
  const got = await p.evaluate(async () => {
    const { renderUsageMeter, renderUsageWidget, fromDashboard } = await import("../src/index.js"), { shiftMock } = await import("./mock.js");
    const d = shiftMock(await (await fetch("mock.json")).json()), icons = { gpt: '<svg class="mine" aria-hidden="true" viewBox="0 0 24 24"><path fill="currentColor" d="M0 0h24v24H0z"/></svg>' };
    // A minimal stand-in for React's hooks: run each component once, then its effects.
    const url = t => URL.createObjectURL(new Blob([t], { type: "text/javascript" }));
    window.fx = [];
    const stub = url("export const useRef = current => ({ current }), useEffect = f => { window.fx.push(f); }, createElement = (t, p) => p.ref.current = document.createElement(t);");
    const source = (await (await fetch("../src/react.js")).text()).replace('"react"', JSON.stringify(stub)).replace(/"(\.\/[\w.]+)"/g, (_, f) => JSON.stringify(new URL("../src/" + f, location.href).href));
    const R = await import(url(source)), mount = (C, props) => { const el = C(props); document.body.append(el); window.fx.splice(0).forEach(f => f()); return el; };
    const plain = () => document.body.appendChild(document.createElement("div")), page = plain(), widget = plain();
    renderUsageMeter(page, d, { icons, theme: "light" }); renderUsageWidget(widget, fromDashboard(d), { icons, size: "large" });
    return [page, widget, mount(R.UsageMeter, { dashboard: d, icons, theme: "light" }), mount(R.UsageWidget, { dashboard: d, icons, size: "large" })].map(el => {
      const mine = [...el.querySelectorAll(".mine")], ink = getComputedStyle(el.querySelector(".uw")).color;
      return [mine.length, el.querySelectorAll(".gpt .logo rect").length, el.querySelectorAll(".claude .logo rect").length > 0, mine.every(x => getComputedStyle(x).color === ink)];
    });
  });
  a.deepEqual(got, [[3, 0, true, true], [2, 0, true, true], [3, 0, true, true], [2, 0, true, true]]);
}));
await Promise.all(jobs); await browser.close(); process.exit(failed ? 1 : 0);
