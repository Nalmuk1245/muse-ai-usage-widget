import test from "node:test"; import a from "node:assert/strict";
import { fromDashboard, historyPoints, newerBlock as nb, remaining, readWindow as r, rowsOf, STRINGS, untilReset } from "../src/core.js";
const newerBlock = (x, y, n = now) => nb(x, y, n), now = Date.parse("2030-01-01T03:20:00Z"), w = (o) => ({ usedPercent: 12, resetsAt: now / 1000 + 3600, observedAt: "2030-01-01T03:10:30Z", ...o });
test("a window is ok, stale, expired or missing", () => {
  a.deepEqual([r(w(), now).state, r(w(), now).left], ["ok", 88]);
  for (const bad of [undefined, w({ usedPercent: null }), w({ usedPercent: -1 }), w({ usedPercent: 104 }), w({ observedAt: undefined }), w({ observedAt: "2030-01-01T04:00:00Z" })]) a.equal(r(bad, now).state, "missing");
  a.deepEqual([r(w({ resetsAt: now / 1000 }), now).state, r(w({ resetsAt: now / 1000 }), now).left], ["expired", null]);
  a.equal(r(w({ observedAt: "2030-01-01T01:50:00Z" }), now).state, "ok"); a.equal(r(w({ observedAt: "2030-01-01T01:49:59Z" }), now).state, "stale");
  a.equal(r(w({ usedPercent: 100 }), now).left, 0); a.equal(r(w({ usedPercent: 0 }), now).left, 100); a.equal(r(w({ resetsAt: null }), now).left, 88);
});
test("late deliveries never replace newer readings", () => {
  const old = { checkedAt: "2030-01-01T11:00:00+09:00" }, neu = { checkedAt: "2030-01-01T03:00:00Z" };
  a.equal(newerBlock(neu, old, now), neu); a.equal(newerBlock(old, neu), neu); a.equal(newerBlock(neu, {}), neu); a.equal(newerBlock(null, old), old); a.equal(newerBlock(old, { ...old }), old); a.equal(newerBlock(old, { checkedAt: "2099-01-01T00:00:00Z" }), old); a.equal(newerBlock(null, { checkedAt: "2099-01-01T00:00:00Z" }), null); a.equal(newerBlock(neu, null), neu);
});
test("dashboards of any completeness become rows", () => {
  for (const d of [null, {}, { gpt: null }]) a.deepEqual(rowsOf(fromDashboard(d), ["sevenDay", "fiveHour"], now).map((x) => x.state), ["missing", "missing", "missing"]);
});
test("history is sorted, filtered and de-duplicated", () => {
  const h = [{ checkedAt: "2030-01-01T02:00:00Z", usedPercent: 40 }, { checkedAt: "2029-12-31T02:00:00Z", usedPercent: 10 }, { checkedAt: "x", usedPercent: 1 }, { checkedAt: "2030-01-01T02:00:00Z", usedPercent: 41 }, { checkedAt: "2029-12-01T02:00:00Z", usedPercent: 5 }];
  a.deepEqual(historyPoints(h, now, 7).map((p) => p.left), [90, 59]); a.equal(historyPoints(h, now, 0).length, 3); a.deepEqual(historyPoints(undefined, now, 7), []);
});
test("both languages have the same strings", () => { a.deepEqual(Object.keys(STRINGS.en), Object.keys(STRINGS.ko)); a.equal(untilReset(now / 1000 + 4 * 86400 + 60, now, STRINGS.en), "4d"); });
test("100 means unused and 0 means nothing left", () => { a.deepEqual([0, 0.2, 50, 99.8, 100].map(remaining), [100, 99, 50, 1, 0]); });
test("invalid reset and undated local observations never look current", () => {
  const usage = { usedPercent: 20, checkedAt: "2030-01-01T03:10:00Z" };
  for (const patch of [{ resetAt: "bad" }, { resetAt: "2030-02-30T12:00:00Z" }, { checkedAt: "2030-01-01T03:10:00" }]) {
    a.equal(rowsOf(fromDashboard({ usage: { ...usage, ...patch } }), ["sevenDay"], now)[0].state, "missing");
  }
  a.equal(rowsOf(fromDashboard({ usage: { ...usage, source: "experimental" } }), ["sevenDay"], now)[0].source,"experimental");
});
