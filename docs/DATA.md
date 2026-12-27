# Space integration · 0.1.5

The manual setup requires an authenticated server action bridge and transactional storage in the new Space. This package does not implement a login or depend on a chat service. Paths and registration APIs depend on the host. Stop if owner checks, transactions or secure random values are unavailable.

**Host verification boundary:** The reference owner-scoped SQLite adapter has regression tests, and a fresh Muse Space was tested with synthetic data. Neither this package nor `scope`/`revision` guarantees that a host enforces authentication, transaction rollback or current widget snapshots. Verify those properties of your own host bridge before enabling real reads or writes. Otherwise use only isolated demo data or a read-only view. On widget refresh, the host must query and pass the latest authorized dashboard; the widget itself cannot reject an old snapshot from the host or schedule an iOS reload.

## Register the server

1. Resolve the signed-in user and the Space's owner and ID from the **trusted server session and host registry** on every request. Reject missing or unequal identities before reads or writes. Never spread client inputs into these options. Register only named handlers. Use the host's authenticated, same-origin action channel and return parsed results or throw on failure. Do not log usage or session data.
2. Use one storage scope per owner and Space. For Node 22.13+ with a dedicated server-side `DatabaseSync` handle, this is the reference bridge. The caller supplies the trusted context. Bind each name as a constant in the host registration, never an arbitrary method on a user-selected object.

```js
import { createOwnerCore } from "./server/sqlite-store.js";
import { shiftMock } from "./demo/mock.js";
// mock is the bundled demo/mock.json parsed on the server.
// db is open on the new Space's persistent database. Use :memory: only in tests.
function handlerFor(name, db, mock) {
  return async function handler(trustedContext, input = {}) {
    const core = createOwnerCore({
      db, sessionUserId: trustedContext.userId,
      ownerId: trustedContext.space.ownerId, spaceId: trustedContext.space.id,
      demoData: () => shiftMock(mock)
    });
    return core.run(name, input);
  };
}
```

For other templates, import only `createUsageCore` from `server/usage-core.js`. After the same authorization gate, supply `{ store, demoData: () => shiftMock(mock) }`. The store needs `get(key)`, `set(key,jsonValue)`, and `transaction(asyncFn)`. Read and write the same owner's Space using bound parameters and JSON values. All calls inside a transaction must share its connection. Serialize competing writers, await the callback and commit only on success. Roll back on any error, including seed and cleanup. See `server/schema.sql` and `server/sqlite-store.js`. The first dashboard read creates scope metadata. `memoryStore()` loses data on reload.

3. Register `getdashboard`, all six manual save/clear actions, `updatesettings`, and the two demo actions in a new Space. Include the three candidate actions if the template shows those controls. They change a status only. Rankings and candidates come from demo data or an existing authorized source. The package does not create jobs or run scripts. There is no automatic collector in the default setup.
4. From the authenticated installer, seed **once** on a new, empty Space. Bind changes to the exact snapshot the owner saw. End the demo only on request. Discard old handles and refresh all views after either transition.

```js
const d = await call("getdashboard", {});
// For an explicit end request, use "enddemo" and the displayed DEMO snapshot.
const { dashboard } = await call("startdemo", {
  scope: d.scope, expectedRevision: d.revision, withDashboard: true
});
```

`startdemo` is registered only with demoData. It checks all nine real data keys including settings. Demo writes use isolated keys. `enddemo` clears demo values, including typed readings, and rotates the scope. Stored JSON null is logical cleanup, not secure storage erasure. No auto-refresh runs in demo. Use the separate `readDemoUsage` option only for synthetic demo refreshes. Never provide a real source through that option.

## Wire contract

Every mutation must send the displayed `scope`. The UI also sends `expectedRevision`, required for clear actions and undated manual entries following a clear. It guards against competing changes. The server returns an acknowledgement. With `withDashboard: true` the same transaction also returns the current `dashboard`. Omit it when only the acknowledgement is needed. Scope is a stale-view guard, never an access token.

| Action | Additional input | Reply fields |
|---|---|---|
| getdashboard | none | Dashboard below |
| updateusage | usedPercent, optional resetAt, plan, extraTokens, observation fields | saved, reason if unchanged |
| savegptusage, saveclaudeusage | usedPercent, optional resetAt, fiveHourUsedPercent, fiveHourResetAt, observation fields | saved, reason if unchanged |
| clearusage, cleargptusage, clearclaudeusage | expectedRevision | cleared |
| updatesettings | autoUpdate, updateTime in HH:MM, hiddenPanels containing ranking and/or candidates | saved |
| requestscript, completescript, resetcandidate | candidateId, a positive integer | status of requested, completed or candidate |
| refreshusage | source of manual or auto | saved, reason if unchanged |
| startdemo, enddemo | explicitly requested transition | started or ended |

Readings replace the service block. Omitted optional values become null. If this would remove known fields, the server rejects the change unless the owner explicitly confirms with `confirmReplace: true`. Do not silently attach that flag. A clear removes current readings and history. It leaves a timestamp boundary so delayed old data cannot repopulate the service. Duplicate and older observations return saved=false. Do not retry a write after losing its response. Reload, verify the result and re-enter only if needed. Reopen after a scope change. Do not replay stale input under the new scope.

## Dashboard

- `scope`, `revision`, `demo` identify the view. After loading, bind createActions to this scope and revision. Replace the binding on a scope change.
- `usage`, `gpt`, `claude` are nullable blocks with the reading fields above. Observations use `source` and `checkedAt` (ISO 8601 with time zone). Supply both for collectors and identify any limited or experimental source explicitly. Only an explicitly manual entry may omit checkedAt. A reread must preserve the original observation time. Reset times are optional zoned ISO strings. The form uses device time and previews the display zone. Widget countdowns are coarse snapshots.
- Store **used** percentages in [0,100]. Remaining is rounded to a whole percent, with 0 and 100 reserved for true endpoints. Invalid, missing or over five minutes future shows —. A passed reset shows awaiting update. Over 90 minutes old stays visible with a stale label. A failed provider read must not invent a new observation.
- `history`, `gptHistory`, `claudeHistory` store up to 500 weekly observations per service as checkedAt and usedPercent. `settings` holds the three settings fields. `rankings` has id, name, frequency, weight, basis, savingHint. Weight is an estimate. `candidates` has id, title, description, impact, status. See `src/index.d.ts` and `demo/mock.json`. The JSON fixture omits the live scope and revision.
- Expose refreshusage only with a permitted `readMuseUsage` returning a dated reading. Only set `scheduled: true` if a real schedule exists. The setting by itself creates no schedule. A scheduled invocation uses source auto and the current real scope. Check the host time zone. Never create a real job during installation.

## Upgrade boundary

0.1.4 and later change the client/server guard and SQL primary key. Install the matching UI and server together on **new** storage. Prior unscoped SQL tables are rejected, never automatically converted. Keep the original deployment and backups intact. To migrate separately, verify ownership and Space mapping for every key, disallow concurrent writes, copy into a staging DB, compare histories, settings and current values, then test a restore before cutover. Do not seed a migrated store. Roll back the UI, adapter and database as a matched set. Never replace an operating Space with the demo.
