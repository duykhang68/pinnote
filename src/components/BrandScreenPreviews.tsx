import React from 'react';

export type ScreenGalleryId = 'workspace' | 'folders' | 'focus-themes' | 'pro-upgrade';
export type BrandVersion = 'v1' | 'v2';
export type PreviewViewport = 'duo' | 'single';

interface BrandScreenPreviewProps {
  screenId: ScreenGalleryId;
  version: BrandVersion;
  viewport: PreviewViewport;
  locale?: 'vi' | 'en';
}

/**
 * High-precision miniature UI captures comparing V1 Legacy (Forest/Pink)
 * vs. V2 Current (PinNote TripSplit-Inspired 4-Color Flat) across Duo & Single viewports.
 */
export const BrandScreenPreview: React.FC<BrandScreenPreviewProps> = ({
  screenId,
  version,
  viewport,
  locale = 'vi',
}) => {
  const pick = (vi: string, en: string) => (locale === 'vi' ? vi : en);
  const isV1 = version === 'v1';
  const isDuo = viewport === 'duo';

  const frameWidthClass = isDuo ? 'w-full' : 'w-full max-w-[220px] mx-auto';

  if (isV1) {
    return (
      <div className={`${frameWidthClass} border border-[#1B4332] bg-[#FFFFFF] text-[#111827] select-none`}>
        {/* V1 Header */}
        <div className="h-[26px] px-2 bg-[#1B4332] text-white flex items-center justify-between text-[9px] font-semibold">
          <div className="flex items-center gap-1.5">
            <span className="w-3 h-3 bg-[#FBF2F6] text-[#1B4332] inline-flex items-center justify-center font-mono-num text-[7px] font-bold">
              S
            </span>
            <span>{pick('Giấy ghi chú', 'Sticky Notes')}</span>
          </div>
          <span className="px-1.5 py-0.5 bg-[#FBF2F6] text-[#1B4332] text-[8px] font-bold">
            Upgrade
          </span>
        </div>

        {/* V1 Folder Tab Bar */}
        <div className="h-[20px] flex border-b border-[#D1D5DB] bg-[#EDF2EE] text-[8px] font-semibold">
          <span className="px-2 flex items-center bg-[#FBF2F6] text-[#1B4332] border-r border-[#D1D5DB] border-b-2 border-b-[#1B4332]">
            Quick
          </span>
          <span className="px-2 flex items-center text-[#4B5563] border-r border-[#D1D5DB]">
            Work
          </span>
          <span className="px-2 flex items-center text-[#4B5563] border-r border-[#D1D5DB]">
            Snippets
          </span>
          <span className="ml-auto px-1.5 flex items-center text-[#1B4332]">{pick('+ Thư mục', '+ Folder')}</span>
        </div>

        {/* V1 Screen Body */}
        <div className="p-2 bg-[#FFFFFF] min-h-[146px]">
          {screenId === 'workspace' && (
            <div className={isDuo ? 'grid grid-cols-2 gap-1.5' : 'space-y-1.5'}>
              <div className="space-y-1.5">
                {['1 Scratchpad', '2 Today', '3 Clipboard'].map((title, idx) => (
                  <div key={title} className="border border-[#D1D5DB]">
                    <div
                      className="h-[16px] px-1.5 flex items-center justify-between text-[8px] font-semibold border-b border-[#D1D5DB]"
                      style={{ backgroundColor: idx === 0 ? '#FBF2F6' : '#F9FAFB' }}
                    >
                      <span className="text-[#1B4332]">{title}</span>
                      <span className="text-[#6B7280] font-mono-num">Copy</span>
                    </div>
                    <div className="h-[20px] px-1.5 py-1 text-[7px] text-[#4B5563] truncate">
                      {idx === 0 ? 'Auto-saved local scratchpad…' : 'Checklist item'}
                    </div>
                  </div>
                ))}
              </div>
              {isDuo && (
                <div className="border border-[#D1D5DB] bg-[#F9FAFB] p-1.5 space-y-1.5">
                  <div className="text-[8px] font-bold text-[#1B4332] border-b border-[#D1D5DB] pb-1">
                    V1 Secondary Pane
                  </div>
                  <div className="h-[28px] bg-white border border-[#D1D5DB] p-1 text-[7px] text-[#4B5563]">
                    Muted monochrome surface hierarchy
                  </div>
                  <div className="h-[28px] bg-[#FBF2F6] border border-[#D1D5DB] p-1 text-[7px] text-[#1B4332]">
                    Soft pink highlight (#FBF2F6)
                  </div>
                  <div className="h-[24px] bg-[#1B4332] text-white flex items-center justify-center text-[7px] font-semibold">
                    Forest Primary CTA
                  </div>
                </div>
              )}
            </div>
          )}

          {screenId === 'folders' && (
            <div className={isDuo ? 'grid grid-cols-2 gap-1.5' : 'space-y-1.5'}>
              <div className="border border-[#D1D5DB] divide-y divide-[#D1D5DB]">
                {['Quick (Active)', 'Work', 'Snippets', '+ Custom Folder'].map((name, i) => (
                  <div
                    key={name}
                    className="h-[26px] px-2 flex items-center justify-between text-[8px] font-semibold"
                    style={{
                      backgroundColor: i === 0 ? '#FBF2F6' : '#FFFFFF',
                      color: i === 0 ? '#1B4332' : '#4B5563',
                    }}
                  >
                    <span>{name}</span>
                    <span className="font-mono-num text-[7px]">{pick('3 ghi chú', '3 notes')}</span>
                  </div>
                ))}
              </div>
              {isDuo && (
                <div className="border border-[#D1D5DB] p-2 space-y-1.5 bg-[#EDF2EE]">
                  <div className="text-[8px] font-bold text-[#1B4332]">{pick('Phân cấp một tông màu', 'Single-Hue Hierarchy')}</div>
                  <p className="text-[7px] leading-relaxed text-[#374151]">
                    V1 relied on forest green + soft pink tints across all folders with no distinct
                    color coding per category.
                  </p>
                  <div className="h-[18px] bg-white border border-[#D1D5DB] px-1.5 flex items-center text-[7px] font-mono-num text-[#1B4332]">
                    #1B4332 · #2D6A4F · #FBF2F6
                  </div>
                </div>
              )}
            </div>
          )}

          {screenId === 'focus-themes' && (
            <div className={isDuo ? 'grid grid-cols-2 gap-1.5' : 'space-y-1.5'}>
              <div className="border border-[#D1D5DB] p-2 bg-white space-y-1.5">
                <div className="flex justify-between text-[8px] font-bold border-b border-[#E5E7EB] pb-1">
                  <span>1 · 2 · 3</span>
                  <span>{pick('Thoát tập trung', 'Exit Focus')}</span>
                </div>
                <div className="text-[9px] font-bold">{pick('Nháp chưa đặt tên', 'Untitled Draft')}</div>
                <div className="text-[7px] text-[#6B7280] leading-relaxed">
                  Monochrome canvas with plain hairline footer and no frosted paywall preview.
                </div>
              </div>
              {isDuo && (
                <div className="border border-[#D1D5DB] p-2 bg-[#F9FAFB] space-y-1.5">
                  <div className="text-[8px] font-bold text-[#1B4332]">{pick('Ngăn chủ đề V1', 'V1 Theme Drawer')}</div>
                  <div className="grid grid-cols-2 gap-1">
                    {['#1B4332', '#2D6A4F', '#FBF2F6', '#0D1117'].map((c) => (
                      <div key={c} className="h-[18px] border border-[#D1D5DB] flex items-center gap-1 px-1 bg-white">
                        <span className="w-2.5 h-2.5" style={{ backgroundColor: c }} />
                        <span className="text-[6px] font-mono-num">{c}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {screenId === 'pro-upgrade' && (
            <div className="space-y-1.5">
              <div className="border border-[#1B4332] bg-[#FBF2F6] p-1.5 flex items-center justify-between text-[8px]">
                <span className="font-bold text-[#1B4332]">{pick('1 Giấy phép = 1 Thiết bị', '1 License = 1 Device')}</span>
                <span className="font-mono-num text-[#1B4332]">$4/mo</span>
              </div>
              <div className="border border-[#D1D5DB] divide-y divide-[#D1D5DB]">
                {['Yearly · $4/mo', 'Monthly · $5/mo', 'Lifetime · $99'].map((plan, idx) => (
                  <div
                    key={plan}
                    className="h-[22px] px-2 flex items-center justify-between text-[8px]"
                    style={{ backgroundColor: idx === 0 ? '#FBF2F6' : '#FFFFFF' }}
                  >
                    <span className="font-semibold text-[#111827]">{plan}</span>
                    <span className="font-mono-num text-[7px] text-[#1B4332]">
                      {idx === 0 ? 'Selected' : 'Select'}
                    </span>
                  </div>
                ))}
              </div>
              <div className="h-[22px] bg-[#1B4332] text-white flex items-center justify-center text-[8px] font-semibold">
                Unlock with PRO-2026-UNLOCK
              </div>
            </div>
          )}
        </div>

        {/* V1 Bottom Sponsor Bar */}
        <div className="h-[22px] px-2 border-t border-[#D1D5DB] bg-[#F9FAFB] flex items-center justify-between text-[7px] text-[#4B5563]">
          <span>{pick('Nhà tài trợ · vị trí 320x50', 'Sponsor · 320x50 slot')}</span>
          <span className="px-1 bg-[#FBF2F6] border border-[#D1D5DB] text-[#1B4332] font-semibold">
            Ad-Free
          </span>
        </div>
      </div>
    );
  }

  // V2 Current: PinNote TripSplit-Inspired 4-Color Flat Design System
  return (
    <div className={`${frameWidthClass} border border-[#202124] bg-[#F8F9FA] text-[#202124] select-none`}>
      {/* V2 52px Sticky Header Miniature */}
      <div className="h-[28px] px-2 bg-[#FFFFFF] border-b border-[#DADCE0] flex items-center justify-between gap-1.5">
        <div className="flex items-center gap-1.5">
          <span className="w-4 h-4 bg-[#4285F4] text-white inline-flex items-center justify-center font-mono-num text-[7px] font-bold">
            PN
          </span>
          <span className="h-[18px] px-1.5 bg-[#F8F9FA] border border-[#DADCE0] inline-flex items-center text-[8px] font-semibold">
            Quick ▾
          </span>
          <span className="w-[18px] h-[18px] bg-white border border-[#DADCE0] inline-flex items-center justify-center text-[9px] font-bold">
            +
          </span>
        </div>
        <span className="px-1.5 py-0.5 bg-[#34A853] text-white font-mono-num text-[7px] font-bold">
          PRO
        </span>
      </div>

      {/* V2 Screen Body */}
      <div className="p-2 bg-[#F8F9FA] min-h-[144px]">
        {screenId === 'workspace' && (
          <div className={isDuo ? 'grid grid-cols-2 gap-1.5' : 'space-y-1.5'}>
            {/* Pane 1 Blue */}
            <div className="space-y-1">
              <div className="bg-white border border-[#DADCE0] px-1.5 py-1 flex items-center justify-between text-[7px]">
                <span className="px-1 bg-[#4285F4] text-white font-mono-num font-bold">{pick('BẢNG 1', 'PANE 1')}</span>
                <span className="font-semibold">Quick</span>
              </div>
              {['01 Scratchpad', '02 Today'].map((n, i) => (
                <div
                  key={n}
                  className="bg-white border"
                  style={{ borderColor: i === 0 ? '#4285F4' : '#DADCE0' }}
                >
                  <div
                    className="h-[2px] w-full"
                    style={{ backgroundColor: i === 0 ? '#4285F4' : 'transparent' }}
                  />
                  <div className="px-1.5 py-1 text-[7px] font-bold border-b border-[#DADCE0]">
                    {n}
                  </div>
                  <div className="px-1.5 py-1 text-[7px] text-[#5F6368] truncate">
                    Zero-latency local auto-save…
                  </div>
                </div>
              ))}
            </div>

            {/* Pane 2 Green (shown in Duo) */}
            {isDuo && (
              <div className="space-y-1">
                <div className="bg-white border border-[#DADCE0] px-1.5 py-1 flex items-center justify-between text-[7px]">
                  <span className="px-1 bg-[#202124] text-white font-mono-num font-bold">{pick('BẢNG 2', 'PANE 2')}</span>
                  <span className="font-semibold text-[#34A853]">Work</span>
                </div>
                {['01 Meeting Notes', '02 Actions'].map((n, i) => (
                  <div
                    key={n}
                    className="bg-white border"
                    style={{ borderColor: i === 0 ? '#34A853' : '#DADCE0' }}
                  >
                    <div
                      className="h-[2px] w-full"
                      style={{ backgroundColor: i === 0 ? '#34A853' : 'transparent' }}
                    />
                    <div className="px-1.5 py-1 text-[7px] font-bold border-b border-[#DADCE0]">
                      {n}
                    </div>
                    <div className="px-1.5 py-1 text-[7px] text-[#5F6368] truncate">
                      Side-by-side dual editing…
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {screenId === 'folders' && (
          <div className={isDuo ? 'grid grid-cols-2 gap-1.5' : 'space-y-1.5'}>
            <div className="bg-white border border-[#DADCE0] divide-y divide-[#DADCE0]">
              {[
                { label: '01 Quick', badge: 'BLUE', color: '#4285F4', text: '#FFFFFF' },
                { label: '02 Work', badge: 'GREEN', color: '#34A853', text: '#FFFFFF' },
                { label: '03 Snippets', badge: 'PASS', color: '#FBBC05', text: '#202124' },
                { label: '04 Pinned', badge: 'ALERT', color: '#EA4335', text: '#FFFFFF' },
              ].map((row) => (
                <div key={row.label} className="h-[26px] px-2 flex items-center justify-between text-[8px]">
                  <span className="font-semibold">{row.label}</span>
                  <span
                    className="px-1 py-0.5 font-mono-num text-[6px] font-bold"
                    style={{ backgroundColor: row.color, color: row.text }}
                  >
                    {row.badge}
                  </span>
                </div>
              ))}
            </div>
            {isDuo && (
              <div className="bg-white border border-[#202124] divide-y divide-[#DADCE0]">
                <div className="p-1.5 text-[8px] font-bold bg-[#F8F9FA]">{pick('Cửa sổ thư mục mới (0px)', 'New Folder Modal (0px)')}</div>
                <div className="p-1.5 space-y-1">
                  <div className="h-[18px] bg-[#F8F9FA] border border-[#DADCE0] px-1.5 flex items-center text-[7px] text-[#5F6368]">
                    Sprint 14 Notes
                  </div>
                  <div className="h-[18px] bg-[#4285F4] text-white flex items-center justify-center text-[7px] font-bold">
                    Create Folder
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {screenId === 'focus-themes' && (
          <div className={isDuo ? 'grid grid-cols-2 gap-1.5' : 'space-y-1.5'}>
            <div className="relative bg-white border border-[#DADCE0] p-2 h-[116px] overflow-hidden">
              <div className="h-[2px] w-full bg-[#202124] mb-1.5" />
              <div className="text-[8px] font-bold">{pick('Khung tập trung', 'Focus Canvas')}</div>
              <div className="text-[7px] text-[#5F6368] mt-1">{pick('Làm mờ paywall', 'Frosted Paywall Blur')}</div>
              <div className="absolute inset-0 frosted-paywall flex items-center justify-center p-2">
                <div className="bg-white border border-[#202124] p-1.5 text-center w-full">
                  <div className="text-[7px] font-bold">{pick('Chế độ tập trung · PRO', 'Focus Mode · PRO')}</div>
                  <div className="mt-1 h-[16px] bg-[#4285F4] text-white flex items-center justify-center text-[7px] font-bold">
                    Unlock Pro
                  </div>
                </div>
              </div>
            </div>

            {isDuo && (
              <div className="bg-white border border-[#DADCE0] p-2 space-y-1.5">
                <div className="text-[8px] font-bold">{pick('Bảng màu 4 sắc V2', 'V2 4-Color Swatches')}</div>
                <div className="grid grid-cols-2 gap-1">
                  {[
                    { c: '#4285F4', t: '#FFF' },
                    { c: '#34A853', t: '#FFF' },
                    { c: '#EA4335', t: '#FFF' },
                    { c: '#FBBC05', t: '#202124' },
                  ].map((s) => (
                    <div
                      key={s.c}
                      className="h-[24px] border border-[#202124] flex items-center justify-center font-mono-num text-[7px] font-bold"
                      style={{ backgroundColor: s.c, color: s.t }}
                    >
                      {s.c}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {screenId === 'pro-upgrade' && (
          <div className="space-y-1.5">
            <div className={isDuo ? 'grid grid-cols-3 gap-1' : 'space-y-1'}>
              {[
                { name: 'Yearly', price: '$4/mo', tag: '#34A853', active: true },
                { name: '3-Devices', price: '$5/mo', tag: '#4285F4', active: false },
                { name: 'Lifetime', price: '$99', tag: '#FBBC05', active: false },
              ].map((p) => (
                <div
                  key={p.name}
                  className="bg-white border p-1.5"
                  style={{ borderColor: p.active ? '#4285F4' : '#DADCE0' }}
                >
                  <div
                    className="h-[2px] w-full mb-1"
                    style={{ backgroundColor: p.active ? '#4285F4' : 'transparent' }}
                  />
                  <div className="text-[7px] font-bold truncate">{p.name}</div>
                  <div className="font-mono-num text-[9px] font-bold">{p.price}</div>
                </div>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-1">
              <div className="h-[20px] bg-[#34A853] text-white flex items-center justify-center text-[7px] font-bold">
                PRO-2026-UNLOCK
              </div>
              <div className="h-[20px] bg-[#FBBC05] text-[#202124] flex items-center justify-center text-[7px] font-bold">
                Review PASS
              </div>
            </div>
          </div>
        )}
      </div>

      {/* V2 58px Bottom Nav Miniature with 3px Top Indicator Bar */}
      <div className="h-[26px] grid grid-cols-5 bg-white border-t border-[#DADCE0] text-[7px] font-semibold">
        {['Notes', 'Focus', 'Themes', 'Backup', 'Pro'].map((tab, idx) => {
          const active =
            (screenId === 'workspace' && idx === 0) ||
            (screenId === 'folders' && idx === 0) ||
            (screenId === 'focus-themes' && idx === 1) ||
            (screenId === 'pro-upgrade' && idx === 4);
          return (
            <div
              key={tab}
              className="relative flex items-center justify-center"
              style={{
                color: active ? '#4285F4' : '#5F6368',
                backgroundColor: active ? 'rgba(66,133,244,0.05)' : '#FFFFFF',
              }}
            >
              {active && <span className="absolute top-0 inset-x-0 h-[2px] bg-[#4285F4]" />}
              <span>{tab}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
};
