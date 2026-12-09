/**
 * Single source of truth for the currently running PinNote app version,
 * rendered in the A4 print/export footer (e.g. `PinNote v2.4.0`).
 * Mirrors the latest published product-changelog entry in
 * `src/lib/adminStore.ts` (`v2.1.0`–`v2.4.0` at `/changelog`); bump this
 * constant together with that changelog entry on each product release.
 * (Independent of the deploy-log CalVer in `changelog.md`.)
 */
export const APP_VERSION = 'v2.4.0';
