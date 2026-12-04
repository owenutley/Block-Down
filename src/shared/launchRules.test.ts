import { describe, expect, it } from 'vitest';
import { boardFromPuzzle, calculateStars, launch, replayLaunches } from './launchRules';
import type { Puzzle } from './types';

// 5x5, void edges. Cyan at (0,2) launched right stops before the rock at (4,2), on (3,2).
// Amber at (1,0) launched down stops before the rock at (1,4), on (1,3).
const puzzle: Pick<Puzzle, 'width' | 'height' | 'walls' | 'blocks' | 'targets' | 'edges'> = {
  width: 5,
  height: 5,
  edges: 'void',
  walls: [
    { x: 4, y: 2 },
    { x: 1, y: 4 },
  ],
  blocks: [
    { color: 'blue', x: 0, y: 2 },
    { color: 'yellow', x: 1, y: 0 },
  ],
  targets: [
    { color: 'blue', x: 3, y: 2 },
    { color: 'yellow', x: 1, y: 3 },
  ],
};

describe('launch rules', () => {
  const board = boardFromPuzzle(puzzle);
  const start = [2 * 5 + 0, 0 * 5 + 1];

  it('slides until an asteroid stops the cube', () => {
    const r = launch(board, start, { block: 0, dir: 'Right' });
    expect(r.kind).toBe('moved');
    if (r.kind === 'moved') expect(r.cells[0]).toBe(2 * 5 + 3);
  });

  it('flies off into space when nothing is in the way', () => {
    expect(launch(board, start, { block: 0, dir: 'Up' }).kind).toBe('flewOff');
  });

  it('is stuck when something is right next to it', () => {
    const blocked = boardFromPuzzle({ ...puzzle, walls: [...puzzle.walls, { x: 1, y: 2 }] });
    expect(launch(blocked, start, { block: 0, dir: 'Right' }).kind).toBe('stuck');
  });

  it('stops against another cube and reports it', () => {
    // Amber parked at (2,2): cyan launched right stops at (1,2), against the cube.
    const r = launch(board, [2 * 5 + 0, 2 * 5 + 2], { block: 0, dir: 'Right' });
    expect(r.kind === 'moved' && r.cells[0] === 2 * 5 + 1 && r.stoppedByCube).toBe(true);
  });

  it('wall edges stop at the border instead of flying off', () => {
    const walled = boardFromPuzzle({ ...puzzle, edges: 'wall' });
    const r = launch(walled, start, { block: 0, dir: 'Up' });
    expect(r.kind === 'moved' && r.cells[0]).toBe(0);
  });

  it('replays a solution and counts launches', () => {
    const r = replayLaunches(puzzle, [
      { block: 0, dir: 'Right' },
      { block: 1, dir: 'Down' },
    ]);
    expect(r).toEqual({ solved: true, launches: 2, flewOff: false });
  });

  it('rejects runs that fly off, stall, or stop short', () => {
    expect(replayLaunches(puzzle, [{ block: 0, dir: 'Up' }]).flewOff).toBe(true);
    expect(replayLaunches(puzzle, [{ block: 0, dir: 'Right' }]).solved).toBe(false);
    expect(replayLaunches(puzzle, [{ block: 5, dir: 'Right' }]).solved).toBe(false);
  });

  it('ignores moves after the solve', () => {
    const r = replayLaunches(puzzle, [
      { block: 0, dir: 'Right' },
      { block: 1, dir: 'Down' },
      { block: 0, dir: 'Up' },
    ]);
    expect(r.solved && r.launches === 2).toBe(true);
  });

  it('gives 3 stars at par, 2 within two launches, else 1', () => {
    expect(calculateStars(7, 7)).toBe(3);
    expect(calculateStars(9, 7)).toBe(2);
    expect(calculateStars(10, 7)).toBe(1);
  });
});
