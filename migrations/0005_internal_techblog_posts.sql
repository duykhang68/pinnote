-- Internal Techblog / Engineering Journal (Admin-only, D1 pinnotedb).
-- Deep-dive engineering diary posts synthesized from terminal coding logs.
-- NEVER exposed publicly: no rows are ever read by /blog, RSS, or sitemap;
-- the only readers are the admin-guarded /api/admin/internal-techblog routes.
CREATE TABLE IF NOT EXISTS internal_techblog_posts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  summary TEXT NOT NULL DEFAULT '',
  content_md TEXT NOT NULL,
  terminal_log_excerpt TEXT,
  tags_json TEXT NOT NULL DEFAULT '[]',
  prompt_id TEXT,
  commit_sha TEXT,
  author TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_internal_techblog_created ON internal_techblog_posts(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_internal_techblog_prompt ON internal_techblog_posts(prompt_id);
