import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Check,
  Copy,
  Download,
  FileText,
  Lock,
  Printer,
  ShieldCheck,
} from 'lucide-react';
import {
  BILINGUAL_USER_GUIDES,
  USER_GUIDE_ROLE_ORDER,
} from '../data/bilingualUserGuides';
import { requestAuthenticatedGuideDownload } from '../lib/guideDownloadClient';
import type { GoogleUserProfile } from '../lib/googleAuth';
import type { BrandingKitContent } from '../types/admin';
import type {
  BilingualText,
  GuideDownloadAnalyticsSummary,
  GuideDownloadFormat,
  GuideDownloadLogEntry,
  UserGuideRoleId,
} from '../types/userGuide';
import { GoogleSignInButton } from './GoogleSignInButton';
import type { SupportedLocale } from '../data/seoContent';

interface UserGuideViewProps {
  initialRole?: string | null;
  brandingKit: BrandingKitContent;
  googleProfile: GoogleUserProfile | null;
  userPlanTier: string;
  authLoading?: boolean;
  onSignInGoogle: () => void;
  onSelectRolePath: (roleId: UserGuideRoleId) => void;
  onDownloadRecorded: (entry: GuideDownloadLogEntry, analytics: GuideDownloadAnalyticsSummary) => void;
  onOpenBrandingKit: () => void;
  onBackToWorkspace: () => void;
  onToast: (message: string) => void;
  locale?: SupportedLocale;
}

function resolveValidRole(raw?: string | null): UserGuideRoleId {
  const normalized = String(raw || '').trim().toLowerCase();
  if (normalized === 'admin' || normalized === 'paid' || normalized === 'free' || normalized === 'guest') {
    return normalized;
  }
  return 'paid';
}

/**
 * Mandatory Vietnamese–English Bilingual Pairing Primitive:
 * Vietnamese primary line on top, English secondary line directly underneath in a noticeably smaller size.
 */
const BilingualBlock: React.FC<{
  text: BilingualText;
  variant?: 'hero' | 'section' | 'stepTitle' | 'body' | 'label' | 'compact';
  className?: string;
  locale?: SupportedLocale;
}> = ({ text, variant = 'body', className = '', locale = 'vi' }) => {
  const active = locale === 'en' ? text.en : text.vi;
  if (variant === 'hero') {
    return (
      <div className={className}>
        <h1 className="m-0 text-[18px] sm:text-[21px] font-bold leading-snug tracking-tight text-[#202124]">
          {active}
        </h1>
      </div>
    );
  }
  if (variant === 'section') {
    return (
      <div className={className}>
        <h2 className="m-0 text-[15px] sm:text-[16px] font-bold leading-snug text-[#202124]">
          {active}
        </h2>
      </div>
    );
  }
  if (variant === 'stepTitle') {
    return (
      <div className={className}>
        <h3 className="m-0 text-[14px] font-bold leading-snug text-[#202124]">{active}</h3>
      </div>
    );
  }
  if (variant === 'label') {
    return (
      <div className={className}>
        <div className="text-[13px] font-bold leading-snug text-[#202124]">{active}</div>
      </div>
    );
  }
  if (variant === 'compact') {
    return (
      <div className={className}>
        <div className="text-[13px] font-semibold leading-snug text-[#202124]">{active}</div>
      </div>
    );
  }
  return (
    <div className={className}>
      {/* PRM-165: cap long-form measure so wide PC/tablet shells never
          stretch guide prose wall-to-wall. */}
      <p className="m-0 max-w-[75ch] text-[14px] leading-relaxed text-[#202124]">{active}</p>
    </div>
  );
};

export const UserGuideView: React.FC<UserGuideViewProps> = ({
  initialRole,
  brandingKit,
  googleProfile,
  userPlanTier,
  authLoading = false,
  onSignInGoogle,
  onSelectRolePath,
  onDownloadRecorded,
  onOpenBrandingKit,
  onBackToWorkspace,
  onToast,
  locale = 'vi',
}) => {
  const pick = (text: { vi: string; en: string }) => (locale === 'en' ? text.en : text.vi);
  const [activeRole, setActiveRole] = useState<UserGuideRoleId>(() =>
    resolveValidRole(initialRole)
  );
  const [downloadingFormat, setDownloadingFormat] = useState<GuideDownloadFormat | null>(null);
  const [loginGatePrompt, setLoginGatePrompt] = useState(false);
  const [lastReceipt, setLastReceipt] = useState<GuideDownloadLogEntry | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  useEffect(() => {
    if (initialRole) {
      setActiveRole(resolveValidRole(initialRole));
    }
  }, [initialRole]);

  useEffect(() => {
    if (googleProfile && loginGatePrompt) {
      setLoginGatePrompt(false);
    }
  }, [googleProfile, loginGatePrompt]);

  const guide = BILINGUAL_USER_GUIDES[activeRole];

  const handleSwitchRole = (roleId: UserGuideRoleId) => {
    setActiveRole(roleId);
    setLoginGatePrompt(false);
    onSelectRolePath(roleId);
  };

  const handleDownloadGuide = async (format: GuideDownloadFormat) => {
    if (!googleProfile) {
      setLoginGatePrompt(true);
      onToast(pick({ vi: 'Vui lòng đăng nhập Google SSO để tải hướng dẫn.', en: 'Sign in with Google SSO to download.' }));
      return;
    }

    setDownloadingFormat(format);
    try {
      const result = await requestAuthenticatedGuideDownload(
        googleProfile,
        activeRole,
        format,
        userPlanTier
      );
      if (result.ok && result.entry && result.analytics) {
        setLastReceipt(result.entry);
        onDownloadRecorded(result.entry, result.analytics);
        onToast(
          pick({ vi: `Đã tải hướng dẫn (${result.entry.trackingCode}).`, en: `Guide downloaded with tracking code ${result.entry.trackingCode}.` })
        );
      } else {
        onToast(result.errorMessage || pick({ vi: 'Không thể tải tài liệu lúc này.', en: 'Cannot download the document right now.' }));
      }
    } finally {
      setDownloadingFormat(null);
    }
  };

  const handleCopyTrackingCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(true);
      onToast(pick({ vi: `Đã chép mã theo dõi ${code}`, en: `Copied tracking code ${code}` }));
      window.setTimeout(() => setCopiedCode(false), 1500);
    } catch {
      onToast(pick({ vi: `Mã theo dõi: ${code}`, en: `Tracking code: ${code}` }));
    }
  };

  return (
    <div className="space-y-4">
      {/* Branding Kit Masthead — Flat 0px, 4-Color Google Stripe, Zero Shadows, Zero CLS */}
      <section className="bg-white border border-[#202124] divide-y divide-[#DADCE0]">
        <div className="h-[3px] w-full grid grid-cols-4">
          <span className="bg-[#4285F4]" />
          <span className="bg-[#34A853]" />
          <span className="bg-[#FBBC05]" />
          <span className="bg-[#EA4335]" />
        </div>

        <div className="p-4 flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0 flex-1">
            <div className="w-11 h-11 shrink-0 bg-[#4285F4] text-white flex flex-col justify-between">
              <div className="flex-1 flex items-center justify-center font-mono-num text-base font-bold">
                {brandingKit.monogram || 'PN'}
              </div>
              <div className="h-[3px] grid grid-cols-4">
                <span className="bg-[#4285F4]" />
                <span className="bg-[#34A853]" />
                <span className="bg-[#FBBC05]" />
                <span className="bg-[#EA4335]" />
              </div>
            </div>

            <div className="min-w-0 space-y-1">
              <div className="flex items-center gap-2 flex-wrap font-mono-num text-[10px] text-[#5F6368]">
                <span className="font-bold text-[#4285F4]">/user-guide</span>
                <span>·</span>
                <span>{brandingKit.brandName} {brandingKit.versionBadge}</span>
                <span>·</span>
                <span>{pick({ vi: 'TIẾNG VIỆT', en: 'ENGLISH' })}</span>
              </div>
              <BilingualBlock locale={locale}
                variant="hero"
                text={{
                  vi: 'Hệ thống Hướng dẫn Sử dụng Song ngữ PinNote',
                  en: 'PinNote Official Bilingual User Guide System',
                }}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenBrandingKit}
              className="min-h-[44px] px-3 bg-white hover:border-[#4285F4] hover:text-[#4285F4] text-[#202124] border border-[#DADCE0] text-xs font-semibold whitespace-nowrap cursor-pointer"
            >
              {pick({ vi: 'Nhận diện thương hiệu', en: 'Branding Kit' })}
            </button>
            <button
              type="button"
              onClick={onBackToWorkspace}
              className="min-h-[44px] px-3 bg-[#202124] hover:bg-[#3C4043] text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{pick({ vi: 'Không gian làm việc', en: 'Workspace' })}</span>
            </button>
          </div>
        </div>

        {/* Role-Segmented Guide Selector — 4 User Types (Zero Clipping on 390px / 780px / Desktop) */}
        <div
          role="tablist"
          aria-label={pick({ vi: 'Chọn hướng dẫn theo vai trò', en: 'Select User Guide by role' })}
          className="grid grid-cols-2 sm:grid-cols-4 gap-px bg-[#DADCE0]"
        >
          {USER_GUIDE_ROLE_ORDER.map((roleId) => {
            const item = BILINGUAL_USER_GUIDES[roleId];
            const isSelected = activeRole === roleId;
            return (
              <button
                key={roleId}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => handleSwitchRole(roleId)}
                className="relative p-2.5 min-h-[56px] text-left transition-colors cursor-pointer min-w-0"
                style={{
                  backgroundColor: isSelected ? '#FFFFFF' : '#F8F9FA',
                }}
              >
                {isSelected && (
                  <span
                    aria-hidden="true"
                    className="absolute top-0 left-0 right-0 h-[3px]"
                    style={{ backgroundColor: item.accentColor }}
                  />
                )}
                <div className="font-mono-num text-[10px] font-bold leading-snug text-[#5F6368]">
                  {item.badgeCode}
                </div>
                <div className="mt-0.5 text-[13px] font-bold leading-snug text-[#202124]">
                  {locale === 'en' ? item.shortLabel.en : item.shortLabel.vi}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Active Role Guide Overview + Login-Gated Download Strip */}
      <section className="bg-white border border-[#DADCE0] divide-y divide-[#DADCE0]">
        <div className="p-3 sm:p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono-num text-[#5F6368]">
            <span className="font-bold" style={{ color: guide.accentColor === '#FBBC05' ? '#B06000' : guide.accentColor }}>
              {guide.badgeCode}
            </span>
            <span className="text-right">
              <span className="block text-[11px]">{locale === 'en' ? guide.readTime.en : guide.readTime.vi}</span>
            </span>
          </div>

          <BilingualBlock locale={locale} variant="hero" text={guide.audienceTitle} />
          <BilingualBlock locale={locale} variant="body" text={guide.subtitle} />

          {/* Key Capabilities Matrix */}
          <div className="bg-[#F8F9FA] border border-[#DADCE0] p-3 space-y-2">
            <div className="flex items-start gap-1.5">
              <BookOpen className="w-3.5 h-3.5 text-[#4285F4] mt-0.5 shrink-0" />
              <BilingualBlock locale={locale}
                variant="label"
                text={{ vi: 'Nội dung trọng tâm', en: 'Key Takeaways' }}
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {guide.keyCapabilities.map((cap, idx) => (
                <div key={idx} className="bg-white border border-[#DADCE0] p-2.5">
                  <BilingualBlock locale={locale} variant="compact" text={cap} />
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Login-Gated Download & 8-Char Alphanumeric Tracking Bar */}
        <div className="p-4 bg-[#F8F9FA] space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-0.5 min-w-0">
              <div className="flex items-center gap-1.5">
                {googleProfile ? (
                  <ShieldCheck className="w-4 h-4 text-[#34A853] shrink-0" />
                ) : (
                  <Lock className="w-4 h-4 text-[#B06000] shrink-0" />
                )}
                <BilingualBlock locale={locale}
                  variant="label"
                  text={{
                    vi: 'Tải xuống tài liệu ngoại tuyến (Yêu cầu đăng nhập Google SSO)',
                    en: 'Download Offline Guide Bundle (Google SSO Required · Issues 8-Char API Tracking Code)',
                  }}
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={downloadingFormat !== null}
                onClick={() => void handleDownloadGuide('html')}
                className="min-h-[46px] px-3 bg-[#4285F4] hover:bg-[#3367D6] text-white border border-[#4285F4] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-60"
              >
                <Printer className="w-3.5 h-3.5 shrink-0" />
                <span className="text-left leading-tight">
                  <span className="block text-xs font-bold">
                    {downloadingFormat === 'html' ? pick({ vi: 'Đang tạo bản in…', en: 'Generating…' }) : pick({ vi: 'Tải bản in PDF/HTML', en: 'Printable PDF/HTML' })}
                  </span>
                </span>
              </button>
              <button
                type="button"
                disabled={downloadingFormat !== null}
                onClick={() => void handleDownloadGuide('md')}
                className="min-h-[46px] px-3 bg-[#202124] hover:bg-[#3C4043] text-white border border-[#202124] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-60"
              >
                <Download className="w-3.5 h-3.5 shrink-0" />
                <span className="text-left leading-tight">
                  <span className="block text-xs font-bold">
                    {downloadingFormat === 'md' ? pick({ vi: 'Đang xuất…', en: 'Exporting…' }) : pick({ vi: 'Tải Markdown (.md)', en: 'Download Markdown' })}
                  </span>
                </span>
              </button>
            </div>
          </div>

          {/* Unauthenticated Login Gate Prompt */}
          {!googleProfile && (loginGatePrompt ? (
            <div className="bg-white border border-[#B06000] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <BilingualBlock locale={locale}
                variant="compact"
                text={{
                  vi: 'Vui lòng đăng nhập bằng Google SSO để hệ thống cấp mã theo dõi tải tài liệu 8 ký tự và bắt đầu tải xuống.',
                  en: 'Please sign in with Google SSO to receive your unique 8-character alphanumeric download tracking code and start the download.',
                }}
              />
              <div className="shrink-0">
                <GoogleSignInButton
                  onClick={onSignInGoogle}
                  loading={authLoading}
                  compact
                  label={pick({ vi: 'Đăng nhập với Google', en: 'Sign in with Google' })}
                />
              </div>
            </div>
          ) : (
            <div className="bg-white border border-[#DADCE0] px-3 py-2 flex flex-wrap items-center justify-between gap-2">
              <span className="text-[12px] text-[#5F6368]">
                {pick({ vi: 'Đọc trực tuyến miễn phí · Đăng nhập Google SSO để tải bản in hoặc Markdown.', en: 'Free to read online · Sign in with Google SSO to unlock offline downloads.' })}
              </span>
              <GoogleSignInButton
                onClick={onSignInGoogle}
                loading={authLoading}
                compact
                label={pick({ vi: 'Đăng nhập để tải', en: 'Sign in to Download' })}
              />
            </div>
          ))}

          {/* Verified 8-Char Alphanumeric API Download Receipt */}
          {lastReceipt && lastReceipt.guideRole === activeRole && (
            <div className="bg-white border border-[#34A853] p-3 flex flex-wrap items-center justify-between gap-2.5">
              <div className="space-y-0.5 min-w-0">
                <BilingualBlock locale={locale}
                  variant="label"
                  text={{
                    vi: 'Đã xác thực & ghi nhận lượt tải qua API',
                    en: 'Verified API Download Recorded',
                  }}
                />
                <div className="font-mono-num text-[11px] text-[#202124] break-all">
                  {pick({ vi: 'Mã theo dõi:', en: 'Tracking Code:' })} <strong>{lastReceipt.trackingCode}</strong> ·{' '}
                  <span className="text-[#5F6368]">{lastReceipt.downloadUrl}</span>
                </div>
                <div className="font-mono-num text-[10px] text-[#5F6368]">
                  {lastReceipt.userEmail} · {lastReceipt.downloadedAt.slice(0, 19).replace('T', ' ')} UTC
                </div>
              </div>
              <button
                type="button"
                onClick={() => void handleCopyTrackingCode(lastReceipt.trackingCode)}
                className="min-h-[44px] px-2.5 bg-[#F8F9FA] hover:border-[#202124] border border-[#DADCE0] font-mono-num text-[11px] font-bold text-[#202124] inline-flex items-center gap-1 cursor-pointer shrink-0"
              >
                {copiedCode ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#34A853]" />
                    <span>{pick({ vi: 'Đã chép', en: 'Copied' })}</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>{lastReceipt.trackingCode}</span>
                  </>
                )}
              </button>
            </div>
          )}
        </div>
      </section>

      {/* Bilingual Step-by-Step Sections */}
      <div className="space-y-4">
        {guide.sections.map((section) => (
          <section
            key={section.id}
            className="bg-white border border-[#DADCE0] divide-y divide-[#DADCE0]"
          >
            <div className="p-4 bg-[#F8F9FA] flex items-start gap-3">
              <span className="px-2 py-1 bg-[#202124] text-white font-mono-num text-xs font-bold shrink-0">
                {section.code}
              </span>
              <div className="space-y-1 min-w-0">
                <BilingualBlock locale={locale} variant="section" text={section.heading} />
                <BilingualBlock locale={locale} variant="body" text={section.summary} />
              </div>
            </div>

            <div className="p-3 sm:p-4 space-y-3">
              {section.steps.map((step) => (
                <article
                  key={step.id}
                  className="bg-white border border-[#DADCE0] p-3 sm:p-3.5 flex items-start gap-3"
                >
                  <div className="w-7 h-7 bg-[#F8F9FA] border border-[#DADCE0] font-mono-num text-xs font-bold text-[#4285F4] flex items-center justify-center shrink-0">
                    {step.stepNumber}
                  </div>
                  <div className="space-y-1.5 min-w-0 flex-1">
                    <BilingualBlock locale={locale} variant="stepTitle" text={step.title} />
                    <BilingualBlock locale={locale} variant="body" text={step.body} />
                    {step.tip && (
                      <div className="bg-[#F8F9FA] border border-[#DADCE0] border-l-[3px] border-l-[#FBBC05] px-2.5 py-2">
                        <BilingualBlock locale={locale} variant="compact" text={step.tip} />
                      </div>
                    )}
                    {step.routeHint && (
                      <div className="pt-1 flex items-center gap-1.5 font-mono-num text-[10.5px] text-[#4285F4]">
                        <FileText className="w-3 h-3 shrink-0" />
                        <span>{step.routeHint}</span>
                      </div>
                    )}
                  </div>
                </article>
              ))}

              {section.callout && (
                <div className="bg-[#F8F9FA] border border-[#202124] p-3.5 space-y-1.5">
                  <BilingualBlock locale={locale} variant="label" text={section.callout.label} />
                  <BilingualBlock locale={locale} variant="body" text={section.callout.body} />
                </div>
              )}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
};
