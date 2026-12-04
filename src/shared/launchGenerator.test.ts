import { describe, expect, it } from 'vitest';
import { createRng, distancesToGoal, generateLaunchPuzzle, solveLaunch } from './launchGenerator';
import { boardFromPuzzle, cellsFromPuzzle, replayLaunches } from './launchRules';
import { DAILY_LEVELS, getWeeklyDailyDifficulty, WEEKLY_DAILY_DIFFICULTY } from './dailyDifficulty';

describe('launch generator', () => {
  // The backward search is the generator's source of truth for par. Check it against a plain forward
  // search on random boards and random start positions, under both port rules.
  for (const ports of ['catch', 'pass'] as const) {
    it(`backward distances match forward solves (${ports} ports)`, () => {
      const rng = createRng(ports === 'catch' ? 7 : 8);
      let checked = 0;
      for (let b = 0; b < 25; b++) {
        const W = 6;
        const walls = new Uint8Array(W * W);
        for (let i = 0; i < 7; i++) walls[rng.int(W * W)] = 1;
        const free = [...walls.keys()].filter((c) => !walls[c]);
        const pick = () => free.splice(rng.int(free.length), 1)[0]!;
        const board = { width: W, height: W, walls, targets: [pick(), pick()], edges: 'void' as const, ports };
        const dist = distancesToGoal(board, 30);
        for (let s = 0; s < 6; s++) {
          const start = [free[rng.int(free.length)]!, free[rng.int(free.length)]!];
          if (start[0] === start[1]) continue;
          const forward = solveLaunch(board, start, 30);
          expect(dist[start[0]! * W * W + start[1]!]).toBe(forward ? forward.length : -1);
          checked++;
        }
      }
      expect(checked).toBeGreaterThan(100);
    });
  }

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
