import { expect } from 'vitest';
import { test } from '../test';
import {
  UNTIMED_SECONDS,
  decodeScore,
  elapsedSeconds,
  encodeScore,
  getPlayerEntry,
  getTopEntries,
  markRunStart,
  recordRankedSolve,
} from './leaderboard';

test('ranks by launches first, then time', async () => {
  await recordRankedSolve('p1', 'slowpar', 7, 300);
  await recordRankedSolve('p1', 'fastover', 8, 20);
  await recordRankedSolve('p1', 'fastpar', 7, 45);
  const top = await getTopEntries('p1');
  expect(top.map((e) => e.username)).toEqual(['fastpar', 'slowpar', 'fastover']);
  expect(top[0]).toMatchObject({ launches: 7, seconds: 45, rank: 1 });
});

test('only the first ranked solve counts', async () => {
  expect(await recordRankedSolve('p2', 'amy', 10, 100)).toBe(true);
  expect(await recordRankedSolve('p2', 'amy', 7, 5)).toBe(false);
  expect(await getPlayerEntry('p2', 'amy')).toMatchObject({ launches: 10, seconds: 100, rank: 1 });
});

test('time is measured from the first open, on the server', async () => {
  const t0 = 1_000_000;
  expect(await markRunStart('p3', 'Ben', t0)).toEqual({ startedAt: t0, first: true });
  // Reopening later keeps the original start.
  expect(await markRunStart('p3', 'ben', t0 + 60_000)).toEqual({ startedAt: t0, first: false });
  expect(await elapsedSeconds('p3', 'BEN', t0 + 95_000)).toBe(95);
  expect(await elapsedSeconds('p3', 'nobody', t0)).toBeNull();
});

test('score encoding round-trips and caps untimed solves', () => {
  expect(decodeScore(encodeScore(9, 123))).toEqual({ launches: 9, seconds: 123 });
  expect(decodeScore(encodeScore(9, 10 ** 9)).seconds).toBe(UNTIMED_SECONDS);
  expect(encodeScore(7, UNTIMED_SECONDS)).toBeLessThan(encodeScore(8, 0));
});
