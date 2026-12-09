import React, { useState } from 'react';
import {
  ArrowRight,
  Check,
  Chrome,
  Download,
  Keyboard,
  Pin,
  ShieldCheck,
  Smartphone,
  Sparkles,
} from 'lucide-react';
import { PUBLIC_TEMPLATES, type PublicTemplateItem } from '../data/seoContent';

interface ExtensionWelcomeViewProps {
  canInstallPWA: boolean;
  isIOS: boolean;
  onUseTemplate: (template: PublicTemplateItem) => void;
  onOpenWorkspace: () => void;
  onOpenPricing: () => void;
  onInstallPWA: () => void;
  onShowIOSModal: () => void;
}

export const ExtensionWelcomeView: React.FC<ExtensionWelcomeViewProps> = ({
  canInstallPWA,
  isIOS,
  onUseTemplate,
  onOpenWorkspace,
  onOpenPricing,
  onInstallPWA,
  onShowIOSModal,
}) => {
  const [completedSteps, setCompletedSteps] = useState<number[]>([1]);

  const toggleStep = (step: number) => {
    setCompletedSteps((prev) =>
      prev.includes(step) ? prev.filter((s) => s !== step) : [...prev, step]
    );
  };

  const dailyTemplate = PUBLIC_TEMPLATES[0];
  const hcmcTemplate =
    PUBLIC_TEMPLATES.find((t) => t.slug === 'hcmc-expat-arrival-checklist') ??
    PUBLIC_TEMPLATES[1];

  return (
    <div className="space-y-4">
      {/* Hero Onboarding Header */}
      <header className="bg-white border border-[#202124]">
        <div className="h-[3px] w-full bg-[#4285F4]" />
        <div className="p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 bg-[#34A853] text-white font-mono-num text-[10px] font-bold">
              <Chrome className="w-3 h-3" />
              <span>CHROME EXTENSION INSTALLED</span>
            </span>
            <span className="font-mono-num text-[10px] text-[#5F6368]">
              PRIVATE ONBOARDING · NOINDEX
            </span>
          </div>

          <h1 className="m-0 text-[22px] font-bold leading-[1.3] text-[#202124]">
            Welcome to PinNote — Ready in 30 Seconds
          </h1>
          <p className="m-0 text-xs sm:text-sm text-[#5F6368] leading-relaxed">
            Pin PinNote to your Chrome toolbar for 1-click Markdown capture, then add the companion
            PWA to your iPhone or iPad for seamless offline notes everywhere.
          </p>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={onOpenWorkspace}
              className="min-h-[40px] px-4 bg-[#4285F4] hover:bg-[#3367D6] text-white border border-[#4285F4] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <span>Open Note Workspace</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onUseTemplate(dailyTemplate)}
              className="min-h-[40px] px-3.5 bg-white hover:border-[#4285F4] text-[#202124] border border-[#DADCE0] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#4285F4]" />
              <span>Start with Daily Priorities</span>
            </button>
          </div>
        </div>
      </header>

      {/* 3-Step Interactive Checklist */}
      <div className="space-y-3">
        {/* Step 1: Pin to Chrome Toolbar */}
        <section className="bg-white border border-[#DADCE0] p-4 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <button
                type="button"
                onClick={() => toggleStep(1)}
                aria-pressed={completedSteps.includes(1)}
                aria-label="Mark Step 1 complete"
                className="w-5 h-5 mt-0.5 shrink-0 flex items-center justify-center border cursor-pointer"
                style={{
                  backgroundColor: completedSteps.includes(1) ? '#34A853' : '#FFFFFF',
                  borderColor: completedSteps.includes(1) ? '#34A853' : '#202124',
                  color: '#FFFFFF',
                }}
              >
                {completedSteps.includes(1) && <Check className="w-3.5 h-3.5 stroke-[3]" />}
              </button>
              <div>
                <h2 className="m-0 text-sm font-bold text-[#202124]">
                  1. Pin PinNote to Your Chrome Toolbar
                </h2>
                <p className="m-0 mt-1 text-xs text-[#5F6368] leading-relaxed">
                  Click the <strong>Extensions (puzzle piece)</strong> icon in Chrome’s top-right
                  toolbar and click the <strong>Pin</strong> icon next to <strong>PinNote (PN)</strong>.
                </p>
              </div>
            </div>
            <Pin className="w-4 h-4 text-[#4285F4] shrink-0" />
          </div>

          {/* Flat 0px Visual Toolbar Guide */}
          <div className="bg-[#F8F9FA] border border-[#DADCE0] px-3 py-2 flex items-center justify-between gap-2 text-[11px] font-mono-num">
            <span className="text-[#5F6368] truncate">chrome://toolbar</span>
            <div className="flex items-center gap-1.5 shrink-0">
              <span className="w-6 h-6 bg-[#4285F4] text-white font-bold text-[10px] flex items-center justify-center">
                PN
              </span>
              <span className="px-2 py-1 bg-white border border-[#4285F4] text-[#4285F4] text-[10px] font-bold">
                PINNED
              </span>
            </div>
          </div>
        </section>

        {/* Step 2: Capture & Format Instantly */}
        <section className="bg-white border border-[#DADCE0] p-4 space-y-2.5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <button
                type="button"
                onClick={() => toggleStep(2)}
                aria-pressed={completedSteps.includes(2)}
                aria-label="Mark Step 2 complete"
                className="w-5 h-5 mt-0.5 shrink-0 flex items-center justify-center border cursor-pointer"
                style={{
                  backgroundColor: completedSteps.includes(2) ? '#34A853' : '#FFFFFF',
                  borderColor: completedSteps.includes(2) ? '#34A853' : '#202124',
                  color: '#FFFFFF',
                }}
              >
                {completedSteps.includes(2) && <Check className="w-3.5 h-3.5 stroke-[3]" />}
              </button>
              <div>
                <h2 className="m-0 text-sm font-bold text-[#202124]">
                  2. Quick-Capture with Keyboard &amp; Slash Commands
                </h2>
                <p className="m-0 mt-1 text-xs text-[#5F6368] leading-relaxed">
                  Press <span className="font-mono-num font-bold text-[#202124]">Alt+Shift+P</span>{' '}
                  (Windows/ChromeOS) or{' '}
                  <span className="font-mono-num font-bold text-[#202124]">Cmd+Shift+P</span> (macOS)
                  to pop open PinNote over any webpage, then type{' '}
                  <span className="font-mono-num font-bold text-[#4285F4]">/</span> for headings,
                  checklists, quotes, or code blocks.
                </p>
              </div>
            </div>
            <Keyboard className="w-4 h-4 text-[#202124] shrink-0" />
          </div>
        </section>

        {/* Step 3: Companion iPhone / iPad PWA + Encrypted Sync */}
        <section className="bg-white border border-[#DADCE0] p-4 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <button
                type="button"
                onClick={() => toggleStep(3)}
                aria-pressed={completedSteps.includes(3)}
                aria-label="Mark Step 3 complete"
                className="w-5 h-5 mt-0.5 shrink-0 flex items-center justify-center border cursor-pointer"
                style={{
                  backgroundColor: completedSteps.includes(3) ? '#34A853' : '#FFFFFF',
                  borderColor: completedSteps.includes(3) ? '#34A853' : '#202124',
                  color: '#FFFFFF',
                }}
              >
                {completedSteps.includes(3) && <Check className="w-3.5 h-3.5 stroke-[3]" />}
              </button>
              <div>
                <h2 className="m-0 text-sm font-bold text-[#202124]">
                  3. Pair with iPhone / iPad PWA &amp; Encrypted Backups
                </h2>
                <p className="m-0 mt-1 text-xs text-[#5F6368] leading-relaxed">
                  Install PinNote on your iPhone or iPad Home Screen for dual-screen offline notes,
                  and use Pro AES-256 JSON snapshots to carry workspaces across Chrome and mobile
                  with zero cloud tracking.
                </p>
              </div>
            </div>
            <Smartphone className="w-4 h-4 text-[#34A853] shrink-0" />
          </div>

          <div className="flex flex-wrap items-center gap-2 pl-7">
            <button
              type="button"
              onClick={isIOS || !canInstallPWA ? onShowIOSModal : onInstallPWA}
              className="min-h-[36px] px-3 bg-[#202124] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{isIOS ? 'iPhone / iPad Safari Guide' : 'Install Desktop / Mobile PWA'}</span>
            </button>
            <button
              type="button"
              onClick={() => onUseTemplate(hcmcTemplate)}
              className="min-h-[36px] px-3 bg-[#F8F9FA] border border-[#DADCE0] hover:border-[#4285F4] text-[#202124] text-xs font-bold cursor-pointer"
            >
              Load HCMC Expat Template
            </button>
            <button
              type="button"
              onClick={onOpenPricing}
              className="min-h-[36px] px-3 bg-white border border-[#34A853] text-[#34A853] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Pro Sync &amp; Backups</span>
            </button>
          </div>
        </section>
      </div>
    </div>
  );
};
