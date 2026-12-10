import React from 'react';
import { Lightbulb, Terminal, X } from 'lucide-react';
import type { UserRole } from '../types/admin';
import type { SupportedLocale } from '../data/seoContent';

interface SandboxRoleSwitcherProps {
  role: UserRole;
  isVerifiedAdmin?: boolean;
  onSelectRole: (role: UserRole) => void;
  onOpenAdmin: () => void;
  onOpenChangelog: () => void;
  onClose: () => void;
  locale?: SupportedLocale;
}

// Strict RBAC: Admin role cannot be spoofed via client sandbox; only non-admin UI tiers are previewable
const ROLE_OPTIONS: Array<{ id: Exclude<UserRole, 'admin'>; label: { vi: string; en: string }; color: string }> = [
  { id: 'guest', label: { vi: 'Khách', en: 'Guest' }, color: '#5F6368' },
  { id: 'free', label: { vi: 'Miễn phí', en: 'Free' }, color: '#4285F4' },
  { id: 'pro', label: { vi: 'Pro', en: 'Pro' }, color: '#34A853' },
  { id: 'lifetime', label: { vi: 'Lifetime', en: 'Lifetime' }, color: '#FBBC05' },
];

export const SandboxRoleSwitcher: React.FC<SandboxRoleSwitcherProps> = ({
  role,
  isVerifiedAdmin = false,
  onSelectRole,
  onOpenAdmin,
  onOpenChangelog,
  onClose,
  locale = 'vi',
}) => {
  const pick = (text: { vi: string; en: string }) => (locale === 'en' ? text.en : text.vi);
  return (
    <div
      role="region"
      aria-label={pick({ vi: 'Bộ chuyển đổi xem trước hạng Sandbox', en: 'Sandbox Tier Preview Switcher' })}
      className="fixed bottom-16 right-3 z-50 w-[calc(100%-24px)] max-w-[366px] bg-[#202124] text-white border border-[#202124] p-3 space-y-2.5 print:hidden"
    >
      <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/15">
        <div className="flex items-center gap-1.5 text-xs font-bold">
          <Terminal className="w-3.5 h-3.5 text-[#FBBC05]" />
          <span>{pick({ vi: 'Bộ chuyển đổi xem trước hạng', en: 'Tier Preview Switcher' })}</span>
          <span className="font-mono-num text-[10px] text-white/60">Ctrl+Shift+D</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={pick({ vi: 'Đóng bộ chuyển đổi xem trước hạng', en: 'Close tier preview switcher' })}
          className="w-6 h-6 flex items-center justify-center bg-white/10 hover:bg-[#EA4335] text-white cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="grid grid-cols-4 border border-white/20 divide-x divide-white/20">
        {ROLE_OPTIONS.map((opt) => {
          const active = role === opt.id;
          const darkText = active && opt.id === 'lifetime';
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => onSelectRole(opt.id)}
              aria-pressed={active}
              className="min-h-[34px] px-1 text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap"
              style={{
                backgroundColor: active ? opt.color : 'transparent',
                color: active ? (darkText ? '#202124' : '#FFFFFF') : '#DADCE0',
              }}
            >
              {pick(opt.label)}
            </button>
          );
        })}
      </div>

      <div className="flex items-center justify-between gap-2 text-[11px]">
        <span className="font-mono-num text-white/75 truncate">
          {isVerifiedAdmin
            ? pick({ vi: 'Admin đã xác thực (Google SSO)', en: 'Verified Admin (Google SSO)' })
            : pick({ vi: `Xem trước: ${role.toUpperCase()} · Admin yêu cầu SSO`, en: `Preview: ${role.toUpperCase()} · Admin requires SSO` })}
        </span>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onOpenChangelog}
            className="h-[26px] px-2 bg-white/10 hover:bg-white/20 text-white font-mono-num text-[10px] font-bold cursor-pointer"
          >
            /changelog
          </button>
          {isVerifiedAdmin && (
            <button
              type="button"
              onClick={onOpenAdmin}
              className="h-[26px] px-2 bg-[#137333] hover:bg-[#0F5C28] text-white font-mono-num text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer"
            >
              <Lightbulb fill="#FBBC05" fillOpacity={0.35} className="w-3 h-3" />
              <span>/admin</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
