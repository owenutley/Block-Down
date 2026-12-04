import { expect, vi } from 'vitest';
import { test } from './test';
import { reddit } from '@devvit/web/server';
import { appRouter } from './trpc';
import { savePuzzle } from './core/puzzle';
import { getPlayerEntry, markRunStart } from './core/leaderboard';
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
  expect(first).toMatchObject({ launches: p.par, stars: 3, isNew: true, ranked: true, rank: 1 });
  expect(first.seconds).toBeGreaterThanOrEqual(42);
  expect(first.seconds).toBeLessThan(50);

  const again = await caller().puzzle.complete({ puzzleId: p.id, moves: p.solution });
  expect(again).toMatchObject({ isNew: false, ranked: true });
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
