import { redis } from '@devvit/web/server';
import { generateLaunchPuzzle, type GeneratedLaunchPuzzle } from '../../shared/launchGenerator';
import { getDailyLevel, getWeeklyDailyDifficulty, hashSeed, utcDate } from '../../shared/dailyDifficulty';

/**
 * Background generation for upcoming dailies. A scheduled task calls `advanceDailyPipeline`
 * hourly; it prepares the next days' puzzles so the midnight post finds a verified puzzle waiting.
 * Two-cube days take a few seconds; the three-cube Saturday takes longer, so each day gets its
 * own slice and a failed slice simply retries next hour with a fresh seed.
 */

const READY_KEY = (date: string) => `daily_pipeline:ready:${date}`;
const ATTEMPT_KEY = (date: string) => `daily_pipeline:attempt:${date}`;
const PIPELINE_TTL_SECONDS = 60 * 60 * 24 * 7;
/** How many days ahead to prepare. */
export const PIPELINE_DAYS_AHEAD = 2;

export const getReadyDailyPuzzle = async (date: string): Promise<GeneratedLaunchPuzzle | null> => {
  const raw = await redis.get(READY_KEY(date));
  if (!raw) return null;
  try {
    const p = JSON.parse(raw) as GeneratedLaunchPuzzle;
    return p.rules === 'launch' && Array.isArray(p.blocks) ? p : null;
  } catch {
    return null;
  }
};

export const clearDailyPipeline = async (date: string): Promise<void> => {
  await redis.del(READY_KEY(date));
  await redis.del(ATTEMPT_KEY(date));
};

/** Work on one date for up to `budgetMs`. Returns true once a verified puzzle is ready. */
export const advanceDailyDate = async (date: string, budgetMs: number): Promise<boolean> => {
  if (await redis.get(READY_KEY(date))) return true;
  const attempt = await redis.incrBy(ATTEMPT_KEY(date), 1);
  await redis.expire(ATTEMPT_KEY(date), PIPELINE_TTL_SECONDS);
  const level = getDailyLevel(getWeeklyDailyDifficulty(date));
  const puzzle = generateLaunchPuzzle({ ...level.gen, seed: hashSeed(`${date}:${attempt}`), timeBudgetMs: budgetMs });
  if (!puzzle) return false;
  await redis.set(READY_KEY(date), JSON.stringify(puzzle));
  await redis.expire(READY_KEY(date), PIPELINE_TTL_SECONDS);
  console.log(`Daily pipeline: ${date} ready (${level.difficulty10}/10, par ${puzzle.par}, attempt ${attempt})`);
  return true;
};

/** Scheduled entry point: prepare the next days' puzzles, soonest first. */
export const advanceDailyPipeline = async (budgetMs = 12000, now = Date.now()): Promise<string[]> => {
  const started = Date.now();
  const ready: string[] = [];
  for (let offset = 1; offset <= PIPELINE_DAYS_AHEAD; offset++) {
    const remaining = budgetMs - (Date.now() - started);
    if (remaining < 1000) break;
    const date = utcDate(offset, now);
    if (await advanceDailyDate(date, remaining)) ready.push(date);
    else break;
  }
  return ready;
};
