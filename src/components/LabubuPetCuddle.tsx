import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Heart, Lock, Puzzle, Timer } from 'lucide-react';
import {
  LABUBU_ROSTER,
  LABUBU_BY_ID,
  LABUBU_UNLOCK_ORDER,
  createEmptySanctuary,
  formatDurationMinutes,
  formatRemainingLabel,
  loadSanctuary,
  nextLabubuMilestone,
  saveSanctuary,
  unlockedLabubuIds,
  type LabubuCharacterDef,
  type LabubuSanctuaryState,
} from '../lib/labubuGame';
import { LabubuSprite, PixelHeart } from './LabubuSprite';
import type { SupportedLocale } from '../data/seoContent';
import { useWordBreakRetentionTotal } from '../hooks/useWordBreakRetentionTotal';

/** Renders only the active locale branch (single-language UI). */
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
  onToast: (msg: string) => void;
  onSignInGoogle: () => void;
  /** Switches the mini-game area back to Word Break (where retention time accrues). */
  onOpenWordBreak: () => void;
  locale?: SupportedLocale;
}

/**
 * Labubu Pet Cuddle — free companion mini-game.
 *
 * Unlocks are 100% free and deterministic: each character has a fixed
 * milestone of cumulative Word-Break retention minutes (D1 ledger
 * `retention_balances.total_seconds`, written by the /word-break HUD).
 * Reaching a milestone unlocks that character automatically — no draws,
 * no purchases, and no time is deducted (the hint exchange is untouched).
 * All motion is transform-based inside fixed-height containers (CLS = 0).
 */
export const LabubuPetCuddle: React.FC<LabubuPetCuddleProps> = ({
  googleSub,
  onToast,
  onSignInGoogle,
  onOpenWordBreak,
  locale = 'vi',
}) => {
  const pick = (text: { vi: string; en: string }) => (locale === 'vi' ? text.vi : text.en);
  const { totalSeconds, loaded, signedIn } = useWordBreakRetentionTotal(googleSub);
  const [sanctuary, setSanctuary] = useState<LabubuSanctuaryState>(() =>
    (googleSub ? loadSanctuary(googleSub) : null) ?? createEmptySanctuary(googleSub ?? 'guest')
  );
  const [hearts, setHearts] = useState<BurstHeart[]>([]);
  const [jumpKey, setJumpKey] = useState(0);
  const [isJumping, setIsJumping] = useState(false);
  const jumpTimeoutRef = useRef<number | null>(null);
  const pedestalRef = useRef<HTMLDivElement | null>(null);
  const announcedRef = useRef<Set<string> | null>(null);

  // Reload cosmetic state when the account changes (never carry state across accounts).
  useEffect(() => {
    setSanctuary((googleSub ? loadSanctuary(googleSub) : null) ?? createEmptySanctuary(googleSub ?? 'guest'));
    announcedRef.current = null;
  }, [googleSub]);

  useEffect(
    () => () => {
      if (jumpTimeoutRef.current) window.clearTimeout(jumpTimeoutRef.current);
    },
    []
  );

  const totalMinutes = Math.floor(totalSeconds / 60);
  const unlockedIds = useMemo(() => unlockedLabubuIds(totalMinutes), [totalMinutes]);
  const nextCharacter = useMemo(() => nextLabubuMilestone(totalMinutes), [totalMinutes]);

  // Toast once per newly reached milestone (skips the initial load).
  useEffect(() => {
    if (!loaded) return;
    if (announcedRef.current === null) {
      announcedRef.current = new Set(unlockedIds);
      return;
    }
    const fresh = unlockedIds.filter((id) => !announcedRef.current!.has(id));
    fresh.forEach((id) => announcedRef.current!.add(id));
    const last = fresh.length > 0 ? LABUBU_BY_ID[fresh[fresh.length - 1]] : null;
    if (last) {
      onToast(pick({ vi: `Đã mở khóa miễn phí ${last.name} nhờ thời gian chơi Word Break!`, en: `${last.name} unlocked for free with your Word Break time!` }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unlockedIds, loaded]);

  const fallbackId = unlockedIds[unlockedIds.length - 1] ?? LABUBU_UNLOCK_ORDER[0].id;
  const selectedId = sanctuary.selectedId && LABUBU_BY_ID[sanctuary.selectedId] ? sanctuary.selectedId : fallbackId;
  const selected: LabubuCharacterDef = LABUBU_BY_ID[selectedId] ?? LABUBU_ROSTER[0];
  const selectedUnlocked = unlockedIds.includes(selected.id);
  const selectedAffection = sanctuary.affection[selected.id] ?? 0;

  const updateSanctuary = (fn: (prev: LabubuSanctuaryState) => LabubuSanctuaryState) => {
    setSanctuary((prev) => {
      const next = fn(prev);
      if (googleSub) saveSanctuary(next);
      return next;
    });
  };

  const selectCompanion = (id: string) => updateSanctuary((prev) => ({ ...prev, selectedId: id }));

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
      const remaining = Math.max(0, selected.thresholdMinutes - totalMinutes);
      onToast(pick({ vi: `Chơi Word Break thêm ${formatRemainingLabel(remaining)} để mở khóa miễn phí ${selected.name}!`, en: `Play Word Break for ${formatRemainingLabel(remaining)} more to unlock ${selected.name} for free!` }));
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
    // Flat & Static UI: native instant scroll only, no measured offset.
    pedestalRef.current?.scrollIntoView({ block: 'start', behavior: 'auto' });
  };

  const handlePlayCta = () => {
    focusPedestal();
    handleCuddle();
  };

  const prevMilestone = nextCharacter
    ? LABUBU_UNLOCK_ORDER.filter((c) => c.thresholdMinutes < nextCharacter.thresholdMinutes).pop()?.thresholdMinutes ?? 0
    : 0;
  const nextProgressPct = nextCharacter
    ? Math.min(100, Math.round(((totalMinutes - prevMilestone) / Math.max(1, nextCharacter.thresholdMinutes - prevMilestone)) * 100))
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
                {pick({ vi: 'Hoàn toàn miễn phí: mỗi bạn đồng hành mở khóa ở một mốc thời gian chơi Word Break cố định — không bốc thăm, không bán bằng tiền.', en: 'Completely free: each companion unlocks at a fixed Word Break play-time milestone — no random draws, never sold for money.' })}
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

          {!signedIn && (
            <div className="border border-[#B06000] bg-[#FEF7E0] p-3 space-y-2">
              <p className="m-0 text-[11px] font-semibold leading-relaxed text-[#202124]">
                {pick({ vi: 'Đăng nhập miễn phí để thời gian chơi Word Break được tích lũy và mở khóa bạn đồng hành. Khách chỉ xem trước bộ sưu tập.', en: 'Sign in for free so your Word Break play time is banked and unlocks companions. Guests can only preview the collection.' })}
              </p>
              <button
                type="button"
                onClick={onSignInGoogle}
                className="min-h-[44px] px-3 bg-[#202124] hover:bg-[#3C4043] text-white text-xs font-bold cursor-pointer"
              >
                {pick({ vi: 'Đăng nhập miễn phí', en: 'Sign in free' })}
              </button>
            </div>
          )}
        </div>
      </section>

      {/* Retention milestones HUD: Word-Break cumulative time → next free unlock */}
      <section className="bg-white border border-[#DADCE0] p-3 space-y-2.5" aria-label={pick({ vi: 'Mốc mở khóa theo thời gian chơi', en: 'Retention unlock milestones' })}>
        <div className="grid grid-cols-2 divide-x divide-[#DADCE0] border border-[#DADCE0] text-center">
          <div className="p-2">
            <div className="font-mono-num text-sm font-bold tabular-nums text-[#202124]">
              {loaded ? formatDurationMinutes(totalMinutes) : '--:--'}
            </div>
            <div className="text-[9px] font-bold uppercase text-[#5F6368]">{pick({ vi: 'Tổng thời gian Word Break', en: 'Word Break time' })}</div>
          </div>
          <div className="p-2">
            <div className="font-mono-num text-sm font-bold tabular-nums text-[#137333]">
              {unlockedIds.length}/{LABUBU_ROSTER.length}
            </div>
            <div className="text-[9px] font-bold uppercase text-[#5F6368]">{pick({ vi: 'Đã mở khóa', en: 'Unlocked' })}</div>
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between gap-2 text-[10px]">
            <span className="inline-flex items-center gap-1 font-semibold text-[#202124]">
              <Timer className="w-3 h-3 text-[#137333]" />
              {nextCharacter
                ? pick({ vi: `Mốc tiếp theo: ${nextCharacter.name}`, en: `Next milestone: ${nextCharacter.name}` })
                : pick({ vi: 'Đã mở khóa toàn bộ bạn đồng hành!', en: 'Every companion unlocked!' })}
            </span>
            <span className="font-mono-num tabular-nums text-[#5F6368]">
              {nextCharacter
                ? pick({ vi: `còn ${formatRemainingLabel(Math.max(0, nextCharacter.thresholdMinutes - totalMinutes))}`, en: `${formatRemainingLabel(Math.max(0, nextCharacter.thresholdMinutes - totalMinutes))} left` })
                : 'FULL'}
            </span>
          </div>
          <div className="mt-1 h-[10px] w-full border border-[#DADCE0] bg-[#F8F9FA]" role="progressbar" aria-valuenow={nextProgressPct} aria-valuemin={0} aria-valuemax={100}>
            <div className="h-full bg-[#34A853] transition-[width] duration-500" style={{ width: `${nextProgressPct}%` }} />
          </div>
          <div className="mt-1 flex items-center justify-between gap-2">
            <span className="text-[10px] text-[#444746]">
              {pick({ vi: 'Thời gian tích lũy khi chơi Word Break — đổi hint không làm giảm mốc mở khóa.', en: 'Time banked while playing Word Break — exchanging hints never lowers your milestones.' })}
            </span>
            <button
              type="button"
              onClick={onOpenWordBreak}
              className="shrink-0 min-h-[32px] px-2 bg-white border border-[#202124] text-[#202124] text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer"
            >
              <Puzzle className="w-3 h-3" />
              {pick({ vi: 'Chơi Word Break', en: 'Play Word Break' })}
            </button>
          </div>
        </div>
      </section>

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
              silhouette={!selectedUnlocked}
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
        {unlockedIds.length > 0 ? (
          <div className="flex gap-2 overflow-x-auto pb-1" aria-label={pick({ vi: 'Bạn đồng hành đã mở khóa', en: 'Unlocked companions' })}>
            {unlockedIds.map((id) => {
              const def = LABUBU_BY_ID[id];
              if (!def) return null;
              const isSel = id === selected.id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    selectCompanion(id);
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
            {pick({ vi: 'Chạm vào Labubu phía trên để thử nựng — bạn đầu tiên mở khóa miễn phí sau 15 phút chơi Word Break!', en: 'Tap the Labubu above to try cuddling — your first buddy unlocks free after 15 minutes of Word Break!' })}
          </p>
        )}
      </section>

      {/* Milestone roster — every character, its fixed free-unlock time, and progress */}
      <section className="bg-white border border-[#DADCE0] p-3.5 space-y-3" aria-label={pick({ vi: 'Bộ sưu tập mở khóa theo mốc', en: 'Milestone collection' })}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Bi locale={locale}
            vi="Bộ sưu tập — mốc mở khóa miễn phí"
            en="Collection — free unlock milestones"
            viClassName="text-sm font-bold text-[#202124]"
          />
          <span className="font-mono-num text-[11px] font-bold tabular-nums text-[#137333]">
            {unlockedIds.length}/{LABUBU_ROSTER.length}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {LABUBU_UNLOCK_ORDER.map((character) => {
            const unlocked = unlockedIds.includes(character.id);
            const threshold = character.thresholdMinutes;
            const progressPct = unlocked ? 100 : Math.min(100, Math.round((totalMinutes / threshold) * 100));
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
                    {pick({ vi: `Mốc ${formatRemainingLabel(threshold)}`, en: `At ${formatRemainingLabel(threshold)}` })}
                  </span>
                </div>
                <div className="h-[6px] w-full border border-[#DADCE0] bg-[#F8F9FA]">
                  <div className="h-full bg-[#34A853]" style={{ width: `${progressPct}%` }} />
                </div>
                {unlocked ? (
                  <button
                    type="button"
                    onClick={() => {
                      selectCompanion(character.id);
                      focusPedestal();
                    }}
                    className="w-full min-h-[36px] px-2 bg-[#E6F4EA] border border-[#137333] text-[#137333] text-[10px] font-bold cursor-pointer"
                  >
                    {character.id === selected.id ? pick({ vi: 'Đang chọn', en: 'Selected' }) : pick({ vi: 'Chọn bạn này', en: 'Choose' })}
                  </button>
                ) : (
                  <span className="w-full min-h-[36px] px-2 bg-[#F8F9FA] border border-[#DADCE0] text-[#5F6368] text-[10px] font-bold inline-flex items-center justify-center gap-1">
                    <Lock className="w-3 h-3" />
                    {pick({ vi: `Còn ${formatRemainingLabel(Math.max(0, threshold - totalMinutes))}`, en: `${formatRemainingLabel(Math.max(0, threshold - totalMinutes))} left` })}
                  </span>
                )}
              </div>
            );
          })}
        </div>

        <p className="m-0 text-[10px] leading-relaxed text-[#444746]">
          {pick({ vi: 'Mọi nhân vật mở khóa miễn phí theo mốc thời gian chơi Word Break được công bố sẵn ở trên. Không có bốc thăm ngẫu nhiên, không có gói trả phí hay tỉ lệ rơi — ai đạt mốc đều nhận đúng nhân vật đó.', en: 'Every character unlocks for free at the published Word Break play-time milestone above. No random draws, no paid packs, no drop rates — reaching a milestone always grants that exact character.' })}
        </p>
      </section>
    </div>
  );
};
