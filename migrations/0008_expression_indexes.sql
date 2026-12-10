-- PRM-163: expression indexes so the entitlement/webhook email lookups
-- (lower(user_email) in worker/index.ts resolveEntitlement/resolvePetPass,
-- lower(email) in the Polar webhook sub resolution) can use an index
-- instead of a full table scan. Idempotent; safe on existing rows.

CREATE INDEX IF NOT EXISTS idx_polar_payments_email_lower
  ON polar_payments(lower(user_email));

CREATE INDEX IF NOT EXISTS idx_account_vaults_email_lower
  ON account_vaults(lower(email));
