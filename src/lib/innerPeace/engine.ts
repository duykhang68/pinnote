/**
 * Inner Peace engine — pure timing/growth/insights rules ported from the
 * Focus Garden source (stillhere `timer.js` rhythm + `focus.ts` stages +
 * `src/focus/insights.ts` aggregation), re-keyed to GMT+7 day boundaries.
 * No storage, no DOM: storage.ts owns persistence, the view owns rendering.
 */

export type InnerPeaceMode = 'rhythm' | 'still';
export type SessionPhase = 'focus' | 'break';
export type SessionStatus = 'running' | 'paused';

export const PRESET_SECONDS: readonly number[] = [300, 900, 1500, 2700, 3600];
export const CUSTOM_MIN_MINUTES = 1;
export const CUSTOM_MAX_MINUTES = 120;
export const BREAK_SECONDS = 300;
export const RHYTHM_ROUNDS = 4;
export const TODAY_SLOTS = 6;
/** Free species rotation from the source garden (shape is shared flat-geometric art). */
export const TREE_SPECIES: readonly string[] = ['bang', 'sao', 'dao', 'tram'];

export interface InnerPeaceSession {
  id: string;
  mode: InnerPeaceMode;
  plannedSec: number;
  breakSec: number;
  rounds: number;
  round: number;
  phase: SessionPhase;
  status: SessionStatus;
  /** Epoch ms when the current phase ends (running only). */
  phaseEndsAtMs: number | null;
  /** Seconds left in the current phase (paused only). */
  remainingWhenPausedSec: number;
  /** Whole focus seconds already banked from completed rounds. */
  completedFocusSec: number;
  intent: string;
  startedAtMs: number;
  dayKey: string;
}

export interface HistoryItem {
  id: string;
  startedAtMs: number;
  endedAtMs: number;
  plannedSec: number;
  actualSec: number;
  status: 'completed' | 'ended';
  mode: InnerPeaceMode;
  dayKey: string;
}

export interface PlantedTree {
  id: string;
  species: string;
  stage: number;
  focusSec: number;
  dayKey: string;
  plantedAtMs: number;
}

/** GMT+7 calendar helpers (mirrors the source vietnamHour/shiftDay rules). */
export function dayKeyVN(ms: number): string {
  const d = new Date(ms + 7 * 3600 * 1000);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function vietnamHour(ms: number): number {
  return new Date(ms + 7 * 3600 * 1000).getUTCHours();
}

export function shiftDayKey(dayKey: string, deltaDays: number): string {
  const [y, m, d] = dayKey.split('-').map(Number);
  const base = new Date(Date.UTC(y, (m ?? 1) - 1, d ?? 1) + deltaDays * 86_400_000);
  const mm = String(base.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(base.getUTCDate()).padStart(2, '0');
  return `${base.getUTCFullYear()}-${mm}-${dd}`;
}

export function lastDaysVN(count: number, nowMs: number): string[] {
  const today = dayKeyVN(nowMs);
  const out: string[] = [];
  for (let i = count - 1; i >= 0; i -= 1) out.push(shiftDayKey(today, -i));
  return out;
}

/** Growth stages from the source garden: pct → stage 1..4. */
export function stageForProgress(pct: number): number {
  if (pct >= 60) return 4;
  if (pct >= 25) return 3;
  if (pct > 0) return 2;
  return 1;
}

export function formatClock(totalSec: number): string {
  const s = Math.max(0, Math.floor(totalSec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  const mm = h > 0 ? String(m).padStart(2, '0') : String(m);
  return h > 0 ? `${h}:${mm}:${String(r).padStart(2, '0')}` : `${mm}:${String(r).padStart(2, '0')}`;
}

export interface DerivedSession {
  phase: SessionPhase;
  status: SessionStatus;
  remainingSec: number;
  /** Focus progress of the current round, 0..100. */
  progressPct: number;
  /** Focus seconds elapsed in the whole session (for history/tree). */
  focusElapsedSec: number;
  phaseOver: boolean;
}

export function deriveSession(session: InnerPeaceSession, nowMs: number): DerivedSession {
  let remainingSec: number;
  let phaseOver = false;
  if (session.status === 'paused') {
    remainingSec = Math.max(0, session.remainingWhenPausedSec);
  } else if (session.phaseEndsAtMs !== null) {
    const leftMs = session.phaseEndsAtMs - nowMs;
    if (leftMs <= 0) {
      phaseOver = true;
      remainingSec = 0;
    } else {
      remainingSec = Math.ceil(leftMs / 1000);
    }
  } else {
    remainingSec = session.phase === 'focus' ? session.plannedSec : session.breakSec;
  }
  const phaseLen = session.phase === 'focus' ? session.plannedSec : session.breakSec;
  const phaseElapsed = Math.min(phaseLen, Math.max(0, phaseLen - remainingSec));
  const progressPct = session.phase === 'focus' && phaseLen > 0
    ? Math.min(100, Math.round((phaseElapsed / phaseLen) * 100))
    : 100;
  const focusElapsedSec = session.completedFocusSec + (session.phase === 'focus' ? phaseElapsed : session.plannedSec);
  return { phase: session.phase, status: session.status, remainingSec, progressPct, focusElapsedSec, phaseOver };
}

export type AdvanceEvent = 'break-started' | 'focus-started' | 'session-completed';

export interface AdvanceResult {
  session: InnerPeaceSession | null;
  events: AdvanceEvent[];
}

/**
 * Applies every phase transition whose deadline has passed (tab may have
 * slept through several). Returns null session when the whole rhythm done.
 */
export function advanceSession(session: InnerPeaceSession, nowMs: number): AdvanceResult {
  const events: AdvanceEvent[] = [];
  let current: InnerPeaceSession = session;
  for (let guard = 0; guard < 64; guard += 1) {
    const derived = deriveSession(current, nowMs);
    if (current.status !== 'running' || !derived.phaseOver) {
      return { session: current, events };
    }
    if (current.phase === 'focus') {
      const banked = current.completedFocusSec + current.plannedSec;
      if (current.mode === 'still' || current.round >= current.rounds) {
        return { session: null, events: [...events, 'session-completed'] };
      }
      current = {
        ...current,
        phase: 'break',
        completedFocusSec: banked,
        // Chain from the scheduled deadline, not `now`: a tab that slept
        // through the break must still land in the correct later phase.
        phaseEndsAtMs: (current.phaseEndsAtMs ?? nowMs) + current.breakSec * 1000,
      };
      events.push('break-started');
    } else {
      current = {
        ...current,
        phase: 'focus',
        round: current.round + 1,
        phaseEndsAtMs: (current.phaseEndsAtMs ?? nowMs) + current.plannedSec * 1000,
        remainingWhenPausedSec: current.plannedSec,
      };
      events.push('focus-started');
    }
  }
  return { session: current, events };
}

export interface InnerPeaceInsights {
  totalSeconds: number;
  sessionCount: number;
  completedCount: number;
  peakHour: number | null;
  peakLabel: string | null;
  recent: { dayKey: string; seconds: number }[];
  previousSeconds: number;
  deltaPercent: number | null;
  bestDay: { dayKey: string; seconds: number } | null;
}

/** Same aggregation semantics as the source loadFocusInsights, over local history. */
export function insightsFromHistory(history: readonly HistoryItem[], nowMs: number): InnerPeaceInsights {
  let totalSeconds = 0;
  let completedCount = 0;
  const byDay = new Map<string, number>();
  const byHour = new Map<number, number>();
  for (const item of history) {
    const seconds = Math.max(0, item.actualSec);
    totalSeconds += seconds;
    if (item.status === 'completed') completedCount += 1;
    if (seconds === 0) continue;
    byDay.set(item.dayKey, (byDay.get(item.dayKey) ?? 0) + seconds);
    const hour = vietnamHour(item.startedAtMs);
    byHour.set(hour, (byHour.get(hour) ?? 0) + seconds);
  }
  const days = lastDaysVN(7, nowMs);
  const previousDays = days.map((key) => shiftDayKey(key, -7));
  const recent = days.map((dayKey) => ({ dayKey, seconds: byDay.get(dayKey) ?? 0 }));
  const previousSeconds = previousDays.reduce((sum, key) => sum + (byDay.get(key) ?? 0), 0);
  const currentSeconds = recent.reduce((sum, item) => sum + item.seconds, 0);
  const deltaPercent = previousSeconds > 0
    ? Math.round(((currentSeconds - previousSeconds) / previousSeconds) * 100)
    : null;
  let peakHour: number | null = null;
  let peakSeconds = 0;
  for (const [hour, seconds] of byHour) {
    if (seconds > peakSeconds) {
      peakHour = hour;
      peakSeconds = seconds;
    }
  }
  let bestDay: { dayKey: string; seconds: number } | null = null;
  for (const [dayKey, seconds] of byDay) {
    if (!bestDay || seconds > bestDay.seconds) bestDay = { dayKey, seconds };
  }
  return {
    totalSeconds,
    sessionCount: history.length,
    completedCount,
    peakHour,
    peakLabel: peakHour === null
      ? null
      : `${String(peakHour).padStart(2, '0')}:00–${String((peakHour + 1) % 24).padStart(2, '0')}:00`,
    recent,
    previousSeconds,
    deltaPercent,
    bestDay,
  };
}

export function speciesForIndex(index: number): string {
  const safe = Math.max(0, Math.floor(index));
  return TREE_SPECIES[safe % TREE_SPECIES.length] ?? 'bang';
}
