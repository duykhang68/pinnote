# PinNote — Dual-Screen Quick Notes (PWA & Chrome Extension MV3)

**PinNote** (`PN`) is a Telex-safe, local-first, zero-latency dual-screen quick notes Progressive Web App (PWA) and Chromium Extension (Manifest V3) for **Google Chrome**, **Microsoft Edge**, **Brave**, and **Cốc Cốc**.

Visit `/branding-identity` inside the app (or click the **Brand** tab / Account menu) to inspect the public Brand Identity book, Telex-safety breakdown, V1 → V2 color evolution, flat 0px component kit, and screen gallery.

## How to Package & Load Unpacked (Chrome, Edge, Brave, Cốc Cốc)

1. **Build the production bundle:**
   ```bash
   npm run build
   ```
2. **Swap the PWA manifest for the Chrome MV3 manifest inside `dist/`:**
   ```bash
   cp extension-manifest.json dist/manifest.json
   rm -f dist/extension-manifest.json dist/sw.js
   ```
   *(Optional: Zip `dist/` with `cd dist && zip -r ../pinnote-mv3.zip .` for Chrome Web Store or Edge Add-ons submission.)*
3. **Load unpacked in your browser:**
   - **Chrome:** `chrome://extensions` → Developer mode → **Load unpacked** → select `dist/`
   - **Edge:** `edge://extensions` → Developer mode → **Load unpacked** → select `dist/`
   - **Brave:** `brave://extensions` → Developer mode → **Load unpacked** → select `dist/`
   - **Cốc Cốc:** `coccoc://extensions` → Developer mode → **Load unpacked** → select `dist/`

## Deployment & User Guide Telemetry Persistence

User Guide download telemetry (`origin:'api' | 'local' | 'seed'`) behaves differently per deployment — the **seed/sample rows are always excluded from real metrics** in every mode:

| Deployment | Where telemetry persists | Cross-device Admin visibility |
| --- | --- | --- |
| **Static GitHub Pages (current production, `.github/workflows/deploy.yml`)** | Nowhere server-side — there is no `server.ts` process and no writable disk. Downloads record `origin:'local'` in that browser's `localStorage` only. | No — each device only sees its own local rows (plus the flagged `SAMPLE`/`LOCAL` badges in Admin → API Dashboard). |
| **Node server, same origin (`npm run dev` / `npm start`)** | `server.ts` appends real events (`origin:'api'`) to `data/guide-downloads.json` (atomic tmp+rename, capped at 500 rows; `data/` is gitignored). Override the path with `GUIDE_DOWNLOADS_FILE` — point it at a **persistent volume** on ephemeral hosts (containers/serverless filesystems are wiped on redeploy). Rows are re-validated and reloaded on startup. | Yes — `GET /api/admin/guide-downloads` (Admin RBAC) serves the same store to every admin device. |
| **Split: Pages frontend + separate Node backend** | Same file store on the backend host. Build the frontend with `VITE_GUIDE_API_BASE_URL=https://<backend-host>` and set `GUIDE_API_ALLOWED_ORIGINS=https://pinnote.shday.app` on the backend (exact-origin CORS, guide/client-ip routes only; unset = same-origin only). | Yes, once both env vars are set. Without them the client silently keeps the static `local` fallback — nothing breaks. |

Never commit the runtime `data/` directory; back it up like any other production data file.

## Demo Pro Key
- Enter `PRO-2026-UNLOCK` inside the **Pro** tab to unlock Ad-Free mode, Focus Mode, all 6 themes, and AES-256-GCM encrypted backup snapshots immediately.
