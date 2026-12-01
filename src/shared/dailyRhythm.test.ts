import { describe, expect, it } from 'vitest';
import { dailyDifficultyToGenerator, getWeeklyDailyDifficulty } from './difficultyTiers';
import { calculateStars } from './puzzle';
import { replaySolution } from './solutionReplay';
import { generateBacktrackingLevel } from './backtrackingGenerator';

describe('weekly daily difficulty (out of 10)', () => {
  it('ramps from 4/10 early in the week to 10/10 on Saturday', () => {
    // 2026-11-29 is a Sunday
    expect(getWeeklyDailyDifficulty('2026-11-29')).toBe(9);
    expect(getWeeklyDailyDifficulty('2026-11-30')).toBe(4);
    expect(getWeeklyDailyDifficulty('2026-12-02')).toBe(6);
    expect(getWeeklyDailyDifficulty('2026-12-04')).toBe(8);
    expect(getWeeklyDailyDifficulty('2026-12-05')).toBe(10);
  });
  it('maps x/10 to the 1-20 generator scale and stays within 4-10', () => {
    expect(dailyDifficultyToGenerator(4)).toBe(8);
    expect(dailyDifficultyToGenerator(10)).toBe(20);
    expect(dailyDifficultyToGenerator(1)).toBe(8);
    expect(getWeeklyDailyDifficulty('not-a-date')).toBe(6);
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
