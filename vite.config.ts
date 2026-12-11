import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { createHash } from 'crypto';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

// Cloudflare Pages: mặc định serve tại gốc '/' trên custom domain
// pinnote.shday.app (xem wrangler.jsonc + .github/workflows/cloudflare-pages.yml).
// Chỉ ghi đè VITE_BASE khi build thử nghiệm sub-path cục bộ.
const rawBase = process.env.VITE_BASE ?? '/';
const base = rawBase.endsWith('/') ? rawBase : `${rawBase}/`;

export default defineConfig(() => {
  return {
    base,
    plugins: [
      react(),
      tailwindcss(),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
          // PRM-172: stamp a per-build CACHE_VERSION into dist/sw.js (hash of
          // the built index.html, which changes whenever any chunk hash
          // changes) and emit dist/version.json. Each deploy then installs
          // a new service worker whose activate step purges the previous
          // build's caches instead of stranding tabs on stale hashed chunks.
          const indexHtmlPath = path.join(distDir, 'index.html');
          const swPath = path.join(distDir, 'sw.js');
          if (fs.existsSync(indexHtmlPath) && fs.existsSync(swPath)) {
            const html = fs.readFileSync(indexHtmlPath, 'utf8');
            const version = `v${createHash('sha256').update(html).digest('hex').slice(0, 12)}`;
            const sw = fs
              .readFileSync(swPath, 'utf8')
              .replace(/const CACHE_VERSION = '[^']+';/, `const CACHE_VERSION = '${version}';`);
            fs.writeFileSync(swPath, sw);
            fs.writeFileSync(
              path.join(distDir, 'version.json'),
              `${JSON.stringify({ version, source: 'index.html sha256[:12]' }, null, 2)}\n`,
            );
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
