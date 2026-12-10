import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Copy,
  GitCommit,
  Lightbulb,
  Lock,
  Search,
  Terminal,
} from 'lucide-react';
import { MarkdownRenderer } from '../MarkdownRenderer';
import { getFirebaseIdToken } from '../../lib/googleAuth';

/**
 * Internal Techblog / Engineering Journal (Admin Zone only) —
 * URL /admin/internal-techblog (+ /admin/internal-techblog/:slug).
 * Mirror của AdminInternalChangelogTab: header cố định (CLS=0), search +
 * category filter, card feed, reader Markdown. Dữ liệu từ D1 pinnotedb
 * qua /api/admin/internal-techblog (Admin SSO Bearer; 401/403 = denied).
 * Hoàn toàn tách biệt /blog công khai: không RSS, không sitemap.
 */

interface InternalTechblogPost {
  id: number;
  slug: string;
  title: string;
  summary: string;
  tags: string[];
  promptId: string | null;
  commitSha: string | null;
  author: string;
  createdAt: string;
  updatedAt: string;
  contentMd?: string;
  terminalLogExcerpt?: string | null;
}

interface AdminInternalTechblogTabProps {
  locale?: 'vi' | 'en';
  onToast: (msg: string) => void;
  initialPostSlug?: string | null;
  onOpenPost?: (slug: string | null) => void;
}

const CATEGORIES = [
  { key: 'ALL', vi: 'Tất cả', en: 'All' },
  { key: 'Hạ tầng', vi: 'Hạ tầng', en: 'Infra' },
  { key: 'UI/UX', vi: 'UI/UX', en: 'UI/UX' },
  { key: 'API & DB', vi: 'API & DB', en: 'API & DB' },
  { key: 'Automation', vi: 'Tự động hóa', en: 'Automation' },
  { key: 'Debug', vi: 'Debug', en: 'Debug' },
] as const;

const TERMINAL_LANGS = new Set(['bash', 'sh', 'shell', 'zsh', 'log', 'terminal', 'console', 'text']);

type Segment =
  | { kind: 'prose'; text: string }
  | { kind: 'code'; lang: string; code: string };

function splitSegments(md: string): Segment[] {
  const segments: Segment[] = [];
  const re = /```([a-zA-Z0-9_-]*)\n?([\s\S]*?)```/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(md)) !== null) {
    if (m.index > last) segments.push({ kind: 'prose', text: md.slice(last, m.index) });
    segments.push({ kind: 'code', lang: (m[1] || '').toLowerCase(), code: m[2].replace(/\n$/, '') });
    last = m.index + m[0].length;
  }
  if (last < md.length) segments.push({ kind: 'prose', text: md.slice(last) });
  return segments;
}

const dayOf = (iso: string) => iso.slice(0, 10);

export const AdminInternalTechblogTab: React.FC<AdminInternalTechblogTabProps> = ({
  locale = 'vi',
  onToast,
  initialPostSlug = null,
  onOpenPost,
}) => {
  const isVi = locale === 'vi';
  const [posts, setPosts] = useState<InternalTechblogPost[]>([]);
  const [totalCount, setTotalCount] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [denied, setDenied] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [appliedQuery, setAppliedQuery] = useState('');
  const [category, setCategory] = useState<(typeof CATEGORIES)[number]['key']>('ALL');
  const [selected, setSelected] = useState<InternalTechblogPost | null>(null);
  const [openingSlug, setOpeningSlug] = useState<string | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setAppliedQuery(query.trim()), 350);
    return () => clearTimeout(t);
  }, [query]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setLoadError(null);
      try {
        const token = await getFirebaseIdToken();
        const params = new URLSearchParams();
        if (appliedQuery) params.set('search', appliedQuery);
        if (category !== 'ALL') params.set('tag', category);
        const qs = params.toString();
        const resp = await fetch(`/api/admin/internal-techblog${qs ? `?${qs}` : ''}`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        if (resp.status === 401 || resp.status === 403) {
          if (!cancelled) { setDenied(true); setPosts([]); }
          return;
        }
        const data = (await resp.json()) as { ok?: boolean; posts?: InternalTechblogPost[]; error?: { message?: string } };
        if (!resp.ok || !data.ok || !Array.isArray(data.posts)) {
          throw new Error(data.error?.message || `HTTP ${resp.status}`);
        }
        if (cancelled) return;
        setDenied(false);
        setPosts(data.posts);
        if (!appliedQuery && category === 'ALL') setTotalCount(data.posts.length);
      } catch {
        if (!cancelled) {
          setLoadError(isVi
            ? 'Không tải được nhật kí lập trình từ D1.'
            : 'Could not load the engineering journal from D1.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [appliedQuery, category, isVi]);

  const copyText = async (text: string, toastVi: string, toastEn: string) => {
    try {
      await navigator.clipboard.writeText(text);
      onToast(isVi ? toastVi : toastEn);
    } catch {
      onToast(text);
    }
  };

  const openPost = async (slug: string) => {
    setOpeningSlug(slug);
    try {
      const token = await getFirebaseIdToken();
      const resp = await fetch(`/api/admin/internal-techblog?slug=${encodeURIComponent(slug)}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (resp.status === 401 || resp.status === 403) { setDenied(true); return; }
      const data = (await resp.json()) as { ok?: boolean; post?: InternalTechblogPost };
      if (!resp.ok || !data.ok || !data.post) throw new Error(`HTTP ${resp.status}`);
      setSelected(data.post);
      onOpenPost?.(slug);
    } catch {
      onToast(isVi ? 'Không mở được bài viết này.' : 'Could not open this post.');
    } finally {
      setOpeningSlug(null);
    }
  };

  // Deep link /admin/internal-techblog/:slug
  useEffect(() => {
    if (initialPostSlug && !selected && !openingSlug && posts.some((p) => p.slug === initialPostSlug)) {
      void openPost(initialPostSlug);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialPostSlug, posts]);

  const latest = posts[0];
  const tagLabel = (tag: string) => {
    const cat = CATEGORIES.find((c) => c.key === tag);
    return cat ? (isVi ? cat.vi : cat.en) : tag;
  };

  const header = (
    <div className="bg-white border border-[#DADCE0] border-t-[3px] border-t-[#137333] p-3 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-7 h-7 bg-[#137333] text-white flex items-center justify-center shrink-0">
            <Lightbulb fill="#FBBC05" fillOpacity={0.35} className="w-4 h-4" />
          </span>
          <div className="space-y-0.5 min-w-0">
            <div className="text-xs font-bold text-[#202124] flex items-center gap-1.5 flex-wrap">
              <span>{isVi ? 'Nhật kí lập trình nội bộ' : 'Internal Techblog'}</span>
              <span className="font-mono-num text-[10px] font-bold text-[#137333]">/admin/internal-techblog</span>
            </div>
            <div className="font-mono-num text-[10px] text-[#5F6368]">
              {totalCount !== null
                ? `${totalCount} ${isVi ? 'BÀI VIẾT' : 'POSTS'}`
                : `… ${isVi ? 'BÀI VIẾT' : 'POSTS'}`}
              {latest ? ` · ${isVi ? 'MỚI NHẤT' : 'LATEST'} ${dayOf(latest.createdAt)}` : ''}
              {latest?.promptId ? ` · ${latest.promptId}` : ''}
            </div>
          </div>
        </div>
        <span className="px-1.5 py-0.5 bg-[#137333] text-white font-mono-num text-[10px] font-bold shrink-0">
          {isVi ? 'CHỈ ADMIN' : 'ADMIN ONLY'}
        </span>
      </div>
      <p className="text-[11px] leading-relaxed text-[#5F6368]">
        {isVi
          ? 'Nhật kí lập trình sâu theo từng task: terminal log, truy vết debug, nguyên nhân gốc và thay đổi code — chỉ Admin. Tách biệt hoàn toàn với /blog công khai (không RSS, không sitemap, noindex).'
          : 'Deep engineering diary per coding task: terminal log, debug trace, root cause and code changes — Admin only. Fully separated from the public /blog (no RSS, no sitemap, noindex).'}
      </p>
      {!selected && (
        <>
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#5F6368] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={isVi ? 'Tìm theo tiêu đề, tóm tắt, slug, PRM-XXX…' : 'Search title, summary, slug, PRM-XXX…'}
              aria-label={isVi ? 'Tìm nhật kí lập trình nội bộ' : 'Search internal techblog'}
              className="w-full min-h-[36px] pl-8 pr-2.5 font-mono-num text-xs bg-[#F8F9FA] text-[#202124] border border-[#DADCE0] focus:outline-none"
            />
          </div>
          <div className="flex flex-wrap gap-1">
            {CATEGORIES.map((c) => (
              <button
                key={c.key}
                type="button"
                onClick={() => setCategory(c.key)}
                aria-pressed={category === c.key}
                className={`h-[26px] px-2 border font-mono-num text-[10px] font-bold cursor-pointer ${
                  category === c.key
                    ? 'bg-[#137333] text-white border-[#137333]'
                    : 'bg-white text-[#5F6368] border-[#DADCE0] hover:border-[#137333]'
                }`}
              >
                {isVi ? c.vi : c.en}
              </button>
            ))}
            <span className="ml-auto font-mono-num text-[10px] text-[#5F6368] self-center">
              {posts.length} / {totalCount ?? '…'} {isVi ? 'BÀI' : 'POSTS'}
            </span>
          </div>
        </>
      )}
    </div>
  );

  const copyButton = (code: string, label: string) => (
    <button
      type="button"
      onClick={() => void copyText(code, `Đã copy ${label}`, `Copied ${label}`)}
      className="min-h-[24px] px-2 bg-white hover:border-[#202124] text-[#202124] border border-[#DADCE0] font-mono-num text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer shrink-0"
    >
      <Copy className="w-3 h-3" />
      <span>{isVi ? 'Copy' : 'Copy'}</span>
    </button>
  );

  const renderCodeSegment = (seg: Extract<Segment, { kind: 'code' }>, idx: number) => {
    const lines = seg.code.split('\n').length;
    const isTerminal = TERMINAL_LANGS.has(seg.lang) || lines > 14;
    const label = seg.lang || 'code';
    const block = (
      <div className="bg-[#202124] border border-[#202124] overflow-x-auto">
        <div className="px-2.5 py-1 flex items-center justify-between gap-2 border-b border-[#3C4043]">
          <span className="font-mono-num text-[10px] font-bold uppercase text-[#9AA0A6] inline-flex items-center gap-1">
            {isTerminal && <Terminal className="w-3 h-3" />}
            {label} · {lines} {isVi ? 'dòng' : 'lines'}
          </span>
          {copyButton(seg.code, label)}
        </div>
        <pre className="m-0 px-3 py-2 font-mono-num text-[11px] leading-[1.55] text-[#E8EAED] whitespace-pre">
          <code>{seg.code}</code>
        </pre>
      </div>
    );
    if (!isTerminal) return <div key={`seg-${idx}`}>{block}</div>;
    return (
      <details key={`seg-${idx}`} className="bg-white border border-[#DADCE0]" open={lines <= 14}>
        <summary className="px-2.5 py-1.5 cursor-pointer font-mono-num text-[10px] font-bold text-[#4285F4] flex items-center gap-1.5">
          <Terminal className="w-3.5 h-3.5" />
          <span>
            {isVi ? 'Terminal log thô' : 'Raw terminal log'} ({label} · {lines} {isVi ? 'dòng' : 'lines'})
          </span>
        </summary>
        <div className="border-t border-[#DADCE0] [&>div]:border-0">{block}</div>
      </details>
    );
  };

  if (denied) {
    return (
      <div className="space-y-3">
        {header}
        <div className="bg-white border border-[#DADCE0] p-5 text-center space-y-2">
          <Lock className="w-5 h-5 mx-auto text-[#EA4335]" />
          <p className="text-xs font-bold text-[#202124]">
            {isVi ? 'Không có quyền truy cập Internal Techblog.' : 'No access to the Internal Techblog.'}
          </p>
          <p className="text-[11px] text-[#5F6368] leading-relaxed">
            {isVi
              ? 'Chỉ tài khoản Admin đã đăng nhập Google SSO (nằm trong allowlist) mới xem được nhật kí này. API trả 401/403 cho mọi phiên khác.'
              : 'Only Google SSO Admin accounts on the allowlist can view this journal. The API returns 401/403 for every other session.'}
          </p>
        </div>
      </div>
    );
  }

  if (selected) {
    const segments = splitSegments(selected.contentMd || '');
    return (
      <div className="space-y-3">
        {header}
        <article className="bg-white border border-[#DADCE0] border-l-[3px] border-l-[#137333] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => { setSelected(null); onOpenPost?.(null); }}
              className="min-h-[30px] px-2.5 bg-white hover:border-[#137333] hover:text-[#137333] text-[#202124] border border-[#DADCE0] font-mono-num text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer"
            >
              <ArrowLeft className="w-3 h-3" />
              <span>{isVi ? 'Về danh sách bài' : 'Back to posts'}</span>
            </button>
            <button
              type="button"
              onClick={() => void copyText(selected.contentMd || '', 'Đã copy Markdown bài viết', 'Copied post Markdown')}
              className="min-h-[30px] px-2.5 bg-[#202124] hover:bg-[#137333] text-white font-mono-num text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer"
            >
              <Copy className="w-3 h-3" />
              <span>{isVi ? 'Copy Markdown' : 'Copy Markdown'}</span>
            </button>
          </div>

          <h2 className="m-0 text-lg font-bold leading-snug text-[#202124] tracking-tight">{selected.title}</h2>

          <div className="flex flex-wrap items-center gap-1.5 font-mono-num text-[10px] text-[#5F6368]">
            <span>{dayOf(selected.createdAt)}</span>
            {selected.promptId && (
              <span className="px-1.5 py-0.5 bg-[#202124] text-white font-bold">{selected.promptId}</span>
            )}
            {selected.commitSha && (
              <a
                href={`https://github.com/duykhang68/pinnote/commit/${selected.commitSha}`}
                target="_blank"
                rel="noreferrer"
                className="px-1.5 py-0.5 bg-white text-[#4285F4] border border-[#DADCE0] font-bold inline-flex items-center gap-1 hover:border-[#4285F4]"
              >
                <GitCommit className="w-3 h-3" />
                {selected.commitSha.slice(0, 7)}
              </a>
            )}
            {selected.author && <span>{isVi ? 'bởi' : 'by'} {selected.author}</span>}
            <span className="font-mono-num text-[#137333]">/admin/internal-techblog/{selected.slug}</span>
          </div>

          {selected.tags.length > 0 && (
            <div className="flex flex-wrap gap-1">
              {selected.tags.map((t) => (
                <span key={t} className="px-1.5 py-0.5 border border-[#DADCE0] bg-[#F8F9FA] font-mono-num text-[10px] font-bold text-[#5F6368]">
                  {tagLabel(t)}
                </span>
              ))}
            </div>
          )}

          {selected.summary && (
            <p className="m-0 text-[12px] leading-relaxed text-[#5F6368] border-l-[3px] border-l-[#DADCE0] pl-3">
              {selected.summary}
            </p>
          )}

          <div className="space-y-2.5 pt-1">
            {segments.map((seg, i) =>
              seg.kind === 'prose'
                ? <MarkdownRenderer key={`seg-${i}`} content={seg.text} compact />
                : renderCodeSegment(seg, i),
            )}
          </div>

          {selected.terminalLogExcerpt && (
            <details className="bg-white border border-[#DADCE0]" open>
              <summary className="px-2.5 py-1.5 cursor-pointer font-mono-num text-[10px] font-bold text-[#4285F4] flex items-center gap-1.5">
                <Terminal className="w-3.5 h-3.5" />
                <span>{isVi ? 'Trích đoạn terminal log phiên làm việc' : 'Session terminal log excerpt'}</span>
              </summary>
              <div className="border-t border-[#DADCE0]">
                <div className="bg-[#202124] overflow-x-auto">
                  <div className="px-2.5 py-1 flex items-center justify-between gap-2 border-b border-[#3C4043]">
                    <span className="font-mono-num text-[10px] font-bold uppercase text-[#9AA0A6]">log</span>
                    {copyButton(selected.terminalLogExcerpt, 'terminal log')}
                  </div>
                  <pre className="m-0 px-3 py-2 font-mono-num text-[11px] leading-[1.55] text-[#E8EAED] whitespace-pre">
                    <code>{selected.terminalLogExcerpt}</code>
                  </pre>
                </div>
              </div>
            </details>
          )}
        </article>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {header}

      <div className="space-y-2.5 min-h-[240px]">
        {loading ? (
          <div className="bg-white border border-[#DADCE0] p-4 font-mono-num text-[11px] text-[#5F6368]">
            {isVi ? 'Đang tải nhật kí lập trình từ D1…' : 'Loading engineering journal from D1…'}
          </div>
        ) : loadError ? (
          <div className="bg-white border border-[#DADCE0] border-l-[3px] border-l-[#EA4335] p-4 text-xs text-[#202124]">
            {loadError}
          </div>
        ) : posts.length === 0 ? (
          <div className="bg-white border border-[#DADCE0] p-4 text-xs text-[#5F6368]">
            {isVi
              ? 'Chưa có bài nhật kí nào khớp bộ lọc. Sau mỗi task code, agent tổng hợp terminal log thành bài viết và publish vào đây.'
              : 'No journal post matches the filters yet. After each coding task the agent synthesizes the terminal log into a post and publishes it here.'}
          </div>
        ) : (
          posts.map((p) => (
            <article
              key={p.id}
              className="bg-white border border-[#DADCE0] p-3 space-y-2"
              style={{ borderLeftWidth: '3px', borderLeftColor: '#137333' }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                  {p.promptId && (
                    <span className="px-1.5 py-0.5 bg-[#202124] text-white font-mono-num text-[10px] font-bold">
                      {p.promptId}
                    </span>
                  )}
                  <span className="font-mono-num text-[10px] text-[#5F6368]">{dayOf(p.createdAt)}</span>
                  <span className="font-mono-num text-[10px] text-[#9AA0A6] truncate max-w-[220px]">{p.slug}</span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {p.commitSha && (
                    <a
                      href={`https://github.com/duykhang68/pinnote/commit/${p.commitSha}`}
                      target="_blank"
                      rel="noreferrer"
                      className="min-h-[28px] px-2 bg-white hover:border-[#4285F4] hover:text-[#4285F4] text-[#202124] border border-[#DADCE0] font-mono-num text-[10px] font-bold inline-flex items-center gap-1"
                    >
                      <GitCommit className="w-3 h-3" />
                      <span>{p.commitSha.slice(0, 7)}</span>
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => void openPost(p.slug)}
                    disabled={openingSlug === p.slug}
                    className="min-h-[28px] px-2.5 bg-[#137333] hover:bg-[#202124] text-white font-mono-num text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-60"
                  >
                    {openingSlug === p.slug
                      ? <Check className="w-3 h-3" />
                      : <Terminal className="w-3 h-3" />}
                    <span>{isVi ? 'Đọc nhật kí' : 'Read journal'}</span>
                  </button>
                </div>
              </div>

              <h3 className="m-0 text-[13px] font-bold leading-snug text-[#202124]">{p.title}</h3>
              {p.summary && (
                <p className="m-0 text-[11px] leading-relaxed text-[#5F6368] line-clamp-3">{p.summary}</p>
              )}

              <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-[#DADCE0]">
                {p.tags.map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setCategory((CATEGORIES.find((c) => c.key === t)?.key ?? 'ALL') as (typeof CATEGORIES)[number]['key'])}
                    className="px-1.5 py-0.5 border border-[#DADCE0] bg-[#F8F9FA] hover:border-[#137333] hover:text-[#137333] font-mono-num text-[10px] font-bold text-[#5F6368] cursor-pointer"
                  >
                    {tagLabel(t)}
                  </button>
                ))}
                {p.author && (
                  <span className="ml-auto font-mono-num text-[10px] text-[#9AA0A6] truncate max-w-[180px]">
                    {p.author}
                  </span>
                )}
              </div>
            </article>
          ))
        )}
      </div>

      <p className="font-mono-num text-[10px] text-[#9AA0A6]">
        {isVi
          ? `Nguồn: D1 pinnotedb · bảng internal_techblog_posts · đọc ${posts.length} bài`
          : `Source: D1 pinnotedb · internal_techblog_posts table · reading ${posts.length} posts`}
      </p>
    </div>
  );
};
