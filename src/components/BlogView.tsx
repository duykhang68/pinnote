import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, CalendarDays, ChevronDown, Feather, List, Pin, Tag } from 'lucide-react';
import type { TechBlogPostEntry } from '../types/admin';
import type { SupportedLocale } from '../data/seoContent';
import { MarkdownRenderer } from './MarkdownRenderer';
import { ogImageForSlug } from '../lib/ogImages';
import { parseLinesWithContext } from '../lib/markdownEngine';
import { preloadPostBody, resolvePostBody } from '../lib/blogBodies';
import { slugifyHeading, smartJumpToId, useSmartJumpExpand } from '../lib/smartJump';

interface BlogViewProps {
  posts: TechBlogPostEntry[];
  /** Cụm slug khi đang đọc một bài; null = trang danh sách. */
  slug: string | null;
  locale?: SupportedLocale;
  onOpenPost: (slug: string) => void;
  onBackToList: () => void;
  onBackToWorkspace: () => void;
  onOpenFeatures?: () => void;
}

interface TocHeading {
  id: string;
  level: 2 | 3;
  text: string;
}

/**
 * Extracts H2/H3 headings from Markdown using the exact same deduplication
 * algorithm as `MarkdownRenderer` so smart-jump targets match 1:1.
 */
function extractMarkdownToc(markdown: string): TocHeading[] {
  if (!markdown.trim()) return [];
  const parsed = parseLinesWithContext(markdown);
  const usedHeadingIds = new Map<string, number>();
  const headings: TocHeading[] = [];

  for (const line of parsed) {
    if (line.type !== 'h1' && line.type !== 'h2' && line.type !== 'h3') continue;
    const base = slugifyHeading(line.body);
    const count = usedHeadingIds.get(base) ?? 0;
    usedHeadingIds.set(base, count + 1);
    const id = count === 0 ? base : `${base}-${count + 1}`;
    if (line.type === 'h2' || line.type === 'h3') {
      headings.push({
        id,
        level: line.type === 'h2' ? 2 : 3,
        text: line.body.replace(/[*_`[\]]/g, '').trim(),
      });
    }
  }

  return headings;
}

/**
 * Tách Markdown thành các khối cách nhau bằng dòng trống, không tách bên
 * trong code fence. Bài VI/EN của repo được viết theo cặp khối 1:1 nên
 * ghép theo chỉ số khối sẽ đặt mỗi đoạn EN ngay dưới đoạn VI tương ứng.
 */
function splitMarkdownBlocks(markdown: string): string[] {
  const blocks: string[] = [];
  let current: string[] = [];
  let inFence = false;
  for (const line of markdown.split('\n')) {
    if (line.trim().startsWith('```')) {
      inFence = !inFence;
      current.push(line);
      continue;
    }
    if (!inFence && !line.trim()) {
      if (current.length > 0) {
        blocks.push(current.join('\n'));
        current = [];
      }
      continue;
    }
    current.push(line);
  }
  if (current.length > 0) blocks.push(current.join('\n'));
  return blocks;
}

/**
 * Ghép thân bài song ngữ sóng đôi: mỗi khối tiếng Việt kèm ngay bên dưới
 * khối tiếng Anh tương ứng. Chỉ ghép khi hai bản khớp số khối 1:1; lệch
 * cấu trúc thì nối toàn văn EN sau VI để không ghép sai cặp đoạn.
 */
function interleaveBilingualBody(bodyVi: string, bodyEn: string): string {
  if (!bodyEn.trim()) return bodyVi;
  if (!bodyVi.trim()) return bodyEn;
  const viBlocks = splitMarkdownBlocks(bodyVi);
  const enBlocks = splitMarkdownBlocks(bodyEn);
  if (viBlocks.length !== enBlocks.length) {
    return `${bodyVi.trim()}\n\n---\n\n${bodyEn.trim()}`;
  }
  const merged: string[] = [];
  for (let i = 0; i < viBlocks.length; i += 1) {
    merged.push(viBlocks[i], enBlocks[i]);
  }
  return merged.join('\n\n');
}

/**
 * Trang Blog công khai của PinNote (`/blog`, `/blog/<slug>`).
 * Song ngữ sóng đôi trong chính bài viết: tiêu đề, excerpt và từng khối
 * nội dung hiển thị bản tiếng Việt rồi ngay bên dưới là bản tiếng Anh
 * tương ứng — không phụ thuộc nút chuyển ngôn ngữ toàn site. Bài thiếu
 * bản EN thì chỉ hiện bản VI như trước.
 */
export const BlogView: React.FC<BlogViewProps> = ({
  posts,
  slug,
  // Ngôn ngữ toàn site không còn quyết định ngôn ngữ bài blog: bài luôn
  // hiển thị song đôi VI→EN. Prop giữ lại để tương thích với phía App truyền vào.
  locale: _locale = 'vi',
  onOpenPost,
  onBackToList,
  onBackToWorkspace,
  onOpenFeatures,
}) => {
  const t = (vi: string, en: string) => (_locale === 'vi' ? vi : en);

  const [duoIntroOpen, setDuoIntroOpen] = useState(false);
  const [tocOpen, setTocOpen] = useState(false);

  const duoIntroRef = useRef<HTMLElement | null>(null);
  const tocRef = useRef<HTMLElement | null>(null);

  useSmartJumpExpand('blog-iphone-duo-intro', () => setDuoIntroOpen(true), duoIntroRef);
  useSmartJumpExpand('blog-toc', () => setTocOpen(true), tocRef);

  useEffect(() => {
    setTocOpen(false);
  }, [slug]);

  const sorted = useMemo(
    () =>
      [...posts].sort(
        (a, b) => Number(b.featured) - Number(a.featured) || b.publishDate.localeCompare(a.publishDate)
      ),
    [posts]
  );

  const activePost = slug ? sorted.find((p) => p.slug === slug) ?? null : null;

  // Tier-2 bodies: seed posts ship metadata-only in the main bundle; their
  // .md bodies load here per (slug, lang). Inline bodies (admin overrides)
  // are used synchronously with no loading state.
  const [resolvedBodies, setResolvedBodies] = useState<{ vi: string; en: string } | null>(null);
  useEffect(() => {
    if (!activePost) {
      setResolvedBodies(null);
      return;
    }
    if (activePost.bodyVi.trim() || activePost.bodyEn.trim()) {
      setResolvedBodies({ vi: activePost.bodyVi, en: activePost.bodyEn });
      return;
    }
    let cancelled = false;
    setResolvedBodies(null);
    void Promise.all([resolvePostBody(activePost, 'vi'), resolvePostBody(activePost, 'en')]).then(([vi, en]) => {
      if (!cancelled) setResolvedBodies({ vi, en });
    });
    return () => {
      cancelled = true;
    };
  }, [activePost]);
  const activeBodyVi = resolvedBodies?.vi ?? activePost?.bodyVi ?? '';
  const activeBodyEn = resolvedBodies?.en ?? activePost?.bodyEn ?? '';
  const bodyLoading = !!activePost && !activeBodyVi && !activeBodyEn;

  // Thân bài song đôi render theo từng cặp khối để tô mực riêng cho bản
  // VI (Forest Primary #1B4332 theo Brand Identity). Heading VI trong các
  // bài hiện có đều duy nhất nên id khi render từng khối vẫn khớp mục lục.
  const bilingualBlocks = useMemo(() => {
    if (!activePost || !activeBodyEn.trim() || !activeBodyVi.trim()) return null;
    const viBlocks = splitMarkdownBlocks(activeBodyVi);
    const enBlocks = splitMarkdownBlocks(activeBodyEn);
    if (viBlocks.length !== enBlocks.length) return null;
    return viBlocks.map((vi, i) => ({ vi, en: enBlocks[i] }));
  }, [activePost, activeBodyVi, activeBodyEn]);

  const activeBody = useMemo(() => {
    if (!activePost) return '';
    return interleaveBilingualBody(activeBodyVi, activeBodyEn);
  }, [activePost, activeBodyVi, activeBodyEn]);

  // Mục lục lấy từ bản VI để không nhân đôi mục EN; id heading VI trong
  // bản ghép giữ nguyên thứ tự như khi render riêng bản VI.
  const tocHeadings = useMemo(
    () => extractMarkdownToc(activeBodyVi),
    [activeBodyVi]
  );

  if (slug && !activePost) {
    return (
      <div className="bg-white border border-[#202124] p-6 text-center space-y-3">
        <div className="font-mono-num text-[11px] font-bold text-[#B06000]">
          {t('404 · KHÔNG TÌM THẤY BÀI VIẾT', '404 · POST NOT FOUND')}
        </div>
        <h1 className="m-0 text-base font-bold text-[#202124]">
          {t(
            'Bài viết này chưa được đăng hoặc không tồn tại',
            'This post is not published yet or does not exist'
          )}
        </h1>
        <p className="m-0 text-xs text-[#5F6368] leading-relaxed">
          {t(
            'Quay lại danh sách blog để xem các bài đã đăng.',
            'Return to the blog index to browse published posts.'
          )}
        </p>
        <button
          type="button"
          onClick={onBackToList}
          className="min-h-[44px] px-4 bg-[#202124] text-white text-xs font-bold cursor-pointer"
        >
          {t('Về danh sách blog', 'Back to blog')}
        </button>
      </div>
    );
  }

  if (!activePost) {
    return (
      <div className="space-y-4">
        <section className="bg-white border border-[#202124]">
          <div className="h-[3px] w-full bg-[#137333]" />
          <div className="p-4 sm:p-5 space-y-2 flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 font-mono-num text-[10px] text-[#5F6368]">
                <Feather className="w-3.5 h-3.5 text-[#137333]" />
                <span className="font-bold text-[#4285F4]">/blog</span>
                <span>·</span>
                <span>{t('NHẬT KÝ KỸ THUẬT', 'TECH BLOG')}</span>
              </div>
              <h1 className="m-0 mt-1 text-[20px] sm:text-[24px] font-bold leading-snug tracking-tight text-[#202124]">
                {t('Nhật ký kỹ thuật PinNote', 'The PinNote technical journal')}
              </h1>
              <p className="m-0 mt-1 text-xs leading-relaxed text-[#5F6368]">
                {t(
                  'Câu chuyện phía sau code: chẩn đoán lỗi thật, quyết định kiến trúc và bài học vận hành PinNote.',
                  'Stories behind the code: real debugging sessions, architecture decisions, and PinNote operating lessons.'
                )}
              </p>
            </div>
            <button
              type="button"
              onClick={onBackToWorkspace}
              className="min-h-[44px] px-3 bg-white hover:border-[#4285F4] hover:text-[#4285F4] text-[#202124] border border-[#DADCE0] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{t('Mở Workspace', 'Open Workspace')}</span>
            </button>
          </div>

          <section
            id="blog-iphone-duo-intro"
            ref={duoIntroRef}
            className="border-t border-[#DADCE0]"
          >
            <button
              type="button"
              onClick={() => setDuoIntroOpen((prev) => !prev)}
              aria-expanded={duoIntroOpen}
              aria-controls="blog-iphone-duo-intro-panel"
              className="w-full min-h-[44px] px-4 sm:px-5 py-2.5 bg-[#F8F9FA] hover:bg-[#F1F3F4] flex items-center justify-between gap-2 text-left cursor-pointer"
            >
              <span className="text-xs font-bold text-[#202124]">
                {t(
                  'Quy trình ghi chú hai màn hình iPhone Duo (780px)',
                  'iPhone Duo (780px) dual-screen note workflow'
                )}
              </span>
              <ChevronDown
                className={`w-4 h-4 text-[#5F6368] shrink-0 transition-transform ${
                  duoIntroOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {duoIntroOpen && (
              <div
                id="blog-iphone-duo-intro-panel"
                className="px-4 sm:px-5 py-3.5 border-t border-[#DADCE0] space-y-2.5"
              >
                <p className="m-0 text-xs leading-relaxed text-[#3C4043]">
                  {t(
                    'Tìm một app thích hợp với iPhone Duo? Khám phá quy trình ghi chú hai màn hình 780px của PinNote — soạn bên trái, xem trước bên phải, lưu tức thì mà không phải chuyển qua lại.',
                    "Looking for an app suited to iPhone Duo? Explore PinNote's 780px dual-screen workflow — write on the left, preview on the right, and save instantly without context-switching."
                  )}
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={onBackToWorkspace}
                    className="min-h-[40px] px-4 bg-[#137333] hover:bg-[#0F5C28] text-white text-xs font-bold cursor-pointer"
                  >
                    {t('Mở Workspace trên iPhone Duo', 'Open Workspace on iPhone Duo')}
                  </button>
                  {onOpenFeatures && (
                    <button
                      type="button"
                      onClick={onOpenFeatures}
                      className="min-h-[40px] px-3 bg-white border border-[#4285F4] text-[#4285F4] text-xs font-bold cursor-pointer"
                    >
                      {t('Khám phá iPhone Duo 780px', 'Explore iPhone Duo 780px')}
                    </button>
                  )}
                </div>
              </div>
            )}
          </section>
        </section>

        {sorted.length === 0 ? (
          <div className="bg-white border border-[#DADCE0] p-6 text-center text-xs text-[#5F6368]">
            {t('Chưa có bài viết nào được đăng. Hãy quay lại sau!', 'No posts published yet. Check back soon!')}
          </div>
        ) : (
          <div id="blog-posts" className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {sorted.map((post) => {
              const title = post.titleVi || post.titleEn;
              const titleEn = post.titleEn && post.titleEn !== post.titleVi ? post.titleEn : '';
              return (
                <article
                  key={post.id}
                  onPointerEnter={() => preloadPostBody(post)}
                  onFocus={() => preloadPostBody(post)}
                  className="bg-white border border-[#DADCE0] hover:border-[#202124] transition-colors p-4 space-y-2 flex flex-col"
                >
                  {(post.coverImage || ogImageForSlug(post.slug)) && (
                    <button
                      type="button"
                      onClick={() => onOpenPost(post.slug)}
                      className="block w-full aspect-[1200/630] overflow-hidden border border-[#DADCE0] cursor-pointer shrink-0"
                      aria-label={t(`Đọc bài: ${title}`, `Read post: ${title}`)}
                    >
                      <img
                        src={post.coverImage || ogImageForSlug(post.slug)}
                        alt={title}
                        width={1200}
                        height={630}
                        loading="lazy"
                        className="h-full w-full object-cover"
                      />
                    </button>
                  )}
                  <div className="flex flex-wrap items-center gap-2 text-[10px] text-[#5F6368]">
                    {post.featured && (
                      <span className="inline-flex items-center gap-1 font-bold text-[#137333]">
                        <Pin className="w-3 h-3" /> {t('NỔI BẬT', 'FEATURED')}
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1 font-mono-num tabular-nums">
                      <CalendarDays className="w-3 h-3" /> {post.publishDate}
                    </span>
                    {post.tags.slice(0, 2).map((tag) => (
                      <span key={tag} className="inline-flex items-center gap-0.5 font-mono-num">
                        <Tag className="w-2.5 h-2.5" /> {tag}
                      </span>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenPost(post.slug)}
                    className="text-left cursor-pointer min-w-0"
                    aria-label={t(`Đọc bài: ${title}`, `Read post: ${title}`)}
                  >
                    <span className="block text-[16px] font-bold leading-snug text-[#1B4332] hover:underline">
                      {title}
                    </span>
                    {titleEn && (
                      <span className="block text-[13px] font-semibold leading-snug text-[#5F6368] hover:underline">
                        {titleEn}
                      </span>
                    )}
                  </button>
                  {(post.excerptVi || post.excerptEn) && (
                    <div className="space-y-1">
                      {post.excerptVi && (
                        <p className="m-0 text-xs leading-relaxed text-[#1B4332]">{post.excerptVi}</p>
                      )}
                      {post.excerptEn && post.excerptEn !== post.excerptVi && (
                        <p className="m-0 text-xs leading-relaxed text-[#5F6368]">{post.excerptEn}</p>
                      )}
                    </div>
                  )}
                  <div className="mt-auto pt-1">
                    <button
                      type="button"
                      onClick={() => onOpenPost(post.slug)}
                      className="min-h-[40px] px-3 bg-[#137333] hover:bg-[#0F5C28] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      {t('Đọc bài', 'Read post')}
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  const post = activePost;
  const postTitle = post.titleVi || post.titleEn;
  const postTitleEn = post.titleEn && post.titleEn !== post.titleVi ? post.titleEn : '';
  const isMissingEnBody = !bodyLoading && !activeBodyEn.trim();
  const missingEnNoticeVi =
    'Bản tiếng Anh của bài này đang được biên dịch — toàn văn tiếng Việt hiển thị bên dưới.';
  const missingEnNoticeEn =
    'The English translation of this post is in progress — showing the complete Vietnamese version below.';

  return (
    <article className="bg-white border border-[#202124] min-h-[calc(100dvh+200px)]">
      <div className="h-[3px] w-full bg-[#137333]" />
      <div className="p-4 sm:p-6 space-y-4">
        <button
          type="button"
          onClick={onBackToList}
          className="min-h-[40px] px-2.5 -ml-2.5 inline-flex items-center gap-1.5 text-xs font-bold text-[#137333] hover:underline cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          {t('Tất cả bài viết', 'All posts')}
        </button>

        <header className="space-y-1.5 border-b-2 border-[#202124] pb-4">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-[#5F6368]">
            <span className="inline-flex items-center gap-1 font-mono-num tabular-nums">
              <CalendarDays className="w-3 h-3" /> {post.publishDate}
            </span>
            <span>
              {t('Tác giả', 'By')} <strong className="text-[#202124]">{post.author}</strong>
            </span>
            <span className="font-mono-num">/blog/{post.slug}</span>
          </div>
          <h1 className="m-0 text-[22px] sm:text-[28px] font-bold leading-[1.25] tracking-tight text-[#1B4332]">
            {postTitle}
          </h1>
          {postTitleEn && (
            <p className="m-0 text-[15px] sm:text-[18px] font-semibold leading-[1.35] text-[#5F6368]">
              {postTitleEn}
            </p>
          )}
          {post.tags.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {post.tags.map((tag) => (
                <span
                  key={tag}
                  className="inline-flex items-center gap-1 px-2 py-0.5 bg-[#F8F9FA] border border-[#DADCE0] font-mono-num text-[10px] text-[#3C4043]"
                >
                  <Tag className="w-2.5 h-2.5" /> {tag}
                </span>
              ))}
            </div>
          )}
        </header>

        {(post.coverImage || ogImageForSlug(post.slug)) && (
          <figure className="m-0 border border-[#DADCE0]">
            <img
              src={post.coverImage || ogImageForSlug(post.slug)}
              alt={postTitle}
              width={1200}
              height={630}
              decoding="async"
              fetchPriority="high"
              className="block w-full aspect-[1200/630] object-cover"
            />
          </figure>
        )}

        {(post.excerptVi || post.excerptEn) && (
          <div className="border-l-[3px] border-l-[#137333] bg-[#F8F9FA] px-3 py-2.5 space-y-1.5">
            {post.excerptVi && (
              <p className="m-0 text-sm leading-relaxed text-[#1B4332]">{post.excerptVi}</p>
            )}
            {post.excerptEn && post.excerptEn !== post.excerptVi && (
              <p className="m-0 text-sm leading-relaxed text-[#5F6368]">{post.excerptEn}</p>
            )}
          </div>
        )}

        {tocHeadings.length > 0 && (
          <section
            id="blog-toc"
            ref={tocRef}
            className="border border-[#DADCE0] bg-[#F8F9FA]"
            aria-label={t('Mục lục bài viết', 'Table of contents')}
          >
            <button
              type="button"
              onClick={() => setTocOpen((prev) => !prev)}
              aria-expanded={tocOpen}
              aria-controls="blog-toc-panel"
              className="w-full min-h-[40px] px-3 py-2 flex items-center justify-between gap-2 text-left hover:bg-[#F1F3F4] cursor-pointer"
            >
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#202124]">
                <List className="w-3.5 h-3.5 text-[#137333]" />
                <span>
                  {t('Mục lục bài viết', 'Table of contents')} ({tocHeadings.length})
                </span>
              </span>
              <ChevronDown
                className={`w-4 h-4 text-[#5F6368] shrink-0 transition-transform ${
                  tocOpen ? 'rotate-180' : ''
                }`}
              />
            </button>
            {tocOpen && (
              <nav
                id="blog-toc-panel"
                className="border-t border-[#DADCE0] bg-white px-3 py-2.5 space-y-1"
              >
                {tocHeadings.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => smartJumpToId(item.id, { updateHash: true })}
                    className={`block w-full text-left text-xs text-[#202124] hover:text-[#137333] hover:underline py-1 cursor-pointer ${
                      item.level === 3 ? 'pl-4 text-[#5F6368]' : 'font-semibold'
                    }`}
                  >
                    {item.text}
                  </button>
                ))}
              </nav>
            )}
          </section>
        )}

        {isMissingEnBody && (
          <div className="m-0 px-3 py-2 bg-[#F8F9FA] border border-[#DADCE0] text-[11px] text-[#444746] space-y-0.5">
            <p className="m-0">{missingEnNoticeVi}</p>
            <p className="m-0">{missingEnNoticeEn}</p>
          </div>
        )}

        {/* PRM-165: cap prose measure on wide screens so lines stay readable. */}
        <div className="max-w-[75ch]">
          {bodyLoading ? (
            <div aria-busy="true" className="min-h-[640px] space-y-2">
              <div className="h-[18px] w-2/3 bg-[#F1F3F4]" />
              <div className="h-[14px] w-full bg-[#F8F9FA]" />
              <div className="h-[14px] w-5/6 bg-[#F8F9FA]" />
              <div className="h-[14px] w-3/4 bg-[#F8F9FA]" />
            </div>
          ) : bilingualBlocks ? (
            <div className="space-y-3">
              {bilingualBlocks.map((pair, i) => (
                <React.Fragment key={i}>
                  <MarkdownRenderer content={pair.vi} inkClassName="text-[#1B4332]" prose="blog" />
                  <MarkdownRenderer content={pair.en} prose="blog" />
                </React.Fragment>
              ))}
            </div>
          ) : (
            <MarkdownRenderer content={activeBody} prose="blog" />
          )}
        </div>

        <div className="border-t border-[#DADCE0] pt-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onBackToWorkspace}
              className="min-h-[44px] px-4 bg-[#137333] hover:bg-[#0F5C28] text-white text-xs font-bold cursor-pointer"
            >
              {t('Mở Workspace trên iPhone Duo', 'Open Workspace on iPhone Duo')}
            </button>
            <button
              type="button"
              onClick={onBackToList}
              className="min-h-[44px] px-3 bg-[#202124] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              {t('Tất cả bài viết', 'All posts')}
            </button>
            {post.id === 'blog-techblog1' && (
              <a
                href="/techblog1.md"
                target="_blank"
                rel="noreferrer"
                className="min-h-[44px] px-3 bg-white border border-[#DADCE0] text-[#202124] text-[11px] font-semibold inline-flex items-center cursor-pointer"
              >
                {t('Bản Markdown thô', 'Raw Markdown')}
              </a>
            )}
          </div>
        </div>
      </div>
    </article>
  );
};
