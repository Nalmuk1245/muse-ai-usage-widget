/** Bind this instance to the scope and revision shown on the page. Never fetch a new scope to retry a write. */
const NAMES = { refresh: "refreshusage", updateSettings: "updatesettings", saveMuseUsage: "updateusage", clearMuseUsage: "clearusage", saveGptUsage: "savegptusage", clearGptUsage: "cleargptusage",
  saveClaudeUsage: "saveclaudeusage", clearClaudeUsage: "clearclaudeusage", requestScript: "requestscript", completeScript: "completescript", resetCandidate: "resetcandidate" };
const STATUS = { requestScript: "requested", completeScript: "completed", resetCandidate: "candidate" };
function validAck(key, result) {
  if (key.startsWith("clear")) return result.cleared === true;
  if (STATUS[key]) return result.status === STATUS[key];
  return result.saved === true || (result.saved === false && typeof result.reason === "string");
}
function payload(key, v) {
  if (key === "refresh") return { source: "manual" };
  if (key.startsWith("save")) return { ...v, checkedAt: new Date().toISOString(), source: "manual" };
  if (STATUS[key]) return { candidateId: v };
  if (key === "updateSettings") return { autoUpdate: v.autoUpdate, updateTime: v.updateTime, hiddenPanels: v.hiddenPanels };
  return {};
}

export function createActions(call, { available, scope, revision } = {}) {
  let current = revision, pending = false, needsRead = false;
  function dashboard(d, changed = false) {
    if (!d || d.scope !== scope || typeof d.demo !== "boolean" || !Number.isSafeInteger(d.revision) ||
        d.revision < (current ?? 0) || (changed && d.revision === current) || !Array.isArray(d.settings?.hiddenPanels) ||
        !["history", "gptHistory", "claudeHistory", "candidates", "rankings"].every(k => Array.isArray(d[k])) ||
        !["usage", "gpt", "claude"].every(k => d[k] === null || (d[k] && typeof d[k] === "object" && !Array.isArray(d[k])))) throw new Error("Invalid or superseded dashboard. Reopen the page.");
    current = d.revision;
    needsRead = false;
    return d;
  }
  async function reload() {
    if (pending) throw new Error("Action in progress");
    return dashboard(await call("getdashboard", {}));
  }
  async function run(key, name, v) {
    if (typeof scope !== "string" || !scope || pending) throw new Error("Missing scope or action in progress");
    if (needsRead) throw Object.assign(new Error("Read before retrying"), { uncertain: true });
    pending = true;
    let committed = false;
    try {
      const args = { ...payload(key, v), scope, withDashboard: true };
      if (current !== undefined) args.expectedRevision = current;
      const r = await call(name, args);
      if (r?.error || r?.ok === false || r?.success === false || !r || !validAck(key, r))
        throw new Error("Unconfirmed action result");
      committed = r.saved !== false;
      // The core returns an atomic snapshot. An adapter returning only an ack needs one read.
      const d = dashboard(r.dashboard ?? await call("getdashboard", {}), committed);
      return committed ? d : { dashboard: d, changed: false };
    } catch (cause) {
      needsRead = true;
      throw Object.assign(new Error(committed ? "Saved. Reload to continue." : "Check the saved state before retrying.", { cause }),
        { committed, uncertain: !committed });
    } finally { pending = false; }
  }
  const actions = { reload };
  for (const [key, name] of Object.entries(NAMES)) {
    if (!available || available.includes(name)) actions[key] = (v) => run(key, name, v);
  }
  return actions;
}
