import { describe, expect, it } from 'vitest';
import { generateBlockDownLevel, getDifficultySettings, solvePushes } from './blockDownGenerator';
import { replaySolution } from './solutionReplay';

describe('15x15 two-block generator', () => {
  for (const difficulty of [1, 5, 9, 13]) {
    it(`difficulty ${difficulty}: verified par in range, replays at exactly par`, () => {
      const settings = getDifficultySettings(difficulty);
      const { puzzle } = generateBlockDownLevel(difficulty, { seed: 1000 + difficulty, timeBudgetMs: 20000 });
      expect(puzzle).not.toBeNull();
      if (!puzzle) return;
      expect(puzzle.width).toBe(15);
      expect(puzzle.height).toBe(15);
      expect(puzzle.portals).toEqual([]);
      expect(puzzle.blocks.map((b) => b.color).sort()).toEqual(['blue', 'yellow']);
      expect(puzzle.par).toBeGreaterThanOrEqual(settings.parRange[0]);
      expect(puzzle.par).toBeLessThanOrEqual(settings.parRange[1]);
      const result = replaySolution(puzzle, puzzle.solutionMoves);
      expect(result.solved).toBe(true);
      expect(result.pushes).toBe(puzzle.par);
    }, 30000);
  }

  it('is deterministic for a given seed', () => {
    const a = generateBlockDownLevel(6, { seed: 42, timeBudgetMs: 20000 }).puzzle;
    const b = generateBlockDownLevel(6, { seed: 42, timeBudgetMs: 20000 }).puzzle;
    expect(a).toEqual(b);
  }, 40000);

  it('solver finds the true minimum (no shorter route than par)', () => {
    const { puzzle } = generateBlockDownLevel(7, { seed: 7, timeBudgetMs: 20000 });
    expect(puzzle).not.toBeNull();
    if (!puzzle) return;
    const blue = puzzle.blocks.find((b) => b.color === 'blue')!;
    const yellow = puzzle.blocks.find((b) => b.color === 'yellow')!;
    const tb = puzzle.targets.find((t) => t.color === 'blue')!;
    const ty = puzzle.targets.find((t) => t.color === 'yellow')!;
    const walls = new Set(puzzle.walls.map((w) => w.y * 15 + w.x));
    const pushes = solvePushes(walls, { blue: tb, yellow: ty }, { blue, yellow }, puzzle.player);
    expect(pushes?.length).toBe(puzzle.par);
  }, 30000);
});
