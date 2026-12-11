-- Statistics aggregation baseline per surface (Admin-only, D1 pinnotedb).
-- A row means "count KPI/report/budget figures from reset_at onward".
-- Ledger rows are NEVER deleted: this only moves the aggregation start point.
CREATE TABLE IF NOT EXISTS stat_resets (
  scope TEXT PRIMARY KEY,
  reset_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
