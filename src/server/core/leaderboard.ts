import { redis } from '@devvit/web/server';

/**
 * Leaderboards are Redis sorted sets: one atomic zAdd per solve, no read-modify-write races.
 * Score = launches * TIME_SLOTS + seconds, so fewer launches always win and time breaks ties.
 * Times are measured on the server from the player's first open of the puzzle.
 */
const TIME_SLOTS = 100_000;
/** Time recorded for a solve with no server start time (ranks last among equal launch counts). */
export const UNTIMED_SECONDS = TIME_SLOTS - 1;
const RUN_TTL_SECONDS = 60 * 60 * 24 * 14;

const LB_KEY = (puzzleId: string) => `lb:${puzzleId}`;
const START_KEY = (puzzleId: string, user: string) => `run_start:${puzzleId}:${user.toLowerCase()}`;
const SOLVES_KEY = (puzzleId: string) => `solves:${puzzleId}`;

export type LeaderboardEntry = { username: string; launches: number; seconds: number; rank: number };

export const encodeScore = (launches: number, seconds: number): number =>
  launches * TIME_SLOTS + Math.min(UNTIMED_SECONDS, Math.max(0, Math.round(seconds)));

export const decodeScore = (score: number): { launches: number; seconds: number } => ({
  launches: Math.floor(score / TIME_SLOTS),
  seconds: score % TIME_SLOTS,
});

/**
 * Record when this player first opened the puzzle. Later opens keep the first time.
 * Returns that time and whether this call was the first open.
 */
export const markRunStart = async (
  puzzleId: string,
  username: string,
  now = Date.now()
): Promise<{ startedAt: number; first: boolean }> => {
  const key = START_KEY(puzzleId, username);
  const existing = await redis.get(key);
  if (existing) return { startedAt: parseInt(existing, 10), first: false };
  await redis.set(key, String(now));
  await redis.expire(key, RUN_TTL_SECONDS);
  return { startedAt: now, first: true };
};

/** Seconds since the player first opened the puzzle, or null if the server never saw them open it. */
export const elapsedSeconds = async (puzzleId: string, username: string, now = Date.now()): Promise<number | null> => {
  const raw = await redis.get(START_KEY(puzzleId, username));
  if (!raw) return null;
  return Math.max(1, Math.round((now - parseInt(raw, 10)) / 1000));
};

/**
 * Rank a solve. Only a player's first ranked solve counts; replays never change their entry.
 * Returns false if they were already on the board.
 */
export const recordRankedSolve = async (puzzleId: string, username: string, launches: number, seconds: number): Promise<boolean> => {
  const key = LB_KEY(puzzleId);
  if ((await redis.zScore(key, username)) !== undefined) return false;
  await redis.zAdd(key, { member: username, score: encodeScore(launches, seconds) });
  return true;
};

/** Count every first solve, ranked or not (revealed solutions count here but not on the board). */
export const countSolve = async (puzzleId: string): Promise<number> => redis.incrBy(SOLVES_KEY(puzzleId), 1);

export const getSolveCount = async (puzzleId: string): Promise<number> =>
  parseInt((await redis.get(SOLVES_KEY(puzzleId))) ?? '0', 10) || 0;

export const getTopEntries = async (puzzleId: string, limit = 10): Promise<LeaderboardEntry[]> => {
  const rows = await redis.zRange(LB_KEY(puzzleId), 0, limit - 1, { by: 'rank' });
  return rows.map((r, i) => ({ username: r.member, ...decodeScore(r.score), rank: i + 1 }));
};

export const getPlayerEntry = async (puzzleId: string, username: string): Promise<LeaderboardEntry | null> => {
  const key = LB_KEY(puzzleId);
  const score = await redis.zScore(key, username);
  if (score === undefined) return null;
  const rank = await redis.zRank(key, username);
  return { username, ...decodeScore(score), rank: (rank ?? 0) + 1 };
};

export const getRankedCount = async (puzzleId: string): Promise<number> => redis.zCard(LB_KEY(puzzleId));
