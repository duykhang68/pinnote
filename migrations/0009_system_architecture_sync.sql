-- Living architecture sitemap sync (Admin-only, D1 pinnotedb).
-- One row (id = 1) holds the global architecture.md snapshot so Local
-- (repo file) and Global (production) always agree. arch_init_scanned is the
-- strict one-time bootstrap flag: the Worker persists the first snapshot and
-- sets it to 1 exactly once, then every later GET skips auto-scanning.
-- No cron: updates arrive from the Manual Sync endpoint only.
CREATE TABLE IF NOT EXISTS system_architecture_sync (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  arch_init_scanned INTEGER NOT NULL DEFAULT 0,
  init_scanned_at TEXT,
  last_synced_at TEXT NOT NULL,
  sync_source TEXT NOT NULL,
  commit_sha TEXT NOT NULL,
  markdown_content TEXT NOT NULL
);
