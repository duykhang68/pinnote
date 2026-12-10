import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Clock3, Crown, Flame, Gift, Heart, Sparkles } from 'lucide-react';
import type { SupportedLocale } from '../data/seoContent';
import {
  PET_CLUB_CHARACTERS,
  PET_CLUB_PASS_PLANS,
  RARITY_TIERS,
  characterDropRates,
  findPetCharacter,
  renderPetStageSvg,
  type PetCharacterEntry,
  type PetRarityTier,
} from '../lib/petClub/catalog';
import {
  CARE_ACTIONS,
  GOLDEN_WINDOWS,
  SHARDS_FOR_GUARANTEED_NEW,
  STREAK_MILESTONES,
  formatCountdownHms,
  getVietnamWindowState,
  type CareActionType,
} from '../lib/petClub/engine';
import {
  AFFECTION_TITLE_EN,
  CARE_LABEL_EN,
  CARE_REACTION_EN,
  CHARACTER_DESC_EN,
  GOLDEN_WINDOW_EN,
  PASS_PLAN_EN,
} from '../lib/petClub/copy';
import {
  FREE_WINDOW_PULLS_PER_DAY,
  getPetClubView,
  isPetPassActive,
  openBlindBox,
  resolvePetClubEntitlementStatus,
  performCareAction,
  recordHeartbeat,
  selectActivePet,
  type BlindBoxResult,
  type PetClubViewState,
  type PetPassEntitlement,
} from '../lib/petClub/storage';
import { createPolarCheckout, fetchPolarStatus, type PolarStatusResponse } from '../lib/polarClient';
import type { PolarPlanId } from '../lib/polarConfig';

export interface PetClubViewProps {
  locale: SupportedLocale;
  onBackToWorkspace: () => void;
  onToast: (message: string) => void;
  /** Real Polar pass entitlement from D1 (null while unknown / signed out). */
  petPass?: PetPassEntitlement | null;
  /** PRM-160: server entitlement hydration still pending (fixed-height placeholder, no false lock flash). */
  entitlementLoading?: boolean;
  isSignedIn?: boolean;
  onSignInGoogle?: () => void;
  onRefreshPetPass?: () => Promise<boolean> | void;
}

const PASS_POLAR_PLAN_ID: Record<string, PolarPlanId> = {
  half_year: 'petclub-half-year',
  full_year: 'petclub-full-year',
};

type CabinetFilter = 'all' | PetRarityTier | 'labubu' | 'pikachu';

function formatDurationMmSs(totalSec: number): string {
  const s = Math.max(0, Math.floor(totalSec));
  const min = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(min).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

function formatVnDateTime(iso: string): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return '—';
  const dt = new Date(ms + 7 * 3600 * 1000);
  const d = String(dt.getUTCDate()).padStart(2, '0');
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const y = dt.getUTCFullYear();
  const h = String(dt.getUTCHours()).padStart(2, '0');
  const min = String(dt.getUTCMinutes()).padStart(2, '0');
  return `${d}/${m}/${y} ${h}:${min} (UTC+7)`;
}

/** Pixel crate artwork for the blind-bag theater (copied from the source stage art). */
const CRATE_SVG = `<svg viewBox="0 0 120 120" width="112" height="112" shape-rendering="crispEdges" aria-hidden="true" focusable="false">
  <rect x="14" y="102" width="92" height="8" fill="#DADCE0"/>
  <g><rect x="16" y="20" width="88" height="20" fill="#4285F4"/><rect x="16" y="20" width="88" height="5" fill="#669DF6"/><rect x="52" y="20" width="16" height="20" fill="#FBBC05"/><rect x="42" y="12" width="12" height="8" fill="#FBBC05"/><rect x="66" y="12" width="12" height="8" fill="#FBBC05"/><rect x="54" y="14" width="12" height="6" fill="#F9AB00"/></g>
  <g><rect x="20" y="42" width="80" height="60" fill="#137333"/><rect x="24" y="46" width="72" height="52" fill="#34A853"/><rect x="52" y="42" width="16" height="60" fill="#FBBC05"/><rect x="20" y="66" width="80" height="12" fill="#FBBC05"/><rect x="46" y="58" width="28" height="28" fill="#FFFFFF"/><rect x="50" y="62" width="20" height="20" fill="#202124"/><rect x="55" y="65" width="10" height="3" fill="#4285F4"/><rect x="62" y="68" width="3" height="4" fill="#4285F4"/><rect x="58" y="71" width="5" height="3" fill="#4285F4"/><rect x="58" y="76" width="4" height="4" fill="#4285F4"/></g>
</svg>`;

export const PetClubView: React.FC<PetClubViewProps> = ({
  locale,
  onBackToWorkspace,
  onToast,
  petPass = null,
  entitlementLoading = false,
  isSignedIn = false,
  onSignInGoogle,
  onRefreshPetPass,
}) => {
  const t = (vi: string, en: string) => (locale === 'vi' ? vi : en);
  const [view, setView] = useState<PetClubViewState>(() => getPetClubView());
  const [nowTick, setNowTick] = useState(() => Date.now());
  const [mood, setMood] = useState<string | null>(null);
  const [bubble, setBubble] = useState<string | null>(null);
  const [reveal, setReveal] = useState<Extract<BlindBoxResult, { ok: true }> | null>(null);
  const [filter, setFilter] = useState<CabinetFilter>('all');
  const [polarStatus, setPolarStatus] = useState<PolarStatusResponse | null>(null);
  const [busyPlanId, setBusyPlanId] = useState<string | null>(null);
  const passActive = isPetPassActive(petPass);
  // PRM-160: one deterministic status for the pass gate (loading never
  // flashes a false checkout/lock CTA before /api/auth/me settles).
  const entitlementStatus = resolvePetClubEntitlementStatus({
    petPass,
    isSignedIn,
    loading: entitlementLoading,
    polarConfigured: Boolean(
      polarStatus?.enabled &&
        (polarStatus.products['petclub-half-year'] || polarStatus.products['petclub-full-year']),
    ),
  });
  const passActiveRef = useRef(passActive);
  useEffect(() => {
    passActiveRef.current = passActive;
  }, [passActive]);
  const presenceSecondsRef = useRef(0);
  const bubbleTimerRef = useRef<number | null>(null);
  const moodTimerRef = useRef<number | null>(null);

  const windowState = useMemo(() => getVietnamWindowState(nowTick), [nowTick]);
  const ownedMap = useMemo(
    () => new Map(view.ownedPets.map((o) => [o.slug, o])),
    [view.ownedPets],
  );
  const stagePet: PetCharacterEntry =
    (view.profile.activePetSlug ? findPetCharacter(view.profile.activePetSlug) : undefined) ??
    PET_CLUB_CHARACTERS[0];
  const activeMood = mood ?? stagePet.defaultMood;
  const totalChars = view.totalCharacters;
  const allOwned = view.ownedPets.length >= totalChars;
  const activeWindow = windowState.activeWindow;
  const activeWindowClaimed = activeWindow ? view.todayClaimedWindows.includes(activeWindow.id) : false;
  const canOpenWindowNow = Boolean(activeWindow && !activeWindowClaimed && view.cycle.ready);
  const canOpenShardsPity = Boolean(!allOwned && view.profile.mysteryShards >= SHARDS_FOR_GUARANTEED_NEW);
  const canOpenStreakPity = Boolean(!allOwned && view.profile.unclaimedStreakMilestones.length > 0);
  const presencePct = Math.min(
    100,
    Math.round((view.profile.cyclePresenceSeconds / Math.max(1, view.cycle.presenceSeconds)) * 100),
  );
  const carePct = Math.min(
    100,
    Math.round((view.profile.cycleCarePoints / Math.max(1, view.cycle.carePoints)) * 100),
  );
  const shardsPct = Math.min(100, Math.round((view.profile.mysteryShards / SHARDS_FOR_GUARANTEED_NEW) * 100));
  const countdownSec =
    activeWindow && !activeWindowClaimed ? windowState.activeWindowRemainingSec : windowState.nextWindowInSec;

  const windowName = (id: string): string => {
    if (id === 'pity_shards') return t('Bảo hiểm 100 mảnh', '100-shard guarantee');
    if (id === 'pity_streak') return t('Thưởng chuỗi streak', 'Streak reward');
    const en = GOLDEN_WINDOW_EN[id];
    const spec = GOLDEN_WINDOWS.find((w) => w.id === id);
    if (locale === 'en' && en && spec) return `${en.name} (${spec.timeRangeLabel})`;
    return spec ? `${spec.name} (${spec.timeRangeLabel})` : id;
  };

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
      setNowTick(now);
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

  /* Polar readiness (env-gated): drives price/CTA availability on pass cards. */
  useEffect(() => {
    let cancelled = false;
    void fetchPolarStatus().then((status) => {
      if (!cancelled) setPolarStatus(status);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  /* Returning from Polar hosted checkout (?status=success): poll the server
     entitlement until the webhook grant lands, then toast once. */
  const [returnPolling, setReturnPolling] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('status') === 'success';
  });
  useEffect(() => {
    if (!returnPolling) return;
    let tries = 0;
    const poll = async () => {
      tries += 1;
      await onRefreshPetPass?.();
      if (tries === 10) {
        setReturnPolling(false);
        // PRM-160: webhook still settling after ~20s — say so once and point
        // at the manual refresh instead of silently giving up.
        if (!passActiveRef.current) {
          onToast(
            t(
              'Thanh toán chưa được ghi nhận xong. Hãy chờ một lát rồi chọn “Làm mới quyền truy cập”.',
              'Payment is not confirmed yet. Wait a moment, then choose “Refresh access”.',
            ),
          );
        }
      }
    };
    void poll();
    const id = window.setInterval(() => void poll(), 2000);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [returnPolling]);
  useEffect(() => {
    if (!returnPolling || !passActive) return;
    setReturnPolling(false);
    onToast(
      t(
        'Thanh toán thành công — VIP Care Pass đã mở đủ 3 khung giờ vàng mỗi ngày!',
        'Payment successful — your VIP Care Pass now unlocks all 3 golden windows daily!',
      ),
    );
    const url = new URL(window.location.href);
    url.searchParams.delete('status');
    url.searchParams.delete('plan');
    url.searchParams.delete('checkout_id');
    window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [returnPolling, passActive]);

  const handlePassCheckout = async (planKey: string) => {
    const polarPlanId = PASS_POLAR_PLAN_ID[planKey];
    if (!polarPlanId || busyPlanId) return;
    setBusyPlanId(planKey);
    try {
      const { url } = await createPolarCheckout(polarPlanId);
      window.location.href = url;
    } catch (err) {
      const raw = err instanceof Error ? err.message : '';
      const parts = raw.split(' · ');
      onToast(parts.length >= 2 ? (locale === 'en' ? parts[1] : parts[0]) : raw || t('Chưa tạo được phiên thanh toán — thử lại sau.', 'Could not start checkout — try again later.'));
      setBusyPlanId(null);
    }
  };

  const describe = (entry: PetCharacterEntry): string =>
    locale === 'en' ? CHARACTER_DESC_EN[entry.slug] ?? entry.description : entry.description;

  const handleCare = (action: CareActionType) => {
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
  };

  const handleSelect = (slug: string) => {
    const res = selectActivePet(slug);
    if (!res.ok) {
      onToast(t('Bạn chưa sở hữu nhân vật này.', 'You do not own this character yet.'));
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

  const handleBlindBox = (mode: 'window' | 'pity_shards' | 'pity_streak') => {
    const res = openBlindBox(mode, { petPass });
    if (!res.ok) {
      switch (res.code) {
        case 'PASS_REQUIRED':
          onToast(
            t(
              `Gói Free đã xé ${FREE_WINDOW_PULLS_PER_DAY} lượt hôm nay. Mở VIP Care Pass để xé đủ 3 khung giờ vàng!`,
              `Your Free plan used today's ${FREE_WINDOW_PULLS_PER_DAY} bag. Get a VIP Care Pass to open all 3 golden windows!`,
            ),
          );
          document.getElementById('pc-passes')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
          break;
        case 'WINDOW_CLOSED':
          onToast(
            t(
              `Chưa tới khung giờ vàng. Khung kế tiếp: ${windowName(windowState.nextWindow.id)}.`,
              `Golden hour is closed. Next window: ${windowName(windowState.nextWindow.id)}.`,
            ),
          );
          break;
        case 'WINDOW_ALREADY_CLAIMED':
          onToast(
            t(
              `Khung này hôm nay đã xé rồi. Hẹn khung kế tiếp: ${windowName(windowState.nextWindow.id)}.`,
              `This window was already opened today. Next: ${windowName(windowState.nextWindow.id)}.`,
            ),
          );
          break;
        case 'CYCLE_NOT_READY':
          onToast(
            t(
              `Chưa đủ chu kỳ: còn thiếu ${formatDurationMmSs(res.missingPresenceSec ?? 0)} hiện diện và ${res.missingCarePoints ?? 0} điểm chăm sóc.`,
              `Cycle incomplete: missing ${formatDurationMmSs(res.missingPresenceSec ?? 0)} presence and ${res.missingCarePoints ?? 0} care points.`,
            ),
          );
          break;
        case 'SHARDS_NOT_ENOUGH':
          onToast(
            t(
              `Cần đủ ${SHARDS_FOR_GUARANTEED_NEW} mảnh bảo hiểm (hiện có ${view.profile.mysteryShards}).`,
              `You need ${SHARDS_FOR_GUARANTEED_NEW} guarantee shards (you have ${view.profile.mysteryShards}).`,
            ),
          );
          break;
        case 'NO_STREAK_TICKET':
          onToast(
            t(
              'Chưa có vé thưởng chuỗi (đạt 3 / 7 / 14 ngày liên tiếp để mở).',
              'No streak ticket yet (reach 3 / 7 / 14 straight days to earn one).',
            ),
          );
          break;
        case 'ALL_OWNED':
          onToast(t('Bạn đã sưu tập trọn bộ nhân vật Labubu & Pikachu!', 'You collected every Labubu & Pikachu character!'));
          break;
        default:
          onToast(t('Chế độ xé túi mù không hợp lệ.', 'Invalid blind-bag mode.'));
      }
      return;
    }
    setView(res.state);
    setReveal(res);
    setMood('happy');
    onToast(
      res.isNew
        ? t(`Mở khóa bé mới: ${res.character.fullName}!`, `New pet unlocked: ${res.character.fullName}!`)
        : t(`Trùng bé ${res.character.fullName} · +${res.shardsAwarded} mảnh bảo hiểm.`, `Duplicate ${res.character.fullName} · +${res.shardsAwarded} guarantee shards.`),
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
  });
  const countBy = (pred: (e: PetCharacterEntry) => boolean) => PET_CLUB_CHARACTERS.filter(pred).length;
  const filters: Array<{ id: CabinetFilter; label: string }> = [
    { id: 'all', label: t(`Tất cả (${totalChars})`, `All (${totalChars})`) },
    { id: 'common', label: t(`Common / Uncommon (${countBy((e) => e.tier === 'common')})`, `Common / Uncommon (${countBy((e) => e.tier === 'common')})`) },
    { id: 'rare', label: t(`Rare / Epic (${countBy((e) => e.tier === 'rare')})`, `Rare / Epic (${countBy((e) => e.tier === 'rare')})`) },
    { id: 'secret', label: t(`Ultra Rare / Secret (${countBy((e) => e.tier === 'secret')})`, `Ultra Rare / Secret (${countBy((e) => e.tier === 'secret')})`) },
    { id: 'labubu', label: t(`Labubu (${countBy((e) => e.species === 'labubu')})`, `Labubu (${countBy((e) => e.species === 'labubu')})`) },
    { id: 'pikachu', label: t(`Pikachu (${countBy((e) => e.species === 'pikachu')})`, `Pikachu (${countBy((e) => e.species === 'pikachu')})`) },
  ];

  const revealEntry = reveal ? findPetCharacter(reveal.character.slug) : undefined;
  const coupleBar = 'h-[8px] w-full border border-[#DADCE0] bg-[#F8F9FA] overflow-hidden';
  const barFill = (pct: number, color: string) =>
    ({ width: `${Math.max(0, Math.min(100, pct))}%`, background: color, height: '100%' }) as React.CSSProperties;

  return (
    <div className="pc-app space-y-5" data-pet-club>
      {/* HERO — same display logic as the source page, brand V2 shell */}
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
                {t('TRẠI NUÔI & XÉ TÚI MÙ ẢO · NHÂN VẬT PIXEL', 'VIRTUAL PET CAMP & BLIND BAGS · PIXEL CHARACTERS')}
              </p>
              <h1 id="pc-page-title" className="text-xl font-bold tracking-tight text-[#202124]">
                {t('Labubu & Pikachu Club — Xé túi mù Labubu online miễn phí', 'Labubu & Pikachu Club — Free online Labubu blind bags')}
              </h1>
              <p className="text-xs leading-relaxed text-[#5F6368] max-w-[62ch]">
                {t(
                  `Nuôi bé trong chuồng, tích lũy độ thân thiết và canh 3 khung giờ vàng UTC+7 mỗi ngày để tự tay xé túi mù săn ${totalChars} mẫu Labubu & Pikachu hiếm.`,
                  `Raise your pet in the camp, build affection, and catch the 3 daily UTC+7 golden hours to open blind bags hunting all ${totalChars} rare Labubu & Pikachu characters.`,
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
              <strong className="block text-sm font-bold text-[#137333]">
                {t('MỞ TOÀN BỘ · PILOT MIỄN PHÍ', 'FULLY OPEN · FREE PILOT')}
              </strong>
              <span className="block text-[11px] text-[#5F6368]">
                {t('Ai cũng vào chơi được, không cần đăng nhập', 'Open to everyone, no sign-in needed')}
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
                {t('Giờ Việt Nam (UTC+7)', 'Vietnam time (UTC+7)')}
              </span>
              <strong className="block text-sm font-bold text-[#202124] tabular-nums">VN {windowState.vnTimeLabel}</strong>
              <span className="block text-[11px] text-[#5F6368]">
                {t(
                  `Khung kế tiếp: ${windowState.nextWindow.name} (${windowState.nextWindow.timeRangeLabel})`,
                  `Next window: ${GOLDEN_WINDOW_EN[windowState.nextWindow.id]?.name ?? windowState.nextWindow.name} (${windowState.nextWindow.timeRangeLabel})`,
                )}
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
                aria-label={t(`Nựng ${stagePet.name}`, `Cuddle ${stagePet.name}`)}
                className="pc-pet-stage h-[210px] w-[186px] flex items-end justify-center cursor-pointer bg-transparent"
              >
                <span
                  className="block h-[200px] w-[176px] [&>svg]:h-full [&>svg]:w-full"
                  dangerouslySetInnerHTML={{ __html: renderPetStageSvg(stagePet) }}
                />
              </button>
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
                    {cd > 0 ? t(`Đợi ${cd}s`, `Wait ${cd}s`) : careMeta(action)}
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

        {/* RIGHT — golden hours & pity */}
        <section className="bg-white border border-[#DADCE0]" aria-labelledby="pc-bb-heading">
          <div className="flex items-start justify-between gap-2 px-4 pt-4">
            <div>
              <p className="text-[10px] font-bold tracking-wide text-[#137333]">
                {t('XÉ TÚI MÙ HẰNG NGÀY (UTC+7)', 'DAILY BLIND BAGS (UTC+7)')}
              </p>
              <h2 id="pc-bb-heading" className="text-base font-bold text-[#202124]">
                {t('3 Khung Giờ Vàng Săn Bé Mới', '3 Golden Hours for New Pets')}
              </h2>
            </div>
            <span className="px-1.5 py-0.5 text-[10px] font-bold font-mono-num bg-[#202124] text-white tabular-nums shrink-0">
              VN {windowState.vnTimeLabel}
            </span>
          </div>

          <div
            className={`mx-4 mt-3 px-3 py-2 flex items-center justify-between gap-2 border ${
              activeWindow && !activeWindowClaimed ? 'border-[#34A853] bg-[#E6F4EA]' : 'border-[#DADCE0] bg-[#F8F9FA]'
            }`}
          >
            <span className="text-[11px] font-semibold text-[#202124]">
              {activeWindow
                ? activeWindowClaimed
                  ? t(
                      `Đã xé ${windowName(activeWindow.id)} hôm nay · Khung kế tiếp sau`,
                      `${windowName(activeWindow.id)} already opened today · Next window in`,
                    )
                  : t(`ĐANG MỞ: ${windowName(activeWindow.id)} · Còn lại`, `OPEN: ${windowName(activeWindow.id)} · Remaining`)
                : t(
                    `Khung kế tiếp: ${windowName(windowState.nextWindow.id)} · Sau`,
                    `Next window: ${windowName(windowState.nextWindow.id)} · In`,
                  )}
            </span>
            <strong className="text-sm font-bold tabular-nums text-[#202124]">{formatCountdownHms(countdownSec)}</strong>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 p-4 pb-0" role="list" aria-label={t('3 khung giờ vàng mỗi ngày', '3 daily golden hours')}>
            {GOLDEN_WINDOWS.map((win) => {
              const isNow = activeWindow?.id === win.id;
              const isClaimed = view.todayClaimedWindows.includes(win.id);
              const statusText = isClaimed
                ? t('Đã xé hôm nay', 'Opened today')
                : isNow
                  ? t('ĐANG MỞ', 'OPEN NOW')
                  : t('Chờ giờ vàng', 'Waiting');
              return (
                <div
                  key={win.id}
                  role="listitem"
                  className={`border p-2.5 min-h-[92px] ${isNow ? 'border-[#34A853] bg-[#E6F4EA]' : 'border-[#DADCE0] bg-white'} ${
                    win.secretBoost ? 'border-t-[3px] border-t-[#FBBC05]' : ''
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <strong className="text-[11px] tabular-nums text-[#202124]">{win.timeRangeLabel}</strong>
                    <span
                      className={`px-1 py-px text-[9px] font-bold ${
                        isClaimed ? 'bg-[#E8EAED] text-[#5F6368]' : isNow ? 'bg-[#137333] text-white' : 'border border-[#DADCE0] text-[#5F6368]'
                      }`}
                    >
                      {statusText}
                    </span>
                  </div>
                  <p className="text-xs font-bold text-[#202124] mt-1 leading-snug">
                    {locale === 'en' ? GOLDEN_WINDOW_EN[win.id]?.name ?? win.name : win.name}
                  </p>
                  <p className="text-[10px] text-[#5F6368] leading-snug mt-0.5">
                    {locale === 'en' ? GOLDEN_WINDOW_EN[win.id]?.note ?? win.highlightNote : win.highlightNote}
                  </p>
                </div>
              );
            })}
          </div>

          <div className="mx-4 mt-3 border border-[#DADCE0] p-3">
            <div className="flex items-center justify-between gap-2">
              <strong className="text-[11px] text-[#202124]">
                {t(`Điều kiện chu kỳ #${view.cycle.cycleNumber} (Mở khóa tuần tự)`, `Cycle #${view.cycle.cycleNumber} requirements (sequential unlock)`)}
              </strong>
              <span
                className={`px-1.5 py-0.5 text-[9px] font-bold shrink-0 ${
                  view.cycle.ready ? 'bg-[#137333] text-white' : 'border border-[#DADCE0] text-[#5F6368]'
                }`}
              >
                {view.cycle.ready ? t('Đủ điều kiện xé túi', 'Ready to open') : t('Đang tích lũy', 'Building up')}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-2.5">
              <div>
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-[#3C4043]">{t('Thời gian vào chuồng', 'Camp time')}</span>
                  <strong className="tabular-nums text-[#202124]">
                    {formatDurationMmSs(view.profile.cyclePresenceSeconds)} / {formatDurationMmSs(view.cycle.presenceSeconds)}
                  </strong>
                </div>
                <div className={coupleBar}>
                  <div style={barFill(presencePct, '#4285F4')} />
                </div>
              </div>
              <div>
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-[#3C4043]">{t('Điểm chăm sóc chu kỳ', 'Cycle care points')}</span>
                  <strong className="tabular-nums text-[#202124]">
                    {view.profile.cycleCarePoints} / {view.cycle.carePoints}
                  </strong>
                </div>
                <div className={coupleBar}>
                  <div style={barFill(carePct, '#34A853')} />
                </div>
              </div>
            </div>
          </div>

          <div className="m-4 border border-[#DADCE0] bg-[#F8F9FA]">
            <div className="h-[132px] flex items-center justify-center border-b border-[#DADCE0] bg-white">
              {reveal && revealEntry ? (
                <div className="flex items-center gap-3 px-3">
                  <span
                    className="block h-[104px] w-[92px] shrink-0 [&>svg]:h-full [&>svg]:w-full"
                    dangerouslySetInnerHTML={{ __html: renderPetStageSvg(revealEntry) }}
                  />
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold text-[#137333]">
                      {reveal.isNew ? t('MỞ KHÓA BÉ MỚI!', 'NEW PET UNLOCKED!') : t('BÉ TRÙNG LẶP', 'DUPLICATE PET')}
                    </p>
                    <p className="text-sm font-bold text-[#202124] leading-tight">{reveal.character.fullName}</p>
                    <p className="text-[11px] text-[#5F6368] leading-snug">
                      {reveal.isNew
                        ? t('Đã vào tủ trưng bày của bạn.', 'Added to your cabinet.')
                        : t(`Tự đổi thành +${reveal.shardsAwarded} mảnh bảo hiểm.`, `Converted to +${reveal.shardsAwarded} guarantee shards.`)}
                    </p>
                  </div>
                </div>
              ) : (
                <span className="block h-[112px] w-[112px]" dangerouslySetInnerHTML={{ __html: CRATE_SVG }} />
              )}
            </div>
            <div className="p-3 space-y-2">
              <button
                type="button"
                onClick={() => handleBlindBox('window')}
                className="w-full min-h-[44px] px-3 flex items-center justify-center gap-1.5 bg-[#4285F4] hover:bg-[#3367D6] text-white border border-[#4285F4] text-sm font-bold cursor-pointer"
              >
                <Gift className="w-4 h-4" aria-hidden="true" />
                {t('Xé Túi Mù Khung Giờ Vàng', 'Open Golden-Hour Blind Bag')}
              </button>
              <p className="text-[11px] leading-relaxed text-[#5F6368]">
                {activeWindow && !activeWindowClaimed
                  ? view.cycle.ready
                    ? t(
                        `Khung ${windowName(activeWindow.id)} đang mở và bạn đã đủ điều kiện — bấm Xé Túi Mù ngay!`,
                        `${windowName(activeWindow.id)} is open and your cycle is ready — open it now!`,
                      )
                    : t(
                        'Hãy ở lại chuồng và bấm Cho ăn / Cho uống / Nựng để hoàn thành thanh chu kỳ.',
                        'Stay in the camp and tap Feed / Water / Cuddle to fill the cycle bars.',
                      )
                  : t(
                      'Canh đúng 07:00, 12:00 hoặc 00:00 (2× Secret) theo giờ Việt Nam để xé túi mù. Trùng bé tự đổi thành Mảnh Hộp Bí Ẩn.',
                      'Catch 07:00, 12:00 or 00:00 (2× Secret) Vietnam time to open. Duplicates convert to Mystery Shards.',
                    )}
              </p>
            </div>
          </div>

          <div className="mx-4 mb-4 grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div className="border border-[#DADCE0] p-3">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-semibold text-[#202124] flex items-center gap-1">
                  <Sparkles className="w-3.5 h-3.5 text-[#F9AB00]" aria-hidden="true" />
                  {t('Mảnh Hộp Bí Ẩn (Bảo hiểm chống trùng)', 'Mystery Shards (anti-duplicate guarantee)')}
                </span>
                <strong className="tabular-nums text-[#202124] shrink-0">
                  {view.profile.mysteryShards} / {SHARDS_FOR_GUARANTEED_NEW}
                </strong>
              </div>
              <div className={`${coupleBar} mt-1.5`}>
                <div style={barFill(shardsPct, '#FBBC05')} />
              </div>
              <button
                type="button"
                disabled={!canOpenShardsPity}
                onClick={() => handleBlindBox('pity_shards')}
                className="w-full min-h-[40px] mt-2.5 px-2 bg-[#FBBC05] hover:bg-[#F9AB00] text-[#202124] border border-[#FBBC05] text-[11px] font-bold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {t(`Xé Túi Chắc Chắn Ra Bé Mới (${SHARDS_FOR_GUARANTEED_NEW} mảnh)`, `Guaranteed New-Pet Bag (${SHARDS_FOR_GUARANTEED_NEW} shards)`)}
              </button>
            </div>
            <div className="border border-[#DADCE0] p-3">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-semibold text-[#202124] flex items-center gap-1">
                  <Flame className="w-3.5 h-3.5 text-[#EA4335]" aria-hidden="true" />
                  {t('Chuỗi chăm sóc liên tiếp (Streak)', 'Care streak')}
                </span>
                <strong className="tabular-nums text-[#202124] shrink-0">
                  {t(`${view.profile.careStreak} ngày (Kỷ lục ${view.profile.bestStreak})`, `${view.profile.careStreak} days (Best ${view.profile.bestStreak})`)}
                </strong>
              </div>
              <div className="flex flex-wrap gap-1 mt-2">
                {STREAK_MILESTONES.map((m) => {
                  const claimed = view.profile.claimedStreakMilestones.includes(m);
                  const ready = view.profile.unclaimedStreakMilestones.includes(m);
                  return (
                    <span
                      key={m}
                      className={`px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
                        claimed
                          ? 'bg-[#E8EAED] text-[#5F6368]'
                          : ready
                            ? 'bg-[#34A853] text-white'
                            : 'border border-[#DADCE0] text-[#5F6368]'
                      }`}
                    >
                      {claimed
                        ? t(`${m} ngày · Đã nhận`, `${m} days · Claimed`)
                        : ready
                          ? t(`${m} ngày · Có vé!`, `${m} days · Ticket ready!`)
                          : t(`${m} ngày`, `${m} days`)}
                    </span>
                  );
                })}
              </div>
              <button
                type="button"
                disabled={!canOpenStreakPity}
                onClick={() => handleBlindBox('pity_streak')}
                className="w-full min-h-[40px] mt-2.5 px-2 bg-white text-[#202124] border border-[#DADCE0] hover:border-[#4285F4] hover:text-[#4285F4] text-[11px] font-bold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {t('Nhận Túi Chắc Chắn Ra Bé Mới (Thưởng Streak)', 'Claim Guaranteed New-Pet Bag (Streak reward)')}
              </button>
            </div>
          </div>
        </section>
      </div>

      {/* PASS PLANS — Polar checkout (PRM-154): Free plays daily, pass unlocks all 3 windows */}
      <section className="bg-white border border-[#DADCE0] p-4 sm:p-5" id="pc-passes" aria-labelledby="pc-passes-title">
        <p className="text-[10px] font-bold tracking-wide text-[#137333]">
          {t('THẺ HỘI VIÊN TRẠI NUÔI', 'CAMP MEMBER PASSES')}
        </p>
        <h2 id="pc-passes-title" className="text-base font-bold text-[#202124] mt-0.5">
          {t('Chơi Free mỗi ngày — VIP mở đủ 3 khung giờ vàng', 'Play Free every day — VIP opens all 3 golden windows')}
        </h2>
        <p className="text-xs leading-relaxed text-[#5F6368] mt-1 max-w-[72ch]">
          {t(
            'Gói Free (kể cả chưa đăng nhập): nhận bé khởi đầu, chăm sóc không giới hạn, xé 1 túi mù mỗi ngày và tích Mảnh Hộp Bí như thường. VIP Care Pass mở đủ 3 lượt mỗi ngày, gồm khung Nửa Đêm với tỉ lệ Secret gấp đôi — trả một lần, không tự gia hạn.',
            'Free plan (even signed out): starter pet, unlimited care, 1 blind bag per day, and Mystery Shards as usual. A VIP Care Pass unlocks all 3 daily bags, including the Midnight window at double Secret rate — one-time payment, no auto-renewal.',
          )}
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-3">
          {PET_CLUB_PASS_PLANS.map((plan) => {
            const en = PASS_PLAN_EN[plan.id];
            return (
              <article
                key={plan.id}
                className={`border p-3 flex flex-col ${plan.recommended ? 'border-[#202124] border-t-[3px] border-t-[#34A853]' : 'border-[#DADCE0] bg-[#F8F9FA]'}`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="px-1.5 py-0.5 text-[10px] font-bold bg-[#202124] text-white">
                    {locale === 'en' ? en?.badge ?? plan.badge : plan.badge}
                  </span>
                  {plan.recommended && (
                    <span className="flex items-center gap-1 text-[10px] font-bold text-[#137333]">
                      <Crown className="w-3.5 h-3.5" aria-hidden="true" />
                      {t('Khuyên dùng', 'Recommended')}
                    </span>
                  )}
                </div>
                <h3 className="text-base font-bold text-[#202124] mt-1.5">
                  {locale === 'en' ? en?.name ?? plan.name : plan.name}
                </h3>
                <p className="text-[11px] text-[#5F6368] leading-snug">
                  {locale === 'en' ? en?.subtitle ?? plan.subtitle : plan.subtitle}
                </p>
                <ul className="text-[11px] leading-relaxed text-[#3C4043] mt-2 space-y-1 flex-1">
                  <li>{t('Tặng ngay 01 bé khởi đầu Common ngẫu nhiên (nếu chưa có bé)', 'Instant random starter Common pet (if you have none)')}</li>
                  <li>{t('Cho ăn, cho uống, nựng bé & tích lũy độ thân thiết không giới hạn', 'Feed, water, cuddle & build affection without limits')}</li>
                  <li>{t('Tham gia Xé Túi Mù 07:00 · 12:00 · 00:00 (2× Secret) mỗi ngày', 'Join blind bags at 07:00 · 12:00 · 00:00 (2× Secret) daily')}</li>
                  <li>{t('Tích Mảnh Hộp Bí Ẩn & vé Streak 3/7/14 ngày chắc chắn ra bé mới', 'Earn Mystery Shards & 3/7/14-day streak tickets for guaranteed new pets')}</li>
                </ul>
                <div className="mt-3">
                  <p className="text-sm font-bold text-[#202124] tabular-nums">
                    ${plan.priceUsd}
                    <span className="ml-1.5 text-[11px] font-semibold text-[#5F6368]">
                      {t(`trả một lần · ≈ $${(plan.priceUsd / plan.durationDays).toFixed(2)}/ngày`, `one-time · ≈ $${(plan.priceUsd / plan.durationDays).toFixed(2)}/day`)}
                    </span>
                  </p>
                  <div className="min-h-[40px] mt-2">
                    {entitlementStatus === 'loading' ? (
                      <p aria-live="polite" className="min-h-[40px] flex items-center justify-center px-2 bg-[#F8F9FA] text-[#5F6368] border border-[#DADCE0] text-[11px] font-bold text-center">
                        {t('Đang kiểm tra trạng thái thẻ…', 'Checking pass status…')}
                      </p>
                    ) : passActive ? (
                      <p className="min-h-[40px] flex items-center justify-center px-2 bg-[#E6F4EA] text-[#137333] border border-[#34A853] text-[11px] font-bold text-center">
                        {petPass?.expiresAt
                          ? t(`Đang mở khóa · hết hạn ${formatVnDateTime(petPass.expiresAt)}`, `Pass active · expires ${formatVnDateTime(petPass.expiresAt)}`)
                          : t('Đang mở khóa VIP', 'VIP pass active')}
                      </p>
                    ) : !isSignedIn ? (
                      <button
                        type="button"
                        onClick={() => onSignInGoogle?.()}
                        className="w-full min-h-[40px] px-2 bg-[#202124] text-white text-[11px] font-bold cursor-pointer hover:bg-[#3c4043]"
                      >
                        {t('Đăng nhập Google để mở khóa bằng thẻ', 'Sign in with Google to unlock by card')}
                      </button>
                    ) : !(polarStatus?.enabled && polarStatus.products[PASS_POLAR_PLAN_ID[plan.id]]) ? (
                      <button
                        type="button"
                        disabled
                        className="w-full min-h-[40px] px-2 bg-[#F8F9FA] text-[#5F6368] border border-[#DADCE0] text-[11px] font-bold cursor-not-allowed"
                      >
                        {t('Sắp mở bán qua Polar', 'Coming soon via Polar')}
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={busyPlanId !== null}
                        onClick={() => void handlePassCheckout(plan.id)}
                        className="w-full min-h-[40px] px-2 bg-[#202124] text-white text-[11px] font-bold cursor-pointer hover:bg-[#3c4043] disabled:opacity-50 disabled:cursor-wait"
                      >
                        {busyPlanId === plan.id
                          ? t('Đang tạo phiên thanh toán…', 'Creating checkout…')
                          : t(`Mở khóa $${plan.priceUsd} bằng thẻ`, `Unlock for $${plan.priceUsd} by card`)}
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
        {isSignedIn && !passActive && entitlementStatus !== 'loading' && (
          <button
            type="button"
            onClick={() => void onRefreshPetPass?.()}
            className="mt-3 min-h-[40px] px-3 border border-[#202124] bg-white text-[#202124] text-[11px] font-bold cursor-pointer hover:bg-[#E6F4EA]"
          >
            {t('Làm mới quyền truy cập', 'Refresh access')}
          </button>
        )}
      </section>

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
          <div className="flex flex-wrap gap-1" aria-label={t('Bảng tỷ lệ phân cấp độ hiếm', 'Rarity rate table')}>
            {(['common', 'rare', 'secret'] as const).map((tier) => {
              const meta = RARITY_TIERS[tier];
              return (
                <span
                  key={tier}
                  className="px-1.5 py-0.5 text-[10px] font-bold border tabular-nums"
                  style={{ background: meta.badgeBg, color: meta.badgeText, borderColor: meta.badgeBorder }}
                >
                  {t(
                    `${meta.shortLabel} (${countBy((e) => e.tier === tier)}): ${meta.normalRatePct}% · Đêm ${meta.midnightRatePct}%`,
                    `${meta.shortLabel} (${countBy((e) => e.tier === tier)}): ${meta.normalRatePct}% · Night ${meta.midnightRatePct}%`,
                  )}
                </span>
              );
            })}
          </div>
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
            const owned = ownedMap.get(entry.slug);
            const isOwned = Boolean(owned);
            const isActive = isOwned && view.profile.activePetSlug === entry.slug;
            const rates = characterDropRates(entry);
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
                  {isOwned && owned && owned.copies > 1 && (
                    <span className="absolute top-1 right-1 px-1 text-[10px] font-bold bg-[#202124] text-white tabular-nums">
                      ×{owned.copies}
                    </span>
                  )}
                </div>
                <div className="px-2 pt-1.5">
                  <h3 className="text-xs font-bold text-[#202124] leading-tight truncate">{entry.fullName}</h3>
                  <p className="text-[10px] text-[#5F6368] tabular-nums">
                    {t(
                      `Thường ${rates.normalPct}% · Đêm ${rates.midnightPct}%`,
                      `Normal ${rates.normalPct}% · Night ${rates.midnightPct}%`,
                    )}
                  </p>
                </div>
                <div className="px-2 pb-2 pt-1 mt-auto">
                  {isOwned ? (
                    isActive ? (
                      <span className="block text-center px-2 py-1.5 text-[10px] font-bold bg-[#E6F4EA] text-[#137333] border border-[#34A853]">
                        {t('Đang trong chuồng', 'In the camp')}
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleSelect(entry.slug)}
                        className="w-full min-h-[32px] px-2 bg-white border border-[#DADCE0] hover:border-[#4285F4] hover:text-[#4285F4] text-[11px] font-bold text-[#202124] cursor-pointer"
                      >
                        {t('Chọn ra chuồng', 'Bring to camp')}
                      </button>
                    )
                  ) : (
                    <span className="block text-center px-2 py-1.5 text-[10px] font-semibold text-[#5F6368] border border-[#DADCE0] bg-[#F8F9FA]">
                      {t('Chưa sở hữu', 'Not owned yet')}
                    </span>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* HISTORY */}
      <section className="bg-white border border-[#DADCE0] p-4 sm:p-5" aria-labelledby="pc-history-title">
        <p className="text-[10px] font-bold tracking-wide text-[#137333]">{t('NHẬT KÝ SĂN BÉ', 'PET HUNT LOG')}</p>
        <h2 id="pc-history-title" className="text-base font-bold text-[#202124] mt-0.5">
          {t('Lịch sử Xé Túi Mù gần đây', 'Recent blind-bag openings')}
        </h2>
        <div className="mt-3">
          {view.recentDraws.length === 0 ? (
            <p className="text-xs text-[#5F6368] border border-[#DADCE0] bg-[#F8F9FA] p-3">
              {t(
                'Chưa có lượt xé túi mù nào. Hãy vào chuồng chăm bé và canh khung giờ vàng UTC+7!',
                'No blind bags opened yet. Care for your pet and catch the UTC+7 golden hours!',
              )}
            </p>
          ) : (
            <ul className="divide-y divide-[#DADCE0] border border-[#DADCE0]">
              {view.recentDraws.map((d) => (
                <li key={d.id} className="flex flex-wrap items-center gap-x-2 gap-y-1 px-3 py-2 text-[11px]">
                  <span className="tabular-nums text-[#5F6368] shrink-0">{formatVnDateTime(d.createdAt)}</span>
                  <span className="font-semibold text-[#3C4043]">{windowName(d.windowId)}</span>
                  <strong className="text-[#202124]">{d.petName}</strong>
                  <span
                    className="px-1 py-px text-[9px] font-bold border"
                    style={{
                      background: RARITY_TIERS[d.rarityTier].badgeBg,
                      color: RARITY_TIERS[d.rarityTier].badgeText,
                      borderColor: RARITY_TIERS[d.rarityTier].badgeBorder,
                    }}
                  >
                    {RARITY_TIERS[d.rarityTier].shortLabel}
                  </span>
                  <span className={d.isNew ? 'font-bold text-[#137333]' : 'text-[#5F6368] tabular-nums'}>
                    {d.isNew
                      ? t('Mở khóa bé mới', 'New pet unlocked')
                      : t(`Trùng · +${d.shardsAwarded} mảnh`, `Duplicate · +${d.shardsAwarded} shards`)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
};
