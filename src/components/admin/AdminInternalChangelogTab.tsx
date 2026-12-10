import React, { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  GitCommit,
  History,
  Search,
} from 'lucide-react';
import type { TechNoteEntry } from '../../types/admin';
import { INTERNAL_CHANGELOG_ENTRIES } from '../../lib/changelogData.generated';
import { AdminTechNotesTab } from './AdminChangelogTechOps';

/**
 * Internal technical changelog (Admin Zone only) — URL /admin/internal-changelog.
 * Tự động từ deploy log `changelog.md` qua scripts/generate-changelog-data.mjs:
 * mỗi phiên deploy có SHA, commit, file +/− và lệnh rollback copy-1-chạm.
 * Auto-generated from the deploy log: SHA, commits, file diffs, 1-click rollback.
 * Ghi chú tay (Tech Notes) giữ nguyên ở cuối trang. Manual notes kept below.
 */

interface AdminInternalChangelogTabProps {
  notes: TechNoteEntry[];
  onAddTechNote: (note: Omit<TechNoteEntry, 'id'>) => void;
  onToast: (msg: string) => void;
  locale?: 'vi' | 'en';
}

const TYPE_FILTERS = ['ALL', 'feat', 'fix', 'perf', 'refactor', 'docs', 'ci', 'chore'] as const;
const PAGE = 12;

export const AdminInternalChangelogTab: React.FC<AdminInternalChangelogTabProps> = ({
  notes,
  onAddTechNote,
  onToast,
  locale = 'vi',
}) => {
  const isVi = locale === 'vi';
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<(typeof TYPE_FILTERS)[number]>('ALL');
  const [visibleCount, setVisibleCount] = useState(PAGE);

  const copyText = async (text: string, toastVi: string, toastEn: string) => {
    try {
      await navigator.clipboard.writeText(text);
      onToast(isVi ? toastVi : toastEn);
    } catch {
      onToast(text);
    }
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return INTERNAL_CHANGELOG_ENTRIES.filter((e) => {
      if (typeFilter !== 'ALL' && !e.commits.some((c) => c.type === typeFilter)) return false;
      if (!q) return true;
      return (
        e.version.toLowerCase().includes(q) ||
        e.sha.toLowerCase().includes(q) ||
        e.authors.some((a) => a.toLowerCase().includes(q)) ||
        e.commits.some((c) => c.label.toLowerCase().includes(q) || c.shortSha.includes(q)) ||
        e.files.some((f) => f.path.toLowerCase().includes(q))
      );
    });
  }, [query, typeFilter]);

  const visible = filtered.slice(0, visibleCount);
  const latest = INTERNAL_CHANGELOG_ENTRIES[0];
  const totalCommits = INTERNAL_CHANGELOG_ENTRIES.reduce((n, e) => n + e.commits.length, 0);
  const totalFiles = INTERNAL_CHANGELOG_ENTRIES.reduce((n, e) => n + e.files.length, 0);

  return (
    <div className="space-y-3">
      {/* Header: stats cố định (CLS=0) */}
      <div className="bg-white border border-[#DADCE0] border-t-[3px] border-t-[#137333] p-3 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="space-y-0.5 min-w-0">
            <div className="text-xs font-bold text-[#202124] flex items-center gap-1.5">
              <History className="w-4 h-4 text-[#137333]" />
              <span>{isVi ? 'Nhật ký kỹ thuật nội bộ' : 'Internal Technical Changelog'}</span>
              <span className="font-mono-num text-[10px] font-bold text-[#137333]">/admin/internal-changelog</span>
            </div>
            <div className="font-mono-num text-[10px] text-[#5F6368]">
              {isVi
                ? `${INTERNAL_CHANGELOG_ENTRIES.length} PHIÊN DEPLOY · ${totalCommits} COMMIT · ${totalFiles} DÒNG FILE`
                : `${INTERNAL_CHANGELOG_ENTRIES.length} DEPLOYS · ${totalCommits} COMMITS · ${totalFiles} FILE ROWS`}
              {latest ? ` · ${isVi ? 'MỚI NHẤT' : 'LATEST'} ${latest.version}` : ''}
            </div>
          </div>
          <span className="px-1.5 py-0.5 bg-[#137333] text-white font-mono-num text-[10px] font-bold shrink-0">
            {isVi ? 'CHỈ ADMIN · TỰ ĐỘNG' : 'ADMIN ONLY · AUTO'}
          </span>
        </div>
        <p className="text-[11px] leading-relaxed text-[#5F6368]">
          {isVi
            ? 'Toàn bộ thay đổi kỹ thuật theo từng phiên deploy (SHA, commit, file +/−, phiên CI) để rollback và điều hành. Tự sinh từ changelog.md sau mỗi deploy thành công — không sửa tay. Bản công khai rút gọn ở /changelog chỉ gồm tính năng người dùng thấy.'
            : 'Every technical change per deploy session (SHA, commits, file +/−, CI run) for rollback and operations. Auto-generated from changelog.md after each successful deploy — never hand-edited. The public digest at /changelog only carries user-visible features.'}
        </p>
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-[#5F6368] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => { setQuery(e.target.value); setVisibleCount(PAGE); }}
            placeholder={isVi ? 'Tìm theo version, SHA, file, commit, tác giả…' : 'Search version, SHA, file, commit, author…'}
            aria-label={isVi ? 'Tìm nhật ký kỹ thuật nội bộ' : 'Search internal changelog'}
            className="w-full min-h-[36px] pl-8 pr-2.5 font-mono-num text-xs bg-[#F8F9FA] text-[#202124] border border-[#DADCE0] focus:outline-none"
          />
        </div>
        <div className="flex flex-wrap gap-1">
          {TYPE_FILTERS.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => { setTypeFilter(t); setVisibleCount(PAGE); }}
              aria-pressed={typeFilter === t}
              className={`h-[26px] px-2 border font-mono-num text-[10px] font-bold cursor-pointer ${
                typeFilter === t
                  ? 'bg-[#137333] text-white border-[#137333]'
                  : 'bg-white text-[#5F6368] border-[#DADCE0] hover:border-[#137333]'
              }`}
            >
              {t}
            </button>
          ))}
          <span className="ml-auto font-mono-num text-[10px] text-[#5F6368] self-center">
            {filtered.length} / {INTERNAL_CHANGELOG_ENTRIES.length} {isVi ? 'PHIÊN' : 'SESSIONS'}
          </span>
        </div>
      </div>

      {/* Danh sách phiên deploy */}
      <div className="space-y-2.5">
        {visible.length === 0 ? (
          <div className="bg-white border border-[#DADCE0] p-4 text-xs text-[#5F6368]">
            {isVi ? 'Không có phiên nào khớp bộ lọc.' : 'No deploy session matches the filters.'}
          </div>
        ) : (
          visible.map((e) => {
            const revertCmd = e.previousSha
              ? `git revert --no-commit ${e.previousSha.slice(0, 7)}..${e.shortSha}`
              : `git revert --no-commit ${e.shortSha}`;
            const typeCounts = e.commits.reduce<Record<string, number>>((acc, c) => {
              acc[c.type] = (acc[c.type] || 0) + 1;
              return acc;
            }, {});
            const hasBinary = e.binaryCount > 0;
            return (
              <article
                key={e.id}
                className="bg-white border border-[#DADCE0] p-3 space-y-2"
                style={{ borderLeftWidth: '3px', borderLeftColor: e.status === 'SUCCESS' ? '#137333' : '#EA4335' }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                    <span className="px-1.5 py-0.5 bg-[#202124] text-white font-mono-num text-[11px] font-bold">
                      {e.version}
                    </span>
                    <span
                      className="px-1.5 py-0.5 font-mono-num text-[10px] font-bold"
                      style={{
                        backgroundColor: e.status === 'SUCCESS' ? '#137333' : '#EA4335',
                        color: '#FFFFFF',
                      }}
                    >
                      {e.status || 'SUCCESS'}
                    </span>
                    <span className="font-mono-num text-[10px] text-[#5F6368]">
                      {e.recordedAtLabel || e.releaseDate}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {e.runUrl && e.runUrl.startsWith('http') && (
                      <a
                        href={e.runUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="min-h-[28px] px-2 bg-white hover:border-[#4285F4] hover:text-[#4285F4] text-[#202124] border border-[#DADCE0] font-mono-num text-[10px] font-bold inline-flex items-center gap-1"
                      >
                        <ExternalLink className="w-3 h-3" />
                        <span>CI #{e.runId || 'run'}</span>
                      </a>
                    )}
                    <a
                      href={`https://github.com/duykhang68/pinnote/commit/${e.sha}`}
                      target="_blank"
                      rel="noreferrer"
                      className="min-h-[28px] px-2 bg-white hover:border-[#4285F4] hover:text-[#4285F4] text-[#202124] border border-[#DADCE0] font-mono-num text-[10px] font-bold inline-flex items-center gap-1"
                    >
                      <GitCommit className="w-3 h-3" />
                      <span>{e.shortSha}</span>
                    </a>
                  </div>
                </div>

                <div className="font-mono-num text-[10px] text-[#5F6368] flex flex-wrap gap-x-3 gap-y-0.5">
                  <span>{e.commitCount} {isVi ? 'commit' : 'commits'}</span>
                  <span>{e.fileCount} {isVi ? 'tệp' : 'files'}</span>
                  <span>+{e.additions} / −{e.deletions}</span>
                  {hasBinary && <span>{e.binaryCount} {isVi ? 'nhị phân' : 'binary'}</span>}
                  <span>{isVi ? 'thứ tự' : 'ordinal'} {e.ordinal}</span>
                  {e.trigger && <span>{isVi ? 'kích hoạt:' : 'trigger:'} {e.trigger}</span>}
                  {e.actor && <span>{isVi ? 'bởi' : 'by'} {e.actor}</span>}
                  <span>{Object.entries(typeCounts).map(([t, n]) => `${t}×${n}`).join(' · ')}</span>
                </div>

                <ul className="space-y-1 pl-3 list-disc text-[11px] text-[#202124]">
                  {e.commits.map((c) => (
                    <li key={`${e.id}-${c.shortSha}`} className="leading-relaxed">
                      <span className="font-mono-num font-bold text-[#4285F4]">{c.shortSha}</span>{' '}
                      <span className="font-mono-num font-bold">
                        {c.type}
                        {c.scope ? `(${c.scope})` : ''}
                      </span>{' '}
                      {c.label}
                    </li>
                  ))}
                </ul>

                <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-[#DADCE0]">
                  <button
                    type="button"
                    onClick={() => copyText(revertCmd, `Đã copy lệnh rollback ${revertCmd}`, `Copied rollback command ${revertCmd}`)}
                    className="min-h-[30px] px-2.5 bg-[#202124] hover:bg-[#137333] text-white font-mono-num text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Copy className="w-3 h-3" />
                    <span>{isVi ? 'Copy rollback phiên' : 'Copy session rollback'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => copyText(e.sha, `Đã copy SHA ${e.shortSha}`, `Copied SHA ${e.shortSha}`)}
                    className="min-h-[30px] px-2.5 bg-white hover:border-[#202124] text-[#202124] border border-[#DADCE0] font-mono-num text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Check className="w-3 h-3" />
                    <span>{isVi ? 'Copy SHA đầy đủ' : 'Copy full SHA'}</span>
                  </button>
                  <span className="font-mono-num text-[10px] text-[#5F6368] truncate max-w-full">
                    {revertCmd}
                  </span>
                </div>

                <details className="text-[11px]">
                  <summary className="cursor-pointer font-mono-num font-bold text-[#4285F4]">
                    {isVi ? `File thay đổi (${e.files.length} dòng dữ liệu)` : `Changed files (${e.files.length} data rows)`}
                    {e.commits.some((c) => c.body) ? ` · ${isVi ? 'kèm chi tiết body commit' : 'with commit bodies'}` : ''}
                  </summary>
                  <div className="mt-1.5 space-y-2">
                    {e.commits.filter((c) => c.body).map((c) => (
                      <p key={`${e.id}-body-${c.shortSha}`} className="text-[#5F6368] leading-relaxed whitespace-pre-wrap break-words">
                        <span className="font-mono-num font-bold text-[#202124]">{c.shortSha}:</span> {c.body}
                      </p>
                    ))}
                    <div className="max-h-[220px] overflow-y-auto flat-scroll border border-[#DADCE0] divide-y divide-[#DADCE0] bg-white">
                      {e.files.map((f, i) => (
                        <div key={`${e.id}-f-${i}`} className="px-2 py-1 flex items-center gap-2 font-mono-num text-[10px]">
                          <span className="font-bold text-[#5F6368] w-7 shrink-0">{f.status}</span>
                          <span className="flex-1 min-w-0 truncate text-[#202124]">{f.path}</span>
                          <span className="shrink-0 text-[#5F6368]">
                            {f.aggregated
                              ? `${f.fileCount ?? ''} files · +${f.additions ?? 0} / −${f.deletions ?? 0}${f.binaryCount ? ` · ${f.binaryCount} binary` : ''}`
                              : `+${f.additions ?? 'binary'} / −${f.deletions ?? 'binary'}`}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </details>
              </article>
            );
          })
        )}
      </div>

      {filtered.length > visibleCount && (
        <button
          type="button"
          onClick={() => setVisibleCount((n) => n + PAGE)}
          className="w-full min-h-[38px] bg-white hover:border-[#137333] hover:text-[#137333] text-[#202124] border border-[#DADCE0] text-xs font-bold cursor-pointer"
        >
          {isVi ? `Xem thêm (${filtered.length - visibleCount} phiên nữa)` : `Show more (${filtered.length - visibleCount} more sessions)`}
        </button>
      )}

      {/* Ghi chú tay giữ nguyên (manual rollback notes) */}
      <div className="space-y-2">
        <div className="font-mono-num text-[10px] font-bold text-[#5F6368]">
          {isVi ? 'GHI CHÚ TAY / MANUAL ROLLBACK NOTES' : 'MANUAL ROLLBACK NOTES'}
        </div>
        <AdminTechNotesTab notes={notes} onAddTechNote={onAddTechNote} onToast={onToast} locale={locale} />
      </div>
    </div>
  );
};
