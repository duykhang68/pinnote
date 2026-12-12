-- Bảng bản dịch UI tập trung trong D1, nguồn đồng bộ từ LOCALE.tsv qua
-- scripts/sync-ui-translations.mjs (npm run i18n:sync). Worker chỉ đọc qua
-- GET /api/i18n/translations; frontend cache localStorage để offline + CLS=0.
CREATE TABLE IF NOT EXISTS ui_translations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  scope TEXT NOT NULL DEFAULT 'public',   -- 'public' | 'admin' | 'pricing'
  source_key TEXT NOT NULL,               -- key chuẩn hoá duy nhất (vd: hash hoặc slug từ en_text)
  en_text TEXT NOT NULL,
  vi_text TEXT NOT NULL,
  source_file TEXT,
  note TEXT,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  UNIQUE(scope, source_key)
);

CREATE INDEX IF NOT EXISTS idx_ui_translations_scope
  ON ui_translations (scope);
