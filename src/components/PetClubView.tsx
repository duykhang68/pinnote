import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Clock3, Heart, LogIn, Puzzle, Sparkles, Timer } from 'lucide-react';
import type { SupportedLocale } from '../data/seoContent';
import {
  PET_CLUB_CHARACTERS,
  RARITY_TIERS,
  findPetCharacter,
  nextPetMilestone,
  petMilestoneMinutes,
  renderPetStageSvg,
  type PetCharacterEntry,
  type PetRarityTier,
} from '../lib/petClub/catalog';
import { CARE_ACTIONS, type CareActionType } from '../lib/petClub/engine';
import {
  AFFECTION_TITLE_EN,
  CARE_LABEL_EN,
  CARE_REACTION_EN,
  CHARACTER_DESC_EN,
} from '../lib/petClub/copy';
import {
  GUEST_CUDDLE_LIMIT,
  getGuestCuddleCount,
  getPetClubView,
  performCareAction,
  recordGuestCuddle,
  recordHeartbeat,
  selectActivePet,
  syncRetentionUnlocks,
  type PetClubViewState,
} from '../lib/petClub/storage';
import { useWordBreakRetentionTotal } from '../hooks/useWordBreakRetentionTotal';

export interface PetClubViewProps {
  locale: SupportedLocale;
  onBackToWorkspace: () => void;
  onToast: (message: string) => void;
  /** Google sub when signed in — reads the Word-Break retention ledger. */
  googleSub?: string | null;
  onSignInGoogle?: () => void;
  /** Opens /word-break, where retention time accrues. */
  onOpenWordBreak?: () => void;
}

type CabinetFilter = 'all' | PetRarityTier | 'labubu' | 'pikachu';

function formatDurationMmSs(totalSec: number): string {
  const s = Math.max(0, Math.floor(totalSec));
  const min = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(min).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

/** `45m` · `3h` · `18h 30m` — milestone labels (locale-neutral units). */
function formatMinutesLabel(minutes: number): string {
  const mins = Math.max(0, Math.ceil(minutes));
  if (mins < 60) return `${mins}m`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

/**
 * /pet-club — free pixel pet camp. Every character unlocks for free at a
 * fixed, published Word-Break retention milestone (D1
 * `retention_balances.total_seconds`). No draws, no passes, no checkout.
 */
export const PetClubView: React.FC<PetClubViewProps> = ({
  locale,
  onBackToWorkspace,
  onToast,
  googleSub = null,
  onSignInGoogle,
  onOpenWordBreak,
}) => {
  const t = (vi: string, en: string) => (locale === 'vi' ? vi : en);
  const { totalSeconds, loaded, signedIn } = useWordBreakRetentionTotal(googleSub);
  const totalMinutes = Math.floor(totalSeconds / 60);
  const [view, setView] = useState<PetClubViewState>(() => getPetClubView());
  const [mood, setMood] = useState<string | null>(null);
  const [bubble, setBubble] = useState<string | null>(null);
  const [filter, setFilter] = useState<CabinetFilter>('all');
  const [lastUnlocked, setLastUnlocked] = useState<PetCharacterEntry | null>(null);
  /* Guest limits: 3 shared cuddles (stage tap + "pet" care button), and the
     camp pet stays the default starter — "Bring to camp" asks to sign in. */
  const isGuest = !signedIn;
  const [guestCuddles, setGuestCuddles] = useState<number>(() => getGuestCuddleCount());
  const [guestOffer, setGuestOffer] = useState<'cuddle' | null>(null);
  const [cageOfferSlug, setCageOfferSlug] = useState<string | null>(null);
  const guestCuddlesLeft = Math.max(0, GUEST_CUDDLE_LIMIT - guestCuddles);
  const guestCuddleBlocked = isGuest && guestCuddlesLeft === 0;
  const presenceSecondsRef = useRef(0);
  const bubbleTimerRef = useRef<number | null>(null);
  const moodTimerRef = useRef<number | null>(null);

  const ownedMap = useMemo(
    () => new Map(view.ownedPets.map((o) => [o.slug, o])),
    [view.ownedPets],
  );
  const stagePet: PetCharacterEntry =
    (!isGuest && view.profile.activePetSlug ? findPetCharacter(view.profile.activePetSlug) : undefined) ??
    PET_CLUB_CHARACTERS[0];
  const activeMood = mood ?? stagePet.defaultMood;
  const totalChars = view.totalCharacters;
  const nextPet = nextPetMilestone(totalMinutes);
  const nextPetMinutes = nextPet ? petMilestoneMinutes(nextPet.slug) : 0;
  const nextPct = nextPet ? Math.min(100, Math.round((totalMinutes / Math.max(1, nextPetMinutes)) * 100)) : 100;

  /* Free milestone unlocks: sync whenever the Word-Break ledger total moves. */
  useEffect(() => {
    if (!loaded) return;
    const res = syncRetentionUnlocks(totalMinutes);
    setView(res.state);
    if (res.newlyUnlocked.length > 0) {
      const newest = res.newlyUnlocked[res.newlyUnlocked.length - 1];
      setLastUnlocked(newest);
      onToast(
        res.newlyUnlocked.length === 1
          ? t(`Mở khóa miễn phí: ${newest.fullName}!`, `Unlocked for free: ${newest.fullName}!`)
          : t(`Mở khóa miễn phí ${res.newlyUnlocked.length} bé mới nhờ thời gian chơi Word Break!`, `${res.newlyUnlocked.length} new pets unlocked for free with your Word Break time!`),
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [totalMinutes, loaded]);

  const showBubble = (text: string, nextMood: string) => {
    setBubble(text);
    setMood(nextMood);
    if (bubbleTimerRef.current) window.clearTimeout(bubbleTimerRef.current);
    if (moodTimerRef.current) window.clearTimeout(moodTimerRef.current);
    bubbleTimerRef.current = window.setTimeout(() => setBubble(null), 2800);
    moodTimerRef.current = window.setTimeout(() => setMood(null), 2600);
  };

  useEffect(() => {
    const id = window.setInterval(() => {
      const now = Date.now();
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        presenceSecondsRef.current += 1;
        if (presenceSecondsRef.current >= 60) {
          presenceSecondsRef.current = 0;
          const res = recordHeartbeat({ nowMs: now });
          if (res.ok) setView(res.state);
        }
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(
    () => () => {
      if (bubbleTimerRef.current) window.clearTimeout(bubbleTimerRef.current);
      if (moodTimerRef.current) window.clearTimeout(moodTimerRef.current);
    },
    [],
  );

  const describe = (entry: PetCharacterEntry): string =>
    locale === 'en' ? CHARACTER_DESC_EN[entry.slug] ?? entry.description : entry.description;

  /* Signing in lifts every guest limit — drop any open sign-in offer. */
  useEffect(() => {
    if (signedIn) {
      setGuestOffer(null);
      setCageOfferSlug(null);
    }
  }, [signedIn]);

  const handleCare = (action: CareActionType) => {
    if (action === 'pet' && guestCuddleBlocked) {
      setGuestOffer('cuddle');
      onToast(
        t(
          `Bạn đã dùng hết ${GUEST_CUDDLE_LIMIT} lượt nựng dành cho khách — đăng nhập để nựng tiếp.`,
          `You've used all ${GUEST_CUDDLE_LIMIT} guest cuddles — sign in to keep cuddling.`,
        ),
      );
      return;
    }
    const res = performCareAction(action);
    if (!res.ok) {
      if (res.code === 'COOLDOWN') {
        onToast(
          t(
            `Bé vừa được chăm, đợi ${res.retryAfterSec ?? 0} giây nữa nhé.`,
            `Just cared for — wait ${res.retryAfterSec ?? 0} more seconds.`,
          ),
        );
      } else if (res.code === 'NO_PET') {
        onToast(t('Chuồng chưa có bé nào để chăm sóc.', 'No pet in the camp to care for yet.'));
      } else {
        onToast(t('Hành động chăm sóc không hợp lệ.', 'Invalid care action.'));
      }
      return;
    }
    setView(res.state);
    const rule = CARE_ACTIONS[action];
    const reactions =
      locale === 'en'
        ? CARE_REACTION_EN[`${action}:${stagePet.species}`] ?? rule.reactionsLabubu
        : stagePet.species === 'pikachu'
          ? rule.reactionsPikachu
          : rule.reactionsLabubu;
    showBubble(reactions[res.reactionIndex] ?? reactions[0], res.mood);
    if (action === 'pet' && isGuest) {
      const used = recordGuestCuddle(guestCuddles);
      setGuestCuddles(used);
      if (used >= GUEST_CUDDLE_LIMIT) {
        onToast(
          t(
            `Đó là lượt nựng cuối của khách. Đăng nhập Google để nựng ${stagePet.name} không giới hạn.`,
            `That was your last guest cuddle. Sign in with Google for unlimited cuddles with ${stagePet.name}.`,
          ),
        );
      }
    }
  };

  const handleSelect = (slug: string) => {
    if (isGuest) {
      setCageOfferSlug(slug);
      onToast(
        t(
          'Đăng nhập để chọn bé ra chuồng. Khách chỉ xem được bé mặc định trong chuồng.',
          'Sign in to choose which pet is in the camp. Guests can only view the default pet.',
        ),
      );
      return;
    }
    const res = selectActivePet(slug);
    if (!res.ok) {
      onToast(t('Bé này chưa đạt mốc mở khóa.', 'This pet has not reached its unlock milestone yet.'));
      return;
    }
    setView(res.state);
    setMood(null);
    const entry = findPetCharacter(slug);
    onToast(
      entry
        ? t(`${entry.fullName} đã ra chuồng chính.`, `${entry.fullName} is now in the camp.`)
        : t('Đã đổi bé trong chuồng.', 'Camp pet updated.'),
    );
  };

  const careMeta = (action: CareActionType): string => {
    const rule = CARE_ACTIONS[action];
    if (action === 'feed') return `+${rule.energyDelta} ${t('Năng lượng', 'Energy')} · +${rule.carePoints} ${t('ĐCS', 'care pts')}`;
    if (action === 'drink') return `+${rule.hydrationDelta} ${t('Sức sống', 'Vitality')} · +${rule.carePoints} ${t('ĐCS', 'care pts')}`;
    return `+${rule.happinessDelta} ${t('Hạnh phúc', 'Happy')} · +${rule.carePoints} ${t('ĐCS', 'care pts')}`;
  };

  const filteredCharacters = PET_CLUB_CHARACTERS.filter((entry) => {
    if (filter === 'all') return true;
    if (filter === 'labubu' || filter === 'pikachu') return entry.species === filter;
    return entry.tier === filter;
  }).sort((a, b) => petMilestoneMinutes(a.slug) - petMilestoneMinutes(b.slug));
  const countBy = (pred: (e: PetCharacterEntry) => boolean) => PET_CLUB_CHARACTERS.filter(pred).length;
  const filters: Array<{ id: CabinetFilter; label: string }> = [
    { id: 'all', label: t(`Tất cả (${totalChars})`, `All (${totalChars})`) },
    { id: 'common', label: t(`Common / Uncommon (${countBy((e) => e.tier === 'common')})`, `Common / Uncommon (${countBy((e) => e.tier === 'common')})`) },
    { id: 'rare', label: t(`Rare / Epic (${countBy((e) => e.tier === 'rare')})`, `Rare / Epic (${countBy((e) => e.tier === 'rare')})`) },
    { id: 'secret', label: t(`Ultra Rare / Secret (${countBy((e) => e.tier === 'secret')})`, `Ultra Rare / Secret (${countBy((e) => e.tier === 'secret')})`) },
    { id: 'labubu', label: t(`Labubu (${countBy((e) => e.species === 'labubu')})`, `Labubu (${countBy((e) => e.species === 'labubu')})`) },
    { id: 'pikachu', label: t(`Pikachu (${countBy((e) => e.species === 'pikachu')})`, `Pikachu (${countBy((e) => e.species === 'pikachu')})`) },
  ];

  const coupleBar = 'h-[8px] w-full border border-[#DADCE0] bg-[#F8F9FA] overflow-hidden';
  const barFill = (pct: number, color: string) =>
    ({ width: `${Math.max(0, Math.min(100, pct))}%`, background: color, height: '100%' }) as React.CSSProperties;

  return (
    <div className="pc-app space-y-5" data-pet-club>
      <header className="bg-white border border-[#202124]" aria-labelledby="pc-page-title">
        <div className="h-[3px] w-full grid grid-cols-4" aria-hidden="true">
          <span className="bg-[#4285F4]" />
          <span className="bg-[#34A853]" />
          <span className="bg-[#FBBC05]" />
          <span className="bg-[#EA4335]" />
        </div>
        <div className="p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <p className="font-mono-num text-[10px] font-bold tracking-wide text-[#5F6368]">
                {t('TRẠI NUÔI THÚ ẢO MIỄN PHÍ · NHÂN VẬT PIXEL', 'FREE VIRTUAL PET CAMP · PIXEL CHARACTERS')}
              </p>
              <h1 id="pc-page-title" className="text-xl font-bold tracking-tight text-[#202124]">
                {t('Labubu & Pikachu Club — Nuôi thú pixel miễn phí', 'Labubu & Pikachu Club — Free pixel pet camp')}
              </h1>
              <p className="text-xs leading-relaxed text-[#5F6368] max-w-[62ch]">
                {t(
                  `Chăm bé trong chuồng và mở khóa miễn phí đủ ${totalChars} nhân vật Labubu & Pikachu theo các mốc thời gian chơi Word Break công khai — không bốc thăm, không trả phí.`,
                  `Care for your pet and unlock all ${totalChars} Labubu & Pikachu characters for free at published Word Break play-time milestones — no random draws, no payments.`,
                )}
              </p>
            </div>
            <button
              type="button"
              onClick={onBackToWorkspace}
              className="min-h-[38px] px-3 bg-white text-[#202124] border border-[#DADCE0] hover:border-[#4285F4] hover:text-[#4285F4] text-xs font-semibold whitespace-nowrap cursor-pointer"
            >
              {t('Về workspace', 'Back to workspace')}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <div className="border border-[#DADCE0] bg-[#F8F9FA] px-3 py-2.5 min-h-[64px]">
              <span className="block text-[10px] font-semibold text-[#5F6368]">{t('Trạng thái trại nuôi', 'Camp status')}</span>
              <strong className="block text-sm font-bold text-[#137333]">{t('MIỄN PHÍ CHO MỌI NGƯỜI', 'FREE FOR EVERYONE')}</strong>
              <span className="block text-[11px] text-[#5F6368]">
                {t('Không có gói trả phí hay vật phẩm bán', 'No paid packs or items for sale')}
              </span>
            </div>
            <div className="border border-[#DADCE0] px-3 py-2.5 min-h-[64px]">
              <span className="block text-[10px] font-semibold text-[#5F6368]">{t('Bộ sưu tập đã mở', 'Collection unlocked')}</span>
              <strong className="block text-sm font-bold text-[#202124] tabular-nums">
                {view.ownedPets.length} / {totalChars}
              </strong>
              <span className="block text-[11px] text-[#5F6368] tabular-nums">
                {t(
                  `Chuỗi ${view.profile.careStreak} ngày · Kỷ lục ${view.profile.bestStreak}`,
                  `Streak ${view.profile.careStreak} days · Best ${view.profile.bestStreak}`,
                )}
              </span>
            </div>
            <div className="border border-[#DADCE0] px-3 py-2.5 min-h-[64px]">
              <span className="flex items-center gap-1 text-[10px] font-semibold text-[#5F6368]">
                <Clock3 className="w-3 h-3" aria-hidden="true" />
                {t('Thời gian chơi Word Break', 'Word Break play time')}
              </span>
              <strong className="block text-sm font-bold text-[#202124] tabular-nums">
                {signedIn ? (loaded ? formatMinutesLabel(totalMinutes) : '—') : t('Chưa đăng nhập', 'Signed out')}
              </strong>
              <span className="block text-[11px] text-[#5F6368]">
                {nextPet
                  ? t(`Mốc kế tiếp: ${nextPet.name} (${formatMinutesLabel(nextPetMinutes)})`, `Next milestone: ${nextPet.name} (${formatMinutesLabel(nextPetMinutes)})`)
                  : t('Đã mở khóa toàn bộ!', 'Everything unlocked!')}
              </span>
            </div>
          </div>
        </div>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
        {/* LEFT — interactive camp */}
        <section className="bg-white border border-[#DADCE0]" aria-labelledby="pc-coop-heading">
          <div className="flex items-start justify-between gap-2 px-4 pt-4">
            <div>
              <p className="text-[10px] font-bold tracking-wide text-[#137333]">
                {t('CHUỒNG NUÔI TRỰC TUYẾN', 'LIVE PET CAMP')}
              </p>
              <h2 id="pc-coop-heading" className="text-base font-bold text-[#202124]">
                {stagePet.fullName}
              </h2>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <span
                className="px-1.5 py-0.5 text-[10px] font-bold border"
                style={{
                  background: RARITY_TIERS[stagePet.tier].badgeBg,
                  color: RARITY_TIERS[stagePet.tier].badgeText,
                  borderColor: RARITY_TIERS[stagePet.tier].badgeBorder,
                }}
              >
                {RARITY_TIERS[stagePet.tier].shortLabel}
              </span>
              <span className="px-1.5 py-0.5 text-[10px] font-bold bg-[#34A853] text-white tabular-nums">
                {t('Đang tính giờ ở chuồng', 'Counting camp time')}
              </span>
            </div>
          </div>

          <div className="m-4 mt-3 border" style={{ background: stagePet.accentBg, borderColor: stagePet.accentColor }}>
            <div className="flex items-center justify-between px-3 py-2 border-b border-[#DADCE0] bg-white/70">
              <span className="text-[11px] font-bold text-[#202124]">
                {stagePet.species === 'pikachu' ? t('Pikachu Pixel', 'Pixel Pikachu') : t('Labubu Pixel', 'Pixel Labubu')}
              </span>
              <span className="text-[11px] text-[#5F6368] tabular-nums">
                {t(
                  `Tổng ở chuồng: ${formatDurationMmSs(view.profile.presenceSecondsTotal)}`,
                  `Total camp time: ${formatDurationMmSs(view.profile.presenceSecondsTotal)}`,
                )}
              </span>
            </div>
            <div className="relative h-[232px] flex items-center justify-center overflow-hidden">
              {bubble && (
                <div className="absolute top-2 left-1/2 -translate-x-1/2 z-10 px-2 py-1 bg-white border border-[#202124] text-[11px] font-semibold text-[#202124] whitespace-nowrap max-w-[92%] overflow-hidden text-ellipsis">
                  {bubble}
                </div>
              )}
              <button
                type="button"
                data-mood={activeMood}
                onClick={() => handleCare('pet')}
                aria-label={
                  guestCuddleBlocked
                    ? t(`Nựng ${stagePet.name} (cần đăng nhập)`, `Cuddle ${stagePet.name} (sign-in required)`)
                    : t(`Nựng ${stagePet.name}`, `Cuddle ${stagePet.name}`)
                }
                className="pc-pet-stage h-[210px] w-[186px] flex items-end justify-center cursor-pointer bg-transparent"
              >
                <span
                  className="block h-[200px] w-[176px] [&>svg]:h-full [&>svg]:w-full"
                  dangerouslySetInnerHTML={{ __html: renderPetStageSvg(stagePet) }}
                />
              </button>
              {/* Guest cuddle counter — absolutely positioned inside the fixed
                  232px stage, so it never shifts layout (CLS = 0). */}
              {isGuest && (
                <span
                  className={`absolute bottom-2 left-2 z-10 px-1.5 py-0.5 text-[10px] font-bold border tabular-nums ${
                    guestCuddleBlocked
                      ? 'bg-[#FEF7E0] text-[#202124] border-[#FBBC05]'
                      : 'bg-white text-[#5F6368] border-[#DADCE0]'
                  }`}
                  aria-live="polite"
                >
                  {guestCuddleBlocked
                    ? t('Khách · đã hết lượt nựng', 'Guest · no cuddles left')
                    : t(
                        `Khách · còn ${guestCuddlesLeft}/${GUEST_CUDDLE_LIMIT} lượt nựng`,
                        `Guest · ${guestCuddlesLeft}/${GUEST_CUDDLE_LIMIT} cuddles left`,
                      )}
                </span>
              )}
              {/* Sign-in offer — opens only after a blocked cuddle (user action),
                  overlays the fixed-height stage, never pushes content. */}
              {isGuest && guestOffer === 'cuddle' && (
                <div
                  role="dialog"
                  aria-modal="false"
                  aria-labelledby="pc-guest-offer-title"
                  className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-2 px-4 bg-white/95 border-t border-[#FBBC05] text-center"
                >
                  <p id="pc-guest-offer-title" className="text-sm font-bold text-[#202124]">
                    {t('Đăng nhập để nựng tiếp', 'Sign in to keep cuddling')}
                  </p>
                  <p className="text-[11px] leading-relaxed text-[#5F6368] max-w-[320px]">
                    {t(
                      `Khách được nựng ${stagePet.name} ${GUEST_CUDDLE_LIMIT} lần. Đăng nhập Google để nựng không giới hạn và chọn bé ra chuồng.`,
                      `Guests can cuddle ${stagePet.name} ${GUEST_CUDDLE_LIMIT} times. Sign in with Google for unlimited cuddles and to choose which pet is in the camp.`,
                    )}
                  </p>
                  <div className="flex items-center gap-2 mt-1">
                    {onSignInGoogle && (
                      <button
                        type="button"
                        onClick={onSignInGoogle}
                        className="h-[32px] px-3 inline-flex items-center gap-1.5 bg-[#4285F4] text-white text-[11px] font-bold border border-[#4285F4] cursor-pointer"
                      >
                        <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
                        {t('Đăng nhập Google', 'Sign in with Google')}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setGuestOffer(null)}
                      className="h-[32px] px-3 bg-white text-[#5F6368] text-[11px] font-bold border border-[#DADCE0] cursor-pointer"
                    >
                      {t('Để sau', 'Maybe later')}
                    </button>
                  </div>
                </div>
              )}
            </div>
            <p className="px-3 pb-3 text-[11px] leading-relaxed text-[#3C4043]">{describe(stagePet)}</p>
          </div>

          <div className="px-4 space-y-2.5" aria-label={t('Chỉ số của bé', 'Pet stats')}>
            {(
              [
                { label: t('Năng lượng', 'Energy'), value: view.profile.energy, color: '#4285F4' },
                { label: t('Sức sống', 'Vitality'), value: view.profile.hydration, color: '#34A853' },
                { label: t('Hạnh phúc', 'Happiness'), value: view.profile.happiness, color: '#FBBC05' },
              ] as const
            ).map((row) => (
              <div key={row.label}>
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-semibold text-[#202124]">{row.label}</span>
                  <strong className="tabular-nums text-[#202124]">{row.value}%</strong>
                </div>
                <div className={coupleBar}>
                  <div style={barFill(row.value, row.color)} />
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 p-4" role="group" aria-label={t('Tương tác chăm sóc bé', 'Care interactions')}>
            {(['feed', 'drink', 'pet'] as const).map((action) => {
              const cd = view.profile.cooldowns[action];
              return (
                <button
                  key={action}
                  type="button"
                  disabled={cd > 0}
                  onClick={() => handleCare(action)}
                  className="min-h-[56px] px-2 py-2 bg-white border border-[#DADCE0] hover:border-[#4285F4] text-left cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <span className="flex items-center gap-1 text-xs font-bold text-[#202124]">
                    <Heart className="w-3.5 h-3.5 text-[#EA4335]" aria-hidden="true" />
                    {locale === 'en' ? CARE_LABEL_EN[action] : CARE_ACTIONS[action].label}
                  </span>
                  <span className="block text-[10px] text-[#5F6368] tabular-nums mt-0.5">
                    {action === 'pet' && guestCuddleBlocked
                      ? t('Cần đăng nhập để nựng tiếp', 'Sign in to keep cuddling')
                      : cd > 0
                        ? t(`Đợi ${cd}s`, `Wait ${cd}s`)
                        : careMeta(action)}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="mx-4 mb-4 border border-[#DADCE0] bg-[#F8F9FA] p-3">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-semibold text-[#202124]">
                {t('Độ thân thiết', 'Affection')} · {t('Cấp', 'Lv')} {view.profile.affectionLevel.level} (
                {locale === 'en'
                  ? AFFECTION_TITLE_EN[view.profile.affectionLevel.level - 1] ?? ''
                  : view.profile.affectionLevel.title}
                )
              </span>
              <strong className="tabular-nums text-[#202124]">
                {view.profile.affectionLevel.currentInLevel} / {view.profile.affectionLevel.nextThreshold}
              </strong>
            </div>
            <div className={`${coupleBar} mt-1.5`}>
              <div style={barFill(view.profile.affectionLevel.progressPct, '#EA4335')} />
            </div>
            <p className="text-[10px] text-[#5F6368] mt-1.5 leading-relaxed">
              {t(
                'Ở lại trong chuồng mỗi 60 giây khi tab đang mở tự cộng +60s hiện diện và +2 độ thân thiết.',
                'Staying in the camp with the tab open adds +60s presence and +2 affection every 60 seconds.',
              )}
            </p>
          </div>
        </section>

        {/* RIGHT — free retention milestones (Word Break play time) */}
        <section className="bg-white border border-[#DADCE0]" aria-labelledby="pc-ms-heading">
          <div className="px-4 pt-4">
            <p className="text-[10px] font-bold tracking-wide text-[#137333]">
              {t('MỞ KHÓA MIỄN PHÍ THEO MỐC', 'FREE MILESTONE UNLOCKS')}
            </p>
            <h2 id="pc-ms-heading" className="text-base font-bold text-[#202124]">
              {t('Chơi Word Break để mở khóa bé mới', 'Play Word Break to unlock new pets')}
            </h2>
            <p className="text-[11px] leading-relaxed text-[#5F6368] mt-1">
              {t(
                'Mỗi bé có một mốc thời gian chơi cố định. Đạt mốc là bé tự vào tủ — không trừ thời gian, không ảnh hưởng ngân hàng hint.',
                'Each pet has a fixed play-time milestone. Reach it and the pet joins your cabinet — no time is deducted and your hint bank is untouched.',
              )}
            </p>
          </div>

          <div className="mx-4 mt-3 border border-[#DADCE0] p-3">
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <span className="inline-flex items-center gap-1 font-semibold text-[#202124]">
                <Timer className="w-3.5 h-3.5 text-[#137333]" aria-hidden="true" />
                {nextPet
                  ? t(`Mốc kế tiếp: ${nextPet.fullName}`, `Next milestone: ${nextPet.fullName}`)
                  : t('Đã mở khóa toàn bộ bộ sưu tập!', 'Whole collection unlocked!')}
              </span>
              <strong className="tabular-nums text-[#202124] shrink-0">
                {nextPet ? `${formatMinutesLabel(totalMinutes)} / ${formatMinutesLabel(nextPetMinutes)}` : 'FULL'}
              </strong>
            </div>
            <div className={`${coupleBar} mt-1.5`} role="progressbar" aria-valuenow={nextPct} aria-valuemin={0} aria-valuemax={100}>
              <div style={barFill(nextPct, '#34A853')} />
            </div>
          </div>

          <div className="m-4 border border-[#DADCE0] bg-[#F8F9FA]">
            <div className="h-[132px] flex items-center justify-center border-b border-[#DADCE0] bg-white">
              {(() => {
                const shown = lastUnlocked ?? nextPet;
                if (!shown) {
                  return (
                    <span className="flex items-center gap-2 text-sm font-bold text-[#137333]">
                      <Sparkles className="w-5 h-5" aria-hidden="true" />
                      {t('Trọn bộ sưu tập!', 'Full collection!')}
                    </span>
                  );
                }
                const isNew = Boolean(lastUnlocked);
                return (
                  <div className="flex items-center gap-3 px-3">
                    <span
                      className={`block h-[104px] w-[92px] shrink-0 [&>svg]:h-full [&>svg]:w-full ${isNew ? '' : 'opacity-45 grayscale'}`}
                      dangerouslySetInnerHTML={{ __html: renderPetStageSvg(shown) }}
                    />
                    <div className="min-w-0">
                      <p className="text-[10px] font-bold text-[#137333]">
                        {isNew ? t('VỪA MỞ KHÓA MIỄN PHÍ!', 'JUST UNLOCKED FOR FREE!') : t('BÉ KẾ TIẾP', 'UP NEXT')}
                      </p>
                      <p className="text-sm font-bold text-[#202124] leading-tight">{shown.fullName}</p>
                      <p className="text-[11px] text-[#5F6368] leading-snug">
                        {isNew
                          ? t('Đã vào tủ trưng bày của bạn.', 'Added to your cabinet.')
                          : t(`Mở khóa ở mốc ${formatMinutesLabel(nextPetMinutes)} thời gian chơi.`, `Unlocks at ${formatMinutesLabel(nextPetMinutes)} of play time.`)}
                      </p>
                    </div>
                  </div>
                );
              })()}
            </div>
            <div className="p-3 space-y-2">
              {signedIn ? (
                <button
                  type="button"
                  onClick={() => onOpenWordBreak?.()}
                  className="w-full min-h-[44px] px-3 flex items-center justify-center gap-1.5 bg-[#4285F4] hover:bg-[#3367D6] text-white border border-[#4285F4] text-sm font-bold cursor-pointer"
                >
                  <Puzzle className="w-4 h-4" aria-hidden="true" />
                  {t('Chơi Word Break để tích thời gian', 'Play Word Break to bank time')}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onSignInGoogle?.()}
                  className="w-full min-h-[44px] px-3 flex items-center justify-center gap-1.5 bg-[#202124] hover:bg-[#3C4043] text-white text-sm font-bold cursor-pointer"
                >
                  <Heart className="w-4 h-4" aria-hidden="true" />
                  {t('Đăng nhập miễn phí để tích thời gian', 'Sign in free to bank play time')}
                </button>
              )}
              <p className="text-[11px] leading-relaxed text-[#5F6368]">
                {t(
                  'Thời gian chỉ được tính khi bạn đang chơi Word Break (tab mở, có tương tác). Bé khởi đầu luôn miễn phí cho mọi người.',
                  'Time counts only while you actively play Word Break (tab open, interacting). The starter pet is always free for everyone.',
                )}
              </p>
            </div>
          </div>
        </section>
      </div>

      {/* CABINET */}
      <section className="bg-white border border-[#DADCE0] p-4 sm:p-5" id="pc-cabinet" aria-labelledby="pc-cabinet-title">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <p className="text-[10px] font-bold tracking-wide text-[#137333]">
              {t('TỦ TRƯNG BÀY BỘ SƯU TẬP PIXEL ART', 'PIXEL ART COLLECTION CABINET')}
            </p>
            <h2 id="pc-cabinet-title" className="text-base font-bold text-[#202124] mt-0.5">
              {t(
                `Trọn bộ ${totalChars} nhân vật Labubu (${countBy((e) => e.species === 'labubu')}) & Pikachu (${countBy((e) => e.species === 'pikachu')})`,
                `All ${totalChars} Labubu (${countBy((e) => e.species === 'labubu')}) & Pikachu (${countBy((e) => e.species === 'pikachu')}) characters`,
              )}
            </h2>
          </div>
          <span className="px-1.5 py-0.5 text-[10px] font-bold border border-[#34A853] bg-[#E6F4EA] text-[#137333] tabular-nums">
            {t(`Đã mở ${view.ownedPets.length}/${totalChars} · miễn phí theo mốc`, `${view.ownedPets.length}/${totalChars} unlocked · free by milestone`)}
          </span>
        </div>

        <div className="flex flex-wrap gap-1.5 mt-3" role="tablist" aria-label={t('Lọc tủ trưng bày', 'Filter cabinet')}>
          {filters.map((f) => (
            <button
              key={f.id}
              type="button"
              role="tab"
              aria-selected={filter === f.id}
              onClick={() => setFilter(f.id)}
              className={`min-h-[34px] px-2.5 text-[11px] font-bold cursor-pointer border ${
                filter === f.id
                  ? 'bg-[#4285F4] text-white border-[#4285F4]'
                  : 'bg-white text-[#202124] border-[#DADCE0] hover:border-[#4285F4] hover:text-[#4285F4]'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-2 mt-3">
          {filteredCharacters.map((entry) => {
            const isOwned = ownedMap.has(entry.slug);
            // Guests always see the default starter on stage, so "active" follows stagePet.
            const isActive = isOwned && stagePet.slug === entry.slug;
            const milestone = petMilestoneMinutes(entry.slug);
            const milestonePct = isOwned ? 100 : Math.min(100, Math.round((totalMinutes / Math.max(1, milestone)) * 100));
            return (
              <article
                key={entry.slug}
                className={`border flex flex-col ${isActive ? 'border-[#202124]' : 'border-[#DADCE0]'} ${isOwned ? '' : 'opacity-90'}`}
              >
                <div className="h-[4px] w-full" style={{ background: isOwned ? entry.accentColor : '#DADCE0' }} aria-hidden="true" />
                <div className="flex items-center justify-between gap-1 px-2 pt-2">
                  <span
                    className="px-1 py-px text-[9px] font-bold border"
                    style={{
                      background: RARITY_TIERS[entry.tier].badgeBg,
                      color: RARITY_TIERS[entry.tier].badgeText,
                      borderColor: RARITY_TIERS[entry.tier].badgeBorder,
                    }}
                  >
                    {RARITY_TIERS[entry.tier].shortLabel}
                  </span>
                  <span className="flex items-center gap-1">
                    {entry.nightBadge && (
                      <span className="px-1 py-px text-[9px] font-bold bg-[#202124] text-white">{t('Ban đêm', 'Night')}</span>
                    )}
                    <span className="text-[9px] font-semibold text-[#5F6368]">
                      {entry.species === 'pikachu' ? 'Pikachu' : 'Labubu'}
                    </span>
                  </span>
                </div>
                <div
                  className="relative h-[104px] mx-2 mt-1.5 flex items-end justify-center border border-[#DADCE0]"
                  style={{ background: isOwned ? entry.accentBg : '#F8F9FA' }}
                >
                  <span
                    className={`block h-[96px] w-[84px] [&>svg]:h-full [&>svg]:w-full ${isOwned ? '' : 'opacity-45 grayscale'}`}
                    dangerouslySetInnerHTML={{ __html: renderPetStageSvg(entry) }}
                  />
                </div>
                <div className="px-2 pt-1.5">
                  <h3 className="text-xs font-bold text-[#202124] leading-tight truncate">{entry.fullName}</h3>
                  <p className="text-[10px] text-[#5F6368] tabular-nums">
                    {milestone === 0
                      ? t('Bé khởi đầu · miễn phí', 'Starter · free')
                      : t(`Mở khóa ở mốc ${formatMinutesLabel(milestone)}`, `Unlocks at ${formatMinutesLabel(milestone)}`)}
                  </p>
                  <div className={`${coupleBar} mt-1`}>
                    <div style={barFill(milestonePct, '#34A853')} />
                  </div>
                </div>
                <div className="px-2 pb-2 pt-1 mt-auto">
                  {isOwned ? (
                    isActive ? (
                      <span className="block text-center px-2 py-1.5 text-[10px] font-bold bg-[#E6F4EA] text-[#137333] border border-[#34A853]">
                        {t('Đang trong chuồng', 'In the camp')}
                      </span>
                    ) : (
                      isGuest && cageOfferSlug === entry.slug ? (
                        <button
                          type="button"
                          onClick={onSignInGoogle}
                          disabled={!onSignInGoogle}
                          className="w-full min-h-[32px] px-2 inline-flex items-center justify-center gap-1 bg-[#FEF7E0] border border-[#FBBC05] text-[11px] font-bold text-[#202124] cursor-pointer disabled:cursor-not-allowed"
                        >
                          <LogIn className="w-3 h-3 shrink-0" aria-hidden="true" />
                          <span className="truncate">{t('Đăng nhập để chọn', 'Sign in to choose')}</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleSelect(entry.slug)}
                          aria-label={
                            isGuest
                              ? t(`Chọn ${entry.fullName} ra chuồng (cần đăng nhập)`, `Bring ${entry.fullName} to camp (sign-in required)`)
                              : undefined
                          }
                          className="w-full min-h-[32px] px-2 bg-white border border-[#DADCE0] hover:border-[#4285F4] hover:text-[#4285F4] text-[11px] font-bold text-[#202124] cursor-pointer"
                        >
                          {t('Chọn ra chuồng', 'Bring to camp')}
                        </button>
                      )
                    )
                  ) : (
                    <span className="block text-center px-2 py-1.5 text-[10px] font-semibold text-[#5F6368] border border-[#DADCE0] bg-[#F8F9FA]">
                      {t(`Còn ${formatMinutesLabel(Math.max(0, milestone - totalMinutes))}`, `${formatMinutesLabel(Math.max(0, milestone - totalMinutes))} to go`)}
                    </span>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </section>

    </div>
  );
};
