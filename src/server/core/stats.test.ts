import { expect, vi } from 'vitest';
import { test } from '../test';
import { reddit } from '@devvit/web/server';
import { getDailyStats, getTotals, recordOpen, recordSolve } from './stats';
import { dailyPuzzleId, savePuzzle } from './puzzle';
import { getBankPuzzle } from './puzzleBank';
import { UNTIMED_SECONDS, markRunStart } from './leaderboard';
import { appRouter } from '../trpc';

const seed = async (date: string) => {
  const id = dailyPuzzleId(date);
  await savePuzzle({ ...getBankPuzzle(8, date), id, rules: 'launch', date, createdAt: 0 });
  return id;
};

test('counts opens, first solves, par solves and averages per daily', async () => {
  const id = await seed('2030-03-02');
  await recordOpen(id, true);
  await recordOpen(id, true);
  await recordOpen(id, false); // same player reopening
  await recordSolve(id, { launches: 9, par: 9, seconds: 60, ranked: true, revealed: false });
  await recordSolve(id, { launches: 13, par: 9, seconds: 120, ranked: true, revealed: false });

  const [row] = await getDailyStats(1, '2030-03-02');
  expect(row).toMatchObject({ date: '2030-03-02', par: 9, views: 3, players: 2, solved: 2, atPar: 1, revealed: 0 });
  expect(row?.solveRate).toBe(1);
  expect(row?.avgLaunches).toBe(11);
  expect(row?.avgSeconds).toBe(90);
});

test('revealed and untimed solves are counted but kept out of par and time averages', async () => {
  const id = await seed('2030-03-03');
  await recordOpen(id, true);
  await recordSolve(id, { launches: 9, par: 9, seconds: UNTIMED_SECONDS, ranked: false, revealed: true });
  const [row] = await getDailyStats(1, '2030-03-03');
  expect(row).toMatchObject({ solved: 1, atPar: 0, revealed: 1, avgSeconds: null });
});

test('lists recent dailies newest first and skips days without a new-rules daily', async () => {
  await seed('2030-04-01');
  await seed('2030-04-03');
  const rows = await getDailyStats(5, '2030-04-03');
  expect(rows.map((r) => r.date)).toEqual(['2030-04-03', '2030-04-01']);
});

test('a solve through the API counts once; replays and opens by the same player do not add solves', async () => {
  const date = new Date().toISOString().slice(0, 10);
  const id = await seed(date);
  vi.spyOn(reddit, 'getCurrentUsername').mockResolvedValue('dora');
  vi.spyOn(reddit, 'setUserFlair').mockResolvedValue(undefined);
  await markRunStart(id, 'dora', Date.now() - 30_000);
  const before = (await getTotals()).solved;
  const puzzle = getBankPuzzle(8, date);
  const caller = appRouter.createCaller({});
  await caller.puzzle.complete({ puzzleId: id, moves: puzzle.solution });
  await caller.puzzle.complete({ puzzleId: id, moves: puzzle.solution });
  const [row] = await getDailyStats(1, date);
  expect(row?.solved).toBe(1);
  expect(row?.atPar).toBe(1);
  expect((await getTotals()).solved).toBe(before + 1);
});

test('stats are moderators only', async () => {
  vi.spyOn(reddit, 'getCurrentUsername').mockResolvedValue('not_a_mod');
  await expect(appRouter.createCaller({}).stats.daily({ days: 7 })).rejects.toThrow('Moderators only');
});
