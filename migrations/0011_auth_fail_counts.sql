-- [D6] CWE-307: per-IP failed-auth counters for the Worker rate limiter
-- (verifyIdentity in worker/index.ts). One row per (ip_hash, minute_bucket);
-- rows older than the current bucket are pruned opportunistically by the
-- Worker. ip_hash is SHA-256(ip) — raw IPs are never stored.
CREATE TABLE IF NOT EXISTS auth_fail_counts (
  ip_hash TEXT NOT NULL,
  minute_bucket INTEGER NOT NULL,
  fail_count INTEGER NOT NULL,
  PRIMARY KEY (ip_hash, minute_bucket)
);
