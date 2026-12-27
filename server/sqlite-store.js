/**
 * Node 22.13+ reference. Supply a server-owned DatabaseSync dedicated to this
 * adapter. Resolve all three IDs on the server for each authenticated request.
 * Never pass request JSON or user-controlled IDs as options.
 */
import { readFileSync } from "node:fs";
import { createUsageCore, UsageError } from "./usage-core.js";

const schema = readFileSync(new URL("./schema.sql", import.meta.url), "utf8");
const handles = new WeakMap();
const queues = new Map();
function prepare(db) {
  if (handles.has(db)) return handles.get(db);
  db.exec(schema);
  const columns = db.prepare("PRAGMA table_info(ai_usage_store)").all();
  if (columns.map(c => c.name + ":" + c.pk).join() !== "owner_id:1,space_id:2,key:3,value:0")
    throw new UsageError("unscoped or incompatible table; stop and migrate explicitly", "MIGRATION_REQUIRED");
  const sql = {
    queueKey: db.prepare("PRAGMA database_list").all().find(r => r.name === "main").file || db,
    get: db.prepare("SELECT value FROM ai_usage_store WHERE owner_id=? AND space_id=? AND key=?"),
    set: db.prepare("INSERT INTO ai_usage_store(owner_id,space_id,key,value) VALUES (?,?,?,?) ON CONFLICT(owner_id,space_id,key) DO UPDATE SET value=excluded.value"),
  };
  handles.set(db, sql);
  return sql;
}

export function sqliteStore({ db, sessionUserId, ownerId, spaceId }) {
  if (sessionUserId !== ownerId || ![ownerId, spaceId].every(x => typeof x === "string" && x.trim()))
    throw new UsageError("authenticated Space owner required", "FORBIDDEN");
  const sql = prepare(db);
  return {
    get(key) {
      const row = sql.get.get(ownerId, spaceId, key);
      return row && JSON.parse(row.value);
    },
    set(key, value) { sql.set.run(ownerId, spaceId, key, JSON.stringify(value)); },
    transaction(fn) {
      // Queue per file in this process. SQLite serializes other processes or rejects with BUSY.
      const work = (queues.get(sql.queueKey) ?? Promise.resolve()).then(async () => {
        db.exec("BEGIN IMMEDIATE");
        try {
          const result = await fn();
          db.exec("COMMIT");
          return result;
        } catch (error) {
          db.exec("ROLLBACK");
          throw error;
        }
      });
      const tail = work.catch(() => {});
      queues.set(sql.queueKey, tail);
      tail.then(() => { if (queues.get(sql.queueKey) === tail) queues.delete(sql.queueKey); });
      return work;
    },
  };
}

export function createOwnerCore(options) {
  return createUsageCore({ ...options, store: sqliteStore(options) });
}
