import React, { useEffect, useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import type { NoticeCategory, NoticeEntry } from '../types/admin';
import { isNoticePubliclyVisible } from '../lib/adminStore';

interface HeaderNoticeTickerProps {
  notices: NoticeEntry[];
  onOpenNotice: (noticeId: string) => void;
}

const BADGE_STYLE: Record<NoticeCategory, { label: string; bg: string; color: string }> = {
  notice: { label: 'NOTICE', bg: '#4285F4', color: '#FFFFFF' },
  press: { label: 'PRESS', bg: '#FBBC05', color: '#202124' },
  urgent: { label: 'URGENT', bg: '#EA4335', color: '#FFFFFF' },
};

export const HeaderNoticeTicker: React.FC<HeaderNoticeTickerProps> = ({
  notices,
  onOpenNotice,
}) => {
  const pinnedNotices = notices.filter(
    (n) => n.pinnedToHeader && isNoticePubliclyVisible(n)
  );
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  // Keep active index within bounds if admin unpins/deletes notices
  const safeIndex = pinnedNotices.length > 0 ? activeIndex % pinnedNotices.length : 0;
  const activeNotice = pinnedNotices[safeIndex];

  useEffect(() => {
    if (pinnedNotices.length <= 1 || paused) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % pinnedNotices.length);
    }, 6000);
    return () => window.clearInterval(timer);
  }, [pinnedNotices.length, paused]);

  // Preserve zero-CLS flex spacer if admin unpins all notices
  if (!activeNotice) {
    return <div className="flex-1 min-w-0 mx-1.5 sm:mx-2 h-[44px]" aria-hidden="true" />;
  }

  const badge = BADGE_STYLE[activeNotice.category];

  return (
    <button
      type="button"
      onClick={() => onOpenNotice(activeNotice.id)}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      title={`${badge.label}: ${activeNotice.headline} — Click to read full notice`}
      aria-label={`${badge.label}: ${activeNotice.headline}. Open Notices and Press Releases.`}
      className="flex-1 min-w-0 mx-1.5 sm:mx-2 h-[44px] min-h-[44px] max-h-[44px] px-2 sm:px-2.5 bg-[#F8F9FA] border border-[#DADCE0] hover:border-[#4285F4] flex items-center gap-1.5 sm:gap-2 transition-colors cursor-pointer overflow-hidden text-left"
    >
      <span
        className="font-mono-num text-[10px] font-bold px-1.5 py-0.5 uppercase leading-none shrink-0"
        style={{ backgroundColor: badge.bg, color: badge.color }}
      >
        {badge.label}
      </span>

      <span
        key={activeNotice.id}
        className="notice-ticker-enter flex-1 min-w-0 text-xs font-medium text-[#202124] truncate"
      >
        {activeNotice.headline}
      </span>

      <ArrowUpRight className="hidden sm:block w-3.5 h-3.5 text-[#5F6368] shrink-0" />
    </button>
  );
};
