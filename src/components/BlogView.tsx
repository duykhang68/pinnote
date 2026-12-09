import React, { useMemo } from 'react';
import { ArrowLeft, ArrowRight, CalendarDays, Feather, Pin, Tag } from 'lucide-react';
import type { TechBlogPostEntry } from '../types/admin';
import { MarkdownRenderer } from './MarkdownRenderer';
import { ogImageForSlug } from '../lib/ogImages';

interface BlogViewProps {
  posts: TechBlogPostEntry[];
  /** Cụm slug khi đang đọc một bài; null = trang danh sách. */
  slug: string | null;
  onOpenPost: (slug: string) => void;
  onBackToList: () => void;
  onBackToWorkspace: () => void;
  onOpenFeatures?: () => void;
}

/** Chuỗi song ngữ: tiếng Việt trên (chính), English ngay dưới nhỏ hơn. */
const Bi: React.FC<{ vi: string; en: string; viClassName?: string }> = ({ vi, en, viClassName }) => (
  <span className="block">
    <span className={`block ${viClassName ?? ''}`}>{vi}</span>
    <span className="block text-[11px] font-medium leading-snug text-[#444746]">{en}</span>
  </span>
);

/**
 * Trang Blog công khai của PinNote (`/blog`, `/blog/<slug>`).
 * Chỉ bài đã đăng và tới hạn mới xuất hiện; tiêu đề/tóm tắt luôn theo cặp
 * VI trên · EN dưới. Thân bài render Markdown: bản VI đầy đủ, bản EN (nếu có)
 * hiển thị ngay dưới với cỡ chữ nhỏ hơn dưới tiêu đề phân cách English.
 */
export const BlogView: React.FC<BlogViewProps> = ({ posts, slug, onOpenPost, onBackToList, onBackToWorkspace, onOpenFeatures }) => {
  const sorted = useMemo(
    () =>
      [...posts].sort(
        (a, b) => Number(b.featured) - Number(a.featured) || b.publishDate.localeCompare(a.publishDate)
      ),
    [posts]
  );

  const activePost = slug ? sorted.find((p) => p.slug === slug) ?? null : null;

  if (slug && !activePost) {
    return (
      <div className="bg-white border border-[#202124] p-6 text-center space-y-3">
        <div className="font-mono-num text-[11px] font-bold text-[#B06000]">404 · KHÔNG TÌM THẤY BÀI VIẾT</div>
        <h1 className="m-0 text-base font-bold text-[#202124]">Bài viết này chưa được đăng hoặc không tồn tại</h1>
        <p className="m-0 text-xs text-[#5F6368] leading-relaxed">
          This post is not published yet or does not exist.
          <span className="block">Quay lại danh sách blog để xem các bài đã đăng.</span>
          <span className="block text-[10px] text-[#444746]">Back to the blog index to browse published posts.</span>
        </p>
        <button
          type="button"
          onClick={onBackToList}
          className="min-h-[44px] px-4 bg-[#202124] text-white text-xs font-bold cursor-pointer"
        >
          Về danh sách blog · Back to blog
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
            <div className="min-w-0">
              <div className="flex items-center gap-2 font-mono-num text-[10px] text-[#5F6368]">
                <Feather className="w-3.5 h-3.5 text-[#137333]" />
                <span className="font-bold text-[#4285F4]">/blog</span>
                <span>·</span>
                <span>TECH BLOG</span>
              </div>
              <Bi
                vi="Nhật ký kỹ thuật PinNote"
                en="The PinNote technical journal"
                viClassName="mt-1 text-[20px] sm:text-[24px] font-bold leading-snug tracking-tight text-[#202124]"
              />
              <p className="m-0 mt-1 text-xs leading-relaxed text-[#5F6368]">
                Câu chuyện phía sau code: chẩn đoán lỗi thật, quyết định kiến trúc và bài học vận hành PinNote — viết bằng tiếng Việt trước, dịch sang English ngay trong bài.
                <span className="block text-[10px] text-[#444746]">Stories behind the code: real debugging sessions, architecture decisions, and operating lessons — written in Vietnamese first, with the English translation inside each post.</span>
              </p>
            </div>
            <button
              type="button"
              onClick={onBackToWorkspace}
              className="min-h-[44px] px-3 bg-white hover:border-[#4285F4] hover:text-[#4285F4] text-[#202124] border border-[#DADCE0] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>
                Workspace
                <span className="block text-[9px] font-medium opacity-80">Ghi chú của bạn</span>
              </span>
            </button>
          </div>

          <div className="px-4 sm:px-5 pb-4 space-y-2.5">
            <p className="m-0 text-xs leading-relaxed text-[#3C4043]">
              Tìm một <strong>app thích hợp với iPhone Duo</strong>? Khám phá quy trình ghi chú hai màn hình 780px của PinNote — một <strong>app ghi chú cho iPhone DUO</strong> soạn bên trái, xem trước bên phải, lưu tức thì — và vì sao <strong>ứng dụng note cho DUO iPhone</strong> lại giúp bạn ghi nhanh hơn mà không chuyển qua lại.
              <span className="block text-[10.5px] leading-relaxed text-[#444746]">
                Looking for an app suited to iPhone Duo? Explore PinNote's 780px dual-screen workflow — a note app for iPhone DUO that writes on the left, previews on the right, and saves instantly, and why a notes app for DUO iPhone keeps you faster without context-switching.
              </span>
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={onBackToWorkspace}
                className="min-h-[44px] px-4 bg-[#137333] hover:bg-[#0F5C28] text-white text-xs font-bold cursor-pointer"
              >
                Mở Workspace trên iPhone Duo
                <span className="block text-[9px] font-medium opacity-90">Open the Workspace on iPhone Duo · 780px / 390px</span>
              </button>
              {onOpenFeatures && (
                <button
                  type="button"
                  onClick={onOpenFeatures}
                  className="min-h-[44px] px-3 bg-white border border-[#4285F4] text-[#4285F4] text-xs font-bold cursor-pointer"
                >
                  Khám phá iPhone Duo 780px
                  <span className="block text-[9px] font-medium opacity-80">Explore dual-screen features</span>
                </button>
              )}
            </div>
          </div>
        </section>

        {sorted.length === 0 ? (
          <div className="bg-white border border-[#DADCE0] p-6 text-center text-xs text-[#5F6368]">
            Chưa có bài viết nào được đăng. Hãy quay lại sau!
            <span className="block text-[10px] text-[#444746]">No posts published yet. Check back soon!</span>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {sorted.map((post) => (
              <article
                key={post.id}
                className="bg-white border border-[#DADCE0] hover:border-[#202124] transition-colors p-4 space-y-2 flex flex-col"
              >
                {(post.coverImage || ogImageForSlug(post.slug)) && (
                  <button
                    type="button"
                    onClick={() => onOpenPost(post.slug)}
                    className="block w-full aspect-[1200/630] overflow-hidden border border-[#DADCE0] cursor-pointer shrink-0"
                    aria-label={`Đọc bài: ${post.titleVi} · Read: ${post.titleEn || post.titleVi}`}
                  >
                    <img
                      src={post.coverImage || ogImageForSlug(post.slug)}
                      alt={post.titleEn ? `${post.titleVi} · ${post.titleEn}` : post.titleVi}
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
                      <Pin className="w-3 h-3" /> NỔI BẬT · FEATURED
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
                  aria-label={`Đọc bài: ${post.titleVi} · Read: ${post.titleEn || post.titleVi}`}
                >
                  <span className="block text-[16px] font-bold leading-snug text-[#202124] hover:underline">{post.titleVi}</span>
                  {post.titleEn && (
                    <span className="block mt-0.5 text-[12px] font-medium leading-snug text-[#444746]">{post.titleEn}</span>
                  )}
                </button>
                {post.excerptVi && (
                  <p className="m-0 text-xs leading-relaxed text-[#3C4043]">
                    {post.excerptVi}
                    {post.excerptEn && <span className="block mt-0.5 text-[10.5px] leading-relaxed text-[#444746]">{post.excerptEn}</span>}
                  </p>
                )}
                <div className="mt-auto pt-1">
                  <button
                    type="button"
                    onClick={() => onOpenPost(post.slug)}
                    className="min-h-[40px] px-3 bg-[#137333] hover:bg-[#0F5C28] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    Đọc bài · Read
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    );
  }

  const post = activePost;
  return (
    <article className="bg-white border border-[#202124]">
      <div className="h-[3px] w-full bg-[#137333]" />
      <div className="p-4 sm:p-6 space-y-4">
        <button
          type="button"
          onClick={onBackToList}
          className="min-h-[40px] px-2.5 -ml-2.5 inline-flex items-center gap-1.5 text-xs font-bold text-[#137333] hover:underline cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Tất cả bài viết · All posts
        </button>

        <header className="space-y-1.5 border-b-2 border-[#202124] pb-4">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-[#5F6368]">
            <span className="inline-flex items-center gap-1 font-mono-num tabular-nums">
              <CalendarDays className="w-3 h-3" /> {post.publishDate}
            </span>
            <span>
              Tác giả · By <strong className="text-[#202124]">{post.author}</strong>
            </span>
            <span className="font-mono-num">/blog/{post.slug}</span>
          </div>
          <h1 className="m-0 text-[22px] sm:text-[28px] font-bold leading-[1.25] tracking-tight text-[#202124]">{post.titleVi}</h1>
          {post.titleEn && (
            <div className="text-[14px] sm:text-[16px] font-medium leading-snug text-[#444746]">{post.titleEn}</div>
          )}
          {post.tags.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {post.tags.map((tag) => (
                <span key={tag} className="inline-flex items-center gap-1 px-2 py-0.5 bg-[#F8F9FA] border border-[#DADCE0] font-mono-num text-[10px] text-[#3C4043]">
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
              alt={post.titleEn ? `${post.titleVi} · ${post.titleEn}` : post.titleVi}
              width={1200}
              height={630}
              className="block w-full aspect-[1200/630] object-cover"
            />
          </figure>
        )}

        {post.excerptVi && (
          <div className="border-l-[3px] border-l-[#137333] bg-[#F8F9FA] px-3 py-2.5 space-y-1">
            <p className="m-0 text-sm leading-relaxed text-[#202124]">{post.excerptVi}</p>
            {post.excerptEn && <p className="m-0 text-[11.5px] leading-relaxed text-[#444746]">{post.excerptEn}</p>}
          </div>
        )}

        <MarkdownRenderer content={post.bodyVi} />

        {post.bodyEn ? (
          <section className="border-t-2 border-[#DADCE0] pt-4 space-y-2" aria-label="English version">
            <div className="font-mono-num text-[10px] font-bold uppercase tracking-wider text-[#5F6368]">
              English version
              <span className="block normal-case tracking-normal">Bản dịch English — nội dung gốc là tiếng Việt phía trên.</span>
            </div>
            <div className="text-[13px] leading-relaxed text-[#3C4043]">
              <MarkdownRenderer content={post.bodyEn} />
            </div>
          </section>
        ) : (
          <p className="m-0 border-t border-[#DADCE0] pt-3 text-[11px] text-[#444746]">
            Bản English của bài này đang được dịch — nội dung tiếng Việt phía trên là bản đầy đủ.
            <span className="block text-[10px]">The English version of this post is being translated — the Vietnamese text above is the complete version.</span>
          </p>
        )}

        <div className="border-t border-[#DADCE0] pt-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onBackToWorkspace}
            className="min-h-[44px] px-4 bg-[#137333] hover:bg-[#0F5C28] text-white text-xs font-bold cursor-pointer"
          >
            Mở Workspace trên iPhone Duo
            <span className="block text-[9px] font-medium opacity-90">Open the Workspace · 780px / 390px</span>
          </button>
          <button
            type="button"
            onClick={onBackToList}
            className="min-h-[44px] px-3 bg-[#202124] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Tất cả bài viết · All posts
          </button>
          {post.id === 'blog-techblog1' && (
          <a
            href={`/techblog1.md`}
            target="_blank"
            rel="noreferrer"
            className="min-h-[44px] px-3 bg-white border border-[#DADCE0] text-[#202124] text-[11px] font-semibold inline-flex items-center cursor-pointer"
          >
            Bản Markdown thô · Raw Markdown
          </a>
          )}
          </div>
        </div>
      </div>
    </article>
  );
};
