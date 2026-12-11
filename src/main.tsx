import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import {
  clearStaleCaches,
  isChunkLoadError,
  recoverFromChunkErrorOnce,
  registerChunkPreloadErrorHandler,
} from './lib/lazyChunk';

// PRM-172: stale dynamic-import chunks (previous deploy's hashed URLs) are
// recovered automatically once per minute: purge SW + caches, then reload.
// Vite's `vite:preloadError` event gets the same treatment at startup.
registerChunkPreloadErrorHandler();

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

class RootErrorBoundary extends React.Component<{ children: React.ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    const message = error instanceof Error ? error.message : String(error || 'Unexpected render error');
    return { hasError: true, message };
  }

  componentDidCatch(error: unknown) {
    console.error('[PinNote] Render recovery boundary caught error:', error);
    // PRM-172: a stale chunk is recoverable — clear caches and reload once
    // (guarded) instead of trapping the user on this screen.
    if (isChunkLoadError(error)) {
      void recoverFromChunkErrorOnce();
    }
  }

  handleHardReload = async () => {
    await clearStaleCaches();
    // Manual action bypasses the one-minute guard on purpose.
    void recoverFromChunkErrorOnce({ force: true });
  };

  render() {
    if (!this.state.hasError) return this.props.children;
    // PRM-172: single language matching the active locale (saved preference,
    // default en per PRM-170) instead of the previous hard-coded branch.
    const locale: 'vi' | 'en' = (() => {
      try {
        return window.localStorage.getItem('pinnote_ui_locale_v1') === 'vi' ? 'vi' : 'en';
      } catch {
        return 'en';
      }
    })();
    const pick = (text: { vi: string; en: string }) => (locale === 'vi' ? text.vi : text.en);

    return (
      <div className="min-h-screen bg-[#F8F9FA] text-[#202124] flex items-center justify-center p-4">
        <div
          className="w-full max-w-md bg-white border-2 border-[#202124] p-5 space-y-3"
          style={{ borderRadius: 0, boxShadow: 'none' }}
          role="alert"
        >
          <h1 className="text-base font-bold text-[#202124]">
            {pick({
              vi: 'PinNote gặp sự cố hiển thị',
              en: 'PinNote hit a display issue',
            })}
          </h1>
          <p className="text-xs text-[#5F6368] leading-relaxed">
            {pick({
              vi: 'Bộ nhớ đệm cũ của trình duyệt có thể đang xung đột với bản cập nhật mới. Nhấn tải lại để tự động dọn cache và mở lại ứng dụng.',
              en: 'An outdated browser cache may conflict with the latest update. Reload to clear stale cache and reopen the app.',
            })}
          </p>
          {this.state.message && (
            <pre className="text-[11px] bg-[#F8F9FA] border border-[#DADCE0] p-2 overflow-x-auto text-[#B3261E] whitespace-pre-wrap break-words font-mono-num">
              {this.state.message}
            </pre>
          )}
          <button
            type="button"
            onClick={this.handleHardReload}
            className="h-[44px] px-4 bg-[#202124] text-white text-xs font-bold cursor-pointer hover:bg-[#3C4043]"
            style={{ borderRadius: 0, boxShadow: 'none' }}
          >
            {pick({
              vi: 'Dọn cache & tải lại ngay',
              en: 'Clear cache & reload now',
            })}
          </button>
        </div>
      </div>
    );
  }
}

// Service Worker lifecycle:
// - In production builds (Cloudflare Pages / shday.app): register offline SW.
// - In dev mode (Vite / AI Studio preview): unregister any leftover SW and purge
//   old caches so stale pre-pull modules can never cause a blank white screen.
const BASE_URL = import.meta.env.BASE_URL || '/';
if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  if (import.meta.env.DEV) {
    const hadController = Boolean(navigator.serviceWorker.controller);
    void (async () => {
      try {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.unregister()));
        if ('caches' in window) {
          const keys = await caches.keys();
          await Promise.all(
            keys
              .filter((k) => k.startsWith('sticky-notes-pro-'))
              .map((k) => caches.delete(k))
          );
        }
        if (hadController && !window.sessionStorage.getItem('pinnote_sw_dev_cleaned')) {
          window.sessionStorage.setItem('pinnote_sw_dev_cleaned', '1');
          window.location.reload();
        }
      } catch {
        // Ignore cleanup failures in restricted sandboxes
      }
    })();
  } else if (
    window.location.protocol === 'https:' ||
    window.location.hostname === 'localhost'
  ) {
    window.addEventListener('load', () => {
      navigator.serviceWorker
        .register(`${BASE_URL}sw.js`, { scope: BASE_URL })
        .then((reg) => {
          // PRM-172: check for an updated service worker on load and whenever
          // the tab becomes visible again (throttled to once a minute), so a
          // long-lived tab picks up the per-build SW instead of serving
          // stale chunks from the previous deploy.
          let lastUpdateCheck = Date.now();
          const checkForUpdate = () => {
            const now = Date.now();
            if (now - lastUpdateCheck < 60_000) return;
            lastUpdateCheck = now;
            void reg.update().catch(() => undefined);
          };
          void reg.update().catch(() => undefined);
          document.addEventListener('visibilitychange', () => {
            if (document.visibilityState === 'visible') checkForUpdate();
          });
        })
        .catch(() => {
          // Service worker registration silently ignored in restricted preview sandboxes
        });
    });
  }
}

createRoot(document.getElementById('root')!).render(
  <RootErrorBoundary>
    <App />
  </RootErrorBoundary>
);
