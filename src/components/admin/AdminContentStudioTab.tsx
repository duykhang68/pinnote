import React, { useEffect, useRef, useState } from 'react';
import {
  Calendar,
  Edit3,
  ExternalLink,
  Eye,
  Megaphone,
  Newspaper,
  Palette,
  Pin,
  PinOff,
  Plus,
  Save,
  Trash2,
} from 'lucide-react';
import type {
  BrandingKitContent,
  BrandingKitPost,
  NoticeCategory,
  NoticeEntry,
  NoticeStatus,
} from '../../types/admin';
import { MarkdownRenderer } from '../MarkdownRenderer';
import { isNoticePubliclyVisible } from '../../lib/adminStore';

export type ContentStudioSection = 'notices' | 'press' | 'branding';

interface AdminContentStudioTabProps {
  activeSection: ContentStudioSection;
  onChangeSection: (section: ContentStudioSection) => void;
  quickCreateNonce?: number;
  notices: NoticeEntry[];
  brandingKit: BrandingKitContent;
  onAddNotice: (notice: Omit<NoticeEntry, 'id'>) => void;
  onUpdateNotice: (id: string, patch: Partial<NoticeEntry>) => void;
  onToggleNoticePin: (id: string) => void;
  onDeleteNotice: (id: string) => void;
  onUpdateBrandingKit: (patch: Partial<BrandingKitContent>) => void;
  onAddBrandingPost: (post: Omit<BrandingKitPost, 'id'>) => void;
  onUpdateBrandingPost: (id: string, patch: Partial<BrandingKitPost>) => void;
  onDeleteBrandingPost: (id: string) => void;
  onOpenNoticesSection: (noticeId?: string) => void;
  onOpenBrandingPage: () => void;
  onToast: (msg: string) => void;
}

export const AdminContentStudioTab: React.FC<AdminContentStudioTabProps> = ({
  activeSection,
  onChangeSection,
  quickCreateNonce = 0,
  notices,
  brandingKit,
  onAddNotice,
  onUpdateNotice,
  onToggleNoticePin,
  onDeleteNotice,
  onUpdateBrandingKit,
  onAddBrandingPost,
  onUpdateBrandingPost,
  onDeleteBrandingPost,
  onOpenNoticesSection,
  onOpenBrandingPage,
  onToast,
}) => {
  // Separate system notices (notice/urgent) vs Press Releases (press)
  const systemNotices = notices.filter((n) => n.category !== 'press');
  const pressReleases = notices.filter((n) => n.category === 'press');
  const pinnedNoticesCount = notices.filter((n) => n.pinnedToHeader).length;

  // Two-step delete confirmation (notice/press/branding post): first tap arms
  // the button, second tap within the same render confirms — no accidental loss.
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Predictable public-visibility label, driven by the same gate the public
  // Header Ticker and /branding-identity pages use.
  const visibilityMeta = (entry: NoticeEntry): { label: string; color: string } => {
    const status = entry.status ?? 'published';
    if (status === 'draft') return { label: 'DRAFT · ADMIN ONLY', color: '#5F6368' };
    if (!isNoticePubliclyVisible(entry)) {
      const when = entry.scheduledFor
        ? entry.scheduledFor.replace('T', ' ')
        : entry.publishDate;
      return { label: `SCHEDULED · LIVE FROM ${when.toUpperCase()}`, color: '#B06000' };
    }
    return { label: 'LIVE NOW', color: '#137333' };
  };

  const renderDeleteControl = (id: string, onDelete: () => void, label: string) => {
    if (confirmDeleteId === id) {
      return (
        <span className="ml-auto inline-flex items-center gap-1.5">
          <span className="font-mono-num text-[10px] font-bold text-[#EA4335]">DELETE {label}?</span>
          <button
            type="button"
            onClick={() => {
              setConfirmDeleteId(null);
              onDelete();
            }}
            className="min-h-[44px] px-2 bg-[#EA4335] text-white border border-[#EA4335] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
          >
            <Trash2 className="w-3 h-3" />
            <span>Confirm</span>
          </button>
          <button
            type="button"
            onClick={() => setConfirmDeleteId(null)}
            className="min-h-[44px] px-2 bg-white border border-[#DADCE0] text-[11px] font-semibold cursor-pointer"
          >
            Cancel
          </button>
        </span>
      );
    }
    return (
      <button
        type="button"
        onClick={() => setConfirmDeleteId(id)}
        className="min-h-[44px] px-2 bg-white hover:border-[#EA4335] text-[#EA4335] border border-[#DADCE0] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer ml-auto"
      >
        <Trash2 className="w-3 h-3" />
        <span>Delete</span>
      </button>
    );
  };

  // --- System Notice Composer / Editor State ---
  const [noticeFormOpen, setNoticeFormOpen] = useState(false);
  const [editingNoticeId, setEditingNoticeId] = useState<string | null>(null);
  const [noticeCategory, setNoticeCategory] = useState<'notice' | 'urgent'>('notice');
  const [noticeStatus, setNoticeStatus] = useState<NoticeStatus>('published');
  const [noticeHeadline, setNoticeHeadline] = useState('');
  const [noticeBody, setNoticeBody] = useState('');
  const [noticeDate, setNoticeDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [noticeSchedule, setNoticeSchedule] = useState('');
  const [noticePinned, setNoticePinned] = useState(true);

  // --- Press Release Markdown Composer / Editor State ---
  const [pressFormOpen, setPressFormOpen] = useState(false);
  const [editingPressId, setEditingPressId] = useState<string | null>(null);
  const [pressPreviewMode, setPressPreviewMode] = useState<'write' | 'preview' | 'split'>('split');
  const [pressHeadline, setPressHeadline] = useState('');
  const [pressSubtitle, setPressSubtitle] = useState('');
  const [pressBody, setPressBody] = useState('');
  const [pressDate, setPressDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [pressStatus, setPressStatus] = useState<NoticeStatus>('published');
  const [pressPinned, setPressPinned] = useState(true);

  // --- Branding Kit Identity Fields State ---
  const [bkHeroTitle, setBkHeroTitle] = useState(brandingKit.heroTitle);
  const [bkHeroDesc, setBkHeroDesc] = useState(brandingKit.heroDescription);
  const [bkTagline, setBkTagline] = useState(brandingKit.tagline);
  const [bkVersionBadge, setBkVersionBadge] = useState(brandingKit.versionBadge);
  const [bkTelexHeading, setBkTelexHeading] = useState(brandingKit.telexHeading);
  const [bkTelexRationale, setBkTelexRationale] = useState(brandingKit.telexRationale);
  const [bkV1Summary, setBkV1Summary] = useState(brandingKit.v1Summary);
  const [bkV2Summary, setBkV2Summary] = useState(brandingKit.v2Summary);

  // --- Branding Kit Post Composer / Editor State ---
  const [postFormOpen, setPostFormOpen] = useState(false);
  const [editingPostId, setEditingPostId] = useState<string | null>(null);
  const [postPreviewMode, setPostPreviewMode] = useState<'write' | 'preview'>('write');
  const [postTitle, setPostTitle] = useState('');
  const [postCategory, setPostCategory] = useState<BrandingKitPost['category']>('Brand Story');
  const [postSummary, setPostSummary] = useState('');
  const [postBodyMd, setPostBodyMd] = useState('');
  const [postStatus, setPostStatus] = useState<'published' | 'draft'>('published');

  // Bring any freshly opened composer/editor into view inside the bounded Admin scroll panel,
  // so Quick-Edit shortcuts and Edit buttons never leave the admin hunting for the form.
  const noticeFormRef = useRef<HTMLFormElement | null>(null);
  const pressFormRef = useRef<HTMLFormElement | null>(null);
  const postFormRef = useRef<HTMLFormElement | null>(null);

  useEffect(() => {
    if (!noticeFormOpen) return;
    const raf = window.requestAnimationFrame(() =>
      noticeFormRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
    );
    return () => window.cancelAnimationFrame(raf);
  }, [noticeFormOpen, editingNoticeId]);

  useEffect(() => {
    if (!pressFormOpen) return;
    const raf = window.requestAnimationFrame(() =>
      pressFormRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
    );
    return () => window.cancelAnimationFrame(raf);
  }, [pressFormOpen, editingPressId]);

  useEffect(() => {
    if (!postFormOpen) return;
    const raf = window.requestAnimationFrame(() =>
      postFormRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
    );
    return () => window.cancelAnimationFrame(raf);
  }, [postFormOpen, editingPostId]);

  useEffect(() => {
    setBkHeroTitle(brandingKit.heroTitle);
    setBkHeroDesc(brandingKit.heroDescription);
    setBkTagline(brandingKit.tagline);
    setBkVersionBadge(brandingKit.versionBadge);
    setBkTelexHeading(brandingKit.telexHeading);
    setBkTelexRationale(brandingKit.telexRationale);
    setBkV1Summary(brandingKit.v1Summary);
    setBkV2Summary(brandingKit.v2Summary);
  }, [brandingKit]);

  // Allow Admin Zone quick-action bar to open the exact composer immediately
  useEffect(() => {
    if (quickCreateNonce <= 0) return;
    if (activeSection === 'notices') {
      setEditingNoticeId(null);
      setNoticeHeadline('');
      setNoticeBody('');
      setNoticeCategory('notice');
      setNoticeStatus('published');
      setNoticePinned(true);
      setNoticeFormOpen(true);
    } else if (activeSection === 'press') {
      setEditingPressId(null);
      setPressHeadline('');
      setPressSubtitle('');
      setPressBody('## Điểm nổi bật · Key Highlights\n\n- ');
      setPressStatus('published');
      setPressPinned(true);
      setPressFormOpen(true);
    } else if (activeSection === 'branding') {
      setEditingPostId(null);
      setPostTitle('');
      setPostSummary('');
      setPostBodyMd('## Guideline\n\n- ');
      setPostStatus('published');
      setPostFormOpen(true);
    }
  }, [quickCreateNonce, activeSection]);

  // --- Notice Handlers ---
  const openEditNotice = (entry: NoticeEntry) => {
    setEditingNoticeId(entry.id);
    setNoticeCategory(entry.category === 'urgent' ? 'urgent' : 'notice');
    setNoticeStatus(entry.status ?? 'published');
    setNoticeHeadline(entry.headline);
    setNoticeBody(entry.body);
    setNoticeDate(entry.publishDate);
    setNoticeSchedule(entry.scheduledFor ?? '');
    setNoticePinned(entry.pinnedToHeader);
    setNoticeFormOpen(true);
  };

  const submitNoticeForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!noticeHeadline.trim() || !noticeBody.trim()) {
      onToast('Enter both a notice headline and message body.');
      return;
    }
    const payload: Omit<NoticeEntry, 'id'> = {
      category: noticeCategory,
      headline: noticeHeadline.trim(),
      body: noticeBody.trim(),
      publishDate: noticeDate || new Date().toISOString().slice(0, 10),
      scheduledFor: noticeSchedule.trim() || undefined,
      status: noticeStatus,
      pinnedToHeader: noticePinned,
      author: 'PinNote Admin Team',
    };
    if (editingNoticeId) {
      onUpdateNotice(editingNoticeId, payload);
    } else {
      onAddNotice(payload);
    }
    setNoticeFormOpen(false);
    setEditingNoticeId(null);
    setNoticeHeadline('');
    setNoticeBody('');
  };

  // --- Press Release Handlers ---
  const openEditPress = (entry: NoticeEntry) => {
    setEditingPressId(entry.id);
    setPressHeadline(entry.headline);
    setPressSubtitle(entry.subtitle ?? '');
    setPressBody(entry.body);
    setPressDate(entry.publishDate);
    setPressStatus(entry.status ?? 'published');
    setPressPinned(entry.pinnedToHeader);
    setPressFormOpen(true);
  };

  const submitPressForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pressHeadline.trim() || !pressBody.trim()) {
      onToast('Enter a Press Release headline and Markdown content.');
      return;
    }
    const payload: Omit<NoticeEntry, 'id'> = {
      category: 'press',
      headline: pressHeadline.trim(),
      subtitle: pressSubtitle.trim() || undefined,
      body: pressBody.trim(),
      publishDate: pressDate || new Date().toISOString().slice(0, 10),
      status: pressStatus,
      pinnedToHeader: pressPinned,
      author: 'PinNote Press Desk',
      markdownEnabled: true,
    };
    if (editingPressId) {
      onUpdatePressRelease(editingPressId, payload);
    } else {
      onAddNotice(payload);
    }
    setPressFormOpen(false);
    setEditingPressId(null);
    setPressHeadline('');
    setPressSubtitle('');
    setPressBody('');
  };

  const onUpdatePressRelease = (id: string, payload: Omit<NoticeEntry, 'id'>) => {
    onUpdateNotice(id, payload);
  };

  // --- Branding Kit Handlers ---
  const handleSaveBrandingIdentity = (e: React.FormEvent) => {
    e.preventDefault();
    if (!bkHeroTitle.trim() || !bkTagline.trim()) {
      onToast('Hero title and tagline cannot be empty.');
      return;
    }
    onUpdateBrandingKit({
      heroTitle: bkHeroTitle.trim(),
      heroDescription: bkHeroDesc.trim(),
      tagline: bkTagline.trim(),
      versionBadge: bkVersionBadge.trim() || 'V2 SYSTEM',
      telexHeading: bkTelexHeading.trim(),
      telexRationale: bkTelexRationale.trim(),
      v1Summary: bkV1Summary.trim(),
      v2Summary: bkV2Summary.trim(),
      updatedAt: new Date().toISOString().slice(0, 10),
    });
  };

  const openEditPost = (post: BrandingKitPost) => {
    setEditingPostId(post.id);
    setPostTitle(post.title);
    setPostCategory(post.category);
    setPostSummary(post.summary);
    setPostBodyMd(post.bodyMarkdown);
    setPostStatus(post.status);
    setPostPreviewMode('write');
    setPostFormOpen(true);
  };

  const submitBrandingPost = (e: React.FormEvent) => {
    e.preventDefault();
    if (!postTitle.trim() || !postBodyMd.trim()) {
      onToast('Enter a post title and Markdown content.');
      return;
    }
    const slug =
      postTitle
        .trim()
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/đ/g, 'd')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '') || `brand-post-${Date.now()}`;
    const payload: Omit<BrandingKitPost, 'id'> = {
      slug,
      category: postCategory,
      title: postTitle.trim(),
      summary: postSummary.trim() || postTitle.trim(),
      bodyMarkdown: postBodyMd.trim(),
      updatedAt: new Date().toISOString().slice(0, 10),
      status: postStatus,
    };
    if (editingPostId) {
      onUpdateBrandingPost(editingPostId, payload);
    } else {
      onAddBrandingPost(payload);
    }
    setPostFormOpen(false);
    setEditingPostId(null);
    setPostTitle('');
    setPostSummary('');
    setPostBodyMd('');
  };

  return (
    <div className="space-y-3">
      {/* Studio Sub-Navigation (Zero CLS, 3 Distinct Direct Publishing Lanes) */}
      <div className="bg-white border border-[#DADCE0] divide-y divide-[#DADCE0]">
        <div className="grid grid-cols-3 divide-x divide-[#DADCE0]">
          <button
            type="button"
            onClick={() => onChangeSection('notices')}
            aria-pressed={activeSection === 'notices'}
            className="p-2.5 min-h-[56px] text-left flex items-center justify-between gap-1.5 cursor-pointer transition-colors"
            style={{
              backgroundColor:
                activeSection === 'notices' ? 'rgba(66, 133, 244, 0.08)' : '#FFFFFF',
            }}
          >
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#202124]">
                <Megaphone className="w-3.5 h-3.5 text-[#4285F4] shrink-0" />
                <span className="truncate">Notices &amp; Header</span>
              </div>
              <div className="font-mono-num text-[10px] text-[#5F6368] mt-0.5">
                {systemNotices.length} · {pinnedNoticesCount} pinned
              </div>
            </div>
            <span className="hidden sm:block font-mono-num text-[10px] font-bold text-[#4285F4] shrink-0">
              {activeSection === 'notices' ? 'ACTIVE' : 'OPEN'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => onChangeSection('press')}
            aria-pressed={activeSection === 'press'}
            className="p-2.5 min-h-[56px] text-left flex items-center justify-between gap-1.5 cursor-pointer transition-colors"
            style={{
              backgroundColor:
                activeSection === 'press' ? 'rgba(251, 188, 5, 0.14)' : '#FFFFFF',
            }}
          >
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#202124]">
                <Newspaper className="w-3.5 h-3.5 text-[#B06000] shrink-0" />
                <span className="truncate">Press (Báo chí)</span>
              </div>
              <div className="font-mono-num text-[10px] text-[#5F6368] mt-0.5">
                {pressReleases.length} · Markdown
              </div>
            </div>
            <span className="hidden sm:block font-mono-num text-[10px] font-bold text-[#B06000] shrink-0">
              {activeSection === 'press' ? 'ACTIVE' : 'OPEN'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => onChangeSection('branding')}
            aria-pressed={activeSection === 'branding'}
            className="p-2.5 min-h-[56px] text-left flex items-center justify-between gap-1.5 cursor-pointer transition-colors"
            style={{
              backgroundColor:
                activeSection === 'branding' ? 'rgba(52, 168, 83, 0.09)' : '#FFFFFF',
            }}
          >
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#202124]">
                <Palette className="w-3.5 h-3.5 text-[#34A853] shrink-0" />
                <span className="truncate">Brand Kit</span>
              </div>
              <div className="font-mono-num text-[10px] text-[#5F6368] mt-0.5">
                {brandingKit.posts.length} posts
              </div>
            </div>
            <span className="hidden sm:block font-mono-num text-[10px] font-bold text-[#34A853] shrink-0">
              {activeSection === 'branding' ? 'ACTIVE' : 'OPEN'}
            </span>
          </button>
        </div>
      </div>

      {/* ===================================================================== */}
      {/* SUB-TAB 1: SYSTEM NOTICES & HEADER BROADCASTS                          */}
      {/* ===================================================================== */}
      {activeSection === 'notices' && (
        <div className="space-y-3">
          <div className="bg-white border border-[#DADCE0] p-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="m-0 text-xs font-bold text-[#202124]">
                System Notices &amp; Header Broadcast Ticker
              </h2>
              <p className="m-0 text-[11px] text-[#5F6368]">
                Create, schedule, edit, or pin notices directly to the top Header Ticker bar.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setEditingNoticeId(null);
                  setNoticeHeadline('');
                  setNoticeBody('');
                  setNoticeCategory('notice');
                  setNoticeStatus('published');
                  setNoticePinned(true);
                  setNoticeFormOpen((v) => !v);
                }}
                className="min-h-[44px] px-3 bg-[#4285F4] hover:bg-[#3367D6] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{noticeFormOpen && !editingNoticeId ? 'Close Composer' : '+ New Notice'}</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenNoticesSection()}
                className="min-h-[44px] px-2.5 bg-white hover:border-[#4285F4] hover:text-[#4285F4] text-[#202124] border border-[#DADCE0] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>View Live</span>
              </button>
            </div>
          </div>

          {noticeFormOpen && (
            <form
              ref={noticeFormRef}
              onSubmit={submitNoticeForm}
              className="bg-white border border-[#202124] p-3.5 space-y-3"
            >
              <div className="flex items-center justify-between">
                <div className="text-xs font-bold text-[#202124]">
                  {editingNoticeId ? 'Edit System Notice' : 'New System Notice / Header Broadcast'}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setNoticeFormOpen(false);
                    setEditingNoticeId(null);
                  }}
                  className="text-[11px] font-semibold text-[#5F6368] hover:text-[#202124] cursor-pointer"
                >
                  Cancel
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                <label className="space-y-1 block">
                  <span className="text-[10px] font-bold uppercase text-[#5F6368]">Severity</span>
                  <select
                    value={noticeCategory}
                    onChange={(e) => setNoticeCategory(e.target.value as 'notice' | 'urgent')}
                    className="w-full min-h-[44px] px-2 text-xs font-semibold bg-[#F8F9FA] border border-[#DADCE0]"
                  >
                    <option value="notice">Admin Notice (Blue)</option>
                    <option value="urgent">System Alert (Red)</option>
                  </select>
                </label>

                <label className="space-y-1 block">
                  <span className="text-[10px] font-bold uppercase text-[#5F6368]">Status</span>
                  <select
                    value={noticeStatus}
                    onChange={(e) => setNoticeStatus(e.target.value as NoticeStatus)}
                    className="w-full min-h-[44px] px-2 text-xs font-semibold bg-[#F8F9FA] border border-[#DADCE0]"
                  >
                    <option value="published">Published (Live)</option>
                    <option value="scheduled">Scheduled</option>
                    <option value="draft">Draft</option>
                  </select>
                </label>

                <label className="space-y-1 block">
                  <span className="text-[10px] font-bold uppercase text-[#5F6368]">Publish Date</span>
                  <input
                    type="date"
                    value={noticeDate}
                    onChange={(e) => setNoticeDate(e.target.value)}
                    className="w-full min-h-[44px] px-2 font-mono-num text-xs bg-[#F8F9FA] border border-[#DADCE0]"
                  />
                </label>

                <label className="space-y-1 block">
                  <span className="text-[10px] font-bold uppercase text-[#5F6368]">
                    Schedule Time (Optional)
                  </span>
                  <input
                    type="datetime-local"
                    value={noticeSchedule}
                    onChange={(e) => setNoticeSchedule(e.target.value)}
                    className="w-full min-h-[44px] px-2 font-mono-num text-xs bg-[#F8F9FA] border border-[#DADCE0]"
                  />
                </label>
              </div>

              <label className="space-y-1 block">
                <span className="text-[10px] font-bold uppercase text-[#5F6368]">
                  Headline (shown in top Header Ticker when pinned)
                </span>
                <input
                  type="text"
                  value={noticeHeadline}
                  onChange={(e) => setNoticeHeadline(e.target.value)}
                  placeholder="Enter concise broadcast headline..."
                  className="w-full min-h-[44px] px-2.5 text-xs bg-[#F8F9FA] border border-[#DADCE0]"
                />
              </label>

              <label className="space-y-1 block">
                <span className="text-[10px] font-bold uppercase text-[#5F6368]">Notice Body</span>
                <textarea
                  rows={3}
                  value={noticeBody}
                  onChange={(e) => setNoticeBody(e.target.value)}
                  placeholder="Write the full announcement details..."
                  className="w-full p-2.5 text-xs bg-[#F8F9FA] border border-[#DADCE0] resize-y"
                />
              </label>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#202124] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={noticePinned}
                    onChange={(e) => setNoticePinned(e.target.checked)}
                    className="w-4 h-4 accent-[#4285F4]"
                  />
                  <span>Pin to top Header Broadcast Ticker</span>
                </label>

                <button
                  type="submit"
                  className="min-h-[44px] px-4 bg-[#34A853] hover:bg-[#2B8A43] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{editingNoticeId ? 'Save Changes' : 'Publish Notice'}</span>
                </button>
              </div>
            </form>
          )}

          <div className="space-y-2">
            {systemNotices.length === 0 ? (
              <div className="bg-white border border-[#DADCE0] p-4 text-xs text-[#5F6368]">
                No system notices yet. Click <strong>+ New Notice</strong> above to create one.
              </div>
            ) : (
              systemNotices.map((notice) => {
                const isUrgent = notice.category === 'urgent';
                return (
                  <div
                    key={notice.id}
                    className="bg-white border border-[#DADCE0] p-3 space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono-num">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className="font-bold uppercase"
                          style={{ color: isUrgent ? '#EA4335' : '#4285F4' }}
                        >
                          {isUrgent ? 'SYSTEM ALERT' : 'ADMIN NOTICE'}
                        </span>
                        <span className="text-[#5F6368]">·</span>
                        <span
                          className="uppercase font-bold"
                          style={{ color: visibilityMeta(notice).color }}
                        >
                          {visibilityMeta(notice).label}
                        </span>
                        {notice.pinnedToHeader && (
                          <>
                            <span className="text-[#5F6368]">·</span>
                            <span className="font-bold text-[#137333]">PINNED IN HEADER</span>
                          </>
                        )}
                      </div>
                      <span className="inline-flex items-center gap-1 text-[#5F6368]">
                        <Calendar className="w-3 h-3" />
                        {notice.publishDate}
                        {notice.scheduledFor ? ` (${notice.scheduledFor.replace('T', ' ')})` : ''}
                      </span>
                    </div>

                    <div className="text-[13px] font-bold text-[#202124]">{notice.headline}</div>
                    <p className="m-0 text-xs text-[#5F6368] leading-relaxed">{notice.body}</p>

                    <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-[#DADCE0]">
                      <button
                        type="button"
                        onClick={() => onToggleNoticePin(notice.id)}
                        className={`min-h-[44px] px-2.5 border text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer ${
                          notice.pinnedToHeader
                            ? 'bg-[#202124] text-white border-[#202124]'
                            : 'bg-white text-[#202124] border-[#DADCE0] hover:border-[#4285F4]'
                        }`}
                      >
                        {notice.pinnedToHeader ? (
                          <>
                            <PinOff className="w-3 h-3" />
                            <span>Unpin Header</span>
                          </>
                        ) : (
                          <>
                            <Pin className="w-3 h-3 text-[#4285F4]" />
                            <span>Pin Header</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => openEditNotice(notice)}
                        className="min-h-[44px] px-2.5 bg-white hover:border-[#4285F4] hover:text-[#4285F4] text-[#202124] border border-[#DADCE0] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Edit3 className="w-3 h-3" />
                        <span>Edit</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onOpenNoticesSection(notice.id)}
                        className="min-h-[44px] px-2.5 bg-white hover:border-[#4285F4] text-[#4285F4] border border-[#DADCE0] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Eye className="w-3 h-3" />
                        <span>Preview</span>
                      </button>

                      {renderDeleteControl(notice.id, () => onDeleteNotice(notice.id), 'NOTICE')}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* SUB-TAB 2: PRESS RELEASES (THÔNG CÁO BÁO CHÍ) — MARKDOWN + PREVIEW    */}
      {/* ===================================================================== */}
      {activeSection === 'press' && (
        <div className="space-y-3">
          <div className="bg-white border border-[#DADCE0] p-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="m-0 text-xs font-bold text-[#202124]">
                Press Releases Studio (Thông cáo báo chí)
              </h2>
              <p className="m-0 text-[11px] text-[#5F6368]">
                Draft, preview in Markdown, and publish official press releases to /branding-identity#notices.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setEditingPressId(null);
                  setPressHeadline('');
                  setPressSubtitle('');
                  setPressBody('## Tóm tắt · Summary\n\n- ');
                  setPressStatus('published');
                  setPressPinned(true);
                  setPressFormOpen((v) => !v);
                }}
                className="min-h-[44px] px-3 bg-[#FBBC05] hover:bg-[#F2B100] text-[#202124] border border-[#202124] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>
                  {pressFormOpen && !editingPressId ? 'Close Editor' : '+ New Press Release'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => onOpenNoticesSection()}
                className="min-h-[44px] px-2.5 bg-white hover:border-[#4285F4] hover:text-[#4285F4] text-[#202124] border border-[#DADCE0] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>View Press Room</span>
              </button>
            </div>
          </div>

          {pressFormOpen && (
            <form
              ref={pressFormRef}
              onSubmit={submitPressForm}
              className="bg-white border border-[#202124] p-3.5 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-bold text-[#202124]">
                  {editingPressId
                    ? 'Edit Press Release (Markdown)'
                    : 'New Press Release (Thông cáo báo chí)'}
                </div>
                <div className="flex items-center gap-1 border border-[#DADCE0] divide-x divide-[#DADCE0]">
                  {(['write', 'split', 'preview'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setPressPreviewMode(m)}
                      className={`h-[26px] px-2 text-[10px] font-bold uppercase cursor-pointer ${
                        pressPreviewMode === m
                          ? 'bg-[#202124] text-white'
                          : 'bg-white text-[#5F6368]'
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <label className="space-y-1 block sm:col-span-1">
                  <span className="text-[10px] font-bold uppercase text-[#5F6368]">Release Date</span>
                  <input
                    type="date"
                    value={pressDate}
                    onChange={(e) => setPressDate(e.target.value)}
                    className="w-full min-h-[44px] px-2 font-mono-num text-xs bg-[#F8F9FA] border border-[#DADCE0]"
                  />
                </label>

                <label className="space-y-1 block">
                  <span className="text-[10px] font-bold uppercase text-[#5F6368]">Status</span>
                  <select
                    value={pressStatus}
                    onChange={(e) => setPressStatus(e.target.value as NoticeStatus)}
                    className="w-full min-h-[44px] px-2 text-xs font-semibold bg-[#F8F9FA] border border-[#DADCE0]"
                  >
                    <option value="published">Published (Live)</option>
                    <option value="draft">Draft</option>
                    <option value="scheduled">Scheduled</option>
                  </select>
                </label>

                <label className="flex items-center gap-2 pt-4 sm:pt-5 text-xs font-semibold text-[#202124] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={pressPinned}
                    onChange={(e) => setPressPinned(e.target.checked)}
                    className="w-4 h-4 accent-[#4285F4]"
                  />
                  <span>Feature in Header Ticker</span>
                </label>
              </div>

              <label className="space-y-1 block">
                <span className="text-[10px] font-bold uppercase text-[#5F6368]">
                  Press Release Headline
                </span>
                <input
                  type="text"
                  value={pressHeadline}
                  onChange={(e) => setPressHeadline(e.target.value)}
                  placeholder="e.g. PinNote Launches Bilingual User Guides & Direct Brand Sponsorships"
                  className="w-full min-h-[44px] px-2.5 text-xs font-semibold bg-[#F8F9FA] border border-[#DADCE0]"
                />
              </label>

              <label className="space-y-1 block">
                <span className="text-[10px] font-bold uppercase text-[#5F6368]">
                  Sub-headline / Dateline (Optional)
                </span>
                <input
                  type="text"
                  value={pressSubtitle}
                  onChange={(e) => setPressSubtitle(e.target.value)}
                  placeholder="Ho Chi Minh City · Official Press Release"
                  className="w-full min-h-[44px] px-2.5 text-xs bg-[#F8F9FA] border border-[#DADCE0]"
                />
              </label>

              <div
                className={
                  pressPreviewMode === 'split'
                    ? 'grid grid-cols-1 md:grid-cols-2 gap-3'
                    : 'space-y-2'
                }
              >
                {(pressPreviewMode === 'write' || pressPreviewMode === 'split') && (
                  <label className="space-y-1 block">
                    <span className="text-[10px] font-bold uppercase text-[#5F6368]">
                      Markdown Body (# Heading, **Bold**, - Bullet, &gt; Quote)
                    </span>
                    <textarea
                      rows={7}
                      value={pressBody}
                      onChange={(e) => setPressBody(e.target.value)}
                      placeholder="Write your Press Release in Markdown..."
                      className="w-full p-2.5 font-mono-num text-xs bg-[#F8F9FA] border border-[#DADCE0] resize-y"
                    />
                  </label>
                )}

                {(pressPreviewMode === 'preview' || pressPreviewMode === 'split') && (
                  <div className="space-y-1">
                    <div className="text-[10px] font-bold uppercase text-[#5F6368]">
                      Live Rendered Preview
                    </div>
                    <div className="min-h-[168px] p-3 bg-white border border-[#DADCE0] space-y-2">
                      <div className="text-sm font-bold text-[#202124]">
                        {pressHeadline || 'Press Release Headline Preview'}
                      </div>
                      {pressSubtitle && (
                        <div className="text-[11px] font-medium text-[#5F6368]">
                          {pressSubtitle}
                        </div>
                      )}
                      <MarkdownRenderer content={pressBody || '_Start typing Markdown..._'} compact />
                    </div>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setPressFormOpen(false);
                    setEditingPressId(null);
                  }}
                  className="min-h-[44px] px-3 bg-white border border-[#DADCE0] text-xs font-semibold text-[#5F6368] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] px-4 bg-[#202124] hover:bg-[#3C4043] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{editingPressId ? 'Save Press Release' : 'Publish Press Release'}</span>
                </button>
              </div>
            </form>
          )}

          <div className="space-y-2">
            {pressReleases.length === 0 ? (
              <div className="bg-white border border-[#DADCE0] p-4 text-xs text-[#5F6368]">
                No press releases yet. Click <strong>+ New Press Release</strong> to draft one.
              </div>
            ) : (
              pressReleases.map((pr) => (
                <article
                  key={pr.id}
                  className="bg-white border border-[#DADCE0] p-3 space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono-num">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-[#B06000]">PRESS RELEASE</span>
                      <span className="text-[#5F6368]">·</span>
                      <span className="uppercase font-bold" style={{ color: visibilityMeta(pr).color }}>
                        {visibilityMeta(pr).label}
                      </span>
                      {pr.pinnedToHeader && (
                        <>
                          <span className="text-[#5F6368]">·</span>
                          <span className="font-bold text-[#137333]">PINNED IN HEADER</span>
                        </>
                      )}
                    </div>
                    <span className="text-[#5F6368]">{pr.publishDate}</span>
                  </div>

                  <div className="text-[13px] font-bold text-[#202124]">{pr.headline}</div>
                  {pr.subtitle && (
                    <div className="text-[11px] font-medium text-[#5F6368]">{pr.subtitle}</div>
                  )}
                  <div className="text-xs text-[#5F6368] line-clamp-3">
                    <MarkdownRenderer content={pr.body} compact />
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-[#DADCE0]">
                    <button
                      type="button"
                      onClick={() => openEditPress(pr)}
                      className="min-h-[44px] px-2.5 bg-[#202124] text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Edit3 className="w-3 h-3" />
                      <span>Edit Release</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleNoticePin(pr.id)}
                      className="min-h-[44px] px-2.5 bg-white border border-[#DADCE0] text-[#202124] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      {pr.pinnedToHeader ? <PinOff className="w-3 h-3" /> : <Pin className="w-3 h-3 text-[#4285F4]" />}
                      <span>{pr.pinnedToHeader ? 'Unpin' : 'Pin Header'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenNoticesSection(pr.id)}
                      className="min-h-[44px] px-2.5 bg-white border border-[#DADCE0] text-[#4285F4] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Eye className="w-3 h-3" />
                      <span>Live Preview</span>
                    </button>
                    {renderDeleteControl(pr.id, () => onDeleteNotice(pr.id), 'RELEASE')}
                  </div>
                </article>
              ))
            )}
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* SUB-TAB 3: BRAND IDENTITY & BRANDING KIT POSTS (/branding-identity)   */}
      {/* ===================================================================== */}
      {activeSection === 'branding' && (
        <div className="space-y-3">
          {/* Live Branding Kit Masthead & Story Editor */}
          <form
            onSubmit={handleSaveBrandingIdentity}
            className="bg-white border border-[#DADCE0] divide-y divide-[#DADCE0]"
          >
            <div className="p-3 bg-[#F8F9FA] flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="m-0 text-xs font-bold text-[#202124]">
                  Brand Identity &amp; Kit Copy Editor (/branding-identity)
                </h2>
                <p className="m-0 text-[11px] text-[#5F6368]">
                  Edit the live hero title, tagline, Telex-safety story, and V1→V2 palette notes directly in place.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={onOpenBrandingPage}
                  className="min-h-[44px] px-2.5 bg-white hover:border-[#4285F4] text-[#4285F4] border border-[#DADCE0] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Open /branding-identity</span>
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] px-3 bg-[#34A853] hover:bg-[#2B8A43] text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Save Brand Identity</span>
                </button>
              </div>
            </div>

            <div className="p-3.5 space-y-2.5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <label className="space-y-1 block sm:col-span-2">
                  <span className="text-[10px] font-bold uppercase text-[#5F6368]">Hero Title</span>
                  <input
                    type="text"
                    value={bkHeroTitle}
                    onChange={(e) => setBkHeroTitle(e.target.value)}
                    className="w-full min-h-[44px] px-2.5 text-xs font-semibold bg-[#F8F9FA] border border-[#DADCE0]"
                  />
                </label>
                <label className="space-y-1 block">
                  <span className="text-[10px] font-bold uppercase text-[#5F6368]">Version Label</span>
                  <input
                    type="text"
                    value={bkVersionBadge}
                    onChange={(e) => setBkVersionBadge(e.target.value)}
                    className="w-full min-h-[44px] px-2.5 font-mono-num text-xs bg-[#F8F9FA] border border-[#DADCE0]"
                  />
                </label>
              </div>

              <label className="space-y-1 block">
                <span className="text-[10px] font-bold uppercase text-[#5F6368]">Primary Brand Tagline</span>
                <input
                  type="text"
                  value={bkTagline}
                  onChange={(e) => setBkTagline(e.target.value)}
                  className="w-full min-h-[44px] px-2.5 text-xs bg-[#F8F9FA] border border-[#DADCE0]"
                />
              </label>

              <label className="space-y-1 block">
                <span className="text-[10px] font-bold uppercase text-[#5F6368]">Brand Book Description</span>
                <textarea
                  rows={2}
                  value={bkHeroDesc}
                  onChange={(e) => setBkHeroDesc(e.target.value)}
                  className="w-full p-2 text-xs bg-[#F8F9FA] border border-[#DADCE0] resize-y"
                />
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <label className="space-y-1 block">
                  <span className="text-[10px] font-bold uppercase text-[#5F6368]">Telex Section Heading</span>
                  <input
                    type="text"
                    value={bkTelexHeading}
                    onChange={(e) => setBkTelexHeading(e.target.value)}
                    className="w-full min-h-[44px] px-2.5 text-xs bg-[#F8F9FA] border border-[#DADCE0]"
                  />
                </label>
                <label className="space-y-1 block">
                  <span className="text-[10px] font-bold uppercase text-[#5F6368]">Telex-Safe Rationale Copy</span>
                  <input
                    type="text"
                    value={bkTelexRationale}
                    onChange={(e) => setBkTelexRationale(e.target.value)}
                    className="w-full min-h-[44px] px-2.5 text-xs bg-[#F8F9FA] border border-[#DADCE0]"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <label className="space-y-1 block">
                  <span className="text-[10px] font-bold uppercase text-[#5F6368]">V1 Palette Story Summary</span>
                  <textarea
                    rows={2}
                    value={bkV1Summary}
                    onChange={(e) => setBkV1Summary(e.target.value)}
                    className="w-full p-2 text-xs bg-[#F8F9FA] border border-[#DADCE0]"
                  />
                </label>
                <label className="space-y-1 block">
                  <span className="text-[10px] font-bold uppercase text-[#5F6368]">V2 Palette Story Summary</span>
                  <textarea
                    rows={2}
                    value={bkV2Summary}
                    onChange={(e) => setBkV2Summary(e.target.value)}
                    className="w-full p-2 text-xs bg-[#F8F9FA] border border-[#DADCE0]"
                  />
                </label>
              </div>

              {/* Bottom save mirrors the header button so long forms never
                  require scrolling back to the top on phones. */}
              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="submit"
                  className="min-h-[44px] px-4 bg-[#34A853] hover:bg-[#2B8A43] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Save Brand Identity</span>
                </button>
              </div>
            </div>
          </form>

          {/* Editable Branding Kit Posts & Guidelines */}
          <div className="bg-white border border-[#DADCE0] p-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="m-0 text-xs font-bold text-[#202124]">
                Branding Kit Posts &amp; Visual Guidelines ({brandingKit.posts.length})
              </h3>
              <p className="m-0 text-[11px] text-[#5F6368]">
                Publish or edit brand stories, typography rules, and visual kit guidelines shown on /branding-identity.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setEditingPostId(null);
                setPostTitle('');
                setPostSummary('');
                setPostBodyMd('## Visual Guideline\n\n- ');
                setPostStatus('published');
                setPostFormOpen((v) => !v);
              }}
              className="min-h-[44px] px-3 bg-[#34A853] hover:bg-[#2B8A43] text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{postFormOpen && !editingPostId ? 'Close Composer' : '+ New Branding Post'}</span>
            </button>
          </div>

          {postFormOpen && (
            <form
              ref={postFormRef}
              onSubmit={submitBrandingPost}
              className="bg-white border border-[#202124] p-3.5 space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs font-bold text-[#202124]">
                  {editingPostId ? 'Edit Branding Kit Post' : 'New Branding Kit Post'}
                </div>
                <div className="flex items-center border border-[#DADCE0] divide-x divide-[#DADCE0]">
                  {(['write', 'preview'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setPostPreviewMode(m)}
                      className={`h-[26px] px-2 text-[10px] font-bold uppercase cursor-pointer ${
                        postPreviewMode === m
                          ? 'bg-[#202124] text-white'
                          : 'bg-white text-[#5F6368]'
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <label className="space-y-1 block sm:col-span-1">
                  <span className="text-[10px] font-bold uppercase text-[#5F6368]">Category</span>
                  <select
                    value={postCategory}
                    onChange={(e) =>
                      setPostCategory(e.target.value as BrandingKitPost['category'])
                    }
                    className="w-full min-h-[44px] px-2 text-xs font-semibold bg-[#F8F9FA] border border-[#DADCE0]"
                  >
                    <option value="Brand Story">Brand Story</option>
                    <option value="Visual Guidelines">Visual Guidelines</option>
                    <option value="Typography & Color">Typography &amp; Color</option>
                    <option value="Press Asset">Press Asset</option>
                  </select>
                </label>

                <label className="space-y-1 block">
                  <span className="text-[10px] font-bold uppercase text-[#5F6368]">Status</span>
                  <select
                    value={postStatus}
                    onChange={(e) => setPostStatus(e.target.value as 'published' | 'draft')}
                    className="w-full min-h-[44px] px-2 text-xs font-semibold bg-[#F8F9FA] border border-[#DADCE0]"
                  >
                    <option value="published">Published on /branding-identity</option>
                    <option value="draft">Draft (Admin Only)</option>
                  </select>
                </label>
              </div>

              <label className="space-y-1 block">
                <span className="text-[10px] font-bold uppercase text-[#5F6368]">Post Title</span>
                <input
                  type="text"
                  value={postTitle}
                  onChange={(e) => setPostTitle(e.target.value)}
                  placeholder="e.g. Logo Clearspace & 0px Component Rules"
                  className="w-full min-h-[44px] px-2.5 text-xs font-semibold bg-[#F8F9FA] border border-[#DADCE0]"
                />
              </label>

              <label className="space-y-1 block">
                <span className="text-[10px] font-bold uppercase text-[#5F6368]">Short Summary</span>
                <input
                  type="text"
                  value={postSummary}
                  onChange={(e) => setPostSummary(e.target.value)}
                  placeholder="1-sentence overview shown under the post heading..."
                  className="w-full min-h-[44px] px-2.5 text-xs bg-[#F8F9FA] border border-[#DADCE0]"
                />
              </label>

              {postPreviewMode === 'write' ? (
                <label className="space-y-1 block">
                  <span className="text-[10px] font-bold uppercase text-[#5F6368]">
                    Markdown Content
                  </span>
                  <textarea
                    rows={5}
                    value={postBodyMd}
                    onChange={(e) => setPostBodyMd(e.target.value)}
                    className="w-full p-2.5 font-mono-num text-xs bg-[#F8F9FA] border border-[#DADCE0] resize-y"
                  />
                </label>
              ) : (
                <div className="p-3 bg-[#F8F9FA] border border-[#DADCE0]">
                  <MarkdownRenderer content={postBodyMd || '_Empty preview_'} compact />
                </div>
              )}

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setPostFormOpen(false);
                    setEditingPostId(null);
                  }}
                  className="min-h-[44px] px-3 bg-white border border-[#DADCE0] text-xs font-semibold text-[#5F6368] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] px-4 bg-[#34A853] text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{editingPostId ? 'Update Post' : 'Publish Post'}</span>
                </button>
              </div>
            </form>
          )}

          <div className="space-y-2">
            {brandingKit.posts.map((post) => (
              <div
                key={post.id}
                className="bg-white border border-[#DADCE0] p-3 space-y-1.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono-num text-[#5F6368]">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-[#34A853]">{post.category.toUpperCase()}</span>
                    <span>·</span>
                    <span className="uppercase">{post.status}</span>
                  </div>
                  <span>Updated {post.updatedAt}</span>
                </div>
                <div className="text-[13px] font-bold text-[#202124]">{post.title}</div>
                <p className="m-0 text-xs text-[#5F6368]">{post.summary}</p>
                <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-[#DADCE0]">
                  <button
                    type="button"
                    onClick={() => openEditPost(post)}
                    className="min-h-[44px] px-2.5 bg-[#202124] text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Edit3 className="w-3 h-3" />
                    <span>Edit Post</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateBrandingPost(post.id, {
                        status: post.status === 'published' ? 'draft' : 'published',
                      })
                    }
                    className="min-h-[44px] px-2.5 bg-white border border-[#DADCE0] text-[#202124] text-[11px] font-semibold cursor-pointer"
                  >
                    {post.status === 'published' ? 'Move to Draft' : 'Publish'}
                  </button>
                  {renderDeleteControl(post.id, () => onDeleteBrandingPost(post.id), 'POST')}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
