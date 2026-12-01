import { describe, expect, it } from 'vitest';
import { generateBacktrackingLevel, getTierDifficulty } from './backtrackingGenerator';
import { replaySolution } from './solutionReplay';

// Daily puzzles use tiers 2-5 (generator stages 6, 11, 16, 21).
const DAILY_STAGES = [6, 11, 16];

describe('backtracking generator', () => {
  for (const stage of DAILY_STAGES) {
    it(`stage ${stage}: stored solution solves the puzzle with exactly par pushes and meets the tier minimum`, () => {
      const { minPushes } = getTierDifficulty(stage);
      for (let i = 0; i < 4; i++) {
        const puzzle = generateBacktrackingLevel(stage, 9);
        const result = replaySolution(puzzle, puzzle.solutionMoves);
        expect(result.solved).toBe(true);
        expect(result.pushes).toBe(puzzle.par);
        expect(puzzle.par).toBeGreaterThanOrEqual(minPushes);
      }
    }, 60_000);
  }
});
