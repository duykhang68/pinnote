-- VKey licensing — 1 license key = 1 device (first-device binding).
--
-- `vkey_license_bindings` is the authoritative owner of each Polar license
-- key hash. The first device that redeems a key wins the PRIMARY KEY slot;
-- every other device presenting the same key is rejected by the Worker
-- without touching the owner's row.
-- Idempotent: safe to re-run.

CREATE TABLE IF NOT EXISTS vkey_license_bindings (
  license_key_hash TEXT PRIMARY KEY,
  device_fingerprint TEXT NOT NULL,
  bound_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_vkey_license_bindings_device
  ON vkey_license_bindings(device_fingerprint);

-- Backfill existing paid rows; when legacy duplicates exist, the earliest
-- claim (updated_at, then device fingerprint) stays the canonical owner.
INSERT OR IGNORE INTO vkey_license_bindings (license_key_hash, device_fingerprint, bound_at)
SELECT license_key_hash, device_fingerprint, COALESCE(updated_at, created_at)
FROM vkey_licenses
WHERE license_key_hash IS NOT NULL AND license_key_hash <> ''
ORDER BY COALESCE(updated_at, created_at) ASC, device_fingerprint ASC;

-- Duplicate claims that are not the canonical owner lose paid status.
UPDATE vkey_licenses
   SET plan = 'free_trial',
       paid_expires_at = NULL,
       license_key_hash = NULL,
       polar_customer_id = NULL,
       updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
 WHERE license_key_hash IS NOT NULL
   AND license_key_hash <> ''
   AND NOT EXISTS (
     SELECT 1 FROM vkey_license_bindings b
      WHERE b.license_key_hash = vkey_licenses.license_key_hash
        AND b.device_fingerprint = vkey_licenses.device_fingerprint
   );

CREATE UNIQUE INDEX IF NOT EXISTS idx_vkey_licenses_license_key_hash
  ON vkey_licenses(license_key_hash)
  WHERE license_key_hash IS NOT NULL;
