-- Lịch sử đồng bộ cho trang Sync report. Chỉ thêm bảng.
-- changes_json: [{id, title, kind}] của tối đa 50 prompt đã đổi; tiêu đề là bản đã khử.
CREATE TABLE IF NOT EXISTS prompt_sync_runs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  source_id TEXT NOT NULL REFERENCES prompt_sources (id),
  trigger_kind TEXT NOT NULL CHECK (trigger_kind IN ('button', 'auto', 'apps_script', 'script')),
  started_at INTEGER NOT NULL,
  finished_at INTEGER,
  status TEXT NOT NULL CHECK (status IN ('running', 'ok', 'partial', 'error')),
  error TEXT,
  total INTEGER NOT NULL DEFAULT 0,
  inserted INTEGER NOT NULL DEFAULT 0,
  updated INTEGER NOT NULL DEFAULT 0,
  skipped INTEGER NOT NULL DEFAULT 0,
  failed INTEGER NOT NULL DEFAULT 0,
  pending INTEGER NOT NULL DEFAULT 0,
  changes_json TEXT NOT NULL DEFAULT '[]'
);
CREATE INDEX IF NOT EXISTS idx_prompt_sync_runs_started ON prompt_sync_runs (started_at);
