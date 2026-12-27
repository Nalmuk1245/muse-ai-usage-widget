-- New installations only. Never reuse an unscoped 0.1.3 table without explicit migration.
CREATE TABLE IF NOT EXISTS ai_usage_store (
  owner_id TEXT NOT NULL,
  space_id TEXT NOT NULL,
  key TEXT NOT NULL,
  value TEXT NOT NULL,
  PRIMARY KEY (owner_id, space_id, key)
);
