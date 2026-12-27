// State rules shared by the widget and the meter page. No DOM, network or storage access.
export const STALE_MINUTES = 90;
export const LOW_REMAINING = 25;
/** Section -> the id stored in settings.hiddenPanels. */
export const PANELS = { rankings: "ranking", candidates: "candidates" };
const num = (v) => typeof v === "number" && Number.isFinite(v);

export const STRINGS = {
  ko: { title: "AI Usage", sorted: "적게 남은 순", left: "남음", resets: "리셋", sevenDay: "주간", fiveHour: "5시간", weeklyLeft: "주간 남음",
    missing: "미연결", expired: "갱신 대기", stale: "오래됨", manual: "수동", source: "출처", zone: (z) => `시각은 ${z} 기준`, resetAt: (t) => `리셋 ${t}`, resetWeekly: "주간 리셋 시각 (선택)", resetFive: "5시간 리셋 시각 (선택)", updated: (t) => `마지막 확인 ${t}`, since: (t) => `마지막 확인 ${t}부터`, never: "확인 전",
    min: (n) => `${n}분`, hour: (n) => `${n}시간`, day: (n) => `${n}일`, noReset: "리셋 시각 없음", leftIn: (p, r) => `${p}% 남음, ${r}`, resetIn: (t) => `${t} 뒤 리셋`,
    refresh: "새로고침", working: "처리 중", failed: "처리하지 못했어요. 잠시 뒤 다시 시도해 주세요.", done: "반영했어요.", unchanged: "새로 저장된 값이 없어요.",
    limits: "사용 한도", seenHead: "확인 시각", seen: (t) => `${t} 확인`, history: "남은 한도 추이", range: "기간", days: (n) => `${n}일`, all: "전체", asTable: "표로 보기", time: "시각", notEnough: "기록이 두 번 이상 쌓이면 그래프가 보여요.",
    rankings: "정기 작업", estimate: "실행 빈도로 추정한 상대값이에요. 실제 토큰 양이 아니에요.", candidates: "스크립트로 바꿀 후보", impact: "효과", none: "아직 항목이 없어요.",
    status: { candidate: "대기", requested: "요청함", completed: "완료" }, request: "요청하기", complete: "완료로 표시", reset: "되돌리기",
    settings: "설정", auto: "자동 업데이트", autoTime: "업데이트 시각", panels: "표시할 항목", manualEntry: (n) => `${n} 사용률 직접 입력`, usedWeekly: "주간 사용률 (%)", usedFive: "5시간 사용률 (%)", save: "저장", clear: "값 지우기", clearConfirm: (n) => `저장된 ${n} 사용량을 지울까요? 기록도 함께 지워질 수 있어요.`, badPercent: "0에서 100 사이 숫자를 입력해 주세요.", plan: "플랜", extra: "추가 토큰" },
  en: { title: "AI Usage", sorted: "lowest first", left: "left", resets: "resets", sevenDay: "7d", fiveHour: "5h", weeklyLeft: "7d left",
    missing: "not linked", expired: "awaiting update", stale: "stale", manual: "manual", source: "Source", zone: (z) => `Times are in ${z}`, resetAt: (t) => `resets ${t}`, resetWeekly: "7-day reset (optional)", resetFive: "5-hour reset (optional)", updated: (t) => `updated ${t}`, since: (t) => `updated since ${t}`, never: "no data yet",
    min: (n) => `${n}m`, hour: (n) => `${n}h`, day: (n) => `${n}d`, noReset: "no reset time", leftIn: (p, r) => `${p}% left, ${r}`, resetIn: (t) => `resets in ${t}`,
    refresh: "Refresh", working: "Working", failed: "That didn't work. Please try again shortly.", done: "Updated.", unchanged: "Nothing new was saved.",
    limits: "Limits", seenHead: "last seen", seen: (t) => `seen ${t}`, history: "Remaining over time", range: "Range", days: (n) => `${n} days`, all: "All", asTable: "View as table", time: "Time", notEnough: "The chart appears after two readings.",
    rankings: "Scheduled jobs", estimate: "Relative estimate from run frequency, not measured tokens.", candidates: "Script candidates", impact: "Impact", none: "Nothing here yet.",
    status: { candidate: "Idle", requested: "Requested", completed: "Done" }, request: "Request", complete: "Mark done", reset: "Undo",
    settings: "Settings", auto: "Automatic updates", autoTime: "Update time", panels: "Visible sections", manualEntry: (n) => `Enter ${n} usage`, usedWeekly: "7-day used (%)", usedFive: "5-hour used (%)", save: "Save", clear: "Clear", clearConfirm: (n) => `Clear the saved ${n} usage? Its history may be removed too.`, badPercent: "Enter a number from 0 to 100.", plan: "Plan", extra: "Extra tokens" },
};
export const strings = (locale) => STRINGS[locale] ?? STRINGS.ko;

// Date.parse alone accepts local timestamps and normalizes some impossible dates.
function parseTime(value) {
  if (typeof value !== "string" || !/^\d{4}-\d\d-\d\dT(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d+)?)?(?:Z|[+-]\d\d:?\d\d)$/.test(value)) return NaN;
  const day = +value.slice(8, 10);
  if (day > 28 && day > new Date(Date.UTC(+value.slice(0, 4), +value.slice(5, 7), 0)).getUTCDate()) return NaN;
  return Date.parse(value);
}

/** Whole percent left. 100 only when nothing is used and 0 only when nothing is left. */
export const remaining = (used) => (used <= 0 ? 100 : used >= 100 ? 0 : Math.min(99, Math.max(1, Math.round(100 - used))));

/** missing: never observed or malformed; expired: the window has reset since; stale: value kept but old. */
export function readWindow(w, now) {
  const seen = w ? parseTime(w.observedAt) : NaN;
  if (!w || !num(w.usedPercent) || w.usedPercent < 0 || w.usedPercent > 100 || !Number.isFinite(seen) || seen > now + 5 * 60e3) return { state: "missing", left: null };
  const resetsAt = num(w.resetsAt) ? w.resetsAt : null;
  if (resetsAt !== null && now >= resetsAt * 1000) return { state: "expired", left: null, seen };
  return { state: w.error || now - seen > STALE_MINUTES * 60e3 ? "stale" : "ok", left: remaining(w.usedPercent), seen, resetsAt };
}

/** Out-of-order delivery: keep the later reading. Undated, future and same-time blocks never replace the current one. */
export function newerBlock(current, incoming, now = Date.now()) {
  const a = parseTime(current?.checkedAt), b = parseTime(incoming?.checkedAt);
  if (!Number.isFinite(b) || b > now + 5 * 60e3) return current ?? null;
  return Number.isFinite(a) && a >= b ? current : incoming;
}

/** Dashboard JSON -> services. See demo/mock.json for the input shape. */
export function fromDashboard(d, { museError, gptError, claudeError } = {}) {
  const win = (b, used, reset, error) => {
    const t = parseTime(b?.[reset]);
    if (b?.[reset] != null && !Number.isFinite(t)) return {};
    return { usedPercent: b?.[used], resetsAt: Number.isFinite(t) ? t / 1000 : null, observedAt: b?.checkedAt, error };
  };
  const both = (b, error) => ({ sevenDay: win(b, "usedPercent", "resetAt", error), ...(num(b?.fiveHourUsedPercent) ? { fiveHour: win(b, "fiveHourUsedPercent", "fiveHourResetAt", error) } : {}) });
  return { demo: d?.demo === true, services: [
    { id: "muse", name: "Muse", source: d?.usage?.source, manual: d?.usage?.source === "manual", windows: { sevenDay: win(d?.usage, "usedPercent", "resetAt", museError) } },
    { id: "gpt", name: "GPT", source: d?.gpt?.source, manual: d?.gpt?.source === "manual", windows: both(d?.gpt, gptError) },
    { id: "claude", name: "Claude", source: d?.claude?.source, manual: d?.claude?.source === "manual", windows: both(d?.claude, claudeError) },
  ] };
}

/** Hours up to 48, then days. */
export function untilReset(resetsAt, now, s = STRINGS.ko) {
  const min = Math.max(1, Math.ceil((resetsAt * 1000 - now) / 60e3));
  if (min < 60) return s.min(min);
  return min <= 48 * 60 ? s.hour(Math.floor(min / 60)) : s.day(Math.floor(min / 1440));
}

export function rowsOf(data, kinds, now) {
  const rows = data.services.flatMap((s) => kinds.filter((k) => k === "sevenDay" || s.windows?.[k]).map((k) => ({
    id: s.id, name: s.name, source: s.source, manual: s.manual, kind: k, ...(s.connected === false ? { state: "missing", left: null } : readWindow(s.windows?.[k], now)) })));
  return rows.sort((a, b) => (a.left ?? 101) - (b.left ?? 101)); // least left first, unknown last
}

export const noteOf = (r, s) => (r.state === "ok" ? (r.manual ? s.manual : null) : s[r.state]);
export const resetOf = (r, now, s) => (r.left === null || r.resetsAt === null ? "—" : untilReset(r.resetsAt, now, s));
export const describe = (r, now, s) => `${r.name} ${s[r.kind]} ${r.left === null ? noteOf(r, s) : s.leftIn(r.left, r.resetsAt === null ? s.noReset : s.resetIn(untilReset(r.resetsAt, now, s)))}${r.state === "stale" ? `, ${s.stale}` : ""}${r.source ? `, ${r.manual ? s.manual : r.source}` : ""}`;
export const toneOf = (r) => `${["claude", "gpt", "muse"].includes(r.id) ? r.id : "gpt"}${r.left === null ? " off" : r.left <= LOW_REMAINING ? " low" : ""}`;
// Formatting every history cell used to construct a fresh Intl formatter.
const clocks = new Map();
export function clock(ms, locale, timeZone, withDate) {
  const key = [locale, timeZone, !!withDate].join("|");
  if (!clocks.has(key)) {
    if (clocks.size >= 12) clocks.clear();
    clocks.set(key, new Intl.DateTimeFormat(locale === "en" ? "en-US" : "ko-KR",
      { timeZone, ...(withDate ? { month: "numeric", day: "numeric" } : {}), hour: "numeric", minute: "2-digit" }));
  }
  return clocks.get(key).format(ms);
}

/** History block -> sorted, valid, de-duplicated points of remaining %. */
export function historyPoints(list, now, days) {
  const seen = new Map();
  for (const h of Array.isArray(list) ? list : []) {
    const t = parseTime(h?.checkedAt);
    if (Number.isFinite(t) && t <= now + 5 * 60e3 && num(h.usedPercent) && h.usedPercent >= 0 && h.usedPercent <= 100 && (!days || t >= now - days * 864e5)) seen.set(t, remaining(h.usedPercent));
  }
  return [...seen].sort((a, b) => a[0] - b[0]).map(([t, left]) => ({ t, left }));
}
