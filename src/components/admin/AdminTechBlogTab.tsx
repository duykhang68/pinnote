import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getUiTranslation } from '../../lib/uiTranslations';
import { Eye, Feather, Pin, PinOff, Plus, Save, Send, Trash2, X } from 'lucide-react';
import type { TechBlogPostEntry } from '../../types/admin';
import { isTechBlogPubliclyVisible } from '../../lib/adminStore';
import { countWordsAndChars } from '../../lib/backupEngine';
import { MarkdownSlashEditor, type MarkdownEditorHandle } from '../MarkdownSlashEditor';
import { MarkdownRenderer } from '../MarkdownRenderer';

interface AdminTechBlogTabProps {
  posts: TechBlogPostEntry[];
  onCreatePost: (post: Omit<TechBlogPostEntry, 'id' | 'createdAt' | 'updatedAt'>) => void;
  onUpdatePost: (id: string, patch: Partial<TechBlogPostEntry>) => void;
  onPublishPost: (id: string) => void;
  onUnpublishPost: (id: string) => void;
  onDeletePost: (id: string) => void;
  onPreviewPost: (slug: string) => void;
  onToast: (msg: string) => void;
  locale?: 'vi' | 'en';
}

type BlogStatus = TechBlogPostEntry['status'];
type BodyMode = 'write' | 'split' | 'preview';

const DRAFT_KEY_PREFIX = 'pinnote_techblog_draft_v1_';

interface BlogDraft {
  coverImage: string;
  slug: string;
  titleVi: string;
  titleEn: string;
  excerptVi: string;
  excerptEn: string;
  bodyVi: string;
  bodyEn: string;
  tags: string[];
  status: BlogStatus;
  featured: boolean;
  publishDate: string;
  scheduledFor: string;
  savedAt: number;
}

function slugifyVi(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

function toLocalInputValue(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function visibilityMeta(post: TechBlogPostEntry, locale: 'vi' | 'en' = 'vi'): { label: string; color: string } {
  if (post.status === 'draft') return { label: locale === 'vi' ? 'BẢN NHÁP · CHỈ ADMIN' : 'DRAFT · ADMIN ONLY', color: '#5F6368' };
  if (isTechBlogPubliclyVisible(post)) return { label: locale === 'vi' ? 'ĐANG HIỂN THỊ' : 'LIVE NOW', color: '#137333' };
  const when =
    post.status === 'scheduled'
      ? post.scheduledFor || post.publishDate
      : post.scheduledFor || post.publishDate;
  return { label: locale === 'vi' ? `ĐÃ HẸN · HIỂN THỊ TỪ ${when}` : `SCHEDULED · LIVE FROM ${when}`, color: '#B06000' };
}

/**
 * Tech Blog composer — inherits the Admin Zone composers' unique traits:
 * Write/Split/Preview modes + live preview (Press), slash-command markdown
 * editor with ghost text + metrics/COMMANDS footer (Note editor), draft/
 * published/scheduled + featured pin + visibility badges (Content Studio),
 * publish toggle (Changelog), two-step delete (Studio), bottom Save bar
 * (Branding form), list search (Tech Notes) — plus note-style autosave of
 * the in-progress draft to localStorage so a reload never loses writing.
 */
export const AdminTechBlogTab: React.FC<AdminTechBlogTabProps> = ({
  posts,
  onCreatePost,
  onUpdatePost,
  onPublishPost,
  onUnpublishPost,
  onDeletePost,
  onPreviewPost,
  onToast,
  locale = 'vi',
}) => {
  const pick = (text: { vi: string; en: string }) => getUiTranslation(text.en) ?? text.vi;
  const [search, setSearch] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [bodyMode, setBodyMode] = useState<BodyMode>('split');
  const [draftRestored, setDraftRestored] = useState(false);
  const [draftSavedAt, setDraftSavedAt] = useState<number | null>(null);

  const [slug, setSlug] = useState('');
  const slugDirtyRef = useRef(false);
  const [titleVi, setTitleVi] = useState('');
  const [titleEn, setTitleEn] = useState('');
  const [excerptVi, setExcerptVi] = useState('');
  const [excerptEn, setExcerptEn] = useState('');
  const [bodyVi, setBodyVi] = useState('');
  const [bodyEn, setBodyEn] = useState('');
  const [tagsStr, setTagsStr] = useState('');
  const [coverImage, setCoverImage] = useState('');
  const [status, setStatus] = useState<BlogStatus>('draft');
  const [featured, setFeatured] = useState(false);
  const [publishDate, setPublishDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [scheduledFor, setScheduledFor] = useState('');

  const bodyViEditorRef = useRef<MarkdownEditorHandle | null>(null);
  const bodyEnEditorRef = useRef<MarkdownEditorHandle | null>(null);

  const draftKey = `${DRAFT_KEY_PREFIX}${editingId ?? 'new'}`;

  const resetForm = useCallback(() => {
    setEditingId(null);
    slugDirtyRef.current = false;
    setSlug('');
    setTitleVi('');
    setTitleEn('');
    setExcerptVi('');
    setExcerptEn('');
    setBodyVi('');
    setBodyEn('');
    setTagsStr('');
    setCoverImage('');
    setStatus('draft');
    setFeatured(false);
    setPublishDate(new Date().toISOString().slice(0, 10));
    setScheduledFor('');
    setDraftRestored(false);
    setDraftSavedAt(null);
  }, []);

  const openEditorForPost = (post: TechBlogPostEntry) => {
    setEditingId(post.id);
    slugDirtyRef.current = true;
    setSlug(post.slug);
    setTitleVi(post.titleVi);
    setTitleEn(post.titleEn);
    setExcerptVi(post.excerptVi);
    setExcerptEn(post.excerptEn);
    setBodyVi(post.bodyVi);
    setBodyEn(post.bodyEn);
    setTagsStr(post.tags.join(', '));
    setCoverImage(post.coverImage ?? '');
    setStatus(post.status);
    setFeatured(post.featured);
    setPublishDate(post.publishDate);
    setScheduledFor(post.scheduledFor ? toLocalInputValue(post.scheduledFor) : '');
    setFormOpen(true);
    setDraftRestored(false);
    // Restore an autosaved newer draft for this post if one exists.
    try {
      const raw = window.localStorage.getItem(`${DRAFT_KEY_PREFIX}${post.id}`);
      if (raw) {
        const draft = JSON.parse(raw) as BlogDraft;
        if (draft.savedAt > new Date(post.updatedAt).getTime()) {
          setSlug(draft.slug);
          setTitleVi(draft.titleVi);
          setTitleEn(draft.titleEn);
          setExcerptVi(draft.excerptVi);
          setExcerptEn(draft.excerptEn);
          setBodyVi(draft.bodyVi);
          setBodyEn(draft.bodyEn);
          setTagsStr(draft.tags.join(', '));
          setCoverImage(draft.coverImage ?? '');
          setStatus(draft.status);
          setFeatured(draft.featured);
          setPublishDate(draft.publishDate);
          setScheduledFor(draft.scheduledFor);
          setDraftRestored(true);
          setDraftSavedAt(draft.savedAt);
        }
      }
    } catch {
      // Ignore malformed draft cache
    }
  };

  // Note-style autosave: persist the in-progress composer draft on every change (debounced).
  useEffect(() => {
    if (!formOpen) return;
    const timer = window.setTimeout(() => {
      const draft: BlogDraft = {
        slug,
        titleVi,
        titleEn,
        excerptVi,
        excerptEn,
        bodyVi,
        bodyEn,
        coverImage,
        tags: tagsStr.split(',').map((t) => t.trim()).filter(Boolean),
        status,
        featured,
        publishDate,
        scheduledFor,
        savedAt: Date.now(),
      };
      try {
        window.localStorage.setItem(draftKey, JSON.stringify(draft));
        setDraftSavedAt(draft.savedAt);
      } catch {
        // Ignore quota errors
      }
    }, 400);
    return () => window.clearTimeout(timer);
  }, [formOpen, draftKey, slug, titleVi, titleEn, excerptVi, excerptEn, bodyVi, bodyEn, tagsStr, coverImage, status, featured, publishDate, scheduledFor]);

  // Restore autosaved draft when opening a brand-new post.
  useEffect(() => {
    if (!formOpen || editingId) return;
    try {
      const raw = window.localStorage.getItem(`${DRAFT_KEY_PREFIX}new`);
      if (!raw) return;
      const draft = JSON.parse(raw) as BlogDraft;
      setSlug(draft.slug);
      slugDirtyRef.current = Boolean(draft.slug);
      setTitleVi(draft.titleVi);
      setTitleEn(draft.titleEn);
      setExcerptVi(draft.excerptVi);
      setExcerptEn(draft.excerptEn);
      setBodyVi(draft.bodyVi);
      setBodyEn(draft.bodyEn);
      setTagsStr(draft.tags.join(', '));
          setCoverImage(draft.coverImage ?? '');
      setStatus(draft.status);
      setFeatured(draft.featured);
      setPublishDate(draft.publishDate);
      setScheduledFor(draft.scheduledFor);
      setDraftRestored(true);
      setDraftSavedAt(draft.savedAt);
    } catch {
      // Ignore malformed draft cache
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [formOpen, editingId]);

  const handleTitleViChange = (value: string) => {
    setTitleVi(value);
    if (!slugDirtyRef.current) setSlug(slugifyVi(value));
  };

  const clearDraft = () => {
    try {
      window.localStorage.removeItem(draftKey);
    } catch {
      // Ignore
    }
    setDraftSavedAt(null);
  };

  const buildPayload = (): Omit<TechBlogPostEntry, 'id' | 'createdAt' | 'updatedAt'> | null => {
    const finalSlug = slug.trim().toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '');
    if (!titleVi.trim() || !finalSlug) {
      onToast(pick({ vi: 'Vui lòng nhập tiêu đề tiếng Việt — slug sẽ tự sinh từ tiêu đề.', en: 'Please enter a Vietnamese title — the slug is generated from it.' }));
      return null;
    }
    const duplicate = posts.find((p) => p.slug === finalSlug && p.id !== editingId);
    if (duplicate) {
      onToast(pick({ vi: `Slug “${finalSlug}” đã được dùng.`, en: `Slug “${finalSlug}” is already taken.` }));
      return null;
    }
    return {
      slug: finalSlug,
      titleVi: titleVi.trim(),
      titleEn: titleEn.trim(),
      excerptVi: excerptVi.trim(),
      excerptEn: excerptEn.trim(),
      bodyVi,
      bodyEn,
      coverImage: coverImage.trim() || undefined,
      tags: tagsStr.split(',').map((t) => t.trim()).filter(Boolean).slice(0, 8),
      status,
      featured,
      publishDate,
      scheduledFor: status === 'scheduled' && scheduledFor ? new Date(scheduledFor).toISOString() : undefined,
      author: 'PinNote Team',
    };
  };

  const handleSave = () => {
    const payload = buildPayload();
    if (!payload) return;
    if (editingId) {
      onUpdatePost(editingId, payload);
    } else {
      onCreatePost(payload);
    }
    clearDraft();
    setFormOpen(false);
    resetForm();
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const sorted = [...posts].sort((a, b) => Number(b.featured) - Number(a.featured) || b.publishDate.localeCompare(a.publishDate));
    if (!q) return sorted;
    return sorted.filter((p) =>
      [p.titleVi, p.titleEn, p.slug, p.tags.join(' ')].join(' ').toLowerCase().includes(q)
    );
  }, [posts, search]);

  const viCounts = useMemo(() => countWordsAndChars(bodyVi), [bodyVi]);
  const enCounts = useMemo(() => countWordsAndChars(bodyEn), [bodyEn]);

  const fieldLabel = (vi: string, en: string) => (
    <span className="block text-[10px] font-bold uppercase text-[#5F6368]">
      {pick({ vi, en })}
    </span>
  );

  return (
    <div className="space-y-3">
      {/* Header + create */}
      <div className="bg-white border border-[#DADCE0] p-3 flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h3 className="m-0 text-xs font-bold text-[#202124] flex items-center gap-1.5">
            <Feather className="w-3.5 h-3.5 text-[#137333]" />
            {pick({ vi: `Bài viết Tech Blog (${posts.length})`, en: `Tech Blog posts (${posts.length})` })}
          </h3>
          <p className="m-0 text-[10px] text-[#5F6368]">
            {pick({ vi: 'Soạn bằng tiếng Việt trước — bản English dịch ngay trong form. Bài đã xuất bản hiện công khai tại /blog.', en: 'Author in Vietnamese first — add the English version in the same form. Published posts appear publicly at /blog.' })}
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            if (formOpen) {
              setFormOpen(false);
            } else {
              resetForm();
              setFormOpen(true);
            }
          }}
          className="min-h-[44px] px-3 bg-[#137333] hover:bg-[#0F5C28] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>{formOpen ? pick({ vi: 'Đóng trình soạn', en: 'Close composer' }) : pick({ vi: 'Bài mới', en: 'New post' })}</span>
        </button>
      </div>

      {/* Composer */}
      {formOpen && (
        <div className="bg-white border border-[#202124] p-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-bold text-[#202124]">
              {editingId ? pick({ vi: 'Sửa bài viết (Markdown)', en: 'Edit tech blog post (Markdown)' }) : pick({ vi: 'Bài viết mới (Markdown)', en: 'New tech blog post (Markdown)' })}
            </div>
            <div className="flex items-center gap-1 border border-[#DADCE0] divide-x divide-[#DADCE0]" role="group" aria-label={pick({ vi: 'Chế độ xem thân bài', en: 'Body view mode' })}>
              {(['write', 'split', 'preview'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  aria-pressed={bodyMode === m}
                  onClick={() => setBodyMode(m)}
                  className={`min-h-[36px] px-2.5 text-[10px] font-bold uppercase cursor-pointer ${bodyMode === m ? 'bg-[#202124] text-white' : 'bg-white text-[#5F6368]'}`}
                >
                  {m === 'write' ? pick({ vi: 'Soạn', en: 'Write' }) : m === 'split' ? pick({ vi: 'Chia đôi', en: 'Split' }) : pick({ vi: 'Xem trước', en: 'Preview' })}
                </button>
              ))}
            </div>
          </div>

          {(draftRestored || draftSavedAt) && (
            <div className="flex flex-wrap items-center justify-between gap-2 border border-[#DADCE0] bg-[#F8F9FA] px-2.5 py-1.5 text-[10px] text-[#444746]">
              <span>
                {draftRestored ? pick({ vi: 'Đã khôi phục bản nháp tự lưu.', en: 'Autosaved draft restored.' }) : pick({ vi: 'Bản nháp đã tự lưu.', en: 'Draft autosaved.' })}
                {draftSavedAt ? `· ${new Date(draftSavedAt).toLocaleTimeString(locale === 'vi' ? 'vi-VN' : 'en-US', { hour: '2-digit', minute: '2-digit' })}` : ''}
                <span className="block">{pick({ vi: 'Tải lại tab này sẽ không mất phần đã soạn.', en: 'Reloading this tab will not lose your writing.' })}</span>
              </span>
              <button
                type="button"
                onClick={clearDraft}
                className="min-h-[32px] px-2 border border-[#DADCE0] bg-white text-[10px] font-bold cursor-pointer"
              >
                {pick({ vi: 'Xóa nháp', en: 'Discard draft' })}
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <label className="space-y-1 block sm:col-span-1">
              {fieldLabel('Ngày đăng', 'Publish date')}
              <input type="date" value={publishDate} onChange={(e) => setPublishDate(e.target.value)} className="w-full min-h-[44px] px-2 font-mono-num text-xs bg-[#F8F9FA] border border-[#DADCE0]" />
            </label>
            <label className="space-y-1 block">
              {fieldLabel('Trạng thái', 'Status')}
              <select value={status} onChange={(e) => setStatus(e.target.value as BlogStatus)} className="w-full min-h-[44px] px-2 text-xs font-semibold bg-[#F8F9FA] border border-[#DADCE0]">
                <option value="published">{pick({ vi: 'Đã đăng (trực tiếp)', en: 'Published (Live)' })}</option>
                <option value="draft">{pick({ vi: 'Bản nháp', en: 'Draft' })}</option>
                <option value="scheduled">{pick({ vi: 'Hẹn giờ đăng', en: 'Scheduled' })}</option>
              </select>
            </label>
            <label className="flex items-center gap-2 pt-4 sm:pt-5 text-xs font-semibold text-[#202124] cursor-pointer">
              <input type="checkbox" checked={featured} onChange={(e) => setFeatured(e.target.checked)} className="w-4 h-4 accent-[#137333]" />
              <span>
                {pick({ vi: 'Ghim nổi bật đầu trang', en: 'Featured on /blog' })}
              </span>
            </label>
          </div>

          {status === 'scheduled' && (
            <label className="space-y-1 block sm:max-w-[320px]">
              {fieldLabel('Giờ đăng hẹn', 'Scheduled time')}
              <input type="datetime-local" value={scheduledFor} onChange={(e) => setScheduledFor(e.target.value)} className="w-full min-h-[44px] px-2 font-mono-num text-xs bg-[#F8F9FA] border border-[#DADCE0]" />
            </label>
          )}

          <label className="space-y-1 block">
            {fieldLabel('Đường dẫn (slug)', 'URL slug')}
            <div className="flex items-center gap-1.5">
              <span className="font-mono-num text-[11px] text-[#5F6368] shrink-0">/blog/</span>
              <input
                type="text"
                value={slug}
                onChange={(e) => {
                  slugDirtyRef.current = true;
                  setSlug(e.target.value);
                }}
                placeholder="google-sign-in-unauthorized-domain"
                className="flex-1 min-w-0 min-h-[44px] px-2.5 font-mono-num text-xs bg-[#F8F9FA] border border-[#DADCE0]"
              />
            </div>
          </label>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            <label className="space-y-1 block">
              {fieldLabel('Tiêu đề tiếng Việt *', 'Vietnamese title *')}
              <input type="text" value={titleVi} onChange={(e) => handleTitleViChange(e.target.value)} placeholder="Ví dụ: Khi Google Sign-In Từ Chối Domain Production" className="w-full min-h-[44px] px-2.5 text-xs font-semibold bg-[#F8F9FA] border border-[#DADCE0]" />
            </label>
            <label className="space-y-1 block">
              {fieldLabel('Tiêu đề English', 'English title')}
              <input type="text" value={titleEn} onChange={(e) => setTitleEn(e.target.value)} placeholder="e.g. When Google Sign-In Rejects Its Own Production Domain" className="w-full min-h-[44px] px-2.5 text-xs font-semibold bg-[#F8F9FA] border border-[#DADCE0]" />
            </label>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            <label className="space-y-1 block">
              {fieldLabel('Tóm tắt tiếng Việt', 'Vietnamese excerpt')}
              <textarea rows={2} value={excerptVi} onChange={(e) => setExcerptVi(e.target.value)} className="w-full p-2.5 text-xs leading-relaxed bg-[#F8F9FA] border border-[#DADCE0] resize-y" />
            </label>
            <label className="space-y-1 block">
              {fieldLabel('Tóm tắt English', 'English excerpt')}
              <textarea rows={2} value={excerptEn} onChange={(e) => setExcerptEn(e.target.value)} className="w-full p-2.5 text-xs leading-relaxed bg-[#F8F9FA] border border-[#DADCE0] resize-y" />
            </label>
          </div>

          <label className="space-y-1 block">
            {fieldLabel('Thẻ (cách nhau bằng dấu phẩy)', 'Tags (comma-separated)')}
            <input type="text" value={tagsStr} onChange={(e) => setTagsStr(e.target.value)} placeholder="Firebase Auth, PWA, TypeScript" className="w-full min-h-[44px] px-2.5 text-xs bg-[#F8F9FA] border border-[#DADCE0]" />
          </label>

          <label className="space-y-1 block">
            {fieldLabel('Ảnh bìa / OG (URL hoặc /og/… — để trống = tự sinh)', 'Cover / OG image (URL or /og/… — blank = auto-generated)')}
            <input
              type="text"
              value={coverImage}
              onChange={(e) => setCoverImage(e.target.value)}
              placeholder="https://… hoặc /og/<slug>.png"
              className="w-full min-h-[44px] px-2.5 font-mono-num text-xs bg-[#F8F9FA] border border-[#DADCE0]"
            />
            <span className="block text-[9px] text-[#8A9199]">
              {pick({ vi: 'Pipeline sinh ảnh: chạy npm run og:generate cho các bài trong src/content.', en: 'Pipeline: run npm run og:generate for posts under src/content.' })}
            </span>
          </label>

          {/* Vietnamese body — slash-command editor (Write/Split/Preview) */}
          <div className="space-y-1">
            {fieldLabel('Thân bài tiếng Việt — gõ / để chèn khối Markdown', 'Vietnamese body — type / for Markdown blocks')}
            <div className={bodyMode === 'split' ? 'grid grid-cols-1 md:grid-cols-2 gap-3' : 'space-y-2'}>
              {(bodyMode === 'write' || bodyMode === 'split') && (
                <div className="h-[340px] flex flex-col border border-[#DADCE0] bg-[#F8F9FA]">
                  <MarkdownSlashEditor
                    value={bodyVi}
                    onChange={setBodyVi}
                    placeholder="Viết bài bằng tiếng Việt trước — gõ / cho lệnh khối…"
                    ariaLabel={pick({ vi: 'Thân bài tiếng Việt', en: 'Vietnamese body editor' })}
                    editorRef={(handle) => {
                      bodyViEditorRef.current = handle;
                    }}
                  />
                  <div className="shrink-0 min-h-[36px] flex items-center justify-between gap-2 px-3 border-t border-[#DADCE0] bg-[#F8F9FA] text-[10px] text-[#5F6368]">
                    <span className="font-mono-num tabular-nums truncate">
                      {pick({ vi: `${viCounts.words} từ VI · ${viCounts.chars} ký tự`, en: `${viCounts.words} words VI · ${viCounts.chars} chars` })}
                    </span>
                    <button
                      type="button"
                      onClick={() => bodyViEditorRef.current?.openSlashMenu()}
                      className="inline-flex items-center gap-1 min-h-[32px] px-1.5 font-mono-num text-[10px] font-bold text-[#5F6368] hover:text-[#137333] cursor-pointer shrink-0"
                    >
                      {pick({ vi: '/ Lệnh', en: '/ COMMANDS' })}
                    </button>
                  </div>
                </div>
              )}
              {(bodyMode === 'preview' || bodyMode === 'split') && (
                <div className="h-[340px] overflow-y-auto flat-scroll p-3 bg-white border border-[#DADCE0]">
                  <div className="text-[10px] font-bold uppercase text-[#5F6368] mb-1">{pick({ vi: 'Xem trước trực tiếp', en: 'Live preview' })}</div>
                  <MarkdownRenderer content={bodyVi || pick({ vi: '_Bắt đầu soạn bằng tiếng Việt…_', en: '_Start writing in Vietnamese…_' })} />
                </div>
              )}
            </div>
          </div>

          {/* English body — translation pass */}
          <div className="space-y-1">
            {fieldLabel('Thân bài English (bản dịch — để trống nếu chưa dịch)', 'English body (translation — leave blank if pending)')}
            <div className="h-[220px] flex flex-col border border-dashed border-[#BDC1C6] bg-white">
              <MarkdownSlashEditor
                value={bodyEn}
                onChange={setBodyEn}
                placeholder="Bản dịch tiếng Anh của bài viết…"
                ariaLabel="English body editor"
                editorRef={(handle) => {
                  bodyEnEditorRef.current = handle;
                }}
              />
              <div className="shrink-0 min-h-[36px] flex items-center justify-between gap-2 px-3 border-t border-[#DADCE0] bg-white text-[10px] text-[#5F6368]">
                <span className="font-mono-num tabular-nums truncate">
                  {enCounts.words} words EN · {enCounts.chars} chars
                </span>
                <button
                  type="button"
                  onClick={() => bodyEnEditorRef.current?.openSlashMenu()}
                  className="inline-flex items-center gap-1 min-h-[32px] px-1.5 font-mono-num text-[10px] font-bold text-[#5F6368] hover:text-[#137333] cursor-pointer shrink-0"
                >
                  / COMMANDS
                </button>
              </div>
            </div>
          </div>

          {/* Bottom save bar (mirrors the header actions so long forms never scroll back) */}
          <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                setFormOpen(false);
                resetForm();
              }}
              className="min-h-[44px] px-3 bg-white border border-[#DADCE0] text-[#202124] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              {pick({ vi: 'Hủy', en: 'Cancel' })}
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="min-h-[44px] px-4 bg-[#137333] hover:bg-[#0F5C28] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              {editingId ? pick({ vi: 'Lưu thay đổi', en: 'Save changes' }) : pick({ vi: 'Tạo bài viết', en: 'Create post' })}
            </button>
          </div>
        </div>
      )}

      {/* Search */}
      <div className="flex items-center gap-2 bg-white border border-[#DADCE0] px-2.5 min-h-[44px]">
        <span className="text-[10px] font-bold uppercase text-[#5F6368] shrink-0">{pick({ vi: 'Tìm', en: 'Search' })}</span>
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={pick({ vi: 'Tìm theo tiêu đề VI/EN, slug, thẻ…', en: 'Search by VI/EN title, slug, tags…' })}
          aria-label={pick({ vi: 'Tìm bài viết', en: 'Search posts' })}
          className="flex-1 min-w-0 text-xs bg-transparent focus:outline-none"
        />
      </div>

      {/* Post list */}
      {filtered.length === 0 ? (
        <div className="bg-white border border-[#DADCE0] p-4 text-xs text-[#5F6368]">
          {pick({ vi: 'Chưa có bài viết nào khớp tìm kiếm. Hãy tạo bài đầu tiên!', en: 'No posts match your search. Create the first one!' })}
        </div>
      ) : (
        <div className="space-y-2">
          {filtered.map((post) => {
            const meta = visibilityMeta(post, locale);
            const visible = isTechBlogPubliclyVisible(post);
            return (
              <article key={post.id} className="bg-white border border-[#DADCE0] p-3 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <h4 className="m-0 flex-1 min-w-0 text-xs font-bold text-[#202124] truncate">{post.titleVi}</h4>
                  {post.featured && <Pin className="w-3.5 h-3.5 text-[#137333] shrink-0" aria-label={pick({ vi: 'Ghim nổi bật', en: 'Featured' })} />}
                  <span className="font-mono-num text-[9px] font-bold uppercase shrink-0" style={{ color: meta.color }}>
                    {meta.label}
                  </span>
                </div>
                {post.titleEn && <div className="text-[10px] text-[#444746] truncate">{post.titleEn}</div>}
                <div className="flex flex-wrap items-center gap-x-2 text-[10px] text-[#5F6368]">
                  <span className="font-mono-num">/blog/{post.slug}</span>
                  <span>·</span>
                  <span className="font-mono-num tabular-nums">{post.publishDate}</span>
                  <span>·</span>
                  <span>{post.tags.join(', ') || '—'}</span>
                  {!post.bodyEn && (
                    <>
                      <span>·</span>
                      <span className="font-semibold text-[#B06000]">{pick({ vi: 'Chưa có bản EN', en: 'EN pending' })}</span>
                    </>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                  <button
                    type="button"
                    onClick={() => openEditorForPost(post)}
                    className="min-h-[36px] px-2.5 bg-[#202124] text-white text-[11px] font-bold cursor-pointer"
                  >
                    {pick({ vi: 'Sửa', en: 'Edit' })}
                  </button>
                  {visible ? (
                    <button
                      type="button"
                      onClick={() => onPreviewPost(post.slug)}
                      className="min-h-[36px] px-2.5 bg-white border border-[#4285F4] text-[#4285F4] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Eye className="w-3 h-3" />
                      {pick({ vi: 'Xem trực tiếp', en: 'Live preview' })}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onPublishPost(post.id)}
                      className="min-h-[36px] px-2.5 bg-[#137333] hover:bg-[#0F5C28] text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Send className="w-3 h-3" />
                      {pick({ vi: 'Đăng', en: 'Publish' })}
                    </button>
                  )}
                  {post.status === 'published' && (
                    <button
                      type="button"
                      onClick={() => onUnpublishPost(post.id)}
                      className="min-h-[36px] px-2.5 bg-white border border-[#DADCE0] text-[#5F6368] text-[11px] font-bold cursor-pointer"
                    >
                      {pick({ vi: 'Gỡ xuống nháp', en: 'Unpublish' })}
                    </button>
                  )}
                  {confirmDeleteId === post.id ? (
                    <span className="ml-auto inline-flex items-center gap-1.5">
                      <span className="font-mono-num text-[10px] font-bold text-[#EA4335]">{pick({ vi: 'XÓA BÀI NÀY?', en: 'DELETE THIS POST?' })}</span>
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmDeleteId(null);
                          onDeletePost(post.id);
                        }}
                        className="min-h-[36px] px-2 bg-[#EA4335] text-white border border-[#EA4335] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                        {pick({ vi: 'Xác nhận', en: 'Confirm' })}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="min-h-[36px] px-2 bg-white border border-[#DADCE0] text-[11px] font-semibold cursor-pointer"
                      >
                        {pick({ vi: 'Hủy', en: 'Cancel' })}
                      </button>
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(post.id)}
                      className="min-h-[36px] px-2 bg-white hover:border-[#EA4335] text-[#EA4335] border border-[#DADCE0] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer ml-auto"
                    >
                      <Trash2 className="w-3 h-3" />
                      {pick({ vi: 'Xóa', en: 'Delete' })}
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
