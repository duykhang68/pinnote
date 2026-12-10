import React, { useMemo } from 'react';
import { ArrowLeft, Calendar, CheckCircle2, Sparkles } from 'lucide-react';
import type { ChangelogEntry } from '../types/admin';
import { PUBLIC_CHANGELOG_ENTRIES } from '../lib/changelogData.generated';

interface ChangelogViewProps {
  entries: ChangelogEntry[];
  onBackToWorkspace: () => void;
  locale?: 'vi' | 'en';
}

interface PublicItem {
  id: string;
  version: string;
  releaseDate: string;
  title: string;
  titleSecondary?: string;
  changes: string[];
  auto: boolean;
}

/**
 * Public /changelog — "version mấy, đổi tính năng gì" cho người dùng cuối.
 * Tự động: mục auto sinh từ deploy-log (feat/fix/perf) qua
 * scripts/generate-changelog-data.mjs; mục admin đã duyệt (adminState) được
 * hợp nhất và thắng khi trùng version/sourceSha. Không lộ SHA/file/kỹ thuật.
 * Auto entries are generated from the deploy log (user-facing commits only);
 * admin-approved entries merge in and win on version/sourceSha collisions.
 */
export const ChangelogView: React.FC<ChangelogViewProps> = ({
  entries,
  onBackToWorkspace,
  locale = 'vi',
}) => {
  const items = useMemo<PublicItem[]>(() => {
    const isVi = locale === 'vi';
    const adminPublished = entries
      .filter((e) => e.status === 'published')
      .map<PublicItem>((e) => ({
        id: e.id,
        version: e.version,
        releaseDate: e.releaseDate,
        title: isVi ? (e.titleVi ?? e.title) : (e.titleEn ?? e.title),
        titleSecondary: isVi ? (e.titleEn ?? e.title) : (e.titleVi ?? e.title),
        changes: isVi ? (e.changesVi ?? e.changes) : (e.changesEn ?? e.changes),
        auto: e.source === 'auto',
      }));
    const adminVersions = new Set(adminPublished.map((i) => i.version));
    const adminSourceShas = new Set(
      entries.filter((e) => e.sourceSha).map((e) => e.sourceSha as string)
    );
    const autoItems: PublicItem[] = PUBLIC_CHANGELOG_ENTRIES.filter(
      (e) => !adminVersions.has(e.version) && !adminSourceShas.has(e.sourceSha)
    ).map((e) => ({
      id: e.id,
      version: e.version,
      releaseDate: e.releaseDate,
      title: isVi ? e.titleVi : e.titleEn,
      titleSecondary: isVi ? e.titleEn : e.titleVi,
      changes: isVi ? e.changesVi : e.changesEn,
      auto: true,
    }));
    return [...adminPublished, ...autoItems]
      .sort((a, b) => b.releaseDate.localeCompare(a.releaseDate) || b.version.localeCompare(a.version));
  }, [entries, locale]);

  const isVi = locale === 'vi';

  return (
    <div className="space-y-4">
      {/* Header Banner */}
      <div className="bg-white border border-[#DADCE0] border-t-[3px] border-t-[#4285F4] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="px-1.5 py-0.5 bg-[#4285F4] text-white font-mono-num text-[10px] font-bold">
              /changelog
            </span>
            <span className="font-mono-num text-[11px] text-[#5F6368]">
              {items.length} {isVi ? 'PHIÊN BẢN CÔNG KHAI' : 'PUBLIC RELEASES'}
            </span>
          </div>
          <h1 className="text-lg font-bold tracking-tight text-[#202124]">
            {isVi ? 'Có gì mới trong PinNote' : "What's New in PinNote"}
          </h1>
          <p className="text-xs text-[#5F6368]">
            {isVi
              ? 'Phiên bản nào đổi tính năng gì — tự động từ mỗi lần triển khai, chỉ gồm thay đổi bạn dùng được.'
              : 'Which version changed what — generated automatically from each deploy, user-visible changes only.'}
          </p>
          {isVi && (
            <p className="text-[11px] text-[#5F6368]">What&apos;s New in PinNote — auto-generated per release.</p>
          )}
        </div>

        <button
          type="button"
          onClick={onBackToWorkspace}
          className="min-h-[38px] px-3 bg-white hover:border-[#4285F4] hover:text-[#4285F4] text-[#202124] border border-[#DADCE0] text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>{isVi ? 'Về ghi chú' : 'Back to Notes'}</span>
        </button>
      </div>

      {/* Vertical Timeline */}
      {items.length === 0 ? (
        <div className="bg-white border border-[#DADCE0] p-6 text-center space-y-2">
          <Sparkles className="w-5 h-5 text-[#5F6368] mx-auto" />
          <p className="text-xs font-semibold text-[#202124]">
            {isVi ? 'Chưa có bản phát hành công khai.' : 'No published releases yet.'}
          </p>
          <p className="text-[11px] text-[#5F6368]">
            {isVi ? 'Các tính năng mới sẽ xuất hiện tại đây sau lần triển khai kế tiếp.' : 'New features will appear here after the next deploy.'}
          </p>
        </div>
      ) : (
        <div className="relative pl-4 border-l-2 border-[#DADCE0] space-y-4 ml-2">
          {items.map((entry, idx) => {
            const isLatest = idx === 0;
            return (
              <article
                key={entry.id}
                className="relative bg-white border border-[#DADCE0] p-4 space-y-3"
              >
                {/* Timeline square node */}
                <span
                  aria-hidden="true"
                  className="absolute -left-[23px] top-5 w-3 h-3 border-2 border-white"
                  style={{ backgroundColor: isLatest ? '#4285F4' : '#202124' }}
                />

                <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#DADCE0]">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span
                      className="px-2 py-0.5 font-mono-num text-xs font-bold text-white"
                      style={{ backgroundColor: isLatest ? '#4285F4' : '#202124' }}
                    >
                      {entry.version}
                    </span>
                    {isLatest && (
                      <span className="px-1.5 py-0.5 bg-[#34A853] text-white font-mono-num text-[10px] font-bold">
                        {isVi ? 'MỚI NHẤT' : 'LATEST'}
                      </span>
                    )}
                    {entry.auto && (
                      <span className="px-1.5 py-0.5 bg-[#F8F9FA] border border-[#DADCE0] font-mono-num text-[10px] font-bold text-[#5F6368]">
                        AUTO
                      </span>
                    )}
                    <h2 className="text-sm font-bold text-[#202124]">{entry.title}</h2>
                  </div>

                  <span className="inline-flex items-center gap-1 font-mono-num text-[11px] text-[#5F6368]">
                    <Calendar className="w-3 h-3" />
                    <span>{entry.releaseDate}</span>
                  </span>
                </div>

                {entry.titleSecondary && entry.titleSecondary !== entry.title && (
                  <p className="text-[11px] text-[#5F6368]">{entry.titleSecondary}</p>
                )}

                <ul className="space-y-2">
                  {entry.changes.map((line, i) => (
                    <li
                      key={`${entry.id}-c-${i}`}
                      className="flex items-start gap-2 text-xs text-[#202124] leading-relaxed"
                    >
                      <CheckCircle2
                        className="w-3.5 h-3.5 shrink-0 mt-0.5"
                        style={{ color: isLatest ? '#4285F4' : '#34A853' }}
                      />
                      <span>{line}</span>
                    </li>
                  ))}
                </ul>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
