import React, { useState } from 'react';
import {
  ExternalLink,
  Megaphone,
  Pin,
  PinOff,
  Plus,
  Trash2,
} from 'lucide-react';
import type { NoticeCategory, NoticeEntry } from '../../types/admin';

interface AdminNoticesTabProps {
  notices: NoticeEntry[];
  onAddNotice: (notice: Omit<NoticeEntry, 'id'>) => void;
  onUpdateNotice: (id: string, patch: Partial<NoticeEntry>) => void;
  onTogglePin: (id: string) => void;
  onDeleteNotice: (id: string) => void;
  onOpenNoticesSection: (noticeId?: string) => void;
  onToast: (msg: string) => void;
}

const CATEGORY_META: Record<
  NoticeCategory,
  { label: string; pill: string; bg: string; color: string; accent: string }
> = {
  press: {
    label: 'Press Release',
    pill: 'PRESS',
    bg: '#FBBC05',
    color: '#202124',
    accent: '#FBBC05',
  },
  notice: {
    label: 'General Notice',
    pill: 'NOTICE',
    bg: '#4285F4',
    color: '#FFFFFF',
    accent: '#4285F4',
  },
  urgent: {
    label: 'Important Alert',
    pill: 'URGENT',
    bg: '#EA4335',
    color: '#FFFFFF',
    accent: '#EA4335',
  },
};

export const AdminNoticesTab: React.FC<AdminNoticesTabProps> = ({
  notices,
  onAddNotice,
  onUpdateNotice,
  onTogglePin,
  onDeleteNotice,
  onOpenNoticesSection,
  onToast,
}) => {
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newCategory, setNewCategory] = useState<NoticeCategory>('press');
  const [newHeadline, setNewHeadline] = useState('');
  const [newBody, setNewBody] = useState('');
  const [newDate, setNewDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [newPinned, setNewPinned] = useState(true);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editCategory, setEditCategory] = useState<NoticeCategory>('notice');
  const [editHeadline, setEditHeadline] = useState('');
  const [editBody, setEditBody] = useState('');
  const [editDate, setEditDate] = useState('');

  const pinnedCount = notices.filter((n) => n.pinnedToHeader).length;

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newHeadline.trim() || !newBody.trim()) {
      onToast('Enter both a headline and announcement body.');
      return;
    }
    onAddNotice({
      category: newCategory,
      headline: newHeadline.trim(),
      body: newBody.trim(),
      publishDate: newDate || new Date().toISOString().slice(0, 10),
      pinnedToHeader: newPinned,
      author: newCategory === 'press' ? 'PinNote Press Desk' : 'PinNote Admin Team',
    });
    setNewHeadline('');
    setNewBody('');
    setNewPinned(true);
    setShowCreateForm(false);
  };

  const startEdit = (n: NoticeEntry) => {
    setEditingId(n.id);
    setEditCategory(n.category);
    setEditHeadline(n.headline);
    setEditBody(n.body);
    setEditDate(n.publishDate);
  };

  const saveEdit = (id: string) => {
    if (!editHeadline.trim() || !editBody.trim()) {
      onToast('Headline and body cannot be empty.');
      return;
    }
    onUpdateNotice(id, {
      category: editCategory,
      headline: editHeadline.trim(),
      body: editBody.trim(),
      publishDate: editDate || new Date().toISOString().slice(0, 10),
    });
    setEditingId(null);
  };

  return (
    <div className="space-y-3">
      {/* Header Control Bar */}
      <div className="bg-white border border-[#DADCE0] p-3 flex flex-wrap items-center justify-between gap-2">
        <div className="space-y-0.5">
          <div className="flex items-center gap-1.5 text-xs font-bold text-[#202124]">
            <Megaphone className="w-3.5 h-3.5 text-[#4285F4]" />
            <span>Notices &amp; Press Releases Publisher</span>
          </div>
          <div className="font-mono-num text-[10px] text-[#5F6368]">
            {pinnedCount} PINNED TO HEADER TICKER · {notices.length} TOTAL ON /branding-identity#notices
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowCreateForm((v) => !v)}
            className="min-h-[34px] px-2.5 bg-[#4285F4] hover:bg-[#3367D6] text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{showCreateForm ? 'Close Form' : 'New Notice / Press'}</span>
          </button>
          <button
            type="button"
            onClick={() => onOpenNoticesSection()}
            className="min-h-[34px] px-2.5 bg-white hover:border-[#4285F4] hover:text-[#4285F4] text-[#202124] border border-[#DADCE0] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>View #notices</span>
          </button>
        </div>
      </div>

      {/* Create Form */}
      {showCreateForm && (
        <form
          onSubmit={handleCreate}
          className="bg-white border border-[#202124] p-3.5 space-y-2.5"
        >
          <div className="text-xs font-bold text-[#202124]">
            Publish Press Release or Admin Notice
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <label className="space-y-1 block">
              <span className="text-[10px] font-bold uppercase text-[#5F6368]">Category</span>
              <select
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value as NoticeCategory)}
                className="w-full min-h-[36px] px-2 text-xs font-semibold bg-[#F8F9FA] border border-[#DADCE0]"
              >
                <option value="press">Press Release (PRESS · Yellow)</option>
                <option value="notice">General Notice (NOTICE · Blue)</option>
                <option value="urgent">Important Alert (URGENT · Red)</option>
              </select>
            </label>

            <label className="space-y-1 block">
              <span className="text-[10px] font-bold uppercase text-[#5F6368]">Publish Date</span>
              <input
                type="date"
                value={newDate}
                onChange={(e) => setNewDate(e.target.value)}
                className="w-full min-h-[36px] px-2 font-mono-num text-xs bg-[#F8F9FA] border border-[#DADCE0]"
              />
            </label>

            <label className="flex items-center gap-2 pt-4 sm:pt-5 text-xs font-semibold text-[#202124] cursor-pointer">
              <input
                type="checkbox"
                checked={newPinned}
                onChange={(e) => setNewPinned(e.target.checked)}
                className="w-4 h-4 accent-[#4285F4]"
              />
              <span>Pin to Header Ticker</span>
            </label>
          </div>

          <label className="space-y-1 block">
            <span className="text-[10px] font-bold uppercase text-[#5F6368]">Headline</span>
            <input
              type="text"
              value={newHeadline}
              onChange={(e) => setNewHeadline(e.target.value)}
              placeholder="Concise headline shown in the Header Broadcast Pill..."
              className="w-full min-h-[36px] px-2.5 text-xs bg-[#F8F9FA] border border-[#DADCE0]"
            />
          </label>

          <label className="space-y-1 block">
            <span className="text-[10px] font-bold uppercase text-[#5F6368]">
              Full Announcement Body
            </span>
            <textarea
              rows={3}
              value={newBody}
              onChange={(e) => setNewBody(e.target.value)}
              placeholder="Write the full press release or community notice shown on /branding-identity#notices..."
              className="w-full p-2.5 text-xs bg-[#F8F9FA] border border-[#DADCE0] resize-y"
            />
          </label>

          <button
            type="submit"
            className="min-h-[36px] px-3.5 bg-[#34A853] hover:bg-[#2B8A43] text-white text-xs font-bold cursor-pointer"
          >
            Publish Announcement
          </button>
        </form>
      )}

      {/* Existing Notices List */}
      <div className="space-y-2.5">
        {notices.map((notice) => {
          const meta = CATEGORY_META[notice.category];
          const isEditing = editingId === notice.id;

          return (
            <div
              key={notice.id}
              className="bg-white border border-[#DADCE0] p-3 space-y-2"
              style={{ borderLeftWidth: '3px', borderLeftColor: meta.accent }}
            >
              {isEditing ? (
                <div className="space-y-2">
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={editCategory}
                      onChange={(e) => setEditCategory(e.target.value as NoticeCategory)}
                      aria-label="Edit notice category"
                      className="min-h-[36px] px-2 text-xs font-semibold bg-[#F8F9FA] border border-[#DADCE0]"
                    >
                      <option value="press">Press Release</option>
                      <option value="notice">General Notice</option>
                      <option value="urgent">Important Alert</option>
                    </select>
                    <input
                      type="date"
                      value={editDate}
                      onChange={(e) => setEditDate(e.target.value)}
                      aria-label="Edit notice publish date"
                      className="min-h-[36px] px-2 font-mono-num text-xs bg-[#F8F9FA] border border-[#DADCE0]"
                    />
                  </div>
                  <input
                    type="text"
                    value={editHeadline}
                    onChange={(e) => setEditHeadline(e.target.value)}
                    aria-label="Edit notice headline"
                    className="w-full min-h-[36px] px-2 text-xs bg-[#F8F9FA] border border-[#DADCE0]"
                  />
                  <textarea
                    rows={3}
                    value={editBody}
                    onChange={(e) => setEditBody(e.target.value)}
                    aria-label="Edit notice body"
                    className="w-full p-2 text-xs bg-[#F8F9FA] border border-[#DADCE0] resize-y"
                  />
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => saveEdit(notice.id)}
                      className="min-h-[32px] px-3 bg-[#4285F4] text-white text-xs font-bold cursor-pointer"
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      className="min-h-[32px] px-3 bg-white text-[#5F6368] border border-[#DADCE0] text-xs font-semibold cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span
                        className="px-1.5 py-0.5 font-mono-num text-[10px] font-bold uppercase"
                        style={{ backgroundColor: meta.bg, color: meta.color }}
                      >
                        {meta.pill}
                      </span>
                      {notice.pinnedToHeader && (
                        <span className="px-1.5 py-0.5 bg-[#34A853] text-white font-mono-num text-[10px] font-bold">
                          HEADER TICKER
                        </span>
                      )}
                    </div>
                    <span className="font-mono-num text-[10px] text-[#5F6368]">
                      {notice.publishDate}
                    </span>
                  </div>

                  <div className="text-xs font-bold text-[#202124]">{notice.headline}</div>
                  <p className="text-[11px] text-[#5F6368] leading-relaxed">{notice.body}</p>

                  <div className="flex flex-wrap items-center gap-1.5 pt-1.5 border-t border-[#DADCE0]">
                    <button
                      type="button"
                      onClick={() => onTogglePin(notice.id)}
                      className="min-h-[32px] px-2.5 border text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                      style={{
                        backgroundColor: notice.pinnedToHeader ? '#202124' : '#FFFFFF',
                        color: notice.pinnedToHeader ? '#FFFFFF' : '#202124',
                        borderColor: notice.pinnedToHeader ? '#202124' : '#DADCE0',
                      }}
                    >
                      {notice.pinnedToHeader ? (
                        <>
                          <PinOff className="w-3 h-3" />
                          <span>Unpin from Header</span>
                        </>
                      ) : (
                        <>
                          <Pin className="w-3 h-3 text-[#4285F4]" />
                          <span>Pin to Header Ticker</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => startEdit(notice)}
                      className="min-h-[32px] px-2.5 bg-white hover:border-[#4285F4] hover:text-[#4285F4] text-[#202124] border border-[#DADCE0] text-[11px] font-semibold cursor-pointer"
                    >
                      Edit
                    </button>

                    <button
                      type="button"
                      onClick={() => onOpenNoticesSection(notice.id)}
                      className="min-h-[32px] px-2.5 bg-white hover:border-[#4285F4] text-[#4285F4] border border-[#DADCE0] text-[11px] font-semibold cursor-pointer"
                    >
                      Preview
                    </button>

                    <button
                      type="button"
                      onClick={() => onDeleteNotice(notice.id)}
                      className="min-h-[32px] px-2 bg-white hover:border-[#EA4335] text-[#EA4335] border border-[#DADCE0] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer ml-auto"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Delete</span>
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
