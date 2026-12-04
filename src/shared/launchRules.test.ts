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

  describe('catch ports', () => {
    // 6x1 strip, no walls. Cyan at 0 with its port at 3; amber at 5 with its port at 1.
    const strip = {
      width: 6,
      height: 1,
      edges: 'void' as const,
      ports: 'catch' as const,
      walls: [],
      blocks: [
        { color: 'blue' as const, x: 0, y: 0 },
        { color: 'yellow' as const, x: 5, y: 0 },
      ],
      targets: [
        { color: 'blue' as const, x: 3, y: 0 },
        { color: 'yellow' as const, x: 1, y: 0 },
      ],
    };
    const b = boardFromPuzzle(strip);

    it('a cell stops on its own port with nothing behind it', () => {
      const r = launch(b, [0, 5], { block: 0, dir: 'Right' });
      expect(r.kind === 'moved' && r.to).toBe(3);
    });

    it('other colors slide over a port', () => {
      // Cyan sits at 0. Amber slides left from 5 over cyan's empty port at 3 and is caught by its own at 1.
      const r = launch(b, [0, 5], { block: 1, dir: 'Left' });
      expect(r.kind === 'moved' && r.to).toBe(1);
    });

    it('a docked cell can launch back out, and a caught stop is not a cell-on-cell stop', () => {
      const out = launch(b, [3, 5], { block: 0, dir: 'Right' });
      expect(out.kind === 'moved' && out.to).toBe(4); // stops against amber at 5
      expect(out.kind === 'moved' && out.stoppedByCube).toBe(true);
      const caught = launch(b, [0, 4], { block: 0, dir: 'Right' });
      expect(caught.kind === 'moved' && caught.to === 3 && !caught.stoppedByCube).toBe(true);
    });

    it("puzzles saved before ports caught cells keep the old rule", () => {
      const { ports: _p, ...old } = strip;
      expect(launch(boardFromPuzzle(old), [0, 5], { block: 0, dir: 'Right' }).kind === 'moved').toBe(true);
      const r = launch(boardFromPuzzle(old), [0, 5], { block: 0, dir: 'Right' });
      expect(r.kind === 'moved' && r.to).toBe(4);
    });

    it('replays a solve that docks without backstops', () => {
      // Two rows so the cells don't share a lane: both dock in open space.
      const twoRows = {
        ...strip,
        height: 2,
        blocks: [strip.blocks[0]!, { color: 'yellow' as const, x: 5, y: 1 }],
        targets: [strip.targets[0]!, { color: 'yellow' as const, x: 1, y: 1 }],
      };
      expect(replayLaunches(twoRows, [{ block: 0, dir: 'Right' }, { block: 1, dir: 'Left' }])).toEqual({ solved: true, launches: 2, flewOff: false });
      // In one lane, cyan docked at 3 blocks amber, which stops at 4: not solved.
      expect(replayLaunches(strip, [{ block: 0, dir: 'Right' }, { block: 1, dir: 'Left' }]).solved).toBe(false);
    });
  });
});
