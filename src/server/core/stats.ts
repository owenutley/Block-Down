import { redis } from '@devvit/web/server';
import { KEYS, dailyPuzzleId, getPuzzle } from './puzzle';
import { UNTIMED_SECONDS } from './leaderboard';
import { utcDate } from '../../shared/dailyDifficulty';

/**
 * Daily solve tracking (no goal attached yet): per-puzzle counters in a Redis hash, updated with
 * atomic hIncrBy, plus lifetime totals. Moderators read them from the stats panel or the mod menu.
 */
const DAY_KEY = (puzzleId: string) => `daily_stats:${puzzleId}`;
const TOTAL_KEY = 'stats:total';

type Field = 'views' | 'players' | 'solved' | 'ranked' | 'atPar' | 'revealed' | 'launchesTotal' | 'secondsTotal' | 'timed';

const bump = async (puzzleId: string, fields: Partial<Record<Field, number>>): Promise<void> => {
  await Promise.all(
    Object.entries(fields).map(([f, n]) => (n ? redis.hIncrBy(DAY_KEY(puzzleId), f, n) : Promise.resolve(0)))
  );
};

/** Every open of the game view; `firstForPlayer` when a signed-in player opens this puzzle for the first time. */
export const recordOpen = async (puzzleId: string, firstForPlayer: boolean): Promise<void> => {
  await bump(puzzleId, { views: 1, players: firstForPlayer ? 1 : 0 });
};

/** A signed-in player's first solve of a puzzle (replays are never counted). */
export const recordSolve = async (
  puzzleId: string,
  s: { launches: number; par: number; seconds: number; ranked: boolean; revealed: boolean }
): Promise<void> => {
  const atPar = !s.revealed && s.launches <= s.par ? 1 : 0;
  const timed = s.ranked && s.seconds < UNTIMED_SECONDS ? 1 : 0;
  await bump(puzzleId, {
    solved: 1,
    ranked: s.ranked ? 1 : 0,
    atPar,
    revealed: s.revealed ? 1 : 0,
    launchesTotal: s.launches,
    secondsTotal: timed ? s.seconds : 0,
    timed,
  });
  await redis.hIncrBy(TOTAL_KEY, 'solved', 1);
  if (atPar) await redis.hIncrBy(TOTAL_KEY, 'atPar', 1);
};

export type DailyStatsRow = {
  date: string;
  number: number | null;
  difficulty10: number;
  par: number;
  views: number;
  players: number;
  solved: number;
  atPar: number;
  revealed: number;
  /** Solved / players who opened it (0-1), null before anyone opened it. */
  solveRate: number | null;
  avgLaunches: number | null;
  avgSeconds: number | null;
};

const num = (v: string | undefined) => parseInt(v ?? '0', 10) || 0;

/** Number of distinct signed-in players who have started this puzzle. */
export const getStartedCount = async (puzzleId: string): Promise<number> =>
  num((await redis.hGet(DAY_KEY(puzzleId), 'players')) ?? undefined);

/** Stats for the last `days` dailies (launch rules only), newest first. */
export const getDailyStats = async (days = 14, today = utcDate()): Promise<DailyStatsRow[]> => {
  const todayMs = Date.parse(`${today}T00:00:00Z`);
  const rows: DailyStatsRow[] = [];
  for (let i = 0; i < days; i++) {
    const date = utcDate(0, todayMs - i * 86400000);
    const puzzle = await getPuzzle(dailyPuzzleId(date));
    if (!puzzle) continue;
    const postId = await redis.get(KEYS.DATE_POST(date));
    const n = postId ? num(await redis.get(KEYS.POST_NUMBER(postId))) : 0;
    const h = (await redis.hGetAll(DAY_KEY(puzzle.id))) ?? {};
    const players = num(h.players);
    const solved = num(h.solved);
    const timed = num(h.timed);
    rows.push({
      date,
      number: n || null,
      difficulty10: puzzle.difficulty10,
      par: puzzle.par,
      views: num(h.views),
      players,
      solved,
      atPar: num(h.atPar),
      revealed: num(h.revealed),
      solveRate: players ? Math.min(1, solved / players) : null,
      avgLaunches: solved ? Math.round((num(h.launchesTotal) / solved) * 10) / 10 : null,
      avgSeconds: timed ? Math.round(num(h.secondsTotal) / timed) : null,
    });
  }
  return rows;
};

export const getTotals = async (): Promise<{ solved: number; atPar: number }> => {
  const h = (await redis.hGetAll(TOTAL_KEY)) ?? {};
  return { solved: num(h.solved), atPar: num(h.atPar) };
};
