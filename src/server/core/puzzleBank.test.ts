import { describe, expect, it } from 'vitest';
import { PUZZLE_BANK, getBankPuzzle } from './puzzleBank';
import { solveLaunch } from '../../shared/launchGenerator';
import { boardFromPuzzle, cellsFromPuzzle, replayLaunches } from '../../shared/launchRules';

describe('fallback puzzle bank', () => {
  it('covers every daily difficulty', () => {
    for (let d = 6; d <= 10; d++) expect(PUZZLE_BANK.some((p) => p.difficulty10 === d)).toBe(true);
    expect(Math.min(...PUZZLE_BANK.map((p) => p.par))).toBe(7);
    expect(Math.max(...PUZZLE_BANK.map((p) => p.par))).toBe(11);
    expect(getBankPuzzle(7, '2030-01-01').difficulty10).toBe(7);
  });

  it('every entry is solvable at exactly its par', () => {
    for (const p of PUZZLE_BANK) {
      expect(replayLaunches(p, p.solution)).toEqual({ solved: true, launches: p.par, flewOff: false });
      expect(solveLaunch(boardFromPuzzle(p), cellsFromPuzzle(p))?.length).toBe(p.par);
    }
  });
});
