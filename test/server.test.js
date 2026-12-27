import test from "node:test";
import a from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import { createUsageCore, memoryStore } from "../server/usage-core.js";
import { sqliteStore, createOwnerCore } from "../server/sqlite-store.js";
import { createActions } from "../src/actions.js";

const mock = JSON.parse(fs.readFileSync(new URL("../demo/mock.json", import.meta.url), "utf8"));
const T = Date.parse("2030-01-01T03:00:00Z"), now = () => T;
const settings = { autoUpdate: true, updateTime: "09:30", hiddenPanels: ["ranking"] };
const core = (o) => createUsageCore({ store: memoryStore(), now, ...o });
const sql = () => ({ db: new DatabaseSync(":memory:"), ownerId: "a", sessionUserId: "a", spaceId: "s", now });
const snapshot = c => c.run("getdashboard");
const guard = d => ({ scope: d.scope, expectedRevision: d.revision });
const send = async (c, name, v) => c.run(name, { ...guard(await snapshot(c)), ...v });
const reading = (n, usedPercent = n) => ({ checkedAt: new Date(T - (3 - n) * 3600000).toISOString(), usedPercent });

for (const [name, store] of [["memory", memoryStore], ["SQL", () => sqliteStore(sql())]]) {
  test(`newer readings replace older ones once, clear blocks late writes (${name})`, async () => {
    let t = T;
    const c = core({ store: store(), now: () => t });
    const save = x => send(c, "savegptusage", x);
    a.equal((await save(reading(1, 10))).saved, true);
    a.equal((await save(reading(2, 20))).saved, true);
    a.equal((await save(reading(2, 99))).saved, false);
    a.equal((await save(reading(1, 99))).saved, false);
    const d = await snapshot(c);
    a.equal(d.gpt.usedPercent, 20);
    a.deepEqual(d.gptHistory.map(h => h.usedPercent), [10, 20]);
    await a.rejects(c.run("cleargptusage", { scope: d.scope }), /revision required/);
    await send(c, "cleargptusage");
    a.equal((await save(reading(1))).saved, false);
    a.equal((await save(reading(3))).saved, false);
    const empty = await snapshot(c);
    a.deepEqual([empty.gpt, empty.gptHistory], [null, []]);
    t++;
    await a.rejects(c.run("savegptusage", { scope:d.scope, source:"manual", usedPercent:1 }), /revision required/);
    a.equal((await save({ source: "manual", usedPercent: 0 })).saved, true);
    await a.rejects(c.run("cleargptusage", guard(d)), /revision changed/);
    a.equal((await snapshot(c)).gpt.usedPercent, 0);
  });
  test(`two independent cores serialize writes (${name})`, async () => {
    const s = store(), x = core({ store: s }), y = core({ store: s });
    const { scope } = await snapshot(x);
    await Promise.all([1, 2, 3].map(i => (i === 2 ? y : x).run("saveclaudeusage", { scope, ...reading(i) })));
    const d = await snapshot(y);
    a.deepEqual(d.claudeHistory.map(x => x.usedPercent), [1, 2, 3]);
    const [first, late] = await Promise.all([x.run("savegptusage", { scope, ...reading(2) }), y.run("savegptusage", { scope, ...reading(1) })]);
    a.equal(first.saved, true);
    a.equal(late.saved, false);
    a.deepEqual((await snapshot(x)).gptHistory.map(h => h.usedPercent), [2]);
  });
  test(`failed second write, seed and demo cleanup roll back (${name})`, async () => {
    const base = store();
    let boom;
    const c = core({ demoData: () => mock, store: { ...base, set(k, v) { if (k === boom) throw new Error("disk"); return base.set(k, v); } } });
    const first = await snapshot(c);
    boom = "gpt";
    await a.rejects(send(c, "savegptusage", reading(1)), /disk/);
    a.deepEqual(await snapshot(c), first);
    boom = "demo:gptHistory";
    await a.rejects(send(c, "startdemo"), /disk/);
    a.equal(base.get("demo:gpt"), undefined);
    a.deepEqual(await snapshot(c), first);
    boom = null;
    await send(c, "startdemo");
    const seeded = await snapshot(c);
    boom = "demo:gptHistory";
    await a.rejects(send(c, "enddemo"), /disk/);
    a.deepEqual(await snapshot(c), seeded);
    boom = null;
    await send(c, "enddemo");
    a.equal(base.get("demo:gpt"), null);
  });
}

test("SQLite separates owners and Spaces and refuses legacy tables", async () => {
  const opts = sql(), first = createOwnerCore(opts);
  a.throws(() => createOwnerCore({ ...opts, sessionUserId: "b" }), /owner/);
  a.throws(() => createOwnerCore({ ...opts, spaceId: "" }), /owner/);
  const second = createOwnerCore({ ...opts, spaceId: "s2" });
  const third = createOwnerCore({ ...opts, sessionUserId: "b", ownerId: "b" });
  await send(first, "updateusage", reading(1));
  await Promise.all([second, third].map(async c => {
    a.equal((await snapshot(c)).usage, null);
    await a.rejects(c.run("updateusage", { ...guard(await snapshot(first)), ...reading(2) }), /scope/);
  }));
  a.equal((await snapshot(createOwnerCore(opts))).usage.usedPercent, 1);
  const legacy = sql();
  legacy.db.exec("CREATE TABLE ai_usage_store(key TEXT PRIMARY KEY,value TEXT NOT NULL); INSERT INTO ai_usage_store VALUES('a','1')");
  a.throws(() => createOwnerCore(legacy), /migrate/);
  a.equal(legacy.db.prepare("SELECT value FROM ai_usage_store").get().value, "1");
  a.throws(() => core({ store: { get() {}, set() {} } }), /transaction/);
});

test("bad input and normalized invalid calendar dates change nothing", async () => {
  const c = core(), d = await snapshot(c);
  for (const [name, v] of [["savegptusage", {}], ...[101,-1,"5",NaN,Infinity].map(usedPercent => ["savegptusage", { ...reading(1), usedPercent }]),
    ["savegptusage", { usedPercent: 1 }], ["savegptusage", { usedPercent: 1, source: "script" }],
    ["savegptusage", { usedPercent: 5, checkedAt: "2030-01-01T09:00:00Z" }], ["savegptusage", { usedPercent: 5, checkedAt: "2030-01-01T02:00:00" }],
    ...["2030-02-30T00:00:00Z","2030-02-29T01:00+0900","2030-00-01T01:00Z","2030-01-01T24:00Z","bad"].map(resetAt => ["savegptusage",{...reading(2), resetAt}]),
    ["updatesettings", { autoUpdate: true }], ["updatesettings", { ...settings, updateTime: "25:00" }], ["updatesettings", { ...settings, hiddenPanels: ["x"] }],
    ["requestscript", { candidateId: 1 }], ["requestscript", { candidateId: "1" }], ["constructor", {}], ["startdemo", {}]])
    await a.rejects(send(c,name,v), undefined, name);
  await a.rejects(c.run("updateusage", null));
  await a.rejects(c.run("updateusage", reading(1)), /scope/);
  a.deepEqual(await snapshot(c), d);
  await send(c,"updateusage",{ ...reading(1), resetAt: "2032-02-29T14:00+09:00" });
  a.equal((await snapshot(c)).usage.resetAt, "2032-02-29T05:00:00.000Z");
});

test("optional field loss needs explicit approval", async () => {
  for (const [action, fields] of [["savegptusage", { fiveHourUsedPercent: 0 }], ["saveclaudeusage", { fiveHourResetAt: "2030-01-02T01:00Z" }],
    ["updateusage", { plan: "Free", extraTokens: 0 }], ["updateusage", { resetAt: "2030-01-03T12:00Z" }]]) {
    const c = core();
    await send(c, action, { ...reading(1), ...fields });
    const d = await snapshot(c);
    await a.rejects(send(c, action, reading(2)), /confirmReplace/);
    a.deepEqual(await snapshot(c), d);
    a.equal((await send(c, action, { ...reading(2), confirmReplace: true })).saved, true);
  }
});

test("demo only starts on empty stores and a stale demo cannot touch real data or the next demo", async () => {
  for (const key of ["usage","gpt","claude","history","gptHistory","claudeHistory","rankings","candidates","settings"]) {
    const store = memoryStore();
    store.set(key, key === "settings" ? settings : []);
    await a.rejects(send(core({store,demoData:()=>mock}), "startdemo"), /not empty/, key);
    a.equal(store.get("mode"), undefined);
    a.equal(store.get("demo:"+key), undefined);
  }
  let live = 0, fake = 0;
  const store = memoryStore();
  const c = core({store, demoData:()=>({...mock, evil:1}), readMuseUsage:async()=>{live++;return reading(2);}, readDemoUsage:async()=>{fake++;return {...mock.usage,...reading(2)};} });
  const initial = await snapshot(c);
  const { dashboard:d } = await send(c,"startdemo",{withDashboard:true});
  a.notEqual(initial.scope, d.scope);
  a.equal(store.get("demo:evil"), undefined);
  await a.rejects(send(c,"startdemo"), /already/);
  await send(c,"updatesettings",settings);
  a.equal((await send(c,"refreshusage",{source:"auto"})).saved, false);
  await send(c,"refreshusage");
  a.deepEqual([live,fake], [0,1]);
  await send(c,"savegptusage",{...reading(3),confirmReplace:true});
  a.equal(store.get("gpt"),undefined);
  a.equal(store.get("settings"),undefined);
  await send(c,"enddemo");
  const stale = async () => {
    const before = await snapshot(c);
    for (const name of ["savegptusage","cleargptusage","updatesettings","enddemo","startdemo","refreshusage"])
      await a.rejects(c.run(name,{ ...reading(3), ...settings, scope:d.scope }), /scope/);
    a.deepEqual(await snapshot(c), before);
  };
  await send(c,"startdemo");
  await stale();
  store.set("claude", reading(1));
  await send(c,"enddemo");
  a.equal((await snapshot(c)).claude.usedPercent,1);
  await send(c,"savegptusage",reading(2));
  await stale();
  a.equal((await send(c,"enddemo")).ended,false);
});

test("external read releases lock and rechecks generation after demo switch", async () => {
  const waiting = Promise.withResolvers(), resume = Promise.withResolvers();
  const c = core({demoData:()=>mock,readMuseUsage:async()=>{waiting.resolve();return resume.promise;}});
  const inflight = send(c,"refreshusage");
  await waiting.promise;
  await send(c,"startdemo");
  resume.resolve(reading(2));
  await a.rejects(inflight,/scope/);
  await a.rejects(send(c,"refreshusage"),/no Muse/);
});

test("dated source and automatic setting required, one-call acknowledgement includes fresh dashboard", async () => {
  await a.rejects(send(core(),"refreshusage"),/no Muse/);
  await a.rejects(send(core({readMuseUsage:async()=>({usedPercent:7})}),"refreshusage"), /checkedAt/);
  const c = core({ readMuseUsage:async()=>reading(2,7) });
  a.equal((await send(c,"refreshusage",{source:"auto"})).saved,false);
  const d = await snapshot(c);
  let calls = 0;
  const actions = createActions((n,v)=>{calls++;return c.run(n,v);},{scope:d.scope,revision:d.revision});
  a.equal((await actions.refresh()).usage.usedPercent,7);
  const again = await actions.refresh();
  a.equal(again.changed,false);
  a.equal(again.dashboard.usage.usedPercent,7);
  a.equal(calls,2);
  await actions.clearMuseUsage();
  a.equal((await snapshot(c)).usage,null);
});

test("invalid mutation acknowledgements fail even with valid dashboard", async () => {
  const c = core(), d = await snapshot(c);
  for (const bad of [undefined,null,{}, {error:"x"}, {ok:false}, {success:false}, new Response("{}")]) {
    const actions = createActions(async n=>n==="getdashboard"?d:bad, {scope:d.scope,revision:d.revision});
    await a.rejects(actions.refresh());
  }
  const manual = createActions(async()=>{}, {available:["updateusage"],scope:d.scope,revision:d.revision});
  a.deepEqual(Object.keys(manual).sort(),["reload","saveMuseUsage"]);
  a.equal(manual.refresh,undefined);
});

test("default settings are independent and bad mode fails closed", async () => {
  const store = memoryStore(), c = core({store});
  const d = await snapshot(c);
  d.settings.hiddenPanels.push("ranking");
  a.deepEqual((await snapshot(c)).settings.hiddenPanels, []);
  store.set("mode", "invalid");
  await a.rejects(snapshot(c), /invalid store mode/);
});

test("an observation already in progress cannot undo a clear", async () => {
  const waiting = Promise.withResolvers(), resume = Promise.withResolvers();
  const c = core({readMuseUsage:async()=>{waiting.resolve();return resume.promise;}});
  const {scope} = await snapshot(c);
  const inflight = c.run("refreshusage",{scope});
  await waiting.promise;
  await send(c,"clearusage");
  resume.resolve({usedPercent:12, checkedAt:new Date(T+1).toISOString()});
  a.equal((await inflight).saved,false);
  a.equal((await snapshot(c)).usage,null);
});
