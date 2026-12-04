import { expect, vi } from 'vitest';
import { test } from './test';
import { reddit, redis } from '@devvit/web/server';
import { appRouter } from './trpc';
import { savePuzzle } from './core/puzzle';
import { getPlayerEntry, getRankedCount, getSolveCount, markRunStart } from './core/leaderboard';
import { getBankPuzzle } from './core/puzzleBank';
import { utcDate } from '../shared/dailyDifficulty';
import type { Puzzle } from '../shared/types';

const today = utcDate();
const makePuzzle = (id: string): Puzzle => ({ ...getBankPuzzle(6, today), id, rules: 'launch', date: today, createdAt: 0 });
const as = (username: string | undefined) => vi.spyOn(reddit, 'getCurrentUsername').mockResolvedValue(username);
const caller = () => appRouter.createCaller({});

test('a verified first solve is ranked with server-measured time; replays are not', async () => {
  const p = makePuzzle('daily-test-a');
  await savePuzzle(p);
  as('alice');
  vi.spyOn(reddit, 'setUserFlair').mockResolvedValue(undefined);
  await markRunStart(p.id, 'alice', Date.now() - 42_000);

  const first = await caller().puzzle.complete({ puzzleId: p.id, moves: p.solution });
  expect(first).toMatchObject({ launches: p.par, stars: 3, isNew: true, ranked: true, rank: 1, rankedCount: 1, first: null });
  expect(first.seconds).toBeGreaterThanOrEqual(42);
  expect(first.seconds).toBeLessThan(50);

  const again = await caller().puzzle.complete({ puzzleId: p.id, moves: p.solution });
  expect(again).toMatchObject({ isNew: false, ranked: true, first: { launches: p.par, seconds: first.seconds, stars: 3 } });
  expect((await getPlayerEntry(p.id, 'alice'))?.seconds).toBe(first.seconds);
});

test('moves that do not solve the puzzle are rejected', async () => {
  const p = makePuzzle('daily-test-b');
  await savePuzzle(p);
  as('bob');
  await expect(caller().puzzle.complete({ puzzleId: p.id, moves: p.solution.slice(0, -1) })).rejects.toThrow();
});

test('revealing before solving keeps you off the leaderboard', async () => {
  const p = makePuzzle('daily-test-c');
  await savePuzzle(p);
  as('cara');
  const revealed = await caller().puzzle.reveal({ puzzleId: p.id });
  expect(revealed.markedRevealed).toBe(true);
  expect(revealed.solution).toEqual(p.solution);
  const r = await caller().puzzle.complete({ puzzleId: p.id, moves: revealed.solution });
  expect(r).toMatchObject({ ranked: false, revealed: true, stars: 1 });
  expect(await getPlayerEntry(p.id, 'cara')).toBeNull();
});

test('anonymous players can solve but are not ranked', async () => {
  const p = makePuzzle('daily-test-d');
  await savePuzzle(p);
  as(undefined);
  const r = await caller().puzzle.complete({ puzzleId: p.id, moves: p.solution });
  expect(r).toMatchObject({ ranked: false, isNew: false, stars: 3 });
});

test('the same solve submitted twice at once is recorded once', async () => {
  const p = makePuzzle('daily-test-e');
  await savePuzzle(p);
  as('erin');
  vi.spyOn(reddit, 'setUserFlair').mockResolvedValue(undefined);
  await markRunStart(p.id, 'erin', Date.now() - 30_000);

  const results = await Promise.all([1, 2, 3].map(() => caller().puzzle.complete({ puzzleId: p.id, moves: p.solution })));

  expect(results.filter((r) => r.isNew)).toHaveLength(1);
  expect(await getSolveCount(p.id)).toBe(1);
  expect(await getRankedCount(p.id)).toBe(1);
  expect(results.every((r) => r.ranked)).toBe(true);
});

test('a first solve that fails to save can be submitted again', async () => {
  const p = makePuzzle('daily-test-f');
  await savePuzzle(p);
  as('finn');
  vi.spyOn(reddit, 'setUserFlair').mockResolvedValue(undefined);
  await markRunStart(p.id, 'finn', Date.now() - 20_000);
  const realSet = redis.set.bind(redis);
  const setSpy = vi.spyOn(redis, 'set').mockImplementation(async (key, value, opts) => {
    if (key.startsWith('result_v2:')) throw new Error('redis down');
    return realSet(key, value, opts);
  });

  await expect(caller().puzzle.complete({ puzzleId: p.id, moves: p.solution })).rejects.toThrow('redis down');
  setSpy.mockRestore();
  const retry = await caller().puzzle.complete({ puzzleId: p.id, moves: p.solution });

  expect(retry).toMatchObject({ isNew: true, ranked: true, rank: 1 });
  expect(await getRankedCount(p.id)).toBe(1);
  expect(await getSolveCount(p.id)).toBe(1);
});

test('the first solve of the current daily fuels the rocket and refines gold; replays and old dailies do not', async () => {
  vi.spyOn(reddit, 'setUserFlair').mockResolvedValue(undefined);
  const today = makePuzzle('daily-test-g');
  const old = { ...makePuzzle('daily-test-h'), date: '2020-01-01' };
  await savePuzzle(today);
  await savePuzzle(old);
  as('gina');

  const first = await caller().puzzle.complete({ puzzleId: today.id, moves: today.solution });
  const replay = await caller().puzzle.complete({ puzzleId: today.id, moves: today.solution });
  const oldSolve = await caller().puzzle.complete({ puzzleId: old.id, moves: old.solution });

  const ore = today.blocks.filter((b) => b.color === 'yellow').length;
  expect(ore).toBeGreaterThan(0);
  expect(first).toMatchObject({ fuelAdded: true, rocket: { fuel: 1, crew: 1 }, goldAdded: ore, gold: { area: 1, balance: ore } });
  expect(replay).toMatchObject({ fuelAdded: false, rocket: { fuel: 1 }, goldAdded: 0, gold: { area: 1, balance: ore } });
  expect(oldSolve).toMatchObject({ fuelAdded: false, rocket: { fuel: 1 }, goldAdded: 0, gold: { area: 1, balance: ore } });
});
