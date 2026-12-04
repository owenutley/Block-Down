import { describe, expect, it } from 'vitest';
import { generateLaunchPuzzle, solveLaunch } from './launchGenerator';
import { boardFromPuzzle, cellsFromPuzzle, replayLaunches } from './launchRules';
import { DAILY_LEVELS, getWeeklyDailyDifficulty, WEEKLY_DAILY_DIFFICULTY } from './dailyDifficulty';

describe('launch generator', () => {
  // Every daily level (par 7-11): exact par, verified by an independent forward search and a replay.
  for (const d10 of [6, 7, 8, 9, 10]) {
    it(`builds a verified ${d10}/10 puzzle`, () => {
      const level = DAILY_LEVELS[d10]!;
      const p = generateLaunchPuzzle({ ...level.gen, seed: 1234 + d10, timeBudgetMs: 1500 });
      expect(p).not.toBeNull();
      if (!p) return;
      expect(p.width).toBe(9);
      expect(p.edges).toBe('void');
      expect(p.par).toBe(level.gen.par);
      expect(solveLaunch(boardFromPuzzle(p), cellsFromPuzzle(p))?.length).toBe(p.par);
      expect(replayLaunches(p, p.solution)).toEqual({ solved: true, launches: p.par, flewOff: false });
      expect(p.metrics.blockStops).toBeGreaterThanOrEqual(level.gen.minBlockStops ?? 0);
      expect(p.metrics.blockStops).toBeLessThanOrEqual(level.gen.maxBlockStops ?? 99);
    });
  }

  it('keeps dailies between par 7 and par 11: Monday par 7, Saturday par 11', () => {
    expect(getWeeklyDailyDifficulty('2026-12-07')).toBe(6); // Monday
    expect(getWeeklyDailyDifficulty('2026-12-12')).toBe(10); // Saturday
    const pars = WEEKLY_DAILY_DIFFICULTY.map((d) => DAILY_LEVELS[d]!.gen.par);
    expect(Math.min(...pars)).toBe(7);
    expect(Math.max(...pars)).toBe(11);
    expect(WEEKLY_DAILY_DIFFICULTY.every((d) => DAILY_LEVELS[d]!.gen.blocks === 2)).toBe(true);
  });
});
