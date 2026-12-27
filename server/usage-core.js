/**
 * Host requirement: authenticate the owner and select its Space store before every call,
 * including reads. Scope detects stale clients; it is never an authorization credential.
 * transaction(fn) must serialize competing writers on the same store, await fn and
 * commit on resolution or roll back on rejection. See sqlite-store.js for a reference.
 */
const HISTORY_LIMIT = 500, FUTURE_MS = 5 * 60e3;
const SERVICES = { usage: "history", gpt: "gptHistory", claude: "claudeHistory" };
const KEYS = [...Object.keys(SERVICES), ...Object.values(SERVICES), "rankings", "candidates", "settings"];
const DEMO_KEYS = [...KEYS, ...Object.keys(SERVICES).map(k => "cleared:" + k)];
export const DEFAULT_SETTINGS = Object.freeze({ autoUpdate: false, updateTime: "08:00", hiddenPanels: Object.freeze([]) });

export class UsageError extends Error {
  constructor(message, code = "INVALID_INPUT") { super(message); this.code = code; }
}
const fail = (m, code) => { throw new UsageError(m, code); };
const object = (v) => (v && typeof v === "object" && !Array.isArray(v) ? v : fail("input must be an object"));
const percent = (v, name) => (typeof v === "number" && v >= 0 && v <= 100 ? v : fail(`${name} must be a number from 0 to 100`));
const text = (v, name, max = 200) => (typeof v === "string" && v.length <= max ? v : fail(`${name} must be text of at most ${max} characters`));
const maybe = (v, check, ...rest) => (v === undefined || v === null ? null : check(v, ...rest));
function time(v, name) {
  // Date.parse alone rolls a nonexistent February 30 into March.
  const match = typeof v === "string" && /^(\d{4}-\d\d-\d\d)T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d+)?)?(?:Z|[+-](?:[01]\d|2[0-3]):?[0-5]\d)$/.exec(v);
  if (!match || !Number.isFinite(Date.parse(v)) || new Date(match[1]).toISOString().slice(0, 10) !== match[1])
    fail(`${name} must be an ISO 8601 time with a time zone`);
  return new Date(v).toISOString();
}
const newScope = () => [...globalThis.crypto.getRandomValues(new Uint8Array(16))].map(n => n.toString(16).padStart(2, "0")).join("");
const unchanged = () => ({ saved: false, reason: "not newer than the saved reading" });

export function createUsageCore({ store, readMuseUsage, readDemoUsage, demoData, now = Date.now }) {
  if (typeof store?.transaction !== "function") fail("serialized transaction required");
  const names = ["getdashboard", "refreshusage", "updateusage", "clearusage", "savegptusage", "cleargptusage",
    "saveclaudeusage", "clearclaudeusage", "updatesettings", "requestscript", "completescript", "resetcandidate", "enddemo"];
  if (demoData) names.push("startdemo");

  // Cache only inside this transaction, including its own writes. Never cache a whole action response.
  function execute(name, input, prepared) {
    return store.transaction(async () => {
      const meta = (await store.get("usageMeta")) ?? { scope: newScope(), revision: 0 };
      if (!meta.scope || typeof meta.scope !== "string" || !Number.isSafeInteger(meta.revision) || meta.revision < 0)
        fail("invalid store metadata");
      const mode = await store.get("mode");
      if (mode != null && mode !== "demo") fail("invalid store mode");
      let demo = mode === "demo";
      const cache = new Map();
      const read = async (k, fallback) => {
        const key = demo ? "demo:" + k : k;
        if (!cache.has(key)) cache.set(key, await store.get(key));
        return cache.get(key) ?? fallback;
      };
      const write = async (k, v) => {
        const key = demo ? "demo:" + k : k;
        await store.set(key, v);
        cache.set(key, v);
      };
      async function dashboard() {
        const out = { scope: meta.scope, revision: meta.revision, demo };
        for (const [k, history] of Object.entries(SERVICES)) {
          out[k] = await read(k, null);
          out[history] = await read(history, []);
        }
        return { ...out, rankings: await read("rankings", []), candidates: await read("candidates", []), settings: await read("settings", { ...DEFAULT_SETTINGS, hiddenPanels: [] }) };
      }
      if (name === "getdashboard") {
        if (!meta.revision) { meta.revision = 1; await store.set("usageMeta", meta); }
        return dashboard();
      }
      if (input.scope !== meta.scope) fail("scope changed; reload dashboard", "SCOPE_CHANGED");
      if (input.expectedRevision !== undefined && input.expectedRevision !== meta.revision)
        fail("revision changed; reload dashboard", "REVISION_CHANGED");

      async function record(key, v) {
        const source = text(v.source ?? "manual", "source", 60).trim();
        if (!source) fail("source required");
        if (v.checkedAt == null && v.source !== "manual") fail("checkedAt is required unless source is manual");
        const at = maybe(v.checkedAt, time, "checkedAt") ?? new Date(now()).toISOString();
        const stamp = Date.parse(at);
        if (stamp > now() + FUTURE_MS) fail("checkedAt is in the future");
        const next = { usedPercent: percent(v.usedPercent, "usedPercent"), resetAt: maybe(v.resetAt, time, "resetAt"), checkedAt: at,
          ...(key === "usage" ? { plan: maybe(v.plan, text, "plan", 60), extraTokens: maybe(v.extraTokens, (x) => Number.isFinite(x) ? x : text(x, "extraTokens", 60)) }
            : { fiveHourUsedPercent: maybe(v.fiveHourUsedPercent, percent, "fiveHourUsedPercent"), fiveHourResetAt: maybe(v.fiveHourResetAt, time, "fiveHourResetAt") }),
          source };
        const saved = await read(key, null);
        if (saved && Date.parse(time(saved.checkedAt, "saved.checkedAt")) >= stamp) return unchanged();
        const floor = await read("cleared:" + key, null);
        if (floor && v.checkedAt == null && input.expectedRevision === undefined) fail("revision required after clear", "REVISION_CHANGED");
        if (floor && (floor.at >= stamp || (prepared && floor.revision > prepared.revision))) return unchanged();
        if (input.confirmReplace !== true && Object.keys(next).some(field => next[field] == null && saved?.[field] != null))
          fail("confirmReplace required", "CONFIRM_REPLACE");
        const history = await read(SERVICES[key], []);
        await write(SERVICES[key], [...history.filter(h => h.checkedAt !== at), { checkedAt: at, usedPercent: next.usedPercent }].slice(-HISTORY_LIMIT));
        await write(key, next);
        return { saved: true };
      }
      async function clear(key) {
        if (input.expectedRevision === undefined) fail("revision required for clear", "REVISION_CHANGED");
        const saved = await read(key, null), floor = await read("cleared:" + key, null);
        const at = Math.max(now(), saved ? Date.parse(time(saved.checkedAt, "saved.checkedAt")) : 0, floor?.at ?? 0);
        await write("cleared:" + key, { at, revision: meta.revision + 1 });
        await write(key, null);
        await write(SERVICES[key], []);
        return { cleared: true };
      }
      async function change() {
        switch (name) {
          case "updateusage": return record("usage", input);
          case "savegptusage": return record("gpt", input);
          case "saveclaudeusage": return record("claude", input);
          case "clearusage": return clear("usage");
          case "cleargptusage": return clear("gpt");
          case "clearclaudeusage": return clear("claude");
          case "refreshusage": {
            const source = input.source ?? "manual";
            if (source !== "manual" && source !== "auto") fail("source must be manual or auto");
            if (source === "auto" && (demo || !(await read("settings", DEFAULT_SETTINGS)).autoUpdate))
              return { saved: false, reason: "automatic updates are off" };
            const provider = demo ? readDemoUsage : readMuseUsage;
            if (!provider) fail("no Muse usage source is connected");
            if (!prepared) return { prepare: provider, revision: meta.revision };
            if (!prepared.value.checkedAt) fail("readMuseUsage must return checkedAt");
            return record("usage", { ...prepared.value, source: demo ? "demo" : (prepared.value.source ?? "muse") });
          }
          case "updatesettings": {
            const { autoUpdate, updateTime, hiddenPanels } = input;
            if (typeof autoUpdate !== "boolean") fail("autoUpdate must be true or false");
            if (typeof updateTime !== "string" || !/^([01]\d|2[0-3]):[0-5]\d$/.test(updateTime)) fail("updateTime must be HH:MM");
            if (!Array.isArray(hiddenPanels) || hiddenPanels.some(p => p !== "ranking" && p !== "candidates")) fail("invalid hiddenPanels");
            await write("settings", { autoUpdate, updateTime, hiddenPanels: [...new Set(hiddenPanels)] });
            return { saved: true };
          }
          case "requestscript": case "completescript": case "resetcandidate": {
            const status = { requestscript: "requested", completescript: "completed", resetcandidate: "candidate" }[name];
            const id = input.candidateId;
            if (!Number.isSafeInteger(id) || id < 1) fail("candidateId must be a positive integer");
            const list = await read("candidates", []);
            if (!list.some(c => c.id === id)) fail("no such candidate");
            await write("candidates", list.map(c => c.id === id ? { ...c, status } : c));
            return { status };
          }
          case "enddemo":
            if (!demo) return { ended: false };
            await store.set("mode", null);
            for (const key of DEMO_KEYS) await store.set("demo:" + key, null);
            demo = false;
            meta.scope = newScope();
            return { ended: true };
          case "startdemo":
            if (demo) fail("the demo is already on");
            for (const key of KEYS) if ((await read(key, null)) !== null) fail("the store is not empty");
            if (!prepared) return { prepare: demoData };
            demo = true;
            for (const key of KEYS) await write(key, prepared.value[key] ?? null);
            await store.set("mode", "demo");
            meta.scope = newScope();
            return { started: true };
        }
      }
      const ack = await change();
      if (ack.prepare) return ack;
      if (ack.saved !== false && ack.ended !== false) {
        meta.revision++;
        await store.set("usageMeta", meta);
      }
      return input.withDashboard === true ? { ...ack, dashboard: await dashboard() } : ack;
    });
  }
  return {
    actionNames: [...names],
    async run(name, input = {}) {
      if (!names.includes(name)) fail(`unknown action ${name}`);
      const request = { ...object(input) };
      const result = await execute(name, request);
      if (!result.prepare) return result;
      // External observation/fixture loading never holds the database write lock.
      const value = object(await result.prepare());
      return execute(name, request, { value, revision: result.revision });
    },
  };
}

export function memoryStore() {
  let values = new Map(), queue = Promise.resolve();
  return {
    get: k => structuredClone(values.get(k)),
    set: (k, v) => { values.set(k, structuredClone(v)); },
    transaction(fn) {
      const task = queue.then(async () => {
        const before = new Map(values);
        try { return await fn(); } catch (error) { values = before; throw error; }
      });
      queue = task.catch(() => {});
      return task;
    },
  };
}
