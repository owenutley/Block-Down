/**
 * Daily difficulty, on a 1-10 scale. The daily uses 6/10 - 10/10 (par 7 - par 11) by weekday; each
 * step maps to launch-generator settings. Retune the week by editing these two tables.
 */
import type { LaunchGenOptions } from './launchGenerator';

export type DailyLevel = {
  difficulty10: number;
  label: string;
  /** Generator settings (board size and edge rule use the generator defaults: 9x9, void). */
  gen: Pick<LaunchGenOptions, 'par' | 'blocks' | 'style' | 'minBlockStops' | 'maxBlockStops'>;
};

export const DAILY_LEVELS: Readonly<Record<number, DailyLevel>> = Object.freeze({
  // 1-5: below the daily range (kept for practice modes and the generator's tests).
  1: { difficulty10: 1, label: 'Intro', gen: { par: 3, blocks: 2, style: 'forgiving', minBlockStops: 0, maxBlockStops: 0 } },
  2: { difficulty10: 2, label: 'Warm-up', gen: { par: 4, blocks: 2, style: 'forgiving', minBlockStops: 0, maxBlockStops: 0 } },
  3: { difficulty10: 3, label: 'Easy', gen: { par: 5, blocks: 2, style: 'forgiving', minBlockStops: 0, maxBlockStops: 0 } },
  4: { difficulty10: 4, label: 'Steady', gen: { par: 5, blocks: 2, style: 'forgiving', minBlockStops: 0, maxBlockStops: 1 } },
  5: { difficulty10: 5, label: 'Steady', gen: { par: 6, blocks: 2, style: 'forgiving', minBlockStops: 0, maxBlockStops: 1 } },
  // 6-10: the daily range, par 7 to par 11. Every par route needs at least one cube-on-cube stop.
  6: { difficulty10: 6, label: 'Medium', gen: { par: 7, blocks: 2, style: 'tight', minBlockStops: 1, maxBlockStops: 1 } },
  7: { difficulty10: 7, label: 'Tricky', gen: { par: 8, blocks: 2, style: 'tight', minBlockStops: 1, maxBlockStops: 1 } },
  8: { difficulty10: 8, label: 'Hard', gen: { par: 9, blocks: 2, style: 'tight', minBlockStops: 1, maxBlockStops: 1 } },
  9: { difficulty10: 9, label: 'Very hard', gen: { par: 10, blocks: 2, style: 'tight', minBlockStops: 1, maxBlockStops: 2 } },
  10: { difficulty10: 10, label: 'Expert', gen: { par: 11, blocks: 2, style: 'tight', minBlockStops: 1, maxBlockStops: 2 } },
});

/** Dailies stay between par 7 (6/10) and par 11 (10/10). */
export const DAILY_DIFFICULTY_MIN = 6;
export const DAILY_DIFFICULTY_MAX = 10;
/**
 * Index 0 = Sunday (by the puzzle's UTC date).
 * Sun par 10 · Mon par 7 · Tue par 8 · Wed par 9 · Thu par 9 · Fri par 10 · Sat par 11.
 */
export const WEEKLY_DAILY_DIFFICULTY: readonly number[] = Object.freeze([9, 6, 7, 8, 8, 9, 10]);

export const clampDailyDifficulty = (d: number): number =>
  Math.min(DAILY_DIFFICULTY_MAX, Math.max(DAILY_DIFFICULTY_MIN, Math.round(Number.isFinite(d) ? d : DAILY_DIFFICULTY_MIN)));

export const getWeeklyDailyDifficulty = (dateStr: string): number => {
  const day = new Date(`${dateStr}T12:00:00Z`).getUTCDay();
  return clampDailyDifficulty(WEEKLY_DAILY_DIFFICULTY[Number.isNaN(day) ? 3 : day] ?? 6);
};

export const getDailyLevel = (difficulty10: number): DailyLevel =>
  DAILY_LEVELS[Math.min(10, Math.max(1, Math.round(difficulty10)))] ?? DAILY_LEVELS[6]!;

/** UTC date string (YYYY-MM-DD), `offsetDays` from `now`. */
export const utcDate = (offsetDays = 0, now = Date.now()): string =>
  new Date(now + offsetDays * 86400000).toISOString().slice(0, 10);

/** Small stable string hash -> 32-bit seed. */
export const hashSeed = (s: string): number => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h | 0;
};
