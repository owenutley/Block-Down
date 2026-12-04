import { redis } from '@devvit/web/server';
import type { Puzzle, PublicPuzzle } from '../../shared/types';
import { getDailyLevel, getWeeklyDailyDifficulty, hashSeed } from '../../shared/dailyDifficulty';
import { generateLaunchPuzzle } from '../../shared/launchGenerator';
import { getBankPuzzle } from './puzzleBank';
import { clearDailyPipeline, getReadyDailyPuzzle } from './dailyPipeline';

/** Max time a request may spend generating a daily live (normally the pipeline has one ready). */
const LIVE_GENERATION_BUDGET_MS = 6000;

/**
 * Redis keys for launch-rules puzzles. Old push-rules data (puzzle:*, post_puzzle:*, leaderboard:*)
 * is left untouched; posts that only have old keys are shown as retired.
 */
export const KEYS = {
  PUZZLE: (id: string) => `puzzle_v2:${id}`,
  POST_PUZZLE: (postId: string) => `post_puzzle_v2:${postId}`,
  PUZZLE_POST: (puzzleId: string) => `puzzle_post_v2:${puzzleId}`,
  OLD_POST_PUZZLE: (postId: string) => `post_puzzle:${postId}`,
  DATE_POST: (date: string) => `date_post:${date}`,
  POST_NUMBER: (postId: string) => `post_number:${postId}`,
  NUMBER_POST: (n: number) => `number_post:${n}`,
  DAILY_COUNTER: 'daily-puzzle-counter',
};

export const dailyPuzzleId = (date: string): string => `daily-${date}`;

export const savePuzzle = async (puzzle: Puzzle): Promise<void> => {
  await redis.set(KEYS.PUZZLE(puzzle.id), JSON.stringify(puzzle));
};

export const getPuzzle = async (id: string): Promise<Puzzle | null> => {
  const raw = await redis.get(KEYS.PUZZLE(id));
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Puzzle;
    return parsed.rules === 'launch' ? parsed : null;
  } catch {
    return null;
  }
};

/** Strip the solution before sending a puzzle to the client. */
export const toPublicPuzzle = (puzzle: Puzzle): PublicPuzzle => {
  const { solution: _solution, ...rest } = puzzle;
  return rest;
};

/**
 * The daily puzzle for `date`, creating it if needed: the pipeline's pre-generated puzzle, then a
 * short live generation, then the verified bank. A daily always gets a puzzle.
 */
export const ensureDailyPuzzle = async (date: string): Promise<Puzzle> => {
  const id = dailyPuzzleId(date);
  const existing = await getPuzzle(id);
  if (existing) return existing;

  const difficulty10 = getWeeklyDailyDifficulty(date);
  const level = getDailyLevel(difficulty10);
  const ready = await getReadyDailyPuzzle(date);
  const live = ready
    ? null
    : generateLaunchPuzzle({ ...level.gen, seed: hashSeed(`${date}:live`), timeBudgetMs: LIVE_GENERATION_BUDGET_MS });
  const source = ready ?? live;
  const base = source
    ? { edges: source.edges, ports: source.ports, width: source.width, height: source.height, walls: source.walls, blocks: source.blocks, targets: source.targets, par: source.par, solution: source.solution }
    : getBankPuzzle(difficulty10, date);
  if (!source) console.warn(`Daily ${date}: no generated puzzle in time; using the verified bank`);

  const puzzle: Puzzle = {
    id,
    rules: 'launch',
    edges: base.edges,
    ports: base.ports ?? 'pass',
    width: base.width,
    height: base.height,
    walls: base.walls,
    blocks: base.blocks,
    targets: base.targets,
    par: base.par,
    solution: base.solution,
    difficulty10,
    date,
    createdAt: Date.now(),
  };
  await savePuzzle(puzzle);
  await clearDailyPipeline(date);
  return puzzle;
};

export type PostPuzzleLookup =
  | { kind: 'puzzle'; puzzle: Puzzle; number: number }
  | { kind: 'retired' }
  | { kind: 'none' };

/** Post → puzzle. Old push-rules posts are 'retired'; posts the game doesn't know are 'none'. */
export const getPuzzleForPost = async (postId: string | undefined): Promise<PostPuzzleLookup> => {
  if (!postId) return { kind: 'none' };
  const puzzleId = await redis.get(KEYS.POST_PUZZLE(postId));
  if (puzzleId) {
    const puzzle = await getPuzzle(puzzleId);
    if (puzzle) {
      const n = parseInt((await redis.get(KEYS.POST_NUMBER(postId))) ?? '0', 10);
      return { kind: 'puzzle', puzzle, number: Number.isFinite(n) ? n : 0 };
    }
  }
  if (await redis.get(KEYS.OLD_POST_PUZZLE(postId))) return { kind: 'retired' };
  return { kind: 'none' };
};

/** The newest daily post (for "play today's puzzle" links from retired posts). */
export const getLatestDailyPostId = async (): Promise<string | null> => {
  const n = parseInt((await redis.get(KEYS.DAILY_COUNTER)) ?? '0', 10);
  if (!n) return null;
  return (await redis.get(KEYS.NUMBER_POST(n))) ?? null;
};
