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

## Demo Pro Key
- Enter `PRO-2026-UNLOCK` inside the **Pro** tab to unlock Ad-Free mode, Focus Mode, all 6 themes, and AES-256-GCM encrypted backup snapshots immediately.
