import { describe, expect, it } from 'vitest';
import { getWeeklyDailyTier } from './difficultyTiers';
import { calculateStars } from './puzzle';
import { replaySolution } from './solutionReplay';
import { generateBacktrackingLevel } from './backtrackingGenerator';

describe('weekly daily difficulty', () => {
  it('ramps from easy early in the week to hardest on Saturday', () => {
    // 2026-11-29 is a Sunday
    expect(getWeeklyDailyTier('2026-11-29')).toBe(4);
    expect(getWeeklyDailyTier('2026-11-30')).toBe(2);
    expect(getWeeklyDailyTier('2026-12-02')).toBe(3);
    expect(getWeeklyDailyTier('2026-12-04')).toBe(4);
    expect(getWeeklyDailyTier('2026-12-05')).toBe(5);
  });
  it('falls back to a medium tier for a malformed date', () => {
    expect(getWeeklyDailyTier('not-a-date')).toBe(3);
  });
});

describe('score verification by replay', () => {
  it('rejects a move list that does not solve the puzzle', () => {
    const puzzle = generateBacktrackingLevel(6, 9);
    expect(replaySolution(puzzle, []).solved).toBe(false);
    expect(replaySolution(puzzle, ['Up', 'Down', 'Up', 'Down']).solved).toBe(false);
  });
  it('counts pushes from the replay, not from anything the client claims', () => {
    const puzzle = generateBacktrackingLevel(6, 9);
    const result = replaySolution(puzzle, puzzle.solutionMoves);
    expect(result.solved).toBe(true);
    expect(result.pushes).toBe(puzzle.par);
    expect(calculateStars(result.pushes, puzzle.par ?? 0)).toBe(3);
  });
});
