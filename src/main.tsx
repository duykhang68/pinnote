import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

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
  }

  handleHardReload = async () => {
    try {
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.unregister()));
      }
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
    } catch {
      // Ignore cleanup errors and proceed to reload
    }
    window.location.reload();
  };

  render() {
    if (!this.state.hasError) return this.props.children;
    const isVi = (() => {
      try {
        return window.localStorage.getItem('pinnote_ui_locale_v1') !== 'en';
      } catch {
        return true;
      }
    })();

    return (
      <div className="min-h-screen bg-[#F8F9FA] text-[#202124] flex items-center justify-center p-4">
        <div
          className="w-full max-w-md bg-white border-2 border-[#202124] p-5 space-y-3"
          style={{ borderRadius: 0, boxShadow: 'none' }}
          role="alert"
        >
          <h1 className="text-base font-bold text-[#202124]">
            {isVi ? 'PinNote gặp sự cố hiển thị' : 'PinNote hit a display issue'}
          </h1>
          <p className="text-xs text-[#5F6368] leading-relaxed">
            {isVi
              ? 'Bộ nhớ đệm cũ của trình duyệt có thể đang xung đột với bản cập nhật mới. Nhấn tải lại để tự động dọn cache và mở lại ứng dụng.'
              : 'An outdated browser cache may conflict with the latest update. Reload to clear stale cache and reopen the app.'}
          </p>
          {this.state.message && (
            <pre className="text-[11px] bg-[#F8F9FA] border border-[#DADCE0] p-2 overflow-x-auto text-[#B3261E] whitespace-pre-wrap break-words">
              {this.state.message}
            </pre>
          )}
          <button
            type="button"
            onClick={this.handleHardReload}
            className="h-[44px] px-4 bg-[#202124] text-white text-xs font-bold cursor-pointer hover:bg-[#3C4043]"
            style={{ borderRadius: 0 }}
          >
            {isVi ? 'Dọn cache & tải lại ngay' : 'Clear cache & reload now'}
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
      navigator.serviceWorker.register(`${BASE_URL}sw.js`, { scope: BASE_URL }).catch(() => {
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
