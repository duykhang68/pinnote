import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Gift, Heart, Lock, Sparkles, Timer } from 'lucide-react';
import {
  LABUBU_ROSTER,
  LABUBU_BY_ID,
  computeUnspentMinutes,
  createEmptySanctuary,
  formatCountdown,
  formatDurationMinutes,
  formatRemainingLabel,
  getBlindBoxWindowState,
  loadPaidSanctuary,
  nextClaimableCharacter,
  rollBlindBox,
  rollProGiftBox,
  savePaidSanctuary,
  type BlindBoxWindow,
  type LabubuBlindTier,
  LABUBU_BLIND_DROP_RATES,
  computeEffectiveBlindRates,
  type LabubuCharacterDef,
  type LabubuSanctuaryState,
} from '../lib/labubuGame';
import { LabubuSprite, PixelHeart } from './LabubuSprite';
import type { SupportedLocale } from '../data/seoContent';
import { smartJumpToElement } from '../lib/smartJump';

/** Renders only the active locale branch (single-language UI, default vi). */
const Bi: React.FC<{ vi: string; en: string; locale?: SupportedLocale; viClassName?: string }> = ({ vi, en, locale = 'vi', viClassName }) => (
  <span className="block">
    <span className={`block ${viClassName ?? ''}`}>{locale === 'en' ? en : vi}</span>
  </span>
);

const RARITY_STYLE: Record<string, { bg: string; text: string }> = {
  COMMON: { bg: '#E8EAED', text: '#3C4043' },
  RARE: { bg: '#4285F4', text: '#FFFFFF' },
  SECRET: { bg: '#8E44AD', text: '#FFFFFF' },
  MYTHIC: { bg: '#FBBC05', text: '#202124' },
};

interface BurstHeart {
  id: number;
  leftPct: number;
  color: string;
  size: number;
  delayMs: number;
}

export interface LabubuPetCuddleProps {
  googleSub: string | null;
  /** Logged-in AND active paid plan (Pro Monthly/Yearly/Student/3-Devices/Lifetime). */
  isPaidLoggedIn: boolean;
  /** Blind Box drop-rate tier: everyone may rip; rarer odds scale up with membership. */
  blindTier: LabubuBlindTier;
  /** Live-reflected active retention seconds for this browser session. */
  retentionSecondsRef: React.MutableRefObject<number>;
  /** Increments each time a new active minute is earned app-wide. */
  retentionMinuteTick: number;
  goldenWindows: readonly BlindBoxWindow[];
  blindBoxEnabled: boolean;
  /** Word Break lifetime points — raises Blind Box rare odds on top of tier rates. */
  wordBreakPoints: number;
  onToast: (msg: string) => void;
  onSignInGoogle: () => void;
  onOpenUpgrade: () => void;
  locale?: SupportedLocale;
}

/**
 * Labubu Pet Cuddle — cozy companion mini-game.
 *
 * Persistence contract: only logged-in PAID accounts write sanctuary state
 * (localStorage, keyed by Google sub). Guests and Free users play in pure
 * ephemeral React state — nothing is written, reload resets everything.
 * All motion is transform-based (idle bounce / cuddle jump / floating
 * hearts) inside fixed-height containers, so CLS stays 0.
 */
export const LabubuPetCuddle: React.FC<LabubuPetCuddleProps> = ({
  googleSub,
  isPaidLoggedIn,
  blindTier,
  retentionSecondsRef,
  retentionMinuteTick,
  goldenWindows,
  blindBoxEnabled,
  wordBreakPoints,
  onToast,
  onSignInGoogle,
  onOpenUpgrade,
  locale = 'vi',
}) => {
  const pick = (text: { vi: string; en: string }) => (locale === 'en' ? text.en : text.vi);
  const accountKey = `${googleSub ?? 'guest'}:${isPaidLoggedIn ? 'paid' : 'ephemeral'}`;
  const [sanctuary, setSanctuary] = useState<LabubuSanctuaryState>(() =>
    isPaidLoggedIn && googleSub ? loadPaidSanctuary(googleSub) ?? createEmptySanctuary(googleSub) : createEmptySanctuary(googleSub ?? 'guest')
  );
  const accountKeyRef = useRef(accountKey);
  const [selectedId, setSelectedId] = useState<string>('happy');
  const [hearts, setHearts] = useState<BurstHeart[]>([]);
  const [jumpKey, setJumpKey] = useState(0);
  const [isJumping, setIsJumping] = useState(false);
  const jumpTimeoutRef = useRef<number | null>(null);
  const [displaySeconds, setDisplaySeconds] = useState(0);
  const [nowTick, setNowTick] = useState(() => new Date());
  const [giftReveal, setGiftReveal] = useState<{ character: LabubuCharacterDef | null; bonusMinutes: number } | null>(null);
  const [blindReveal, setBlindReveal] = useState<{ character: LabubuCharacterDef | null; bonusMinutes: number } | null>(null);
  const bankedSessionMinutesRef = useRef(0);
  const pedestalRef = useRef<HTMLDivElement | null>(null);

  // Reload sanctuary when the account/paid status flips (never carry state across accounts).
  useEffect(() => {
    if (accountKeyRef.current === accountKey) return;
    accountKeyRef.current = accountKey;
    bankedSessionMinutesRef.current = Math.floor(retentionSecondsRef.current / 60);
    setGiftReveal(null);
    setBlindReveal(null);
    setSanctuary(
      isPaidLoggedIn && googleSub
        ? loadPaidSanctuary(googleSub) ?? createEmptySanctuary(googleSub)
        : createEmptySanctuary(googleSub ?? 'guest')
    );
    setSelectedId('happy');
  }, [accountKey, googleSub, isPaidLoggedIn]);

  useEffect(
    () => () => {
      if (jumpTimeoutRef.current) window.clearTimeout(jumpTimeoutRef.current);
    },
    []
  );

  // Local 1s display ticker (game subtree only; session seconds come from the app-wide ref).
  useEffect(() => {
    const id = window.setInterval(() => {
      setDisplaySeconds(retentionSecondsRef.current);
      setNowTick(new Date());
    }, 1000);
    return () => window.clearInterval(id);
  }, [retentionSecondsRef]);

  const updateSanctuary = (fn: (prev: LabubuSanctuaryState) => LabubuSanctuaryState) => {
    setSanctuary((prev) => {
      const next = fn(prev);
      if (isPaidLoggedIn) savePaidSanctuary(next);
      return next;
    });
  };

  // Bank earned session minutes into the paid sanctuary (paid accounts only).
  useEffect(() => {
    if (!isPaidLoggedIn) return;
    const sessionMinutes = Math.floor(retentionSecondsRef.current / 60);
    const delta = sessionMinutes - bankedSessionMinutesRef.current;
    if (delta <= 0) return;
    bankedSessionMinutesRef.current = sessionMinutes;
    updateSanctuary((prev) => ({ ...prev, totalMinutesEarned: prev.totalMinutesEarned + delta }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [retentionMinuteTick, isPaidLoggedIn]);

  const sessionMinutes = Math.floor(displaySeconds / 60);
  const paidBankedMinutes = isPaidLoggedIn ? sanctuary.totalMinutesEarned : 0;
  const totalMinutes = paidBankedMinutes + (isPaidLoggedIn ? sessionMinutes - bankedSessionMinutesRef.current : sessionMinutes);
  const unspentMinutes = computeUnspentMinutes({
    totalMinutesEarned: totalMinutes,
    bonusMinutes: sanctuary.bonusMinutes,
    unlockedIds: sanctuary.unlockedIds,
  });
  const nextCharacter = useMemo(
    () => nextClaimableCharacter(sanctuary.unlockedIds),
    [sanctuary.unlockedIds]
  );
  const selected: LabubuCharacterDef = LABUBU_BY_ID[selectedId] ?? LABUBU_ROSTER[0];
  const selectedUnlocked = sanctuary.unlockedIds.includes(selected.id);
  const selectedAffection = sanctuary.affection[selected.id] ?? 0;

  const windowState = useMemo(
    () => getBlindBoxWindowState(blindBoxEnabled ? goldenWindows : [], nowTick),
    [blindBoxEnabled, goldenWindows, nowTick]
  );
  const blindOpenKey = windowState.activeWindow
    ? `${windowState.dateKey}#${windowState.activeWindow.id}`
    : null;
  const blindAlreadyOpened = Boolean(blindOpenKey && sanctuary.blindBoxOpens.includes(blindOpenKey));

  const spawnHearts = () => {
    const colors = ['#EA4335', '#FBBC05', '#F06292'];
    const burst: BurstHeart[] = Array.from({ length: 6 }, (_, i) => ({
      id: Date.now() + i,
      leftPct: 30 + Math.random() * 40,
      color: colors[i % colors.length],
      size: 13 + Math.round(Math.random() * 8),
      delayMs: i * 70,
    }));
    setHearts((prev) => [...prev.slice(-12), ...burst]);
    window.setTimeout(() => {
      setHearts((prev) => prev.filter((h) => !burst.some((b) => b.id === h.id)));
    }, 1100);
  };

  const triggerJump = () => {
    setJumpKey((k) => k + 1);
    setIsJumping(true);
    if (jumpTimeoutRef.current) window.clearTimeout(jumpTimeoutRef.current);
    jumpTimeoutRef.current = window.setTimeout(() => setIsJumping(false), 560);
  };

  const handleCuddle = () => {
    triggerJump();
    spawnHearts();
    if (!selectedUnlocked) {
      const remaining = selected.thresholdMinutes !== null ? Math.max(0, selected.thresholdMinutes - unspentMinutes) : 0;
      onToast(
        selected.thresholdMinutes !== null
          ? pick({ vi: `Hãy tiếp tục đồng hành ${formatRemainingLabel(remaining)} để mở khóa ${selected.name}!`, en: `Keep hanging out for ${formatRemainingLabel(remaining)} to unlock ${selected.name}!` })
          : pick({ vi: `${selected.name} chỉ có trong Túi Mù Lifetime!`, en: `${selected.name} is Lifetime Blind Box exclusive!` })
      );
      return;
    }
    const nextAffection = Math.min(100, selectedAffection + 2);
    updateSanctuary((prev) => ({
      ...prev,
      affection: { ...prev.affection, [selected.id]: Math.min(100, (prev.affection[selected.id] ?? 0) + 2) },
    }));
    if (nextAffection === 25 || nextAffection === 50 || nextAffection === 75 || nextAffection === 100) {
      onToast(
        nextAffection === 100
          ? pick({ vi: `${selected.name} tràn đầy âu yếm rồi!`, en: `${selected.name} is bursting with affection!` })
          : pick({ vi: `${selected.name} rất thích được nựng! Độ âu yếm ${nextAffection}%`, en: `${selected.name} loves the cuddles! Affection ${nextAffection}%` })
      );
    }
  };

  const focusPedestal = () => {
    smartJumpToElement(pedestalRef.current);
  };

  const handlePlayCta = () => {
    focusPedestal();
    handleCuddle();
  };

  const handleExchange = (character: LabubuCharacterDef) => {
    if (character.thresholdMinutes === null) return;
    if (unspentMinutes < character.thresholdMinutes) {
      onToast(
        pick({ vi: `Chưa đủ thời gian gắn bó — còn ${formatRemainingLabel(character.thresholdMinutes - unspentMinutes)} nữa!`, en: `Not enough time yet — ${formatRemainingLabel(character.thresholdMinutes - unspentMinutes)} to go!` })
      );
      return;
    }
    updateSanctuary((prev) =>
      prev.unlockedIds.includes(character.id)
        ? prev
        : { ...prev, unlockedIds: [...prev.unlockedIds, character.id] }
    );
    setSelectedId(character.id);
    triggerJump();
    spawnHearts();
    onToast(pick({ vi: `Đã mở khóa ${character.name}! Chào mừng đến khu sanctuary!`, en: `Unlocked ${character.name}! Welcome to the sanctuary!` }));
  };

  const handleOpenGiftBox = () => {
    if (sanctuary.pendingGiftBoxes <= 0) return;
    const roll = rollProGiftBox(sanctuary.unlockedIds);
    updateSanctuary((prev) => ({
      ...prev,
      pendingGiftBoxes: Math.max(0, prev.pendingGiftBoxes - 1),
      unlockedIds: roll.character ? [...prev.unlockedIds, roll.character.id] : prev.unlockedIds,
      bonusMinutes: prev.bonusMinutes + roll.bonusMinutes,
    }));
    setGiftReveal(roll);
    if (roll.character) setSelectedId(roll.character.id);
    triggerJump();
    spawnHearts();
    onToast(
      roll.character
        ? pick({ vi: `Hộp quà Pro: ${roll.character.name} đã gia nhập sanctuary!`, en: `Pro Gift Box: ${roll.character.name} joined your sanctuary!` })
        : pick({ vi: `Hộp quà Pro: +${roll.bonusMinutes} phút gắn bó thưởng!`, en: `Pro Gift Box: +${roll.bonusMinutes} bonus retention minutes!` })
    );
  };

  const handleRipBlindBox = () => {
    if (!windowState.activeWindow || !blindOpenKey || blindAlreadyOpened) return;
    const roll = rollBlindBox(sanctuary.unlockedIds, blindTier, wordBreakPoints);
    updateSanctuary((prev) => ({
      ...prev,
      unlockedIds: roll.character ? [...prev.unlockedIds, roll.character.id] : prev.unlockedIds,
      bonusMinutes: prev.bonusMinutes + roll.bonusMinutes,
      blindBoxOpens: [...prev.blindBoxOpens, blindOpenKey],
    }));
    setBlindReveal(roll);
    if (roll.character) setSelectedId(roll.character.id);
    triggerJump();
    spawnHearts();
    onToast(
      roll.character
        ? pick({ vi: `Xé Túi Mù: ${roll.character.name} (${roll.character.rarity}) xuất hiện!`, en: `Blind Box Rip: ${roll.character.name} (${roll.character.rarity}) appeared!` })
        : pick({ vi: `Xé Túi Mù: trùng ${roll.rarity} — +${roll.bonusMinutes} phút gắn bó thưởng!`, en: `Blind Box Rip: duplicate ${roll.rarity} — +${roll.bonusMinutes} bonus retention minutes!` })
    );
  };

  const sessionLabel = (() => {
    const h = Math.floor(displaySeconds / 3600);
    const m = Math.floor((displaySeconds % 3600) / 60);
    const sec = displaySeconds % 60;
    const mm = String(m).padStart(2, '0');
    const ss = String(sec).padStart(2, '0');
    return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
  })();

  const nextProgressPct =
    nextCharacter?.thresholdMinutes
      ? Math.min(100, Math.round((unspentMinutes / nextCharacter.thresholdMinutes) * 100))
      : 100;

  return (
    <div className="space-y-3">
      {/* Masthead + Primary Play CTA (above the fold, 390px & 780px) */}
      <section className="bg-white border border-[#202124]">
        <div className="h-[3px] w-full bg-[#FBBC05]" />
        <div className="p-3.5 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <Bi locale={locale}
                vi="Labubu Pet Cuddle — Nựng & Ôm Labubu"
                en="Labubu Pet Cuddle — Cuddle your companion"
                viClassName="text-base font-bold leading-snug text-[#202124]"
              />
              <p className="m-0 mt-1 text-[11px] leading-relaxed text-[#5F6368]">
                {pick({ vi: 'Dành thời gian trong app để mở khóa bạn đồng hành mới — không mua bằng tiền, chỉ bằng thời gian gắn bó.', en: 'Spend active time in the app to unlock companions — never bought with money, only earned with retention time.' })}
              </p>
            </div>
            <div className="w-12 h-12 shrink-0">
              <LabubuSprite character={LABUBU_BY_ID.happy} idleBounce className="block h-full w-full" />
            </div>
          </div>

          <button
            type="button"
            onClick={handlePlayCta}
            className="w-full min-h-[52px] px-4 bg-[#34A853] hover:bg-[#2B8A43] text-white border-2 border-[#FBBC05] text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <Heart className="w-5 h-5 shrink-0" fill="currentColor" />
            <span className="text-center leading-tight">
              <span className="block">{pick({ vi: 'Chơi ngay & nựng Labubu', en: 'Cuddle & Play Now' })}</span>
            </span>
          </button>

          {!isPaidLoggedIn && (
            <div className="border border-[#B06000] bg-[#FEF7E0] p-3 space-y-2">
              <p className="m-0 text-[11px] font-semibold leading-relaxed text-[#202124]">
                {pick({ vi: 'Chế độ chơi Khách/Free — Tiến trình không được lưu. Đăng nhập & nâng cấp Pro để lưu khu sanctuary Labubu & lịch sử chơi của bạn.', en: 'Guest / Free Play Mode — Progress is not saved. Log in & upgrade to Pro to save your Labubu sanctuary & history.' })}
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={onSignInGoogle}
                  className="min-h-[44px] px-3 bg-[#202124] hover:bg-[#3C4043] text-white text-xs font-bold cursor-pointer"
                >
                  {pick({ vi: 'Đăng nhập', en: 'Log in' })}
                </button>
                <button
                  type="button"
                  onClick={onOpenUpgrade}
                  className="min-h-[44px] px-3 bg-white border border-[#137333] text-[#137333] text-xs font-bold cursor-pointer inline-flex items-center gap-1"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  {pick({ vi: 'Mở khóa Pro', en: 'Upgrade to Pro' })}
                </button>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Retention HUD: session timer / total / next-unlock countdown bar */}
      <section className="bg-white border border-[#DADCE0] p-3 space-y-2.5" aria-label={pick({ vi: 'Bộ đếm thời gian gắn bó', en: 'Retention timer' })}>
        <div className="grid grid-cols-3 divide-x divide-[#DADCE0] border border-[#DADCE0] text-center">
          <div className="p-2">
            <div className="font-mono-num text-sm font-bold tabular-nums text-[#202124]">{sessionLabel}</div>
            <div className="text-[9px] font-bold uppercase text-[#5F6368]">{pick({ vi: 'Phiên này', en: 'Session' })}</div>
          </div>
          <div className="p-2">
            <div className="font-mono-num text-sm font-bold tabular-nums text-[#202124]">
              {formatDurationMinutes(totalMinutes)}
            </div>
            <div className="text-[9px] font-bold uppercase text-[#5F6368]">{pick({ vi: 'Tổng gắn bó', en: 'Total' })}</div>
          </div>
          <div className="p-2">
            <div className="font-mono-num text-sm font-bold tabular-nums text-[#137333]">
              {formatDurationMinutes(unspentMinutes)}
            </div>
            <div className="text-[9px] font-bold uppercase text-[#5F6368]">{pick({ vi: 'Chưa chi tiêu', en: 'Unspent' })}</div>
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between gap-2 text-[10px]">
            <span className="inline-flex items-center gap-1 font-semibold text-[#202124]">
              <Timer className="w-3 h-3 text-[#137333]" />
              {nextCharacter
                ? pick({ vi: `Bạn tiếp theo: ${nextCharacter.name}`, en: `Next companion: ${nextCharacter.name}` })
                : pick({ vi: 'Đã sưu tập đủ mọi bạn đồng hành thường!', en: 'Collected all regular companions!' })}
            </span>
            <span className="font-mono-num tabular-nums text-[#5F6368]">
              {nextCharacter?.thresholdMinutes
                ? pick({ vi: `còn ${formatRemainingLabel(Math.max(0, nextCharacter.thresholdMinutes - unspentMinutes))}`, en: `${formatRemainingLabel(Math.max(0, nextCharacter.thresholdMinutes - unspentMinutes))} left` })
                : 'FULL'}
            </span>
          </div>
          <div className="mt-1 h-[10px] w-full border border-[#DADCE0] bg-[#F8F9FA]" role="progressbar" aria-valuenow={nextProgressPct} aria-valuemin={0} aria-valuemax={100}>
            <div className="h-full bg-[#34A853] transition-[width] duration-500" style={{ width: `${nextProgressPct}%` }} />
          </div>
          <div className="mt-0.5 text-[10px] text-[#444746]">
            {pick({ vi: 'Mở khóa hoàn toàn bằng thời gian hoạt động trong app — ẩn tab làm tạm dừng đếm.', en: 'Unlocked purely by active in-app time — hidden tabs pause the timer.' })}
          </div>
        </div>
      </section>

      {/* Pro Gift Box (paid only) */}
      {isPaidLoggedIn && sanctuary.pendingGiftBoxes > 0 && (
        <section className="bg-[#E6F4EA] border border-[#137333] p-3.5 space-y-2.5">
          <Bi locale={locale}
            vi="Hộp Quà Labubu chào mừng Pro của bạn!"
            en="Your Pro welcome Labubu Gift Box!"
            viClassName="text-sm font-bold text-[#202124]"
          />
          <button
            type="button"
            onClick={handleOpenGiftBox}
            className="w-full min-h-[48px] px-4 bg-[#137333] hover:bg-[#0F5C28] text-white text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <Gift className="w-4 h-4" />
            <span>
              {pick({ vi: 'Mở Hộp Quà', en: 'Open Gift Box' })}
              <span className="block text-[10px] font-medium opacity-90">{pick({ vi: 'Đảm bảo Rare/Secret', en: 'Guaranteed Rare/Secret' })}</span>
            </span>
          </button>
        </section>
      )}

      {/* Blind Box golden windows — every tier may rip; rarer odds scale with membership */}
      {blindBoxEnabled && (
        <section className="bg-white border border-[#202124] p-3.5 space-y-2.5">
          <div className="flex items-start justify-between gap-2">
            <Bi locale={locale}
              vi="Túi Mù Labubu — Xé trong khung giờ vàng"
              en="Labubu Blind Box — rip during golden windows"
              viClassName="text-sm font-bold text-[#202124]"
            />
            <span className="font-mono-num text-xs font-bold tabular-nums text-[#B06000] shrink-0">
              {formatCountdown(windowState.secondsToFlip)}
            </span>
          </div>
          <p className="m-0 text-[10px] leading-relaxed text-[#444746]">
            {locale === 'en'
              ? `Rare-drop chance (Rare+Secret+Mythic): Lifetime 82% · Pro 60% · Guest/Free 38%${(() => {
                  const eff = computeEffectiveBlindRates(blindTier, wordBreakPoints);
                  return eff.wordBreakBonusPercent > 0
                    ? ` — yours: ${eff.rarePlusPercent}% (your Word Break score adds +${eff.wordBreakBonusPercent}%). Higher tiers roll rarer; everyone can rip during golden windows.`
                    : '. Higher tiers roll rarer; everyone can rip during golden windows.';
                })()}`
              : <>
                  Tỉ lệ ra hàng hiếm (Rare+Secret+Mythic): Lifetime 82% · Pro 60% · Khách/Free 38%
                  {(() => {
                    const eff = computeEffectiveBlindRates(blindTier, wordBreakPoints);
                    return eff.wordBreakBonusPercent > 0
                      ? <> — của bạn: {eff.rarePlusPercent}% (điểm Word Break <strong className="font-mono-num tabular-nums text-[#137333]">{wordBreakPoints}</strong> giúp +{eff.wordBreakBonusPercent}%).</>
                      : '.';
                  })()}
                </>}
          </p>
          <p className="m-0 text-[10px] leading-relaxed text-[#444746]">
            {windowState.activeWindow
              ? pick({ vi: `Đang mở: ${windowState.activeWindow.label} (${windowState.activeWindow.startTime}–${windowState.activeWindow.endTime}) — còn ${formatCountdown(windowState.secondsToFlip)}.`, en: `Open now: ${windowState.activeWindow.label} — closes in ${formatCountdown(windowState.secondsToFlip)}.` })
              : pick({ vi: `Cửa sổ tiếp theo: ${windowState.nextWindow?.label ?? ''} mở sau ${formatCountdown(windowState.secondsToFlip)}.`, en: `Next window opens in ${formatCountdown(windowState.secondsToFlip)}.` })}
          </p>
          <button
            type="button"
            disabled={!windowState.activeWindow || blindAlreadyOpened}
            onClick={handleRipBlindBox}
            className="w-full min-h-[48px] px-4 bg-[#FBBC05] hover:bg-[#F2B100] text-[#202124] border border-[#202124] text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Sparkles className="w-4 h-4" />
            <span>
              {windowState.activeWindow
                ? blindAlreadyOpened
                  ? pick({ vi: 'Đã xé khung này', en: 'Already ripped this window' })
                  : pick({ vi: 'Xé Túi Mù Ngay', en: 'Rip Blind Box Now' })
                : pick({ vi: 'Chưa tới giờ vàng', en: 'Waiting for golden window' })}
            </span>
          </button>
        </section>
      )}

      {/* Sanctuary pedestal: cuddle canvas */}
      <section className="bg-white border border-[#DADCE0] p-3.5 space-y-3">
        <Bi locale={locale}
          vi="Khu Sanctuary — chạm vào Labubu để nựng"
          en="Sanctuary — tap the Labubu to cuddle"
          viClassName="text-sm font-bold text-[#202124]"
        />

        <div
          ref={pedestalRef}
          className="relative border border-[#DADCE0] bg-[#F8F9FA] h-[250px] sm:h-[290px] overflow-hidden"
        >
          <div className="absolute inset-x-0 bottom-0 h-[46px] bg-[#E6F4EA] border-t border-[#DADCE0]" />
          <button
            type="button"
            onClick={handleCuddle}
            aria-label={pick({ vi: `Nựng ${selected.name}`, en: `Cuddle ${selected.name}` })}
            className="absolute left-1/2 top-3 -translate-x-1/2 w-[168px] h-[210px] sm:w-[196px] sm:h-[244px] cursor-pointer"
          >
            <LabubuSprite
              character={selected}
              silhouette={!selectedUnlocked && selected.thresholdMinutes !== null}
              idleBounce={!isJumping}
              jumpKey={jumpKey}
              className="block h-full w-full"
            />
          </button>

          {/* Floating pixel hearts (transform-only, pointer-events none) */}
          <div className="pointer-events-none absolute inset-0" aria-hidden="true">
            {hearts.map((heart) => (
              <span
                key={heart.id}
                className="labubu-heart-float absolute top-[34%]"
                style={{ left: `${heart.leftPct}%`, animationDelay: `${heart.delayMs}ms` }}
              >
                <PixelHeart color={heart.color} size={heart.size} />
              </span>
            ))}
          </div>

          <div className="absolute bottom-2 inset-x-0 text-center">
            <div className="font-mono-num text-[11px] font-bold text-[#202124]">
              {selected.name} · {selectedUnlocked ? pick({ vi: `Âu yếm ${selectedAffection}%`, en: `Affection ${selectedAffection}%` }) : pick({ vi: 'Chưa mở khóa', en: 'Locked' })}
            </div>
            <div className="mx-auto mt-1 h-[8px] w-[160px] border border-[#DADCE0] bg-white">
              <div
                className="h-full bg-[#EA4335] transition-[width] duration-300"
                style={{ width: `${selectedUnlocked ? selectedAffection : 0}%` }}
              />
            </div>
          </div>
        </div>

        {/* Companion selector (unlocked buddies) */}
        {sanctuary.unlockedIds.length > 0 ? (
          <div className="flex gap-2 overflow-x-auto pb-1" aria-label={pick({ vi: 'Bạn đồng hành đã mở khóa', en: 'Unlocked companions' })}>
            {sanctuary.unlockedIds.map((id) => {
              const def = LABUBU_BY_ID[id];
              if (!def) return null;
              const isSel = id === selected.id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setSelectedId(id);
                    triggerJump();
                    spawnHearts();
                  }}
                  aria-pressed={isSel}
                  className={`shrink-0 w-[64px] min-h-[76px] p-1.5 border text-center cursor-pointer ${isSel ? 'border-[#137333] bg-[#E6F4EA]' : 'border-[#DADCE0] bg-white'}`}
                >
                  <span className="block h-[44px] w-[44px] mx-auto">
                    <LabubuSprite character={def} idleBounce={isSel && !isJumping} jumpKey={isSel ? jumpKey : 0} className="block h-full w-full" />
                  </span>
                  <span className="block text-[8px] font-bold leading-tight text-[#202124]">{def.name.replace('Labubu ', '')}</span>
                </button>
              );
            })}
          </div>
        ) : (
          <p className="m-0 text-[11px] text-[#444746]">
            {pick({ vi: 'Chạm vào Labubu phía trên để thử nựng — mở khóa bạn đầu tiên chỉ sau 15 phút gắn bó!', en: 'Tap the Labubu above to try cuddling — your first buddy unlocks after just 15 minutes!' })}
          </p>
        )}
      </section>

      {/* Reveal cards */}
      {(giftReveal || blindReveal) && (
        <section className="bg-white border border-[#FBBC05] bg-[#FEF7E0] p-3.5" aria-live="polite">
          {(() => {
            const reveal = giftReveal ?? blindReveal;
            if (!reveal) return null;
            const isGift = Boolean(giftReveal);
            return (
              <div className="flex items-center gap-3">
                {reveal.character ? (
                  <span className="block w-[72px] h-[82px] shrink-0">
                    <LabubuSprite character={reveal.character} idleBounce className="block h-full w-full" />
                  </span>
                ) : (
                  <span className="w-[72px] h-[82px] shrink-0 flex items-center justify-center border border-[#FBBC05] bg-white">
                    <Sparkles className="w-7 h-7 text-[#B06000]" />
                  </span>
                )}
                <div className="min-w-0 space-y-1">
                  <Bi locale={locale}
                    vi={isGift ? 'Từ Hộp Quà Pro:' : 'Từ Túi Mù Lifetime:'}
                    en={isGift ? 'From your Pro Gift Box:' : 'From the Lifetime Blind Box:'}
                    viClassName="text-xs font-bold text-[#202124]"
                  />
                  <div className="text-sm font-bold text-[#202124]">
                    {reveal.character
                      ? reveal.character.name
                      : pick({ vi: `+${reveal.bonusMinutes} phút gắn bó thưởng`, en: `+${reveal.bonusMinutes} bonus minutes` })}
                  </div>
                  {reveal.character && (
                    <span
                      className="inline-block px-1.5 py-0.5 text-[9px] font-bold"
                      style={{ backgroundColor: RARITY_STYLE[reveal.character.rarity].bg, color: RARITY_STYLE[reveal.character.rarity].text }}
                    >
                      {reveal.character.rarity}
                    </span>
                  )}
                </div>
              </div>
            );
          })()}
        </section>
      )}

      {/* Exchange Hub */}
      <section className="bg-white border border-[#DADCE0] p-3.5 space-y-3" aria-label={pick({ vi: 'Trung tâm đổi thưởng', en: 'Retention Exchange Hub' })}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Bi locale={locale}
            vi="Trung tâm đổi thưởng gắn bó"
            en="Retention Exchange Hub"
            viClassName="text-sm font-bold text-[#202124]"
          />
          <span className="font-mono-num text-[11px] font-bold tabular-nums text-[#137333]">
            {sanctuary.unlockedIds.length}/{LABUBU_ROSTER.length} · {pick({ vi: `Chưa dùng ${formatDurationMinutes(unspentMinutes)}`, en: `Unspent ${formatDurationMinutes(unspentMinutes)}` })}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {LABUBU_ROSTER.map((character) => {
            const unlocked = sanctuary.unlockedIds.includes(character.id);
            const isMythic = character.rarity === 'MYTHIC';
            const threshold = character.thresholdMinutes;
            const canExchange = !unlocked && threshold !== null && unspentMinutes >= threshold;
            const progressPct =
              threshold !== null
                ? unlocked
                  ? 100
                  : Math.min(100, Math.round((unspentMinutes / threshold) * 100))
                : unlocked
                  ? 100
                  : 0;
            return (
              <div key={character.id} className="border border-[#DADCE0] bg-white p-2 space-y-1.5">
                <div className="h-[76px] flex items-end justify-center">
                  <LabubuSprite
                    character={character}
                    silhouette={!unlocked}
                    idleBounce={unlocked && character.id === selected.id && !isJumping}
                    jumpKey={unlocked && character.id === selected.id ? jumpKey : 0}
                    className="block h-[76px] w-[64px]"
                  />
                </div>
                <div className="min-h-[28px]">
                  <div className="text-[11px] font-bold leading-tight text-[#202124]">{character.name}</div>
                  <div className="text-[9px] leading-snug text-[#444746]">{locale === 'en' ? character.titleEn : character.titleVi}</div>
                </div>
                <div className="flex items-center justify-between gap-1">
                  <span
                    className="px-1.5 py-0.5 text-[8px] font-bold"
                    style={{ backgroundColor: RARITY_STYLE[character.rarity].bg, color: RARITY_STYLE[character.rarity].text }}
                  >
                    {character.rarity}
                  </span>
                  <span className="font-mono-num text-[9px] tabular-nums text-[#5F6368]">
                    {threshold !== null ? pick({ vi: `${formatRemainingLabel(threshold)} gắn bó`, en: `${formatRemainingLabel(threshold)} retention` }) : pick({ vi: 'Túi Mù', en: 'Blind Box' })}
                  </span>
                </div>
                <div className="h-[6px] w-full border border-[#DADCE0] bg-[#F8F9FA]">
                  <div className="h-full bg-[#34A853]" style={{ width: `${progressPct}%` }} />
                </div>
                {unlocked ? (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedId(character.id);
                      focusPedestal();
                    }}
                    className="w-full min-h-[36px] px-2 bg-[#E6F4EA] border border-[#137333] text-[#137333] text-[10px] font-bold cursor-pointer"
                  >
                    {pick({ vi: 'Đã mở khóa', en: 'Selected' })}
                  </button>
                ) : isMythic ? (
                  <button
                    type="button"
                    disabled
                    className="w-full min-h-[36px] px-2 bg-[#F8F9FA] border border-[#DADCE0] text-[#5F6368] text-[10px] font-bold inline-flex items-center justify-center gap-1 cursor-not-allowed"
                  >
                    <Lock className="w-3 h-3" />
                    {pick({ vi: 'Trong Túi Mù', en: 'Blind Box' })}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleExchange(character)}
                    disabled={!canExchange}
                    className="w-full min-h-[36px] px-2 bg-[#34A853] hover:bg-[#2B8A43] text-white text-[10px] font-bold cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                  >
                    {canExchange
                      ? pick({ vi: 'Đổi thời gian', en: 'Exchange' })
                      : pick({ vi: `Còn ${formatRemainingLabel(Math.max(0, (threshold ?? 0) - unspentMinutes))}`, en: `${formatRemainingLabel(Math.max(0, (threshold ?? 0) - unspentMinutes))} left` })}
                  </button>
                )}
              </div>
            );
          })}
        </div>

        <p className="m-0 text-[10px] leading-relaxed text-[#444746]">
          {pick({ vi: 'Nhân vật thường mở khóa hoàn toàn bằng thời gian gắn bó thực trong app — không bán bằng tiền. Nâng cấp Pro nhận 1 Hộp Quà (đảm bảo Rare/Secret); mọi hạng đều xé Túi Mù được trong khung giờ vàng, hạng càng cao tỉ lệ ra hàng hiếm càng lớn (Lifetime 82%).', en: 'Standard characters unlock purely with real in-app retention time — never sold for money. Pro includes 1 Gift Box (guaranteed Rare/Secret); every tier can rip Blind Boxes during golden windows, with higher tiers rolling rarer drops (Lifetime 82%).' })}
        </p>
      </section>
    </div>
  );
};
