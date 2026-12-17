-- VKey trial: 6 months free (17/12/2026 → 17/06/2027).
-- Extends every existing free-trial device once; paid rows are untouched.
-- Idempotent: re-running only moves rows that are still short of now + 6 months.

UPDATE vkey_licenses
   SET trial_expires_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '+6 months'),
       updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
 WHERE plan = 'free_trial'
   AND license_key_hash IS NULL
   AND trial_expires_at < strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '+6 months');
