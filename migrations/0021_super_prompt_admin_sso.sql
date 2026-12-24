-- Đăng nhập riêng cho /super-prompt-admin. Chỉ lưu mã băm, không lưu email hay cookie.
-- Own sign-in for /super-prompt-admin. Hashes only: no email, no cookie value.
CREATE TABLE IF NOT EXISTS super_prompt_admins (
  email_hash TEXT PRIMARY KEY CHECK (length(email_hash) = 64),
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS super_prompt_admin_sessions (
  token_hash TEXT PRIMARY KEY CHECK (length(token_hash) = 64),
  email_hash TEXT NOT NULL REFERENCES super_prompt_admins (email_hash) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sp_admin_sessions_expiry ON super_prompt_admin_sessions (expires_at);
