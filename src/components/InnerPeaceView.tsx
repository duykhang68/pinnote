import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Pause, Play, RotateCcw, Sparkles, Square } from 'lucide-react';
import type { SupportedLocale } from '../data/seoContent';
import {
  CUSTOM_MAX_MINUTES,
  CUSTOM_MIN_MINUTES,
  PRESET_SECONDS,
  TODAY_SLOTS,
  dayKeyVN,
  deriveSession,
  formatClock,
  insightsFromHistory,
  speciesForIndex,
  stageForProgress,
  type InnerPeaceMode,
} from '../lib/innerPeace/engine';
import { IP_COPY } from '../lib/innerPeace/copy';
import { treeShape } from '../lib/innerPeace/treeArt';
import {
  discardSession,
  finishSession,
  loadInnerPeaceState,
  pauseSession,
  resumeSession,
  skipBreak,
  startSession,
  tickSession,
  treesForDay,
  type StoredState,
} from '../lib/innerPeace/storage';

export interface InnerPeaceViewProps {
  locale: SupportedLocale;
  onBackToWorkspace: () => void;
  onToast: (message: string) => void;
}

const RING_CIRCUMFERENCE = 2 * Math.PI * 90;
const LEADER_KEY = 'pinnote_inner_peace_leader_v1';

function formatVnDateTime(ms: number): string {
  const d = new Date(ms + 7 * 3600 * 1000);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(d.getUTCDate())}/${p(d.getUTCMonth() + 1)} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`;
}

function playChime(): void {
  try {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    const ctx = new Ctor();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(659.25, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(440, ctx.currentTime + 0.7);
    gain.gain.setValueAtTime(0.12, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.9);
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.95);
  } catch {
    /* audio is a garnish, never a blocker */
  }
}

export const InnerPeaceView: React.FC<InnerPeaceViewProps> = ({ locale, onBackToWorkspace, onToast }) => {
  const t = (key: string): string => {
    const entry = IP_COPY[key];
    if (!entry) return key;
    return locale === 'vi' ? entry.vi : entry.en;
  };
  const [stored, setStored] = useState<StoredState>(() => loadInnerPeaceState());
  const [nowTick, setNowTick] = useState(() => Date.now());
  const [selMode, setSelMode] = useState<InnerPeaceMode>(() => loadInnerPeaceState().prefs.mode);
  const [selPlannedSec, setSelPlannedSec] = useState<number>(() => {
    if (typeof window !== 'undefined') {
      const q = Number.parseInt(new URLSearchParams(window.location.search).get('minutes') ?? '', 10);
      const inRange = q >= CUSTOM_MIN_MINUTES
        && q <= CUSTOM_MAX_MINUTES;
      if (Number.isFinite(q) && inRange) {
        return q * 60;
      }
    }
    return loadInnerPeaceState().prefs.plannedSec;
  });
  const [customText, setCustomText] = useState('');
  const [intent, setIntent] = useState('');
  const [confirmStop, setConfirmStop] = useState(false);
  const [isLeader, setIsLeader] = useState(true);
  const tabIdRef = useRef(`tab_${Date.now().toString(36)}_${Math.floor(Math.random() * 1e9).toString(36)}`);

  const active = stored.active;
  const derived = useMemo(() => (active ? deriveSession(active, nowTick) : null), [active, nowTick]);
  const todayKey = dayKeyVN(nowTick);
  const todayTrees = useMemo(() => treesForDay(stored, todayKey), [stored, todayKey]);
  const todaySeconds = useMemo(
    () => stored.history.filter((h) => h.dayKey === todayKey).reduce((sum, h) => sum + h.actualSec, 0),
    [stored, todayKey],
  );
  const insights = useMemo(() => insightsFromHistory(stored.history, nowTick), [stored.history, nowTick]);

  /* Tick: wall-clock derived from timestamps, so reload/sleep stays correct. */
  useEffect(() => {
    const id = window.setInterval(() => {
      const now = Date.now();
      setNowTick(now);
      const current = loadInnerPeaceState();
      if (current.active?.status === 'running') {
        const { state, events } = tickSession(now);
        setStored(state);
        if (events.includes('session-completed')) {
          playChime();
          onToast(t('doneToast'));
        } else if (events.includes('break-started')) {
          onToast(t('breakToast'));
        } else if (events.includes('focus-started')) {
          onToast(t('focusAgainToast'));
        }
      } else {
        setStored(current);
      }
    }, 250);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* Single-controller tab: one tab drives the session, others are view-only. */
  useEffect(() => {
    const tabId = tabIdRef.current;
    const beat = () => {
      try {
        const raw = window.localStorage.getItem(LEADER_KEY);
        const parsed = raw ? (JSON.parse(raw) as { id?: string; ts?: number }) : null;
        const stale = !parsed || typeof parsed.ts !== 'number' || Date.now() - parsed.ts > 4000;
        if (parsed?.id === tabId || stale) {
          window.localStorage.setItem(LEADER_KEY, JSON.stringify({ id: tabId, ts: Date.now() }));
          setIsLeader(true);
        } else {
          setIsLeader(false);
        }
      } catch {
        setIsLeader(true);
      }
    };
    beat();
    const id = window.setInterval(beat, 1000);
    return () => {
      window.clearInterval(id);
      try {
        const raw = window.localStorage.getItem(LEADER_KEY);
        const parsed = raw ? (JSON.parse(raw) as { id?: string }) : null;
        if (parsed?.id === tabId) window.localStorage.removeItem(LEADER_KEY);
      } catch {
        /* ignore */
      }
    };
  }, []);

  const controlsDisabled = !isLeader;
  const phase: 'ready' | 'focus' | 'break' = !active ? 'ready' : derived?.phase === 'break' ? 'break' : 'focus';
  const displaySec = active && derived
    ? derived.remainingSec
    : selPlannedSec;
  const progressPct = !active
    ? 0
    : phase === 'break' && derived
      ? Math.min(100, Math.max(0, 100 - (derived.remainingSec / Math.max(1, active.breakSec)) * 100))
      : (derived?.progressPct ?? 0);
  const stage = phase === 'break' ? 4 : stageForProgress(progressPct);
  const dialSpecies = active ? speciesForIndex(todayTrees.length) : 'bang';
  const statusText = !derived
    ? t('panelReady')
    : derived.phase === 'break'
      ? t('statusBreak')
      : derived.status === 'paused'
        ? t('statusPaused')
        : t('statusRunning');

  const handleStart = () => {
    setStored(startSession({ mode: selMode, plannedSec: selPlannedSec, intent }, Date.now()));
    setConfirmStop(false);
  };
  const handlePause = () => setStored(pauseSession(Date.now()));
  const handleResume = () => setStored(resumeSession(Date.now()));
  const handleSkipBreak = () => setStored(skipBreak(Date.now()));
  const handleReset = () => {
    setStored(discardSession());
    setConfirmStop(false);
  };
  const handleFinish = () => {
    setStored(finishSession(Date.now(), false));
    setConfirmStop(false);
    onToast(t('endedToast'));
  };
  const applyCustom = () => {
    const mins = Number.parseInt(customText, 10);
    if (!Number.isFinite(mins)) return;
    const clamped = Math.min(CUSTOM_MAX_MINUTES, Math.max(CUSTOM_MIN_MINUTES, mins));
    setSelPlannedSec(clamped * 60);
    setCustomText(String(clamped));
  };

  const insightsMax = Math.max(60, ...insights.recent.map((d) => d.seconds));

  return (
    <div className="space-y-5" data-inner-peace>
      <div>
        <button
          type="button"
          onClick={onBackToWorkspace}
          className="inline-flex items-center gap-1.5 min-h-[32px] px-2 text-xs font-semibold text-[#5F6368] hover:text-[#4285F4] cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          {locale === 'vi' ? 'Workspace' : 'Workspace'}
        </button>
        <p className="text-[11px] font-bold tracking-wide text-[#137333]">{t('kicker')}</p>
        <h1 className="text-2xl font-bold text-[#202124] mt-0.5">{t('h1')}</h1>
        <p className="text-sm leading-relaxed text-[#5F6368] mt-1 max-w-[72ch]">{t('intro')}</p>
      </div>

      {!isLeader && (
        <p className="border border-[#DADCE0] bg-[#F8F9FA] px-3 py-2 text-xs text-[#5F6368]" role="status">
          {t('otherTabNotice')}
        </p>
      )}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
        {/* Dial + controls */}
        <section className="bg-white border border-[#DADCE0] p-4 sm:p-5" aria-labelledby="ip-panel-title">
          <div className="flex items-center justify-between gap-2">
            <h2 id="ip-panel-title" className="text-base font-bold text-[#202124]">
              {active?.intent ? active.intent : phase === 'break' ? t('statusBreak') : t('panelReady')}
            </h2>
            <span
              className={`px-2 py-1 text-[11px] font-bold ${
                derived?.status === 'paused'
                  ? 'bg-[#FEF7E0] text-[#7A4E0D]'
                  : derived
                    ? 'bg-[#E6F4EA] text-[#137333]'
                    : 'bg-[#F1F3F4] text-[#5F6368]'
              }`}
              role="status"
            >
              {statusText}
            </span>
          </div>

          <div className="relative h-[272px] mt-2 flex items-center justify-center">
            <svg className="absolute inset-0 m-auto w-[252px] h-[252px]" viewBox="0 0 200 200" aria-hidden="true">
              <circle cx="100" cy="100" r="90" fill="none" stroke="#E8EAED" strokeWidth="8" />
              <circle
                cx="100"
                cy="100"
                r="90"
                fill="none"
                stroke={phase === 'break' ? '#4285F4' : '#34A853'}
                strokeWidth="8"
                strokeDasharray={RING_CIRCUMFERENCE}
                strokeDashoffset={RING_CIRCUMFERENCE * (1 - progressPct / 100)}
                transform="rotate(-90 100 100)"
              />
            </svg>
            <div className="relative flex flex-col items-center">
              <svg
                viewBox="0 0 120 136"
                className="w-[92px] h-[104px]"
                shapeRendering="crispEdges"
                role="img"
                aria-label={`${t('stageLabel')}: ${t(`stage${stage}`)}`}
                dangerouslySetInnerHTML={{ __html: treeShape(stage) }}
              />
              <p className="text-3xl font-bold tabular-nums text-[#202124] leading-none mt-1" aria-live="off">
                {formatClock(displaySec)}
              </p>
              <p className="text-[11px] font-semibold text-[#5F6368] mt-1">
                {active && active.mode === 'rhythm'
                  ? `${t('roundLabel')} ${Math.min(active.round, active.rounds)}/${active.rounds}`
                  : `${t('stageLabel')}: ${t(`stage${stage}`)}`}
              </p>
            </div>
          </div>

          {!active && (
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-[#202124] mb-1.5" htmlFor="ip-intent">
                  {t('intentLabel')}
                </label>
                <input
                  id="ip-intent"
                  value={intent}
                  onChange={(e) => setIntent(e.target.value)}
                  placeholder={t('intentPlaceholder')}
                  maxLength={120}
                  className="w-full h-[40px] px-3 border border-[#DADCE0] bg-white text-sm text-[#202124] placeholder:text-[#5F6368] focus:outline-none focus:border-[#4285F4]"
                />
              </div>
              <div>
                <p className="text-xs font-bold text-[#202124] mb-1.5">{t('durationLabel')}</p>
                <div className="flex flex-wrap gap-1.5" role="group" aria-label={t('durationLabel')}>
                  {PRESET_SECONDS.map((sec) => (
                    <button
                      key={sec}
                      type="button"
                      disabled={controlsDisabled}
                      onClick={() => setSelPlannedSec(sec)}
                      aria-pressed={selPlannedSec === sec}
                      className={`min-h-[36px] px-3 text-xs font-bold tabular-nums cursor-pointer disabled:opacity-40 ${
                        selPlannedSec === sec
                          ? 'bg-[#202124] text-white'
                          : 'bg-white text-[#202124] border border-[#DADCE0] hover:border-[#4285F4]'
                      }`}
                    >
                      {formatClock(sec).startsWith('1:') && sec >= 3600
                        ? `${sec / 3600}h`
                        : locale === 'vi'
                          ? `${sec / 60} phút`
                          : `${sec / 60} min`}
                    </button>
                  ))}
                </div>
                <div className="flex gap-1.5 mt-2">
                  <input
                    value={customText}
                    onChange={(e) => setCustomText(e.target.value.replace(/[^0-9]/g, '').slice(0, 3))}
                    inputMode="numeric"
                    placeholder={t('customPlaceholder')}
                    aria-label={t('customLabel')}
                    className="h-[36px] w-[120px] px-2 border border-[#DADCE0] bg-white text-sm tabular-nums focus:outline-none focus:border-[#4285F4]"
                  />
                  <button
                    type="button"
                    onClick={applyCustom}
                    className="min-h-[36px] px-3 bg-white text-[#202124] border border-[#DADCE0] text-xs font-bold cursor-pointer hover:border-[#4285F4]"
                  >
                    {t('customApply')}
                  </button>
                </div>
              </div>
              <div>
                <div className="flex gap-1.5" role="group" aria-label={t('panelReady')}>
                  <button
                    type="button"
                    disabled={controlsDisabled}
                    onClick={() => setSelMode('rhythm')}
                    aria-pressed={selMode === 'rhythm'}
                    className={`min-h-[36px] px-3 text-xs font-bold cursor-pointer disabled:opacity-40 ${
                      selMode === 'rhythm' ? 'bg-[#202124] text-white' : 'bg-white text-[#202124] border border-[#DADCE0] hover:border-[#4285F4]'
                    }`}
                  >
                    {t('modeRhythm')}
                  </button>
                  <button
                    type="button"
                    disabled={controlsDisabled}
                    onClick={() => setSelMode('still')}
                    aria-pressed={selMode === 'still'}
                    className={`min-h-[36px] px-3 text-xs font-bold cursor-pointer disabled:opacity-40 ${
                      selMode === 'still' ? 'bg-[#202124] text-white' : 'bg-white text-[#202124] border border-[#DADCE0] hover:border-[#4285F4]'
                    }`}
                  >
                    {t('modeStill')}
                  </button>
                </div>
                <p className="text-[11px] leading-relaxed text-[#5F6368] mt-1.5">
                  {selMode === 'rhythm' ? t('modeHintRhythm') : t('modeHintStill')}
                </p>
              </div>
            </div>
          )}

          <div className="mt-4">
            {confirmStop ? (
              <div className="border border-[#DADCE0] bg-[#F8F9FA] p-3">
                <p className="text-xs leading-relaxed text-[#3C4043]" role="alert">
                  {t('confirmText')}
                </p>
                <div className="flex gap-2 mt-2.5">
                  <button
                    type="button"
                    disabled={controlsDisabled}
                    onClick={handleFinish}
                    className="min-h-[40px] px-3 bg-[#202124] text-white text-xs font-bold cursor-pointer disabled:opacity-40"
                  >
                    {t('confirmStop')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmStop(false)}
                    className="min-h-[40px] px-3 bg-white text-[#202124] border border-[#DADCE0] text-xs font-bold cursor-pointer hover:border-[#4285F4]"
                  >
                    {t('confirmContinue')}
                  </button>
                </div>
              </div>
            ) : !active ? (
              <button
                type="button"
                disabled={controlsDisabled}
                onClick={handleStart}
                className="w-full min-h-[48px] px-4 bg-[#137333] hover:bg-[#0d5c27] text-white text-sm font-bold cursor-pointer disabled:opacity-40"
              >
                <span className="inline-flex items-center gap-2">
                  <Play className="w-4 h-4" aria-hidden="true" />
                  {t('btnStart')}
                </span>
              </button>
            ) : (
              <div className="space-y-2">
                <div className="flex flex-wrap gap-2">
                  {derived?.status === 'running' ? (
                    <button
                      type="button"
                      disabled={controlsDisabled}
                      onClick={handlePause}
                      className="flex-1 min-w-[140px] min-h-[48px] px-4 bg-[#202124] text-white text-sm font-bold cursor-pointer disabled:opacity-40"
                    >
                      <span className="inline-flex items-center gap-2">
                        <Pause className="w-4 h-4" aria-hidden="true" />
                        {t('btnPause')}
                      </span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={controlsDisabled}
                      onClick={handleResume}
                      className="flex-1 min-w-[140px] min-h-[48px] px-4 bg-[#137333] hover:bg-[#0d5c27] text-white text-sm font-bold cursor-pointer disabled:opacity-40"
                    >
                      <span className="inline-flex items-center gap-2">
                        <Play className="w-4 h-4" aria-hidden="true" />
                        {t('btnResume')}
                      </span>
                    </button>
                  )}
                  {phase === 'break' && (
                    <button
                      type="button"
                      disabled={controlsDisabled}
                      onClick={handleSkipBreak}
                      className="min-h-[48px] px-4 bg-white text-[#202124] border border-[#DADCE0] text-sm font-bold cursor-pointer disabled:opacity-40"
                    >
                      {t('btnSkipBreak')}
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    disabled={controlsDisabled}
                    onClick={() => setConfirmStop(true)}
                    className="inline-flex items-center gap-1.5 min-h-[36px] px-2 text-xs font-semibold text-[#5F6368] hover:text-[#EA4335] cursor-pointer disabled:opacity-40"
                  >
                    <Square className="w-3.5 h-3.5" aria-hidden="true" />
                    {t('btnFinish')}
                  </button>
                  <button
                    type="button"
                    disabled={controlsDisabled}
                    onClick={handleReset}
                    className="inline-flex items-center gap-1.5 min-h-[36px] px-2 text-xs font-semibold text-[#5F6368] hover:text-[#202124] cursor-pointer disabled:opacity-40"
                  >
                    <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                    {t('btnReset')}
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Growth steps */}
          <ol className="grid grid-cols-4 gap-1 mt-4" aria-label={t('stepsLabel')}>
            {[1, 2, 3, 4].map((s) => (
              <li
                key={s}
                className={`min-h-[36px] flex items-center justify-center px-1 text-center text-[10px] font-bold leading-tight ${
                  stage >= s ? 'bg-[#E6F4EA] text-[#137333]' : 'bg-[#F8F9FA] text-[#80868B] border border-[#DADCE0]'
                }`}
              >
                {t(`stage${s}`)}
              </li>
            ))}
          </ol>
        </section>

        {/* Garden + today */}
        <aside className="bg-white border border-[#DADCE0] p-4 sm:p-5 h-fit" aria-labelledby="ip-garden-title">
          <p className="text-[10px] font-bold tracking-wide text-[#137333]">{t('gardenTitle')}</p>
          <div className="flex items-baseline gap-2 mt-1">
            <h2 id="ip-garden-title" className="text-base font-bold text-[#202124]">
              {t('todayLabel')}
            </h2>
            <strong className="tabular-nums text-sm text-[#202124]">
              {todayTrees.length} {t('treesUnit')}
            </strong>
            <span className="text-[#DADCE0]" aria-hidden="true">|</span>
            <strong className="tabular-nums text-sm text-[#202124]">
              {Math.round(todaySeconds / 60)} {t('minutesUnit')}
            </strong>
          </div>
          <h3 className="text-xs font-bold text-[#202124] mt-4">{t('collectionTitle')}</h3>
          <ul className="grid grid-cols-3 gap-2 mt-2" aria-label={t('collectionTitle')}>
            {Array.from({ length: TODAY_SLOTS }, (_, i) => {
              const tree = todayTrees[i];
              return (
                <li
                  key={tree ? tree.id : `empty-${i}`}
                  className="h-[76px] border border-[#DADCE0] bg-[#F8F9FA] flex flex-col items-center justify-center gap-0.5 px-1"
                >
                  {tree ? (
                    <>
                      <svg
                        viewBox="0 0 120 136"
                        className="w-[30px] h-[34px]"
                        shapeRendering="crispEdges"
                        aria-hidden="true"
                        dangerouslySetInnerHTML={{ __html: treeShape(Math.max(2, tree.stage)) }}
                      />
                      <span className="text-[9px] font-semibold text-[#5F6368] truncate max-w-full">
                        {t(`species${tree.species.charAt(0).toUpperCase()}${tree.species.slice(1)}`)}
                      </span>
                    </>
                  ) : (
                    <span className="text-[9px] font-semibold text-[#80868B]">{t('emptySlot')}</span>
                  )}
                </li>
              );
            })}
          </ul>
          <p className="flex items-start gap-1.5 text-[11px] leading-relaxed text-[#5F6368] mt-3">
            <Sparkles className="w-3.5 h-3.5 mt-px shrink-0 text-[#137333]" aria-hidden="true" />
            {locale === 'vi'
              ? 'Mỗi phiên lặng trọn vẹn gieo một cây vào vườn hôm nay — cây lớn dần theo phút bạn hiện diện.'
              : 'Each complete quiet session plants one tree in today’s garden — it grows with every minute you stay present.'}
          </p>
        </aside>
      </div>

      {/* History + insights */}
      <div className="grid gap-5 lg:grid-cols-2">
        <section className="bg-white border border-[#DADCE0] p-4 sm:p-5" aria-labelledby="ip-history-title">
          <h2 id="ip-history-title" className="text-base font-bold text-[#202124]">
            {t('historyTitle')}
          </h2>
          {stored.history.length === 0 ? (
            <p className="text-xs leading-relaxed text-[#5F6368] mt-2">{t('historyEmpty')}</p>
          ) : (
            <ol className="divide-y divide-[#F1F3F4] mt-2">
              {stored.history.slice(0, 8).map((item) => (
                <li key={item.id} className="py-2.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#202124] tabular-nums">
                      {formatVnDateTime(item.startedAtMs)}
                    </p>
                    <p className="text-[11px] text-[#5F6368] tabular-nums truncate">
                      {item.mode === 'rhythm' ? t('modeRhythm') : t('modeStill')} · {Math.round(item.actualSec / 60)}{' '}
                      {t('minutesUnit')} / {Math.round(item.plannedSec / 60)} {t('minutesUnit')}
                    </p>
                  </div>
                  <span
                    className={`px-1.5 py-0.5 text-[10px] font-bold shrink-0 ${
                      item.status === 'completed' ? 'bg-[#E6F4EA] text-[#137333]' : 'bg-[#F1F3F4] text-[#5F6368]'
                    }`}
                  >
                    {item.status === 'completed' ? t('statusCompleted') : t('statusEnded')}
                  </span>
                </li>
              ))}
            </ol>
          )}
        </section>

        <section className="bg-white border border-[#DADCE0] p-4 sm:p-5" aria-labelledby="ip-insights-title">
          <h2 id="ip-insights-title" className="text-base font-bold text-[#202124]">
            {t('insightsTitle')}
          </h2>
          {stored.history.length === 0 ? (
            <p className="text-xs leading-relaxed text-[#5F6368] mt-2">{t('insightsEmpty')}</p>
          ) : (
            <>
              <dl className="grid grid-cols-3 gap-2 mt-3">
                <div className="border border-[#DADCE0] bg-[#F8F9FA] px-2 py-2 h-[64px]">
                  <dt className="text-[10px] font-semibold text-[#5F6368] leading-tight">{t('statTotal')}</dt>
                  <dd className="text-sm font-bold tabular-nums text-[#202124] mt-1">
                    {Math.round(insights.totalSeconds / 60)} {t('minutesUnit')}
                  </dd>
                </div>
                <div className="border border-[#DADCE0] bg-[#F8F9FA] px-2 py-2 h-[64px]">
                  <dt className="text-[10px] font-semibold text-[#5F6368] leading-tight">{t('statSessions')}</dt>
                  <dd className="text-sm font-bold tabular-nums text-[#202124] mt-1">
                    {insights.sessionCount} · {insights.completedCount} {t('statCompleted').toLowerCase()}
                  </dd>
                </div>
                <div className="border border-[#DADCE0] bg-[#F8F9FA] px-2 py-2 h-[64px]">
                  <dt className="text-[10px] font-semibold text-[#5F6368] leading-tight">{t('statPeakHour')}</dt>
                  <dd className="text-sm font-bold tabular-nums text-[#202124] mt-1">{insights.peakLabel ?? '—'}</dd>
                </div>
              </dl>
              <div className="mt-4">
                <div className="flex items-baseline justify-between gap-2">
                  <h3 className="text-xs font-bold text-[#202124]">{t('last7Title')}</h3>
                  {insights.deltaPercent !== null && (
                    <span className={`text-[11px] font-bold tabular-nums ${insights.deltaPercent >= 0 ? 'text-[#137333]' : 'text-[#5F6368]'}`}>
                      {insights.deltaPercent >= 0 ? '+' : ''}
                      {insights.deltaPercent}% {t('deltaVsPrev')}
                    </span>
                  )}
                </div>
                <div className="flex items-end gap-1.5 h-[96px] mt-2 border-b border-[#DADCE0]" role="img" aria-label={t('last7Title')}>
                  {insights.recent.map((day) => (
                    <div key={day.dayKey} className="flex-1 flex flex-col items-center justify-end h-full">
                      <div
                        className={`w-full ${day.seconds > 0 ? 'bg-[#34A853]' : 'bg-[#F1F3F4]'}`}
                        style={{ height: `${Math.max(2, Math.round((day.seconds / insightsMax) * 64))}px` }}
                      />
                    </div>
                  ))}
                </div>
                <div className="flex gap-1.5 mt-1">
                  {insights.recent.map((day) => (
                    <p key={day.dayKey} className="flex-1 text-center text-[9px] tabular-nums text-[#80868B]">
                      {day.dayKey.slice(5)}
                    </p>
                  ))}
                </div>
                {insights.bestDay && (
                  <p className="text-[11px] text-[#5F6368] mt-2 tabular-nums">
                    {t('statBestDay')}: <strong className="text-[#202124]">{insights.bestDay.dayKey}</strong> ·{' '}
                    {Math.round(insights.bestDay.seconds / 60)} {t('minutesUnit')}
                  </p>
                )}
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
};
