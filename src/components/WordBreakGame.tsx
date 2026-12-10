import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronRight,
  HelpCircle,
  Lightbulb,
  RotateCcw,
  Shuffle,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { WORD_PUZZLES, type WordPuzzle } from '../data/wordPuzzles';
import {
  computeWordBreakBoost,
  loadWordBreakScore,
  recordWordBreakPoints,
} from '../lib/wordBreakScore';
import type { SupportedLocale } from '../data/seoContent';
import { RetentionHud } from './RetentionHud';

const GAME_STORAGE_KEY = 'pinnote_wordbreak_v1';

/** Daily hint limit: 50/day, or 60/day with complete D1 demographics (+10 bonus). */
const HINT_DAILY_BASE_LIMIT = 50;
function gmt7DayKey(): string {
  return new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10);
}
function loadLocalHintCount(day: string): number {
  try {
    return Number(localStorage.getItem(`pinnote_wb_hints_${day}`)) || 0;
  } catch { return 0; }
}
function saveLocalHintCount(day: string, n: number): void {
  try { localStorage.setItem(`pinnote_wb_hints_${day}`, String(n)); } catch { /* ignore */ }
}
interface HintStatus { used: number; limit: number; complete: boolean; }

interface PuzzleProgress {
  solvedWords: string[];
  bonusWords: string[];
  hintedCells: string[];
}

interface WordBreakState {
  puzzleIndex: number;
  score: number;
  highScore: number;
  streak: number;
  bestStreak: number;
  completedIds: number[];
  soundEnabled: boolean;
  progressById: Record<number, PuzzleProgress>;
}

const DEFAULT_GAME_STATE: WordBreakState = {
  puzzleIndex: 0,
  score: 0,
  highScore: 0,
  streak: 0,
  bestStreak: 0,
  completedIds: [],
  soundEnabled: true,
  progressById: {},
};

function loadGameState(): WordBreakState {
  try {
    const raw = window.localStorage.getItem(GAME_STORAGE_KEY);
    if (!raw) return DEFAULT_GAME_STATE;
    const parsed = JSON.parse(raw) as Partial<WordBreakState>;
    const idx =
      typeof parsed.puzzleIndex === 'number' &&
      parsed.puzzleIndex >= 0 &&
      parsed.puzzleIndex < WORD_PUZZLES.length
        ? parsed.puzzleIndex
        : 0;
    return {
      puzzleIndex: idx,
      score: typeof parsed.score === 'number' ? parsed.score : 0,
      highScore: typeof parsed.highScore === 'number' ? parsed.highScore : 0,
      streak: typeof parsed.streak === 'number' ? parsed.streak : 0,
      bestStreak: typeof parsed.bestStreak === 'number' ? parsed.bestStreak : 0,
      completedIds: Array.isArray(parsed.completedIds) ? parsed.completedIds : [],
      soundEnabled: parsed.soundEnabled !== false,
      progressById:
        parsed.progressById && typeof parsed.progressById === 'object'
          ? parsed.progressById
          : {},
    };
  } catch {
    return DEFAULT_GAME_STATE;
  }
}

function saveGameState(state: WordBreakState): void {
  try {
    window.localStorage.setItem(GAME_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota issues
  }
}

// Lightweight Web Audio API synthesized micro-feedback (zero external audio files)
function playTone(
  type: 'tap' | 'valid' | 'bonus' | 'invalid' | 'win',
  enabled: boolean
): void {
  if (!enabled || typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const note = (freq: number, start: number, dur: number, gainPeak = 0.045) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(gainPeak, start + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + dur + 0.02);
    };

    if (type === 'tap') {
      note(520, now, 0.055, 0.03);
    } else if (type === 'valid') {
      note(523.25, now, 0.09, 0.05);
      note(659.25, now + 0.07, 0.13, 0.05);
    } else if (type === 'bonus') {
      note(587.33, now, 0.08, 0.045);
      note(783.99, now + 0.06, 0.12, 0.045);
    } else if (type === 'invalid') {
      note(240, now, 0.11, 0.035);
    } else if (type === 'win') {
      note(523.25, now, 0.09, 0.05);
      note(659.25, now + 0.08, 0.09, 0.05);
      note(783.99, now + 0.16, 0.18, 0.055);
    }

    window.setTimeout(() => {
      ctx.close().catch(() => {});
    }, 500);
  } catch {
    // AudioContext blocked or unsupported
  }
}

function shuffleIndices(length: number): number[] {
  const arr = Array.from({ length }, (_, i) => i);
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

interface FeedbackBanner {
  tone: 'neutral' | 'valid' | 'bonus' | 'invalid';
  text: string;
}

interface WordBreakGameProps {
  onReturnToNote: () => void;
  onToast?: (message: string) => void;
  /** Google sub khi đã đăng nhập; null = khách (điểm lưu theo thiết bị). */
  googleSub?: string | null;
  /** Báo về App mỗi khi điểm tích lũy tăng (để Blind Box dùng boost). */
  onScoreRecorded?: (lifetimePoints: number) => void;
  locale?: SupportedLocale;
  /** Hiện HUD thời gian tích luỹ (chỉ trang /word-break đầy đủ, PRM-147). */
  showRetentionHud?: boolean;
}

export const WordBreakGame: React.FC<WordBreakGameProps> = ({
  onReturnToNote,
  onToast,
  googleSub = null,
  onScoreRecorded,
  locale = 'vi',
  showRetentionHud = false,
}) => {
  const pick = (text: { vi: string; en: string }) => (locale === 'vi' ? text.vi : text.en);
  const [gameState, setGameState] = useState<WordBreakState>(() => loadGameState());
  const [lifetimePoints, setLifetimePoints] = useState<number>(
    () => loadWordBreakScore(googleSub).lifetimePoints
  );

  // Reload the persisted lifetime balance when the signed-in account changes.
  useEffect(() => {
    setLifetimePoints(loadWordBreakScore(googleSub).lifetimePoints);
  }, [googleSub]);

  const [hintStatus, setHintStatus] = useState<HintStatus>(() => ({
    used: loadLocalHintCount(gmt7DayKey()), limit: HINT_DAILY_BASE_LIMIT, complete: false,
  }));
  const hintBusyRef = useRef(false);

  // Signed-in: authoritative daily count + demographics bonus from D1.
  // Guest / offline: local daily counter at the base limit.
  useEffect(() => {
    let alive = true;
    const day = gmt7DayKey();
    if (!googleSub) {
      setHintStatus({ used: loadLocalHintCount(day), limit: HINT_DAILY_BASE_LIMIT, complete: false });
      return;
    }
    void (async () => {
      try {
        const { getFirebaseIdToken } = await import('../lib/googleAuth');
        const token = await getFirebaseIdToken();
        if (!token) throw new Error('no token');
        const resp = await fetch('/api/word-break/hint/status', { headers: { Authorization: `Bearer ${token}` } });
        if (!resp.ok) throw new Error('status failed');
        const json = (await resp.json()) as { ok?: boolean; data?: { used: number; limit: number; complete: boolean } };
        if (alive && json.ok && json.data) {
          setHintStatus({ used: json.data.used, limit: json.data.limit, complete: json.data.complete });
          return;
        }
        throw new Error('bad payload');
      } catch {
        if (alive) setHintStatus({ used: loadLocalHintCount(day), limit: HINT_DAILY_BASE_LIMIT, complete: false });
      }
    })();
    return () => { alive = false; };
  }, [googleSub]);

  const recordEarnedPoints = useCallback(
    (delta: number, streakNow: number) => {
      const record = recordWordBreakPoints(googleSub, delta, streakNow);
      setLifetimePoints(record.lifetimePoints);
      onScoreRecorded?.(record.lifetimePoints);
    },
    [googleSub, onScoreRecorded]
  );
  const puzzle: WordPuzzle = WORD_PUZZLES[gameState.puzzleIndex] ?? WORD_PUZZLES[0];

  const [rackOrder, setRackOrder] = useState<number[]>(() =>
    shuffleIndices(puzzle.letters.length)
  );
  const [selectedTilePositions, setSelectedTilePositions] = useState<number[]>([]);
  const [feedback, setFeedback] = useState<FeedbackBanner | null>(null);
  const [showUxInfo, setShowUxInfo] = useState(false);

  const isDraggingRef = useRef(false);
  const draggedCountRef = useRef(0);
  const feedbackTimerRef = useRef<number | null>(null);

  // Sync rack when switching puzzles
  useEffect(() => {
    setRackOrder(shuffleIndices(puzzle.letters.length));
    setSelectedTilePositions([]);
    setFeedback(null);
  }, [puzzle.id, puzzle.letters.length]);

  useEffect(() => {
    return () => {
      if (feedbackTimerRef.current) window.clearTimeout(feedbackTimerRef.current);
    };
  }, []);

  const updateGame = useCallback((updater: (prev: WordBreakState) => WordBreakState) => {
    setGameState((prev) => {
      const next = updater(prev);
      saveGameState(next);
      return next;
    });
  }, []);

  const currentProgress: PuzzleProgress = gameState.progressById[puzzle.id] ?? {
    solvedWords: [],
    bonusWords: [],
    hintedCells: [],
  };

  const solvedSet = useMemo(
    () => new Set(currentProgress.solvedWords),
    [currentProgress.solvedWords]
  );
  const bonusSet = useMemo(
    () => new Set(currentProgress.bonusWords),
    [currentProgress.bonusWords]
  );
  const hintedSet = useMemo(
    () => new Set(currentProgress.hintedCells),
    [currentProgress.hintedCells]
  );

  const isPuzzleComplete = puzzle.entries.every((e) => solvedSet.has(e.word));

  // Build cell map for the crossword grid
  const cellMap = useMemo(() => {
    const map = new Map<
      string,
      { letter: string; solved: boolean; hinted: boolean }
    >();
    for (const entry of puzzle.entries) {
      const wordSolved = solvedSet.has(entry.word);
      for (let i = 0; i < entry.word.length; i++) {
        const r = entry.dir === 'V' ? entry.row + i : entry.row;
        const c = entry.dir === 'H' ? entry.col + i : entry.col;
        const key = `${r},${c}`;
        const existing = map.get(key);
        map.set(key, {
          letter: entry.word[i],
          solved: Boolean(existing?.solved || wordSolved),
          hinted: hintedSet.has(key),
        });
      }
    }
    return map;
  }, [puzzle.entries, solvedSet, hintedSet]);

  const currentWord = selectedTilePositions
    .map((pos) => puzzle.letters[rackOrder[pos]])
    .join('');

  const flashFeedback = useCallback((tone: FeedbackBanner['tone'], text: string) => {
    setFeedback({ tone, text });
    if (feedbackTimerRef.current) window.clearTimeout(feedbackTimerRef.current);
    feedbackTimerRef.current = window.setTimeout(() => {
      setFeedback(null);
    }, 1700);
  }, []);

  const submitWord = useCallback(
    (wordToCheck: string) => {
      const normalized = wordToCheck.trim().toUpperCase();
      setSelectedTilePositions([]);
      if (normalized.length < 3) {
        if (normalized.length > 0) {
          playTone('invalid', gameState.soundEnabled);
          flashFeedback('invalid', pick({ vi: 'Cần ít nhất 3 chữ cái', en: 'Need at least 3 letters' }));
        }
        return;
      }

      const targetEntry = puzzle.entries.find((e) => e.word === normalized);
      if (targetEntry) {
        if (solvedSet.has(normalized)) {
          playTone('invalid', gameState.soundEnabled);
          flashFeedback('neutral', pick({ vi: `${normalized} đã đặt rồi`, en: `${normalized} already placed` }));
          return;
        }

        const nextSolved = [...currentProgress.solvedWords, normalized];
        const justFinished = puzzle.entries.every((e) => nextSolved.includes(e.word));
        const earned = normalized.length * 10 + (justFinished ? 50 : 0);

        playTone(justFinished ? 'win' : 'valid', gameState.soundEnabled);
        flashFeedback(
          'valid',
          justFinished
            ? pick({ vi: `HOÀN THÀNH BẢNG · +${earned} ĐIỂM`, en: `PUZZLE CLEARED · +${earned} PTS` })
            : pick({ vi: `${normalized} ĐÃ KHOÁ · +${earned} ĐIỂM`, en: `${normalized} LOCKED · +${earned} PTS` })
        );

        updateGame((prev) => {
          const prevProg = prev.progressById[puzzle.id] ?? {
            solvedWords: [],
            bonusWords: [],
            hintedCells: [],
          };
          const nextScore = prev.score + earned;
          const nextStreak = prev.streak + 1;
          const nextCompleted =
            justFinished && !prev.completedIds.includes(puzzle.id)
              ? [...prev.completedIds, puzzle.id]
              : prev.completedIds;
          return {
            ...prev,
            score: nextScore,
            highScore: Math.max(prev.highScore, nextScore),
            streak: nextStreak,
            bestStreak: Math.max(prev.bestStreak, nextStreak),
            completedIds: nextCompleted,
            progressById: {
              ...prev.progressById,
              [puzzle.id]: {
                ...prevProg,
                solvedWords: nextSolved,
              },
            },
          };
        });

        recordEarnedPoints(earned, gameState.streak + 1);

        if (justFinished && onToast) {
          onToast(pick({ vi: `Word Break #${String(puzzle.id).padStart(2, '0')} hoàn thành! +${earned} điểm.`, en: `Word Break #${String(puzzle.id).padStart(2, '0')} complete! +${earned} pts.` }));
        }
        return;
      }

      if (puzzle.bonusWords.includes(normalized)) {
        if (bonusSet.has(normalized)) {
          playTone('invalid', gameState.soundEnabled);
          flashFeedback('neutral', pick({ vi: `${normalized} đã có trong bonus`, en: `${normalized} already in bonus` }));
          return;
        }

        const bonusPts = 15;
        playTone('bonus', gameState.soundEnabled);
        flashFeedback('bonus', pick({ vi: `TỪ BONUS · ${normalized} (+${bonusPts})`, en: `BONUS WORD · ${normalized} (+${bonusPts})` }));

        updateGame((prev) => {
          const prevProg = prev.progressById[puzzle.id] ?? {
            solvedWords: [],
            bonusWords: [],
            hintedCells: [],
          };
          const nextScore = prev.score + bonusPts;
          const nextStreak = prev.streak + 1;
          return {
            ...prev,
            score: nextScore,
            highScore: Math.max(prev.highScore, nextScore),
            streak: nextStreak,
            bestStreak: Math.max(prev.bestStreak, nextStreak),
            progressById: {
              ...prev.progressById,
              [puzzle.id]: {
                ...prevProg,
                bonusWords: [...prevProg.bonusWords, normalized],
              },
            },
          };
        });
        recordEarnedPoints(bonusPts, gameState.streak + 1);
        return;
      }

      playTone('invalid', gameState.soundEnabled);
      flashFeedback('invalid', pick({ vi: `"${normalized}" không có trong bảng`, en: `"${normalized}" not in puzzle` }));
      updateGame((prev) => ({ ...prev, streak: 0 }));
    },
    [
      bonusSet,
      currentProgress.solvedWords,
      flashFeedback,
      gameState.soundEnabled,
      onToast,
      puzzle,
      solvedSet,
      recordEarnedPoints,
      updateGame,
    ]
  );

  // Tap or Drag tile handlers
  const handleTilePointerDown = (rackPos: number, e: React.PointerEvent) => {
    e.preventDefault();
    isDraggingRef.current = true;
    draggedCountRef.current = 1;

    setSelectedTilePositions((prev) => {
      // Tapping the most recently selected tile undoes it
      if (prev.length > 0 && prev[prev.length - 1] === rackPos) {
        draggedCountRef.current = 0;
        playTone('tap', gameState.soundEnabled);
        return prev.slice(0, -1);
      }
      if (prev.includes(rackPos)) return prev;
      playTone('tap', gameState.soundEnabled);
      return [...prev, rackPos];
    });
  };

  const handleRackPointerMove = (e: React.PointerEvent) => {
    if (!isDraggingRef.current) return;
    const el = document.elementFromPoint(e.clientX, e.clientY);
    const tileBtn = el?.closest('[data-tile-pos]') as HTMLElement | null;
    if (!tileBtn) return;
    const rackPos = Number(tileBtn.dataset.tilePos);
    if (Number.isNaN(rackPos)) return;

    setSelectedTilePositions((prev) => {
      if (prev.includes(rackPos)) return prev;
      draggedCountRef.current += 1;
      playTone('tap', gameState.soundEnabled);
      return [...prev, rackPos];
    });
  };

  useEffect(() => {
    const handlePointerUp = () => {
      if (!isDraggingRef.current) return;
      isDraggingRef.current = false;
      // Auto-submit only if the player dragged across >= 2 tiles in one swipe
      if (draggedCountRef.current >= 2) {
        setSelectedTilePositions((prev) => {
          const formed = prev.map((pos) => puzzle.letters[rackOrder[pos]]).join('');
          if (formed.length >= 2) {
            window.setTimeout(() => submitWord(formed), 0);
          }
          return prev;
        });
      }
      draggedCountRef.current = 0;
    };

    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);
    return () => {
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
    };
  }, [puzzle.letters, rackOrder, submitWord]);

  const handleShuffle = () => {
    setRackOrder((prev) => {
      const next = [...prev];
      for (let i = next.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [next[i], next[j]] = [next[j], next[i]];
      }
      return next;
    });
    setSelectedTilePositions([]);
    playTone('tap', gameState.soundEnabled);
  };

  const handleHint = async () => {
    if (hintBusyRef.current || isPuzzleComplete) return;
    // Reveal 1 unrevealed, unhinted cell
    const hiddenKeys: string[] = [];
    cellMap.forEach((cell, key) => {
      if (!cell.solved && !cell.hinted) hiddenKeys.push(key);
    });
    if (hiddenKeys.length === 0) {
      flashFeedback('neutral', pick({ vi: 'Mọi chữ cái đã hiển thị', en: 'All letters already visible' }));
      return;
    }
    // Daily limit gate: 50/day base, 60/day with complete D1 demographics.
    hintBusyRef.current = true;
    try {
      const day = gmt7DayKey();
      let allowed = false;
      if (googleSub) {
        try {
          const { getFirebaseIdToken } = await import('../lib/googleAuth');
          const token = await getFirebaseIdToken();
          if (!token) throw new Error('no token');
          const resp = await fetch('/api/word-break/hint', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
            body: JSON.stringify({}),
          });
          const json = (await resp.json().catch(() => null)) as {
            ok?: boolean;
            data?: { allowed: boolean; used: number; limit: number; complete: boolean };
          } | null;
          if (!resp.ok || !json?.ok || !json.data) throw new Error('hint endpoint failed');
          setHintStatus({ used: json.data.used, limit: json.data.limit, complete: json.data.complete });
          allowed = json.data.allowed;
          if (!allowed) {
            flashFeedback('invalid', pick({ vi: 'Hết lượt Hint hôm nay — khai đủ nhân khẩu học ở trang Tài khoản để nhận +10 lượt/ngày', en: 'Daily hint limit reached — complete demographics in Account for +10/day' }));
            onToast?.(pick({ vi: 'Đã hết lượt Hint hôm nay', en: 'Daily hint limit reached' }));
            return;
          }
        } catch {
          // Offline fallback: local daily counter at the base limit.
          const usedLocal = loadLocalHintCount(day);
          if (usedLocal >= HINT_DAILY_BASE_LIMIT) {
            flashFeedback('invalid', pick({ vi: 'Hết lượt Hint hôm nay', en: 'Daily hint limit reached' }));
            onToast?.(pick({ vi: 'Đã hết lượt Hint hôm nay', en: 'Daily hint limit reached' }));
            return;
          }
          saveLocalHintCount(day, usedLocal + 1);
          setHintStatus({ used: usedLocal + 1, limit: HINT_DAILY_BASE_LIMIT, complete: false });
          allowed = true;
        }
      } else {
        const usedLocal = loadLocalHintCount(day);
        if (usedLocal >= HINT_DAILY_BASE_LIMIT) {
          flashFeedback('invalid', pick({ vi: 'Hết lượt Hint hôm nay — đăng nhập + khai đủ nhân khẩu học để nhận 60 lượt/ngày', en: 'Daily hint limit reached — sign in and complete demographics for 60/day' }));
          onToast?.(pick({ vi: 'Đã hết lượt Hint hôm nay', en: 'Daily hint limit reached' }));
          return;
        }
        saveLocalHintCount(day, usedLocal + 1);
        setHintStatus({ used: usedLocal + 1, limit: HINT_DAILY_BASE_LIMIT, complete: false });
        allowed = true;
      }
      if (!allowed) return;
    } finally {
      hintBusyRef.current = false;
    }
    const chosen = hiddenKeys[0];
    playTone('bonus', gameState.soundEnabled);
    flashFeedback('bonus', pick({ vi: 'Đã mở 1 chữ gợi ý', en: 'Revealed 1 letter hint' }));

    updateGame((prev) => {
      const prevProg = prev.progressById[puzzle.id] ?? {
        solvedWords: [],
        bonusWords: [],
        hintedCells: [],
      };
      return {
        ...prev,
        progressById: {
          ...prev.progressById,
          [puzzle.id]: {
            ...prevProg,
            hintedCells: [...prevProg.hintedCells, chosen],
          },
        },
      };
    });
  };

  const handleNextPuzzle = () => {
    updateGame((prev) => ({
      ...prev,
      puzzleIndex: (prev.puzzleIndex + 1) % WORD_PUZZLES.length,
    }));
  };

  const handleResetCurrentPuzzle = () => {
    setSelectedTilePositions([]);
    setFeedback(null);
    updateGame((prev) => ({
      ...prev,
      progressById: {
        ...prev.progressById,
        [puzzle.id]: {
          solvedWords: [],
          bonusWords: [],
          hintedCells: [],
        },
      },
    }));
    flashFeedback('neutral', pick({ vi: 'Đã đặt lại bảng', en: 'Puzzle board reset' }));
  };

  // Optional keyboard play when focused inside the Word Break container
  const handleContainerKeyDown = (e: React.KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === 'Enter') {
      e.preventDefault();
      if (isPuzzleComplete) {
        handleNextPuzzle();
      } else {
        submitWord(currentWord);
      }
      return;
    }
    if (e.key === 'Backspace') {
      e.preventDefault();
      setSelectedTilePositions((prev) => prev.slice(0, -1));
      return;
    }
    if (e.key === ' ') {
      e.preventDefault();
      handleShuffle();
      return;
    }
    if (/^[a-zA-Z]$/.test(e.key)) {
      const upper = e.key.toUpperCase();
      const matchPos = rackOrder.findIndex(
        (letterIdx, pos) =>
          puzzle.letters[letterIdx] === upper && !selectedTilePositions.includes(pos)
      );
      if (matchPos !== -1) {
        e.preventDefault();
        playTone('tap', gameState.soundEnabled);
        setSelectedTilePositions((prev) => [...prev, matchPos]);
      }
    }
  };

  const cellSize = puzzle.cols >= 7 ? 36 : 40;

  return (
    <div
      tabIndex={0}
      onKeyDown={handleContainerKeyDown}
      aria-label={pick({ vi: 'Mini-game xếp từ Word Break', en: 'Word Break puzzle mini-game' })}
      className="bg-[var(--ws-surface)] border border-[var(--ws-border)] flex flex-col focus:outline-none"
    >
      {/* Top 3px Status Bar (#34A853 when cleared, #4285F4 while playing) */}
      <div
        className="h-[3px] w-full"
        style={{ backgroundColor: isPuzzleComplete ? '#34A853' : '#4285F4' }}
      />

      {/* Compact Fixed-Height Game Header */}
      <div className="min-h-[44px] px-2.5 py-1.5 border-b border-[var(--ws-border)] bg-white flex items-center justify-between gap-1.5">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="w-6 h-6 shrink-0 bg-[#4285F4] text-white font-mono-num text-[10px] font-bold flex items-center justify-center">
            WB
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-bold text-[#202124] truncate">
                #{String(puzzle.id).padStart(2, '0')} · {puzzle.theme}
              </span>
            </div>
            <div className="text-[10px] font-mono-num text-[#5F6368] leading-none mt-0.5">
              {pick({ vi: { 'Warm-Up': 'Khởi động', Flow: 'Trôi chảy', 'Deep Reset': 'Thư giãn sâu' }[puzzle.difficulty] ?? puzzle.difficulty, en: puzzle.difficulty })} · {currentProgress.solvedWords.length}/{puzzle.entries.length} {pick({ vi: 'từ', en: 'words' })}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() =>
              updateGame((prev) => ({ ...prev, soundEnabled: !prev.soundEnabled }))
            }
            title={gameState.soundEnabled ? pick({ vi: 'Tắt âm thanh', en: 'Mute sound FX' }) : pick({ vi: 'Bật âm thanh', en: 'Enable sound FX' })}
            aria-label={gameState.soundEnabled ? pick({ vi: 'Tắt hiệu ứng âm thanh', en: 'Mute sound effects' }) : pick({ vi: 'Bật hiệu ứng âm thanh', en: 'Enable sound effects' })}
            className="w-[30px] h-[30px] flex items-center justify-center bg-white text-[#5F6368] border border-[#DADCE0] hover:border-[#4285F4] hover:text-[#4285F4] cursor-pointer"
          >
            {gameState.soundEnabled ? (
              <Volume2 className="w-3.5 h-3.5" />
            ) : (
              <VolumeX className="w-3.5 h-3.5" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setShowUxInfo((v) => !v)}
            title={pick({ vi: 'Vì sao Word Break ở đây (UX hành vi)', en: 'Behavioral UX Rationale' })}
            aria-label={pick({ vi: 'Bật/tắt giải thích UX', en: 'Toggle Behavioral UX Rationale' })}
            aria-expanded={showUxInfo}
            className="w-[30px] h-[30px] flex items-center justify-center border cursor-pointer"
            style={{
              backgroundColor: showUxInfo ? '#202124' : '#FFFFFF',
              color: showUxInfo ? '#FFFFFF' : '#5F6368',
              borderColor: showUxInfo ? '#202124' : '#DADCE0',
            }}
          >
            <HelpCircle className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={onReturnToNote}
            className="h-[30px] px-2 flex items-center gap-1 bg-[#202124] text-white border border-[#202124] text-[11px] font-semibold whitespace-nowrap cursor-pointer"
          >
            <ArrowLeft className="w-3 h-3" />
            <span>{pick({ vi: 'Về ghi chú', en: 'Back to Note' })}</span>
          </button>
        </div>
      </div>

      {/* Inline Behavioral UX Rationale Tooltip Panel (when ? clicked) */}
      {showUxInfo && (
        <div className="p-3 bg-[#F8F9FA] border-b border-[#202124] text-[11px] text-[#202124] space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="font-bold">{pick({ vi: 'Vì sao Word Break nằm ở đây (UX hành vi)', en: 'Why Word Break Lives Here (Behavioral UX)' })}</span>
            <button
              type="button"
              onClick={() => setShowUxInfo(false)}
              aria-label={pick({ vi: 'Đóng giải thích UX', en: 'Close UX rationale' })}
              className="text-[#5F6368] hover:text-[#202124] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <p className="text-[#5F6368] leading-relaxed">
            {pick({ vi: 'Bảo vệ tải nhận thức: hoàn toàn yên tĩnh khi bạn gõ — không huy hiệu nhấp nháy hay popup tự động.', en: 'Cognitive Load Protection: Completely silent while you type—zero flashing badges or auto-popups.' })}
          </p>
          <p className="text-[#5F6368] leading-relaxed">
            {pick({ vi: 'Phục hồi chú ý (nghỉ nhịp siêu ngắn): nằm ở Duo Pane 2 cạnh ghi chú và chỉ gợi ý nhẹ nhàng 60s tại các điểm dừng tự nhiên (sau khi chép/xuất hoặc idle 45s).', en: 'Attention Restoration (Ultradian Breaks): Lives in Duo Pane 2 alongside your notes and surfaces a gentle 60s prompt only at natural pauses (after copying/exporting or 45s idle).' })}
          </p>
          <p className="text-[#5F6368] leading-relaxed">
            {pick({ vi: 'Mô hình Fogg (B = MAP): mở ngay 1 chạm, câu đố ngoại tuyến, phần thưởng chuỗi và 1 chạm Về ghi chú khôi phục đúng vị trí con trỏ.', en: 'Fogg Model (B = MAP): 1-tap instant launch, offline puzzles, streak rewards, and 1-click Back to Note restoring your exact cursor position.' })}
          </p>
        </div>
      )}

      {/* Score & Streak Strip — JetBrains Mono tabular-nums */}
      <div className="grid grid-cols-4 border-b border-[var(--ws-border)] divide-x divide-[var(--ws-border)] bg-[#F8F9FA] text-center">
        <div className="py-1.5 px-1">
          <div className="text-xs font-bold font-mono-num text-[#202124]">{gameState.score}</div>
          <div className="text-[9px] font-semibold text-[#5F6368]">{pick({ vi: 'ĐIỂM', en: 'SCORE' })}</div>
        </div>
        <div className="py-1.5 px-1">
          <div className="text-xs font-bold font-mono-num text-[#4285F4]">
            {gameState.highScore}
          </div>
          <div className="text-[9px] font-semibold text-[#5F6368]">{pick({ vi: 'CAO NHẤT', en: 'BEST' })}</div>
        </div>
        <div className="py-1.5 px-1">
          <div className="text-xs font-bold font-mono-num text-[#34A853]">
            {gameState.streak}
          </div>
          <div className="text-[9px] font-semibold text-[#5F6368]">{pick({ vi: 'CHUỖI', en: 'STREAK' })}</div>
        </div>
        <div className="py-1.5 px-1">
          <div className="text-xs font-bold font-mono-num text-[#202124]">
            {currentProgress.bonusWords.length}/{puzzle.bonusWords.length}
          </div>
          <div className="text-[9px] font-semibold text-[#5F6368]">BONUS</div>
        </div>
      </div>

      <div className="px-3 py-1.5 border-b border-[var(--ws-border)] bg-white flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 text-[10px]">
        <span className="text-[#5F6368]">
          {pick({ vi: 'Điểm tích lũy', en: 'Lifetime points' })}{' '}

          <strong className="font-mono-num tabular-nums text-[#137333]">{lifetimePoints}</strong>
        </span>
        <span className="font-bold text-[#137333]">
          {pick({ vi: `Túi Mù hiếm +${computeWordBreakBoost(lifetimePoints).bonusPercent}%`, en: `Blind Box rare +${computeWordBreakBoost(lifetimePoints).bonusPercent}%` })}
        </span>
      </div>

      {showRetentionHud && (
        <RetentionHud googleSub={googleSub} locale={locale} paused={isPuzzleComplete} />
      )}

      {/* Compact Crossword Grid Area */}
      <div className="p-3 bg-[#F8F9FA] flex items-center justify-center min-h-[214px] border-b border-[var(--ws-border)]">
        <div
          className="grid gap-[2px]"
          style={{
            gridTemplateColumns: `repeat(${puzzle.cols}, ${cellSize}px)`,
            gridTemplateRows: `repeat(${puzzle.rows}, ${cellSize}px)`,
          }}
        >
          {Array.from({ length: puzzle.rows * puzzle.cols }, (_, idx) => {
            const r = Math.floor(idx / puzzle.cols);
            const c = idx % puzzle.cols;
            const key = `${r},${c}`;
            const cell = cellMap.get(key);

            if (!cell) {
              return <div key={key} aria-hidden="true" />;
            }

            const isSolved = cell.solved;
            const isHinted = !isSolved && cell.hinted;

            return (
              <div
                key={key}
                className="flex items-center justify-center font-mono-num text-sm font-bold select-none transition-colors duration-150"
                style={{
                  width: `${cellSize}px`,
                  height: `${cellSize}px`,
                  backgroundColor: isSolved
                    ? '#34A853'
                    : isHinted
                      ? '#FBBC05'
                      : '#FFFFFF',
                  color: isSolved ? '#FFFFFF' : '#202124',
                  border: isSolved
                    ? '1px solid #34A853'
                    : isHinted
                      ? '1px solid #202124'
                      : '1px solid #DADCE0',
                }}
              >
                {isSolved || isHinted ? cell.letter : ''}
              </div>
            );
          })}
        </div>
      </div>

      {/* Fixed 36px Active Word / Feedback Strip (Zero CLS) */}
      <div
        className="h-[36px] shrink-0 px-3 flex items-center justify-center border-b border-[var(--ws-border)] font-mono-num text-xs font-bold tracking-widest select-none"
        style={{
          backgroundColor: feedback
            ? feedback.tone === 'valid'
              ? '#34A853'
              : feedback.tone === 'bonus'
                ? '#FBBC05'
                : feedback.tone === 'invalid'
                  ? 'rgba(234, 67, 53, 0.08)'
                  : '#202124'
            : '#FFFFFF',
          color: feedback
            ? feedback.tone === 'valid'
              ? '#FFFFFF'
              : feedback.tone === 'bonus'
                ? '#202124'
                : feedback.tone === 'invalid'
                  ? '#EA4335'
                  : '#FFFFFF'
            : currentWord
              ? '#202124'
              : '#5F6368',
        }}
      >
        {feedback
          ? feedback.text
          : currentWord
            ? currentWord
            : isPuzzleComplete
              ? pick({ vi: 'HOÀN THÀNH BẢNG · BẤM BẢNG TIẾP THEO', en: 'BOARD COMPLETE · TAP NEXT PUZZLE' })
              : pick({ vi: 'CHẠM HOẶC KÉO CHỮ CÁI', en: 'TAP OR DRAG LETTERS' })}
      </div>

      {/* Square 0px Letter Tile Rack (Click/Tap or Swipe/Drag) */}
      <div
        onPointerMove={handleRackPointerMove}
        className="p-3 bg-white border-b border-[var(--ws-border)] touch-none select-none"
      >
        <div className="flex flex-wrap items-center justify-center gap-1.5">
          {rackOrder.map((letterIdx, rackPos) => {
            const letter = puzzle.letters[letterIdx];
            const pickOrder = selectedTilePositions.indexOf(rackPos);
            const selected = pickOrder !== -1;

            return (
              <button
                key={`${puzzle.id}-${letterIdx}`}
                type="button"
                data-tile-pos={rackPos}
                onPointerDown={(e) => handleTilePointerDown(rackPos, e)}
                aria-pressed={selected}
                aria-label={pick({ vi: `Chữ ${letter}`, en: `Letter ${letter}` })}
                className="relative w-[44px] h-[44px] flex items-center justify-center font-mono-num text-base font-bold transition-colors cursor-pointer"
                style={{
                  backgroundColor: selected ? '#4285F4' : '#F8F9FA',
                  color: selected ? '#FFFFFF' : '#202124',
                  border: selected ? '1px solid #4285F4' : '1px solid #DADCE0',
                }}
              >
                <span>{letter}</span>
                {selected && (
                  <span className="absolute top-0.5 right-1 text-[9px] font-mono-num font-bold leading-none opacity-90">
                    {pickOrder + 1}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Quick Action Buttons — Flat 0px Controls */}
      <div className="p-2.5 bg-[#F8F9FA] space-y-2">
        <div className="grid grid-cols-4 gap-1.5">
          <button
            type="button"
            onClick={handleShuffle}
            className="min-h-[38px] px-1.5 flex items-center justify-center gap-1 bg-white text-[#202124] border border-[#DADCE0] hover:border-[#4285F4] hover:text-[#4285F4] text-[11px] font-semibold cursor-pointer whitespace-nowrap"
          >
            <Shuffle className="w-3.5 h-3.5" />
            <span>{pick({ vi: 'Xáo trộn', en: 'Shuffle' })}</span>
          </button>

          <button
            type="button"
            onClick={() => setSelectedTilePositions([])}
            disabled={selectedTilePositions.length === 0}
            className="min-h-[38px] px-1.5 flex items-center justify-center gap-1 bg-[#EA4335]/[0.06] text-[#EA4335] border border-[#EA4335] hover:bg-[#EA4335] hover:text-white disabled:opacity-40 text-[11px] font-bold cursor-pointer whitespace-nowrap"
          >
            <X className="w-3.5 h-3.5" />
            <span>{pick({ vi: 'Xoá', en: 'Clear' })}</span>
          </button>

          <button
            type="button"
            onClick={() => void handleHint()}
            disabled={isPuzzleComplete || hintStatus.used >= hintStatus.limit}
            title={hintStatus.complete ? pick({ vi: `Còn ${Math.max(0, hintStatus.limit - hintStatus.used)}/${hintStatus.limit} hint hôm nay (đã gồm +10 nhân khẩu học)`, en: `${Math.max(0, hintStatus.limit - hintStatus.used)}/${hintStatus.limit} hints left today (incl. +10 demographics bonus)` }) : pick({ vi: `Giới hạn ${hintStatus.limit} hint/ngày`, en: `${hintStatus.limit} hints/day limit` })}
            className="min-h-[38px] px-1.5 flex items-center justify-center gap-1 bg-[#FBBC05] text-[#202124] border border-[#FBBC05] disabled:opacity-45 text-[11px] font-bold cursor-pointer whitespace-nowrap"
          >
            <Lightbulb className="w-3.5 h-3.5" />
            <span>Hint · {Math.max(0, hintStatus.limit - hintStatus.used)}/{hintStatus.limit}</span>
          </button>

          {isPuzzleComplete ? (
            <button
              type="button"
              onClick={handleNextPuzzle}
              className="min-h-[38px] px-1.5 flex items-center justify-center gap-1 bg-[#34A853] hover:bg-[#2B8A44] text-white border border-[#34A853] text-[11px] font-semibold cursor-pointer whitespace-nowrap"
            >
              <span>{pick({ vi: 'Tiếp', en: 'Next' })}</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => submitWord(currentWord)}
              disabled={selectedTilePositions.length < 3}
              className="min-h-[38px] px-1.5 flex items-center justify-center gap-1 bg-[#4285F4] hover:bg-[#3367D6] text-white border border-[#4285F4] disabled:opacity-45 text-[11px] font-semibold cursor-pointer whitespace-nowrap"
            >
              <Check className="w-3.5 h-3.5" />
              <span>{pick({ vi: 'Gửi đáp án', en: 'Submit' })}</span>
            </button>
          )}
        </div>

        {/* Bottom Puzzle Navigation Strip */}
        <div className="flex items-center justify-between text-[11px] text-[#5F6368] pt-0.5">
          <button
            type="button"
            onClick={handleResetCurrentPuzzle}
            className="inline-flex items-center gap-1 font-semibold hover:text-[#EA4335] cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            <span>{pick({ vi: 'Đặt lại bảng', en: 'Reset Board' })}</span>
          </button>

          <span className="font-mono-num">
            {gameState.completedIds.length}/{WORD_PUZZLES.length} {pick({ vi: 'đã xong', en: 'solved' })}
          </span>

          <button
            type="button"
            onClick={handleNextPuzzle}
            className="inline-flex items-center gap-0.5 font-semibold text-[#4285F4] hover:underline cursor-pointer"
          >
            <span>{pick({ vi: 'Bảng tiếp theo', en: 'Next Puzzle' })}</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
