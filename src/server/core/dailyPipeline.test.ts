import { expect } from 'vitest';
import { test } from '../test';
import { advanceDailyDate, getReadyDailyPuzzle, getClosestDailyCandidate, clearDailyPipeline } from './dailyPipeline';

test('pipeline prepares a verified puzzle for a date at the requested difficulty', async () => {
  const ready = await advanceDailyDate('2030-01-07', 15000, 4);
  expect(ready).toBe(true);
  const puzzle = await getReadyDailyPuzzle('2030-01-07');
  expect(puzzle?.width).toBe(15);
  expect(puzzle?.par).toBe(9); // 4/10 -> generator 8 -> par 9
  // Second call is a no-op once ready
  expect(await advanceDailyDate('2030-01-07', 1000, 4)).toBe(true);
  await clearDailyPipeline('2030-01-07');
  expect(await getReadyDailyPuzzle('2030-01-07')).toBeNull();
});

test('pipeline saves progress across short slices', async () => {
  // A 1ms slice can't finish a 10/10 puzzle; progress (and any closest candidate) is kept.
  const ready = await advanceDailyDate('2030-01-12', 1, 10);
  expect(ready).toBe(false);
  expect(await getReadyDailyPuzzle('2030-01-12')).toBeNull();
  // closest may or may not exist after 1ms, but reading it must not throw
  await getClosestDailyCandidate('2030-01-12');
});
