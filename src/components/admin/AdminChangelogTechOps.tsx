import React, { useMemo, useRef, useState } from 'react';
import { getUiTranslation } from '../../lib/uiTranslations';
import {
  Check,
  Clock,
  Copy,
  Download,
  ExternalLink,
  FileText,
  GitCommit,
  Plus,
  Search,
  ShieldCheck,
  Sliders,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  AdminStoreState,
  ChangelogEntry,
  DeployEnvironment,
  FeatureFlags,
  GameEconomyConfig,
  RollbackRisk,
  TechNoteEntry,
} from '../../types/admin';
import { exportFullAdminJson, validateImportedAdminJson } from '../../lib/adminStore';

/* ============================================================================
   SUB-TAB 4: CHANGELOG APPROVAL WORKFLOW
============================================================================ */

interface AdminChangelogTabProps {
  entries: ChangelogEntry[];
  onGenerateDraft: () => void;
  onUpdateEntry: (id: string, patch: Partial<ChangelogEntry>) => void;
  onPublishEntry: (id: string) => void;
  onUnpublishEntry: (id: string) => void;
  onDeleteEntry: (id: string) => void;
  onOpenPublicChangelog: () => void;
  /** Mở nhật ký kỹ thuật nội bộ tự động trong Admin Zone. · Open auto internal changelog. */
  onOpenInternalChangelog?: () => void;
  locale?: 'vi' | 'en';
}

export const AdminChangelogTab: React.FC<AdminChangelogTabProps> = ({
  entries,
  onGenerateDraft,
  onUpdateEntry,
  onPublishEntry,
  onUnpublishEntry,
  onDeleteEntry,
  onOpenPublicChangelog,
  onOpenInternalChangelog,
  locale = 'vi',
}) => {
  const pick = (text: { vi: string; en: string }) => getUiTranslation(text.en) ?? text.vi;
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editVersion, setEditVersion] = useState('');
  const [editDate, setEditDate] = useState('');
  const [editTitle, setEditTitle] = useState('');
  const [editBullets, setEditBullets] = useState('');

  const startEdit = (entry: ChangelogEntry) => {
    setEditingId(entry.id);
    setEditVersion(entry.version);
    setEditDate(entry.releaseDate);
    setEditTitle(entry.title);
    setEditBullets(entry.changes.join('\n'));
  };

  const saveEdit = (id: string) => {
    const cleanedChanges = editBullets
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    onUpdateEntry(id, {
      version: editVersion.trim() || 'v2.4.0',
      releaseDate: editDate.trim() || new Date().toISOString().slice(0, 10),
      title: editTitle.trim() || 'PinNote Update',
      changes: cleanedChanges.length > 0 ? cleanedChanges : ['General improvements and polish.'],
    });
    setEditingId(null);
  };

  const draftCount = entries.filter((e) => e.status === 'draft').length;
  const publishedCount = entries.filter((e) => e.status === 'published').length;

  return (
    <div className="space-y-3">
      {/* Control Header */}
      <div className="bg-white border border-[#DADCE0] p-3 flex flex-wrap items-center justify-between gap-2">
        <div className="space-y-0.5">
          <div className="text-xs font-bold text-[#202124]">
            {pick({ vi: 'Cổng duyệt Changelog', en: 'Changelog Approval Gate' })}
          </div>
          <div className="font-mono-num text-[10px] text-[#5F6368]">
            {pick({ vi: `${draftCount} BẢN NHÁP CHỜ DUYỆT · ${publishedCount} ĐANG HIỂN THỊ TRÊN /changelog`, en: `${draftCount} DRAFTS PENDING · ${publishedCount} LIVE ON /changelog` })}
          </div>
          <p className="text-[11px] text-[#5F6368] leading-relaxed">
            {pick({ vi: 'Tự động: mỗi lần deploy thành công sẽ sinh mục public mới ở /changelog (chỉ tính năng) và nhật ký kỹ thuật nội bộ ở /admin/internal-changelog (đầy đủ để rollback). Mục soạn tay ở đây là bản duyệt thêm/ghi đè.', en: 'Auto: every successful deploy generates a new public /changelog entry (features only) plus the full internal log at /admin/internal-changelog (for rollback). Manual entries here are extra/override releases.' })}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={onGenerateDraft}
            className="min-h-[34px] px-2.5 bg-[#4285F4] hover:bg-[#3367D6] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>{pick({ vi: 'Sinh bản nháp từ thay đổi gần đây', en: 'Generate Draft from Recent Changes' })}</span>
          </button>
          <button
            type="button"
            onClick={onOpenPublicChangelog}
            className="min-h-[34px] px-2.5 bg-white hover:border-[#4285F4] hover:text-[#4285F4] text-[#202124] border border-[#DADCE0] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>{pick({ vi: 'Xem /changelog', en: 'View /changelog' })}</span>
          </button>
          {onOpenInternalChangelog && (
            <button
              type="button"
              onClick={onOpenInternalChangelog}
              className="min-h-[34px] px-2.5 bg-[#137333] hover:bg-[#0F6130] text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>{pick({ vi: 'Nhật ký nội bộ', en: 'Internal changelog' })}</span>
            </button>
          )}
        </div>
      </div>

      {/* Entries Queue */}
      <div className="space-y-2.5">
        {entries.map((entry) => {
          const isEditing = editingId === entry.id;
          const isPublished = entry.status === 'published';

          return (
            <div
              key={entry.id}
              className="bg-white border border-[#DADCE0] p-3 space-y-2.5"
              style={{
                borderLeftWidth: '3px',
                borderLeftColor: isPublished ? '#34A853' : '#FBBC05',
              }}
            >
              {isEditing ? (
                <div className="space-y-2">
                  <div className="grid grid-cols-2 gap-2">
                    <label className="space-y-1 block">
                      <span className="text-[10px] font-bold uppercase text-[#5F6368]">
                        {pick({ vi: 'Phiên bản', en: 'Version' })}
                      </span>
                      <input
                        type="text"
                        value={editVersion}
                        onChange={(e) => setEditVersion(e.target.value)}
                        className="w-full min-h-[36px] px-2 font-mono-num text-xs bg-[#F8F9FA] border border-[#DADCE0]"
                      />
                    </label>
                    <label className="space-y-1 block">
                      <span className="text-[10px] font-bold uppercase text-[#5F6368]">
                        {pick({ vi: 'Ngày phát hành', en: 'Release Date' })}
                      </span>
                      <input
                        type="date"
                        value={editDate}
                        onChange={(e) => setEditDate(e.target.value)}
                        className="w-full min-h-[36px] px-2 font-mono-num text-xs bg-[#F8F9FA] border border-[#DADCE0]"
                      />
                    </label>
                  </div>
                  <label className="space-y-1 block">
                    <span className="text-[10px] font-bold uppercase text-[#5F6368]">
                      {pick({ vi: 'Tiêu đề phát hành', en: 'Release Headline' })}
                    </span>
                    <input
                      type="text"
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      className="w-full min-h-[36px] px-2 text-xs bg-[#F8F9FA] border border-[#DADCE0]"
                    />
                  </label>
                  <label className="space-y-1 block">
                    <span className="text-[10px] font-bold uppercase text-[#5F6368]">
                      {pick({ vi: 'Thay đổi gần đây (mỗi dấu đầu dòng một dòng)', en: 'Recent Changes (1 bullet per line)' })}
                    </span>
                    <textarea
                      rows={4}
                      value={editBullets}
                      onChange={(e) => setEditBullets(e.target.value)}
                      className="w-full p-2 text-xs bg-[#F8F9FA] border border-[#DADCE0] resize-y"
                    />
                  </label>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => saveEdit(entry.id)}
                      className="min-h-[34px] px-3 bg-[#4285F4] text-white text-xs font-bold cursor-pointer"
                    >
                      {pick({ vi: 'Lưu thay đổi', en: 'Save Changes' })}
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      className="min-h-[34px] px-3 bg-white text-[#5F6368] border border-[#DADCE0] text-xs font-semibold cursor-pointer"
                    >
                      {pick({ vi: 'Hủy', en: 'Cancel' })}
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="px-1.5 py-0.5 bg-[#202124] text-white font-mono-num text-[11px] font-bold">
                        {entry.version}
                      </span>
                      <span
                        className="px-1.5 py-0.5 font-mono-num text-[10px] font-bold"
                        style={{
                          backgroundColor: isPublished ? '#34A853' : '#FBBC05',
                          color: isPublished ? '#FFFFFF' : '#202124',
                        }}
                      >
                        {isPublished ? pick({ vi: 'ĐÃ ĐĂNG', en: 'PUBLISHED' }) : pick({ vi: 'BẢN NHÁP · CHƯA CÔNG KHAI', en: 'DRAFT · NOT PUBLIC' })}
                      </span>
                      <span className="text-xs font-bold text-[#202124]">{entry.title}</span>
                    </div>
                    <span className="font-mono-num text-[11px] text-[#5F6368]">
                      {entry.releaseDate}
                    </span>
                  </div>

                  <ul className="space-y-1 pl-3 list-disc text-xs text-[#202124]">
                    {entry.changes.map((c, idx) => (
                      <li key={`${entry.id}-${idx}`}>{c}</li>
                    ))}
                  </ul>

                  <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-[#DADCE0]">
                    {!isPublished ? (
                      <button
                        type="button"
                        onClick={() => onPublishEntry(entry.id)}
                        className="min-h-[32px] px-2.5 bg-[#34A853] hover:bg-[#2B8A43] text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>{pick({ vi: 'Duyệt & đăng', en: 'Approve & Publish' })}</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onUnpublishEntry(entry.id)}
                        className="min-h-[32px] px-2.5 bg-[#FBBC05] text-[#202124] text-[11px] font-bold cursor-pointer whitespace-nowrap"
                      >
                        {pick({ vi: 'Gỡ xuống nháp', en: 'Unpublish to Draft' })}
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => startEdit(entry)}
                      className="min-h-[32px] px-2.5 bg-white hover:border-[#4285F4] hover:text-[#4285F4] text-[#202124] border border-[#DADCE0] text-[11px] font-semibold cursor-pointer"
                    >
                      {pick({ vi: 'Sửa', en: 'Edit' })}
                    </button>

                    <button
                      type="button"
                      onClick={() => onDeleteEntry(entry.id)}
                      aria-label={pick({ vi: `Xóa changelog ${entry.version}`, en: `Delete changelog ${entry.version}` })}
                      className="min-h-[32px] px-2 bg-white hover:border-[#EA4335] text-[#EA4335] border border-[#DADCE0] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer ml-auto"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>{pick({ vi: 'Xóa', en: 'Delete' })}</span>
                    </button>
                  </div>
                </>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

/* ============================================================================
   SUB-TAB 5: TECHNICAL NOTES & GITHUB DEPLOYMENT ROLLBACK LOG
============================================================================ */

interface AdminTechNotesTabProps {
  notes: TechNoteEntry[];
  onAddTechNote: (note: Omit<TechNoteEntry, 'id'>) => void;
  onToast: (msg: string) => void;
  locale?: 'vi' | 'en';
}

export const AdminTechNotesTab: React.FC<AdminTechNotesTabProps> = ({
  notes,
  onAddTechNote,
  onToast,
  locale = 'vi',
}) => {
  const pick = (text: { vi: string; en: string }) => getUiTranslation(text.en) ?? text.vi;
  const [filterText, setFilterText] = useState('');
  const [showAddForm, setShowAddForm] = useState(false);
  const [versionTag, setVersionTag] = useState('v2.4.1');
  const [environment, setEnvironment] = useState<DeployEnvironment>('Production');
  const [commitSha, setCommitSha] = useState('');
  const [summary, setSummary] = useState('');
  const [rollbackRisk, setRollbackRisk] = useState<RollbackRisk>('Safe to Revert');

  const filtered = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    if (!q) return notes;
    return notes.filter(
      (n) =>
        n.versionTag.toLowerCase().includes(q) ||
        n.commitSha.toLowerCase().includes(q) ||
        n.summary.toLowerCase().includes(q) ||
        n.environment.toLowerCase().includes(q)
    );
  }, [notes, filterText]);

  const handleCopyRevert = async (sha: string) => {
    const cmd = `git revert ${sha} --no-edit`;
    try {
      await navigator.clipboard.writeText(cmd);
      onToast(pick({ vi: `Đã copy lệnh rollback: git revert ${sha.slice(0, 7)}`, en: `Copied rollback command: git revert ${sha.slice(0, 7)}` }));
    } catch {
      onToast(pick({ vi: `Lệnh rollback: ${cmd}`, en: `Rollback cmd: ${cmd}` }));
    }
  };

  const handleCreateNote = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedSha = commitSha.trim().toLowerCase();
    if (!/^[a-f0-9]{7,40}$/.test(cleanedSha)) {
      onToast(pick({ vi: 'Hãy nhập SHA commit GitHub hex hợp lệ (7 đến 40 ký tự hex).', en: 'Enter a valid hex GitHub commit SHA (7 to 40 hex chars).' }));
      return;
    }
    if (!summary.trim()) {
      onToast(pick({ vi: 'Hãy nhập tóm tắt thay đổi kỹ thuật.', en: 'Please enter a technical change summary.' }));
      return;
    }
    // Pad short SHAs deterministically only if user pasted <40 chars, or keep full 40-char SHA
    const fullSha =
      cleanedSha.length === 40
        ? cleanedSha
        : (cleanedSha + '0000000000000000000000000000000000000000').slice(0, 40);
    const now = new Date();
    const deployDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(
      2,
      '0'
    )}-${String(now.getDate()).padStart(2, '0')} ${String(now.getHours()).padStart(
      2,
      '0'
    )}:${String(now.getMinutes()).padStart(2, '0')}`;

    onAddTechNote({
      versionTag: versionTag.trim() || 'v2.4.x',
      deployDate,
      environment,
      commitSha: fullSha,
      summary: summary.trim(),
      rollbackRisk,
      author: 'tamsudev.com@gmail.com',
    });
    setCommitSha('');
    setSummary('');
    setShowAddForm(false);
  };

  return (
    <div className="space-y-3">
      {/* Search + Log New Deployment Bar */}
      <div className="bg-white border border-[#DADCE0] p-2.5 flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1 min-w-0">
          <Search className="w-3.5 h-3.5 text-[#5F6368] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={filterText}
            onChange={(e) => setFilterText(e.target.value)}
            placeholder={pick({ vi: 'Lọc theo hash commit (ví dụ 9f4c2a8) hoặc phiên bản…', en: 'Filter by commit hash (e.g. 9f4c2a8) or version...' })}
            aria-label={pick({ vi: 'Lọc ghi chú deploy kỹ thuật', en: 'Filter technical deployment notes' })}
            className="w-full min-h-[36px] pl-8 pr-2.5 font-mono-num text-xs bg-[#F8F9FA] text-[#202124] border border-[#DADCE0]"
          />
        </div>
        <button
          type="button"
          onClick={() => setShowAddForm((v) => !v)}
          className="min-h-[36px] px-3 bg-[#202124] hover:bg-[#4285F4] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>{showAddForm ? pick({ vi: 'Ẩn form', en: 'Hide Form' }) : pick({ vi: 'Ghi phiên deploy', en: 'Log Deployment' })}</span>
        </button>
      </div>

      {/* Add New GitHub Deployment Note Form */}
      {showAddForm && (
        <form
          onSubmit={handleCreateNote}
          className="bg-white border border-[#202124] p-3.5 space-y-2.5"
        >
          <div className="text-xs font-bold text-[#202124] flex items-center gap-1.5">
            <GitCommit className="w-4 h-4 text-[#4285F4]" />
            <span>{pick({ vi: 'Ghi phiên deploy GitHub mới & điểm rollback', en: 'Log New GitHub Deployment & Rollback Point' })}</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <label className="space-y-1 block">
              <span className="text-[10px] font-bold uppercase text-[#5F6368]">{pick({ vi: 'Nhãn phát hành', en: 'Release Tag' })}</span>
              <input
                type="text"
                value={versionTag}
                onChange={(e) => setVersionTag(e.target.value)}
                placeholder="v2.4.1"
                className="w-full min-h-[36px] px-2 font-mono-num text-xs bg-[#F8F9FA] border border-[#DADCE0]"
              />
            </label>
            <label className="space-y-1 block">
              <span className="text-[10px] font-bold uppercase text-[#5F6368]">{pick({ vi: 'Môi trường', en: 'Environment' })}</span>
              <select
                value={environment}
                onChange={(e) => setEnvironment(e.target.value as DeployEnvironment)}
                className="w-full min-h-[36px] px-2 text-xs font-semibold bg-[#F8F9FA] border border-[#DADCE0]"
              >
                <option value="Production">{pick({ vi: 'Production', en: 'Production' })}</option>
                <option value="Staging">{pick({ vi: 'Staging', en: 'Staging' })}</option>
                <option value="Chrome Web Store">{pick({ vi: 'Chrome Web Store', en: 'Chrome Web Store' })}</option>
              </select>
            </label>
            <label className="space-y-1 block">
              <span className="text-[10px] font-bold uppercase text-[#5F6368]">{pick({ vi: 'Rủi ro rollback', en: 'Rollback Risk' })}</span>
              <select
                value={rollbackRisk}
                onChange={(e) => setRollbackRisk(e.target.value as RollbackRisk)}
                className="w-full min-h-[36px] px-2 text-xs font-semibold bg-[#F8F9FA] border border-[#DADCE0]"
              >
                <option value="Safe to Revert">{pick({ vi: 'An toàn để hoàn tác', en: 'Safe to Revert' })}</option>
                <option value="Requires Storage Migration">{pick({ vi: 'Cần migration lưu trữ', en: 'Requires Storage Migration' })}</option>
              </select>
            </label>
          </div>

          <label className="space-y-1 block">
            <span className="text-[10px] font-bold uppercase text-[#5F6368]">
              {pick({ vi: 'SHA commit GitHub (hex 40 hoặc 7 ký tự)', en: 'GitHub Commit SHA (40-char or 7-char hex)' })}
            </span>
            <input
              type="text"
              value={commitSha}
              onChange={(e) => setCommitSha(e.target.value)}
              placeholder="e.g. a1b2c3d4e5f678901234567890abcdef12345678"
              className="w-full min-h-[36px] px-2.5 font-mono-num text-xs bg-[#F8F9FA] border border-[#DADCE0]"
            />
          </label>

          <label className="space-y-1 block">
            <span className="text-[10px] font-bold uppercase text-[#5F6368]">
              {pick({ vi: 'Tóm tắt thay đổi kỹ thuật chính', en: 'Summary of Major Technical Changes' })}
            </span>
            <textarea
              rows={2}
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder={pick({ vi: 'Mô tả thay đổi kiến trúc, diff schema hoặc ảnh hưởng migration…', en: 'Describe architecture changes, schema diffs, or migration impact...' })}
              className="w-full p-2 text-xs bg-[#F8F9FA] border border-[#DADCE0] resize-y"
            />
          </label>

          <button
            type="submit"
            className="min-h-[36px] px-3.5 bg-[#4285F4] hover:bg-[#3367D6] text-white text-xs font-bold cursor-pointer"
          >
            {pick({ vi: 'Lưu mục deploy', en: 'Save Deployment Entry' })}
          </button>
        </form>
      )}

      {/* Deployment Rollback Log Cards */}
      <div className="space-y-2.5">
        {filtered.map((note) => {
          const isSafe = note.rollbackRisk === 'Safe to Revert';
          const shortSha = note.commitSha.slice(0, 7);

          return (
            <div
              key={note.id}
              className="bg-white border border-[#DADCE0] p-3 space-y-2"
              style={{
                borderLeftWidth: '3px',
                borderLeftColor: isSafe ? '#34A853' : '#FBBC05',
              }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="px-1.5 py-0.5 bg-[#202124] text-white font-mono-num text-[11px] font-bold">
                    {note.versionTag}
                  </span>
                  <span className="px-1.5 py-0.5 bg-[#F8F9FA] border border-[#DADCE0] font-mono-num text-[10px] font-semibold text-[#5F6368]">
                    {note.environment}
                  </span>
                  <span
                    className="px-1.5 py-0.5 font-mono-num text-[10px] font-bold"
                    style={{
                      backgroundColor: isSafe ? '#34A853' : '#FBBC05',
                      color: isSafe ? '#FFFFFF' : '#202124',
                    }}
                  >
                    {pick({ vi: note.rollbackRisk === 'Safe to Revert' ? 'AN TOÀN ĐỂ HOÀN TÁC' : 'CẦN MIGRATION LƯU TRỮ', en: note.rollbackRisk.toUpperCase() })}
                  </span>
                </div>
                <span className="font-mono-num text-[10px] text-[#5F6368]">
                  {note.deployDate}
                </span>
              </div>

              <p className="text-xs text-[#202124] leading-relaxed">{note.summary}</p>

              {/* Commit SHA & 1-Click Copy Rollback Command */}
              <div className="bg-[#F8F9FA] border border-[#DADCE0] p-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-1.5">
                    <GitCommit className="w-3.5 h-3.5 text-[#4285F4] shrink-0" />
                    <span className="font-mono-num text-xs font-bold text-[#4285F4]">
                      {shortSha}
                    </span>
                    <span className="font-mono-num text-[10px] text-[#5F6368] truncate">
                      {note.commitSha}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopyRevert(note.commitSha)}
                  className="min-h-[30px] px-2.5 bg-white hover:border-[#202124] text-[#202124] border border-[#DADCE0] font-mono-num text-[10px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Copy className="w-3 h-3" />
                  <span>{pick({ vi: `Sao chép git revert ${shortSha}`, en: `Copy git revert ${shortSha}` })}</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

/* ============================================================================
   SUB-TAB 6: AUTONOMOUS ESSENTIAL ADMIN OPERATIONS SUITE
============================================================================ */

interface AdminOpsTabProps {
  adminState: AdminStoreState;
  onToggleFlag: (flag: keyof FeatureFlags) => void;
  onUpdateEconomy: (economy: GameEconomyConfig) => void;
  onImportFullState: (next: AdminStoreState) => void;
  onToast: (msg: string) => void;
  locale?: 'vi' | 'en';
}

export const AdminOpsTab: React.FC<AdminOpsTabProps> = ({
  adminState,
  onToggleFlag,
  onUpdateEconomy,
  onImportFullState,
  onToast,
  locale = 'vi',
}) => {
  const pick = (text: { vi: string; en: string }) => getUiTranslation(text.en) ?? text.vi;
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [minutesPerLabubu, setMinutesPerLabubu] = useState(
    adminState.gameEconomy.minutesPerLabubu
  );
  const [windows, setWindows] = useState(adminState.gameEconomy.goldenWindows);

  const flagDefinitions: Array<{
    key: keyof FeatureFlags;
    label: { vi: string; en: string };
    desc: { vi: string; en: string };
    danger?: boolean;
  }> = [
    {
      key: 'wordscapesMiniGame',
      label: { vi: 'Trò chơi nhỏ Wordscapes / Word Break', en: 'Wordscapes / Word Break Mini-Game' },
      desc: { vi: 'Điều khiển nút Game ở Header, tab Game ở Bottom Nav và quyền truy cập Game ở Pane 2.', en: 'Controls Header Game button, Bottom Nav Game tab, and Pane 2 Game access.' },
    },
    {
      key: 'labubuPetCuddle',
      label: { vi: 'Âu yếm Labubu & phần thưởng giữ chân', en: 'Labubu Pet Cuddle & Retention Rewards' },
      desc: { vi: 'Bật bộ đếm mở khoá Labubu và thông báo phần thưởng âu yếm.', en: 'Enables Labubu unlock counter and cuddle reward notifications.' },
    },
    {
      key: 'lifetimeBlindBoxGoldenWindows',
      label: { vi: 'Cửa sổ giờ vàng Blind Box trọn đời', en: 'Lifetime Blind Box Golden Windows' },
      desc: { vi: 'Kích hoạt các khung rơi Blind Box hằng ngày theo lịch cho thành viên trọn đời.', en: 'Activates scheduled daily drop windows for Lifetime members.' },
    },
    {
      key: 'publicRegistration',
      label: { vi: 'Đăng ký & luồng cấp phép công khai', en: 'Public License & Sign-Up Flow' },
      desc: { vi: 'Cho phép khách mới đăng ký tài khoản và gửi đơn nâng cấp Pro.', en: 'Allows new visitors to register accounts and submit Pro upgrade orders.' },
    },
    {
      key: 'maintenanceMode',
      label: { vi: 'Công tắc dừng bảo trì', en: 'Maintenance Mode Kill-Switch' },
      desc: { vi: 'Hiển thị banner bảo trì tương phản cao cho mọi khách không phải admin.', en: 'Displays a high-contrast maintenance banner to all non-admin visitors.' },
      danger: true,
    },
  ];

  const handleSaveEconomy = (e: React.FormEvent) => {
    e.preventDefault();
    const clamped = Math.max(5, Math.min(240, Number(minutesPerLabubu) || 30));
    setMinutesPerLabubu(clamped);
    onUpdateEconomy({
      minutesPerLabubu: clamped,
      goldenWindows: windows,
    });
  };

  const handleWindowChange = (
    id: string,
    field: 'label' | 'startTime' | 'endTime',
    value: string
  ) => {
    setWindows((prev) => prev.map((w) => (w.id === id ? { ...w, [field]: value } : w)));
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const validated = validateImportedAdminJson(text);
      if (!validated) {
        onToast(pick({ vi: 'File sao lưu JSON admin không hợp lệ.', en: 'Invalid Admin JSON backup file.' }));
        return;
      }
      onImportFullState(validated);
      onToast(pick({ vi: 'Đã khôi phục toàn bộ trạng thái Admin từ file sao lưu JSON.', en: 'Restored full Admin database state from JSON backup.' }));
    } catch {
      onToast(pick({ vi: 'Không đọc được file sao lưu JSON.', en: 'Could not read backup JSON file.' }));
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="space-y-4">
      {/* 1. Feature Flags & Maintenance Kill-Switch */}
      <div className="bg-white border border-[#DADCE0] p-3.5 space-y-2.5">
        <div className="flex items-center justify-between pb-2 border-b border-[#DADCE0]">
          <div className="flex items-center gap-1.5 text-xs font-bold text-[#202124]">
            <ShieldCheck className="w-4 h-4 text-[#137333]" />
            <span>{pick({ vi: 'Feature Flags & công tắc dừng bảo trì', en: 'Feature Flags & Maintenance Kill-Switch' })}</span>
          </div>
          <span className="font-mono-num text-[10px] text-[#5F6368]">{pick({ vi: 'ĐANG CHẠY TRỰC TIẾP', en: 'LIVE RUNTIME' })}</span>
        </div>

        <div className="divide-y divide-[#DADCE0] border border-[#DADCE0]">
          {flagDefinitions.map((flag) => {
            const enabled = adminState.featureFlags[flag.key];
            return (
              <div
                key={flag.key}
                className="p-2.5 flex items-center justify-between gap-3 bg-white"
              >
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[#202124]">{pick(flag.label)}</div>
                  <div className="text-[11px] text-[#5F6368]">{pick(flag.desc)}</div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={enabled}
                  onClick={() => onToggleFlag(flag.key)}
                  className="min-h-[32px] min-w-[68px] px-2.5 font-mono-num text-[11px] font-bold border transition-colors cursor-pointer shrink-0"
                  style={{
                    backgroundColor: enabled
                      ? flag.danger
                        ? '#EA4335'
                        : '#34A853'
                      : '#F8F9FA',
                    color: enabled ? '#FFFFFF' : '#5F6368',
                    borderColor: enabled
                      ? flag.danger
                        ? '#EA4335'
                        : '#34A853'
                      : '#DADCE0',
                  }}
                >
                  {enabled ? 'ON' : 'OFF'}
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* 2. Game Economy & Golden-Hour Tuning */}
      <form
        onSubmit={handleSaveEconomy}
        className="bg-white border border-[#DADCE0] p-3.5 space-y-3"
      >
        <div className="flex items-center justify-between pb-2 border-b border-[#DADCE0]">
          <div className="flex items-center gap-1.5 text-xs font-bold text-[#202124]">
            <Sliders className="w-4 h-4 text-[#4285F4]" />
            <span>{pick({ vi: 'Điều chỉnh kinh tế game & giờ vàng', en: 'Game Economy & Golden-Hour Tuning' })}</span>
          </div>
          <span className="px-1.5 py-0.5 bg-[#FBBC05] text-[#202124] font-mono-num text-[10px] font-bold">
            {pick({ vi: 'ĐỘNG CƠ GIỮ CHÂN', en: 'RETENTION ENGINE' })}
          </span>
        </div>

        <div className="p-2.5 bg-[#F8F9FA] border border-[#DADCE0] space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-[#202124]">
              {pick({ vi: 'Ngưỡng giữ chân (số phút mỗi lần mở khoá Labubu)', en: 'Retention Threshold (Minutes per Labubu Unlock)' })}
            </span>
            <span className="font-mono-num font-bold text-[#4285F4]">
              {minutesPerLabubu} min
            </span>
          </div>
          <input
            type="range"
            min={5}
            max={120}
            step={5}
            value={minutesPerLabubu}
            onChange={(e) => setMinutesPerLabubu(Number(e.target.value))}
            aria-label={pick({ vi: 'Số phút mỗi lần mở khoá Labubu', en: 'Minutes per Labubu unlock' })}
            className="w-full accent-[#4285F4] cursor-pointer"
          />
          <div className="flex justify-between font-mono-num text-[10px] text-[#5F6368]">
            <span>{pick({ vi: '5 phút (Nhanh)', en: '5m (Fast)' })}</span>
            <span>{pick({ vi: '30 phút (Cân bằng)', en: '30m (Balanced)' })}</span>
            <span>{pick({ vi: '120 phút (Chặt)', en: '120m (Strict)' })}</span>
          </div>
        </div>

        <div className="space-y-2">
          <div className="text-[11px] font-bold text-[#202124] inline-flex items-center gap-1">
            <Clock className="w-3.5 h-3.5 text-[#FBBC05]" />
            <span>{pick({ vi: 'Cửa sổ giờ vàng Blind Box hằng ngày cho gói trọn đời (giờ địa phương)', en: 'Daily Lifetime Blind Box Golden Windows (Local Time)' })}</span>
          </div>
          {windows.map((w) => (
            <div
              key={w.id}
              className="grid grid-cols-12 gap-1.5 items-center bg-[#F8F9FA] border border-[#DADCE0] p-2"
            >
              <input
                type="text"
                value={w.label}
                onChange={(e) => handleWindowChange(w.id, 'label', e.target.value)}
                aria-label={pick({ vi: 'Nhãn cửa sổ giờ vàng', en: 'Golden window label' })}
                className="col-span-5 min-h-[32px] px-2 text-xs font-semibold bg-white border border-[#DADCE0]"
              />
              <input
                type="time"
                value={w.startTime}
                onChange={(e) => handleWindowChange(w.id, 'startTime', e.target.value)}
                aria-label={pick({ vi: 'Giờ bắt đầu cửa sổ giờ vàng', en: 'Golden window start time' })}
                className="col-span-3 min-h-[32px] px-1.5 font-mono-num text-[11px] bg-white border border-[#DADCE0]"
              />
              <span className="col-span-1 text-center font-mono-num text-xs text-[#5F6368]">
                →
              </span>
              <input
                type="time"
                value={w.endTime}
                onChange={(e) => handleWindowChange(w.id, 'endTime', e.target.value)}
                aria-label={pick({ vi: 'Giờ kết thúc cửa sổ giờ vàng', en: 'Golden window end time' })}
                className="col-span-3 min-h-[32px] px-1.5 font-mono-num text-[11px] bg-white border border-[#DADCE0]"
              />
            </div>
          ))}
        </div>

        <button
          type="submit"
          className="min-h-[36px] px-3.5 bg-[#4285F4] hover:bg-[#3367D6] text-white text-xs font-bold cursor-pointer"
        >
          {pick({ vi: 'Áp dụng kinh tế & cửa sổ giờ vàng', en: 'Apply Economy & Golden Windows' })}
        </button>
      </form>

      {/* 3. System Audit Log & Full JSON State Backup/Restore */}
      <div className="bg-white border border-[#DADCE0] p-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#DADCE0]">
          <div className="flex items-center gap-1.5 text-xs font-bold text-[#202124]">
            <FileText className="w-4 h-4 text-[#202124]" />
            <span>{pick({ vi: 'Nhật ký kiểm toán hệ thống & sao lưu JSON đầy đủ', en: 'System Audit Log & Full JSON State Backup' })}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                exportFullAdminJson(adminState);
                onToast(pick({ vi: 'Đã xuất file sao lưu JSON Admin đầy đủ.', en: 'Exported full Admin JSON database backup.' }));
              }}
              className="min-h-[32px] px-2.5 bg-[#202124] hover:bg-[#4285F4] text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3 h-3" />
              <span>{pick({ vi: 'Xuất JSON', en: 'Export JSON' })}</span>
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="min-h-[32px] px-2.5 bg-white hover:border-[#4285F4] text-[#202124] border border-[#DADCE0] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <Upload className="w-3 h-3" />
              <span>{pick({ vi: 'Khôi phục JSON', en: 'Restore JSON' })}</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleImportFile}
              className="hidden"
            />
          </div>
        </div>

        <div className="border border-[#DADCE0] divide-y divide-[#DADCE0] max-h-[260px] overflow-y-auto flat-scroll">
          {adminState.auditLog.map((log) => {
            const catColor =
              log.category === 'PAYMENT'
                ? '#34A853'
                : log.category === 'OPS'
                  ? '#EA4335'
                  : log.category === 'CHANGELOG'
                    ? '#4285F4'
                    : '#202124';
            return (
              <div key={log.id} className="p-2.5 text-xs space-y-0.5 bg-white">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span
                      className="px-1.5 py-0.5 text-white font-mono-num text-[9px] font-bold shrink-0"
                      style={{ backgroundColor: catColor }}
                    >
                      {log.category}
                    </span>
                    <span className="font-mono-num text-[11px] font-bold text-[#202124] truncate">
                      {log.action}
                    </span>
                  </div>
                  <span className="font-mono-num text-[10px] text-[#5F6368] shrink-0">
                    {log.timestamp}
                  </span>
                </div>
                <p className="text-[11px] text-[#5F6368]">{log.details}</p>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
