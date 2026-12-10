import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Check,
  Chrome,
  LogOut,
  Lightbulb,
  ShieldCheck,
  Smartphone,
  UserCheck,
} from 'lucide-react';
import type { GoogleUserProfile } from '../lib/googleAuth';
import type { SupportedLocale } from '../data/seoContent';
import type { UserRole } from '../types/admin';
import { GoogleSignInButton } from './GoogleSignInButton';
import { RetentionExchangeSection } from './RetentionExchangeSection';
import {
  AGE_GROUPS,
  GENDER_OPTIONS,
  isDemographicsComplete,
  loadMyDemographicsRecord,
  saveMyDemographics,
  syncDemographicsToServer,
} from '../lib/demographics';

interface AuthViewProps {
  googleProfile: GoogleUserProfile | null;
  effectiveRole: UserRole;
  authLoading: boolean;
  authError: string | null;
  isExtension: boolean;
  onSignInGoogle: () => void;
  onSignOutGoogle: () => void;
  onOpenWorkspace: () => void;
  onOpenAdmin: () => void;
  onOpenPricing: () => void;
  onToast?: (msg: string) => void;
  locale?: SupportedLocale;
}

export const AuthView: React.FC<AuthViewProps> = ({
  googleProfile,
  effectiveRole,
  authLoading,
  authError,
  isExtension,
  onSignInGoogle,
  onSignOutGoogle,
  onOpenWorkspace,
  onOpenAdmin,
  onOpenPricing,
  onToast,
  locale = 'vi',
}) => {
  const pick = (text: { vi: string; en: string }) => (locale === 'vi' ? text.vi : text.en);
  const [demoAgeGroup, setDemoAgeGroup] = useState('');
  const [demoGender, setDemoGender] = useState('');
  const [demoLocation, setDemoLocation] = useState('');

  useEffect(() => {
    const mine = googleProfile ? loadMyDemographicsRecord() : null;
    if (mine && googleProfile && mine.sub === googleProfile.sub) {
      setDemoAgeGroup(mine.ageGroup ?? '');
      setDemoGender(mine.gender ?? '');
      setDemoLocation(mine.location ?? '');
    } else {
      setDemoAgeGroup('');
      setDemoGender('');
      setDemoLocation('');
    }
  }, [googleProfile?.sub]);

  const roleBadge =
    effectiveRole === 'admin'
      ? { label: pick({ vi: 'QUẢN TRỊ (ĐÃ XÁC THỰC)', en: 'ADMIN (VERIFIED)' }), bg: '#137333', color: '#FFFFFF' }
      : effectiveRole === 'lifetime'
        ? { label: 'LIFETIME', bg: '#FBBC05', color: '#202124' }
        : effectiveRole === 'pro'
          ? { label: 'PRO', bg: '#34A853', color: '#FFFFFF' }
          : { label: googleProfile ? pick({ vi: 'TÀI KHOẢN MIỄN PHÍ', en: 'FREE ACCOUNT' }) : pick({ vi: 'KHÁCH', en: 'GUEST' }), bg: '#E6F4EA', color: '#137333' };

  return (
    <div className="space-y-4">
      <section className="bg-white border border-[#202124]">
        <div className="h-[3px] w-full bg-[#4285F4]" />
        <div className="p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="px-2 py-0.5 bg-[#4285F4] text-white font-mono-num text-[10px] font-bold">
              {pick({ vi: 'GOOGLE SSO HỢP NHẤT', en: 'UNIFIED GOOGLE SSO' })}
            </span>
            <span className="font-mono-num text-[10px] text-[#5F6368]">
              {isExtension ? 'CHROME MV3' : 'PWA'} · {pick({ vi: 'RIÊNG TƯ · NOINDEX', en: 'PRIVATE · NOINDEX' })}
            </span>
          </div>

          <div className="space-y-1.5">
            <h1 className="m-0 text-[22px] font-bold leading-[1.3] text-[#202124]">
              {googleProfile
                ? pick({ vi: `Đã đăng nhập: ${googleProfile.name}`, en: `Signed in as ${googleProfile.name}` })
                : pick({ vi: 'Đăng nhập Google — Một tài khoản cho Người dùng & Quản trị', en: 'Sign in with Google — One Account for Users & Admin' })}
            </h1>
            <p className="m-0 text-xs sm:text-sm text-[#5F6368] leading-relaxed">
              {googleProfile
                ? pick({ vi: 'Danh tính Google của bạn đã được xác thực trên toàn PinNote. Quyền theo vai trò và mã xác thực tài liệu A4 được lấy trực tiếp từ tài khoản đã đăng nhập.', en: 'Your Google identity is verified across PinNote. Role permissions and A4 document verification IDs are resolved directly from your signed-in account.' })
                : pick({ vi: 'Chế độ khách dùng ngoại tuyến, không tường đăng nhập. Đăng nhập Google bất cứ lúc nào để xác thực tài khoản, liên kết quyền Pro/Trọn đời hoặc mở các quyền Quản trị được ủy quyền.', en: 'Guest mode works offline with zero login wall. Sign in with Google anytime to verify your account identity, link Pro/Lifetime entitlements, or access authorized Admin controls.' })}
            </p>
          </div>

          {/* Auth Error Callout */}
          {authError && (
            <div
              role="alert"
              className="p-3 bg-[#EA4335]/[0.06] border border-[#EA4335] flex items-start gap-2 text-xs text-[#202124]"
            >
              <AlertCircle className="w-4 h-4 text-[#EA4335] shrink-0 mt-0.5" />
              <span>{authError}</span>
            </div>
          )}

          {/* Signed-in Profile Card OR Google Sign-In CTA */}
          {googleProfile ? (
            <div className="bg-[#F8F9FA] border border-[#DADCE0] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  {googleProfile.picture ? (
                    <img
                      src={googleProfile.picture}
                      alt={googleProfile.name}
                      width={44}
                      height={44}
                      decoding="async"
                      referrerPolicy="no-referrer"
                      className="w-11 h-11 border border-[#202124] object-cover shrink-0 bg-white"
                    />
                  ) : (
                    <div className="w-11 h-11 bg-[#4285F4] text-white font-mono-num font-bold text-sm flex items-center justify-center shrink-0">
                      {googleProfile.name.slice(0, 2).toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-[#202124] truncate">
                        {googleProfile.name}
                      </span>
                      <span
                        className="px-1.5 py-0.5 font-mono-num text-[10px] font-bold"
                        style={{ backgroundColor: roleBadge.bg, color: roleBadge.color }}
                      >
                        {roleBadge.label}
                      </span>
                    </div>
                    <div className="text-xs text-[#5F6368] truncate">{googleProfile.email}</div>
                    <div className="font-mono-num text-[10px] text-[#5F6368] mt-0.5 truncate">
                      GOOGLE SUB: {googleProfile.sub}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={onSignInGoogle}
                    disabled={authLoading}
                    className="min-h-[44px] px-3 bg-white hover:border-[#4285F4] text-[#202124] border border-[#DADCE0] text-xs font-semibold cursor-pointer whitespace-nowrap"
                  >
                    {pick({ vi: 'Đổi tài khoản', en: 'Switch Account' })}
                  </button>
                  <button
                    type="button"
                    onClick={onSignOutGoogle}
                    disabled={authLoading}
                    className="min-h-[44px] px-3 bg-[#202124] hover:bg-[#3C4043] text-white border border-[#202124] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>{pick({ vi: 'Đăng xuất', en: 'Sign Out' })}</span>
                  </button>
                </div>
              </div>

              <div className="pt-2.5 border-t border-[#DADCE0] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#5F6368]">
                <span className="inline-flex items-center gap-1.5">
                  <UserCheck className="w-3.5 h-3.5 text-[#34A853]" />
                  <span>
                    {googleProfile.isAdmin
                      ? pick({ vi: 'Đã khớp danh sách Admin được ủy quyền. Admin Zone đã mở khoá.', en: 'Identity matched authorized Admin allowlist. Admin Zone unlocked.' })
                      : pick({ vi: 'Phiên người dùng thường đang hoạt động. Admin Zone vẫn bị hạn chế.', en: 'Standard user session active. Admin Zone remains restricted.' })}
                  </span>
                </span>
                <span className="font-mono-num text-[10px]">
                  {pick({ vi: 'TOKEN: CHỈ BỘ NHỚ', en: 'TOKEN: MEMORY-ONLY' })}
                </span>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <GoogleSignInButton
                onClick={onSignInGoogle}
                loading={authLoading}
                label={pick({ vi: 'Đăng nhập Google', en: 'Sign in with Google' })}
              />
              <button
                type="button"
                onClick={onOpenWorkspace}
                className="min-h-[42px] px-4 bg-[#F8F9FA] hover:border-[#202124] text-[#202124] border border-[#DADCE0] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <span>{pick({ vi: 'Tiếp tục với tư cách Khách', en: 'Continue as Guest' })}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Action Links when Signed In */}
          {googleProfile && (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={onOpenWorkspace}
                className="min-h-[44px] px-4 bg-[#4285F4] hover:bg-[#3367D6] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <span>{pick({ vi: 'Mở không gian ghi chú', en: 'Open Note Workspace' })}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
              {effectiveRole === 'admin' && (
                <button
                  type="button"
                  onClick={onOpenAdmin}
                  className="min-h-[44px] px-4 bg-[#137333] hover:bg-[#0F5C28] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Lightbulb fill="#FBBC05" fillOpacity={0.35} className="w-3.5 h-3.5" />
                  <span>{pick({ vi: 'Mở Admin Zone (/admin)', en: 'Open Admin Zone (/admin)' })}</span>
                </button>
              )}
              <button
                type="button"
                onClick={onOpenPricing}
                className="min-h-[44px] px-3.5 bg-white border border-[#DADCE0] hover:border-[#4285F4] text-[#202124] text-xs font-semibold cursor-pointer"
              >
                {pick({ vi: 'Quản lý gói & bản quyền', en: 'Manage Plan & License' })}
              </button>
            </div>
          )}
        </div>

        {/* Voluntary demographics — saved per Google sub only with consent (Google profile itself carries none of these fields) */}
        {googleProfile && (
          <div className="mx-4 mb-4 sm:mx-5 sm:mb-5 border border-[#DADCE0] bg-[#F8F9FA] p-3 space-y-2">
            <div className="text-[11px] font-bold text-[#202124]">
              {pick({ vi: 'Thông tin nhân khẩu học (tùy chọn)', en: 'Demographics (optional)' })}
              <span className="block text-[9px] font-medium text-[#5F6368]">{pick({ vi: 'Hỗ trợ báo cáo brand ở dạng tổng hợp', en: 'Helps brand reports in aggregate' })}</span>
            </div>
            <p className="m-0 text-[10px] leading-relaxed text-[#5F6368]">
              {pick({ vi: 'Google không cung cấp tuổi/giới tính/nơi ở qua đăng nhập — bạn tự nguyện chia sẻ để thống kê theo tài khoản (khóa theo Google `sub`, đồng bộ vào báo cáo nhân khẩu học D1 dạng tổng hợp ẩn danh).', en: 'Google sign-in does not provide age/gender/location — share voluntarily for per-account aggregate statistics (keyed by Google `sub`, synced into the anonymous D1 demographics report).' })}
              <span className="block text-[9px] font-semibold text-[#137333]">
                {pick({ vi: 'Khai đủ 3 mục (tuổi + giới tính + nơi ở) được cộng +10 lượt Hint Word-Break mỗi ngày: 50 → 60 lượt/ngày.', en: 'Complete all 3 fields (age + gender + location) to earn +10 Word-Break hints/day: 50 → 60/day.' })}
              </span>
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <label className="space-y-1 block">
                <span className="text-[10px] font-bold uppercase text-[#5F6368]">{pick({ vi: 'Tuổi / Nhóm tuổi', en: 'Age group' })}</span>
                <select value={demoAgeGroup} onChange={(e) => setDemoAgeGroup(e.target.value)} className="w-full min-h-[44px] px-2 text-xs font-semibold bg-white border border-[#DADCE0]">
                  <option value="">{pick({ vi: 'Chưa cập nhật', en: 'Unspecified' })}</option>
                  {AGE_GROUPS.map((g) => (
                    <option key={g.key} value={g.key}>{g.vi} · {g.en}</option>
                  ))}
                </select>
              </label>
              <label className="space-y-1 block">
                <span className="text-[10px] font-bold uppercase text-[#5F6368]">{pick({ vi: 'Giới tính', en: 'Gender' })}</span>
                <select value={demoGender} onChange={(e) => setDemoGender(e.target.value)} className="w-full min-h-[44px] px-2 text-xs font-semibold bg-white border border-[#DADCE0]">
                  <option value="">{pick({ vi: 'Chưa cập nhật', en: 'Unspecified' })}</option>
                  {GENDER_OPTIONS.map((g) => (
                    <option key={g.value} value={g.value}>{locale === 'vi' ? g.vi : g.en}</option>
                  ))}
                </select>
              </label>
              <label className="space-y-1 block">
                <span className="text-[10px] font-bold uppercase text-[#5F6368]">{pick({ vi: 'Nơi ở / Khu vực', en: 'Location' })}</span>
                <input
                  type="text"
                  value={demoLocation}
                  onChange={(e) => setDemoLocation(e.target.value)}
                  placeholder={pick({ vi: 'Ví dụ: TP. Hồ Chí Minh', en: 'e.g. Ho Chi Minh City' })}
                  className="w-full min-h-[44px] px-2.5 text-xs bg-white border border-[#DADCE0]"
                />
              </label>
            </div>
            <button
              type="button"
              onClick={() => {
                const payload = {
                  ageGroup: demoAgeGroup || undefined,
                  gender: demoGender || undefined,
                  location: demoLocation.trim() || undefined,
                };
                saveMyDemographics(googleProfile.sub, payload);
                const completeLocal = isDemographicsComplete(payload);
                void syncDemographicsToServer(payload).then((res) => {
                  const complete = res ? res.complete : completeLocal;
                  onToast?.(
                    complete
                      ? pick({ vi: 'Đã đồng bộ nhân khẩu học vào D1 — được cộng +10 lượt Hint Word-Break/ngày (60 lượt)', en: 'Demographics synced to D1 — +10 Word-Break hints/day unlocked (60/day)' })
                      : pick({ vi: 'Đã lưu nhân khẩu học — khai đủ tuổi + giới tính + nơi ở để nhận +10 lượt Hint/ngày', en: 'Demographics saved — complete age + gender + location to earn +10 hints/day' })
                  );
                });
              }}
              className="min-h-[44px] px-4 bg-[#137333] hover:bg-[#0F5C28] text-white text-xs font-bold cursor-pointer"
            >
              {pick({ vi: 'Lưu thông tin', en: 'Save demographics' })}
            </button>
            <p className="m-0 min-h-[28px] text-[10px] leading-relaxed" role="status">
              {isDemographicsComplete({ ageGroup: demoAgeGroup, gender: demoGender, location: demoLocation }) ? (
                <span className="font-semibold text-[#137333]">
                  {pick({ vi: 'Đủ điều kiện nhận +10 Hint/ngày (tổng 60 lượt/ngày)', en: 'Bonus unlocked: +10 hints/day (60/day)' })}
                </span>
              ) : (
                <span className="text-[#5F6368]">
                  {pick({ vi: 'Còn thiếu:', en: 'Still missing:' })} {[!demoAgeGroup && pick({ vi: 'tuổi', en: 'age' }), !demoGender && pick({ vi: 'giới tính', en: 'gender' }), !demoLocation.trim() && pick({ vi: 'nơi ở', en: 'location' })].filter(Boolean).join(' · ') || '—'}
                </span>
              )}
            </p>
          </div>
        )}

        {/* Retention Time Exchange — signed-in users only (PRM-147; guests never see it) */}
        {googleProfile && <RetentionExchangeSection locale={locale} onToast={onToast} />}
      </section>

      {/* Security & Cross-Surface Alignment Summary */}
      <div className="duo-split-grid">
        <section className="bg-white border border-[#DADCE0] p-4 space-y-2">
          <div className="flex items-center gap-2 text-[#34A853]">
            <ShieldCheck className="w-4 h-4" />
            <h2 className="m-0 text-xs font-bold uppercase tracking-wider text-[#202124]">
              {pick({ vi: 'RBAC đã xác thực & An toàn Token', en: 'Verified RBAC & Token Safety' })}
            </h2>
          </div>
          <ul className="m-0 pl-4 space-y-1.5 text-xs text-[#5F6368]">
            <li>{pick({ vi: 'Quyền Admin được xác định nghiêm ngặt từ email Google đã xác thực / danh sách sub được phép.', en: 'Admin access is resolved strictly from verified Google email / sub allowlists.' })}</li>
            <li>{pick({ vi: 'Access token OAuth chỉ nằm trong bộ nhớ — không bao giờ ghi vào localStorage.', en: 'OAuth access tokens stay strictly in memory—never written to localStorage.' })}</li>
            <li>{pick({ vi: 'Đăng xuất xoá trạng thái xác thực sạch sẽ mà không xoá ghi chú cục bộ.', en: 'Signing out clears auth state cleanly without deleting your local notes.' })}</li>
          </ul>
        </section>

        <section className="bg-white border border-[#DADCE0] p-4 space-y-2">
          <div className="flex items-center gap-2 text-[#4285F4]">
            <Smartphone className="w-4 h-4" />
            <Chrome className="w-4 h-4 text-[#202124]" />
            <h2 className="m-0 text-xs font-bold uppercase tracking-wider text-[#202124]">
              {pick({ vi: 'Đồng bộ PWA & Chrome Extension', en: 'PWA & Chrome Extension Alignment' })}
            </h2>
          </div>
          <ul className="m-0 pl-4 space-y-1.5 text-xs text-[#5F6368]">
            <li className="flex items-start gap-1.5">
              <Check className="w-3.5 h-3.5 text-[#34A853] shrink-0 mt-0.5" />
              <span>{pick({ vi: 'Hoạt động liền mạch trên Điện thoại đơn 390px, iPhone Duo 780px, iPad và Chrome MV3.', en: 'Works seamlessly across 390px Single Phone, 780px iPhone Duo, iPad, and Chrome MV3.' })}</span>
            </li>
            <li className="flex items-start gap-1.5">
              <Check className="w-3.5 h-3.5 text-[#34A853] shrink-0 mt-0.5" />
              <span>{pick({ vi: 'Google sub ID đã xác thực của bạn tự gắn với xác thực tài liệu PDF A4.', en: 'Your verified Google sub ID binds automatically to A4 PDF document verification.' })}</span>
            </li>
          </ul>
        </section>
      </div>
    </div>
  );
};
