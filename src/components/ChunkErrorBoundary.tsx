import React from 'react';
import { RefreshCw } from 'lucide-react';
import type { SupportedLocale } from '../data/seoContent';
import { isChunkLoadError, recoverFromChunkErrorOnce } from '../lib/lazyChunk';

// PRM-172: local error boundary for lazy-loaded views. A stale hashed chunk
// (e.g. WordBreakGame from a previous deploy) rejects the dynamic import;
// this boundary first attempts the one-shot cache-clearing reload, and only
// shows recovery UI when that guard is exhausted. The fixed min-height
// matches the Suspense fallback shell in App.tsx so CLS stays 0, corners are
// square (border-radius: 0px) and there is no shadow (box-shadow: none).

const COPY = {
  title: {
    vi: 'Không tải được phần này của ứng dụng',
    en: 'This part of the app could not be loaded',
  },
  body: {
    vi: 'Phiên bản mới có thể đã thay thế tệp cũ. Tải lại để mở bản cập nhật mới nhất.',
    en: 'A newer version may have replaced the older files. Reload to open the latest update.',
  },
  action: {
    vi: 'Tải lại ngay',
    en: 'Reload now',
  },
} as const;

interface ChunkErrorBoundaryProps {
  locale: SupportedLocale;
  children: React.ReactNode;
}

interface ChunkErrorBoundaryState {
  hasError: boolean;
}

export class ChunkErrorBoundary extends React.Component<ChunkErrorBoundaryProps, ChunkErrorBoundaryState> {
  state: ChunkErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ChunkErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: unknown) {
    if (isChunkLoadError(error)) {
      // Fire-and-forget: reloads the page when the one-shot guard allows.
      void recoverFromChunkErrorOnce();
    }
  }

  handleReload = () => {
    void recoverFromChunkErrorOnce({ force: true });
  };

  render() {
    if (!this.state.hasError) return this.props.children;
    const locale = this.props.locale;
    const pick = (text: { vi: string; en: string }) => (locale === 'vi' ? text.vi : text.en);
    return (
      <div
        role="alert"
        className="min-h-[420px] w-full border border-[#DADCE0] bg-white flex items-center justify-center p-4"
        style={{ borderRadius: 0, boxShadow: 'none' }}
      >
        <div className="w-full max-w-md space-y-3 text-center">
          <h2 className="text-base font-bold text-[#202124]">{pick(COPY.title)}</h2>
          <p className="text-xs leading-relaxed text-[#5F6368]">{pick(COPY.body)}</p>
          <button
            type="button"
            onClick={this.handleReload}
            className="inline-flex h-[44px] items-center gap-2 bg-[#202124] px-4 text-xs font-bold text-white cursor-pointer hover:bg-[#3C4043]"
            style={{ borderRadius: 0, boxShadow: 'none' }}
          >
            <RefreshCw className="h-4 w-4 shrink-0" />
            <span>{pick(COPY.action)}</span>
          </button>
        </div>
      </div>
    );
  }
}
