/**
 * Inner Peace local storage — replaces the source D1 session store.
 * One browser-local state (`pinnote_inner_peace_v1`): preferences, the live
 * session (timestamp-based, so a reload mid-session resumes correctly),
 * finished history, and planted trees. No account, no server.
 */
import {
  BREAK_SECONDS,
  RHYTHM_ROUNDS,
  advanceSession,
  dayKeyVN,
  deriveSession,
  speciesForIndex,
  stageForProgress,
  type AdvanceEvent,
  type HistoryItem,
  type InnerPeaceMode,
  type InnerPeaceSession,
  type PlantedTree,
} from './engine';

export const INNER_PEACE_STORAGE_KEY = 'pinnote_inner_peace_v1';

export interface InnerPeacePrefs {
  mode: InnerPeaceMode;
  plannedSec: number;
}

export interface StoredState {
  v: 1;
  prefs: InnerPeacePrefs;
  active: InnerPeaceSession | null;
  history: HistoryItem[];
  trees: PlantedTree[];
}

const DEFAULT_STATE: StoredState = {
  v: 1,
  prefs: { mode: 'rhythm', plannedSec: 1500 },
  active: null,
  history: [],
  trees: [],
};

function isRecord(x: unknown): x is Record<string, unknown> {
  return typeof x === 'object' && x !== null;
}

export function loadInnerPeaceState(): StoredState {
  try {
    if (typeof window === 'undefined') return structuredClone(DEFAULT_STATE);
    const raw = window.localStorage.getItem(INNER_PEACE_STORAGE_KEY);
    if (!raw) return structuredClone(DEFAULT_STATE);
    const parsed = JSON.parse(raw) as unknown;
    if (!isRecord(parsed) || parsed.v !== 1) return structuredClone(DEFAULT_STATE);
    const prefsRaw = isRecord(parsed.prefs) ? parsed.prefs : {};
    const planned = Number(prefsRaw.plannedSec);
    return {
      v: 1,
      prefs: {
        mode: prefsRaw.mode === 'still' ? 'still' : 'rhythm',
        plannedSec: Number.isFinite(planned) && planned >= 60 ? Math.round(planned) : 1500,
      },
      active: isRecord(parsed.active) ? (parsed.active as unknown as InnerPeaceSession) : null,
      history: Array.isArray(parsed.history) ? (parsed.history as HistoryItem[]) : [],
      trees: Array.isArray(parsed.trees) ? (parsed.trees as PlantedTree[]) : [],
    };
  } catch {
    return structuredClone(DEFAULT_STATE);
  }
}

export function saveInnerPeaceState(state: StoredState): void {
  try {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(INNER_PEACE_STORAGE_KEY, JSON.stringify(state));
  } catch {
    /* storage blocked/full — in-memory state still serves this tab */
  }
}

function newId(prefix: string, nowMs: number): string {
  return `${prefix}_${nowMs.toString(36)}_${Math.floor(Math.random() * 1e9).toString(36)}`;
}

export function startSession(
  prefs: { mode: InnerPeaceMode; plannedSec: number; intent?: string },
  nowMs = Date.now(),
): StoredState {
  const state = loadInnerPeaceState();
  const plannedSec = Math.max(60, Math.round(prefs.plannedSec));
  const session: InnerPeaceSession = {
    id: newId('ip', nowMs),
    mode: prefs.mode,
    plannedSec,
    breakSec: BREAK_SECONDS,
    rounds: prefs.mode === 'rhythm' ? RHYTHM_ROUNDS : 1,
    round: 1,
    phase: 'focus',
    status: 'running',
    phaseEndsAtMs: nowMs + plannedSec * 1000,
    remainingWhenPausedSec: plannedSec,
    completedFocusSec: 0,
    intent: (prefs.intent ?? '').trim().slice(0, 120),
    startedAtMs: nowMs,
    dayKey: dayKeyVN(nowMs),
  };
  const next: StoredState = {
    ...state,
    prefs: { mode: prefs.mode, plannedSec },
    active: session,
  };
  saveInnerPeaceState(next);
  return next;
}

export function pauseSession(nowMs = Date.now()): StoredState {
  const state = loadInnerPeaceState();
  if (!state.active || state.active.status !== 'running') return state;
  const derived = deriveSession(state.active, nowMs);
  const next: StoredState = {
    ...state,
    active: {
      ...state.active,
      status: 'paused',
      phaseEndsAtMs: null,
      remainingWhenPausedSec: derived.remainingSec,
    },
  };
  saveInnerPeaceState(next);
  return next;
}

export function resumeSession(nowMs = Date.now()): StoredState {
  const state = loadInnerPeaceState();
  if (!state.active || state.active.status !== 'paused') return state;
  const next: StoredState = {
    ...state,
    active: {
      ...state.active,
      status: 'running',
      phaseEndsAtMs: nowMs + state.active.remainingWhenPausedSec * 1000,
    },
  };
  saveInnerPeaceState(next);
  return next;
}

export function skipBreak(nowMs = Date.now()): StoredState {
  const state = loadInnerPeaceState();
  const active = state.active;
  if (!active || active.phase !== 'break') return state;
  const nextSession: InnerPeaceSession = {
    ...active,
    phase: 'focus',
    round: active.round + 1,
    phaseEndsAtMs: active.status === 'running' ? nowMs + active.plannedSec * 1000 : null,
    remainingWhenPausedSec: active.plannedSec,
  };
  const next: StoredState = { ...state, active: nextSession };
  saveInnerPeaceState(next);
  return next;
}

function finalizeSession(
  state: StoredState,
  session: InnerPeaceSession,
  nowMs: number,
  completed: boolean,
): StoredState {
  const derived = deriveSession(session, nowMs);
  // Completed rhythm: every round ran in full (planned × rounds). Ended early:
  // whatever focus time actually elapsed, including banked rounds.
  const actualSec = completed ? session.plannedSec * session.rounds : derived.focusElapsedSec;
  const safeActual = Math.max(0, Math.round(actualSec));
  const item: HistoryItem = {
    id: session.id,
    startedAtMs: session.startedAtMs,
    endedAtMs: nowMs,
    plannedSec: session.plannedSec,
    actualSec: safeActual,
    status: completed ? 'completed' : 'ended',
    mode: session.mode,
    dayKey: session.dayKey,
  };
  const trees = safeActual >= 60
    ? [
        ...state.trees,
        {
          id: newId('iptree', nowMs),
          species: speciesForIndex(state.trees.length),
          stage: stageForProgress(completed ? 100 : Math.min(100, Math.round((safeActual / Math.max(1, session.plannedSec)) * 100))),
          focusSec: safeActual,
          dayKey: session.dayKey,
          plantedAtMs: nowMs,
        } satisfies PlantedTree,
      ]
    : state.trees;
  return {
    ...state,
    active: null,
    history: [item, ...state.history].slice(0, 500),
    trees: trees.slice(-1000),
  };
}

/** Drops the live session without writing history (source Reset behaviour). */
export function discardSession(): StoredState {
  const state = loadInnerPeaceState();
  if (!state.active) return state;
  const next: StoredState = { ...state, active: null };
  saveInnerPeaceState(next);
  return next;
}

export function finishSession(nowMs = Date.now(), completed = false): StoredState {
  const state = loadInnerPeaceState();
  if (!state.active) return state;
  const next = finalizeSession(state, state.active, nowMs, completed);
  saveInnerPeaceState(next);
  return next;
}

export interface TickResult {
  state: StoredState;
  events: AdvanceEvent[];
}

/** Advances the live session past any due phase boundaries; finalizes when done. */
export function tickSession(nowMs = Date.now()): TickResult {
  const state = loadInnerPeaceState();
  const active = state.active;
  if (!active || active.status !== 'running') return { state, events: [] };
  const advanced = advanceSession(active, nowMs);
  if (advanced.session === null) {
    const finalized = finalizeSession(state, active, nowMs, true);
    saveInnerPeaceState(finalized);
    return { state: finalized, events: advanced.events };
  }
  if (advanced.session !== active || advanced.events.length > 0) {
    const next: StoredState = { ...state, active: advanced.session };
    saveInnerPeaceState(next);
    return { state: next, events: advanced.events };
  }
  return { state, events: advanced.events };
}

export function treesForDay(state: StoredState, dayKey: string): PlantedTree[] {
  return state.trees.filter((t) => t.dayKey === dayKey);
}
