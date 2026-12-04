import { expect } from 'vitest';
import { test } from '../test';
import { advanceDailyDate, getReadyDailyPuzzle } from './dailyPipeline';
import { replayLaunches } from '../../shared/launchRules';

test('pipeline prepares a verified puzzle for the date’s difficulty', async () => {
  const date = '2030-01-07'; // Monday: 6/10, par 7
  expect(await advanceDailyDate(date, 3000)).toBe(true);
  const ready = await getReadyDailyPuzzle(date);
  expect(ready?.par).toBe(7);
  if (ready) expect(replayLaunches(ready, ready.solution).solved).toBe(true);
  // Already ready: no more work.
  expect(await advanceDailyDate(date, 3000)).toBe(true);
});
