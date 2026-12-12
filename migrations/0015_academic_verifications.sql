-- PRM-247: Student/Educator academic verification bound to a Google account.
-- One row per Google sub. A verified academic email can be bound to exactly
-- one Google account (partial unique index). Rejected checks keep only the
-- domain + reason code (no email stored) for abuse auditing.
CREATE TABLE IF NOT EXISTS academic_verifications (
  google_sub TEXT PRIMARY KEY,
  email TEXT,                          -- verified academic email (NULL when rejected)
  domain TEXT NOT NULL DEFAULT '',     -- email domain seen at the last check
  status TEXT NOT NULL,                -- verified | rejected
  reason TEXT,                         -- reject code (NOT_ACADEMIC_DOMAIN, EMAIL_UNVERIFIED, ...)
  method TEXT NOT NULL DEFAULT 'google_sso_domain',
  attempts INTEGER NOT NULL DEFAULT 0, -- total checks (verify + student checkout)
  verified_at TEXT,
  last_checked_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_academic_verified_email
  ON academic_verifications (email) WHERE status = 'verified';
CREATE INDEX IF NOT EXISTS idx_academic_status_time
  ON academic_verifications (status, last_checked_at);
