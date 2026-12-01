import { redis } from '@devvit/web/server';
import { generateBlockDownLevel } from '../../shared/blockDownGenerator';
import { dailyDifficultyToGenerator, getWeeklyDailyDifficulty } from '../../shared/difficultyTiers';
import type { GeneratedPuzzle } from '../../shared/types';

/**
 * Background generation for upcoming daily puzzles.
 *
 * Hard puzzles can take ~1 minute of generator time, which is too long for one request.
 * A scheduled task calls `advanceDailyPipeline` every few minutes; each call works on the
 * next days' puzzles for a short slice and saves progress, so the midnight post finds a
 * verified puzzle already waiting.
 */

const READY_KEY = (date: string) => `daily_pipeline:ready:${date}`;
const PROGRESS_KEY = (date: string) => `daily_pipeline:progress:${date}`;
const PIPELINE_TTL_SECONDS = 60 * 60 * 24 * 7;
/** How many days ahead to prepare. */
export const PIPELINE_DAYS_AHEAD = 2;

type Progress = {
  difficulty10: number;
  seedCursor: number;
  /** Closest verified puzzle so far (par outside the target range), used only as a fallback. */
  closest: GeneratedPuzzle | null;
  attempts: number;
};

const utcDate = (offsetDays: number, now = Date.now()): string =>
  new Date(now + offsetDays * 86400000).toISOString().split('T')[0] || '';

const parsePuzzle = (raw: string | null | undefined): GeneratedPuzzle | null => {
  if (!raw) return null;
  try {
    const p: GeneratedPuzzle = JSON.parse(raw);
    return Array.isArray(p.blocks) && Array.isArray(p.walls) ? p : null;
  } catch {
    return null;
  }
};

const parseProgress = (raw: string | null | undefined): Progress | null => {
  if (!raw) return null;
  try {
    const p: Progress = JSON.parse(raw);
    return typeof p.seedCursor === 'number' ? p : null;
  } catch {
    return null;
  }
};

export const getReadyDailyPuzzle = async (date: string): Promise<GeneratedPuzzle | null> =>
  parsePuzzle(await redis.get(READY_KEY(date)));

export const getClosestDailyCandidate = async (date: string): Promise<GeneratedPuzzle | null> =>
  parseProgress(await redis.get(PROGRESS_KEY(date)))?.closest ?? null;

export const clearDailyPipeline = async (date: string): Promise<void> => {
  await redis.del(READY_KEY(date));
  await redis.del(PROGRESS_KEY(date));
};

/**
 * Work on one date for up to `budgetMs`. Returns true once a verified puzzle is ready.
 * `difficulty10` defaults to the weekly rhythm for that date.
 */
export const advanceDailyDate = async (date: string, budgetMs: number, difficulty10?: number): Promise<boolean> => {
  if (await redis.get(READY_KEY(date))) return true;
  const d10 = difficulty10 ?? getWeeklyDailyDifficulty(date);
  const saved = parseProgress(await redis.get(PROGRESS_KEY(date)));
  // Restart progress if the target difficulty for this date changed.
  const progress: Progress =
    saved && saved.difficulty10 === d10
      ? saved
      : { difficulty10: d10, seedCursor: hashSeed(`${date}:${d10}`), closest: null, attempts: 0 };

  const result = generateBlockDownLevel(dailyDifficultyToGenerator(d10), {
    seed: progress.seedCursor,
    timeBudgetMs: budgetMs,
  });

  if (result.puzzle) {
    await redis.set(READY_KEY(date), JSON.stringify(result.puzzle));
    await redis.expire(READY_KEY(date), PIPELINE_TTL_SECONDS);
    await redis.del(PROGRESS_KEY(date));
    console.log(`Daily pipeline: ${date} ready (difficulty ${d10}/10, par ${result.puzzle.par}, ${progress.attempts + result.attempts} attempts)`);
    return true;
  }

  const target = dailyDifficultyToGenerator(d10) + 1;
  const gap = (p: GeneratedPuzzle | null) => (p?.par === undefined ? Infinity : Math.abs(p.par - target));
  const next: Progress = {
    difficulty10: d10,
    // New seed every slice: a fresh random stream instead of replaying the same attempts.
    seedCursor: (progress.seedCursor + 0x9e3779b1) | 0,
    closest: gap(result.closest) < gap(progress.closest) ? result.closest : progress.closest,
    attempts: progress.attempts + result.attempts,
  };
  await redis.set(PROGRESS_KEY(date), JSON.stringify(next));
  await redis.expire(PROGRESS_KEY(date), PIPELINE_TTL_SECONDS);
  return false;
};

/** Scheduled entry point: spend up to `budgetMs` preparing the next days' puzzles, soonest first. */
export const advanceDailyPipeline = async (budgetMs = 12000, now = Date.now()): Promise<string[]> => {
  const started = Date.now();
  const ready: string[] = [];
  for (let offset = 1; offset <= PIPELINE_DAYS_AHEAD; offset++) {
    const remaining = budgetMs - (Date.now() - started);
    if (remaining < 500) break;
    const date = utcDate(offset, now);
    if (await advanceDailyDate(date, remaining)) ready.push(date);
    else break; // keep working on the soonest unfinished day next time
  }
  return ready;
};

/** Small stable string hash -> 32-bit seed. */
const hashSeed = (s: string): number => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h | 0;
};
