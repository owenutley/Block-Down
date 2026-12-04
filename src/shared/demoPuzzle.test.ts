import { expect, it } from 'vitest';
import { DEMO } from './demoPuzzle';
import { solveLaunch } from './launchGenerator';
import { boardFromPuzzle, cellsFromPuzzle, launch, replayLaunches } from './launchRules';

it('the splash demo is a real puzzle: its loop solves it, at exactly par, with a cell-on-cell stop', () => {
  expect(replayLaunches(DEMO, DEMO.solution)).toEqual({ solved: true, launches: 4, flewOff: false });
  expect(solveLaunch(boardFromPuzzle(DEMO), cellsFromPuzzle(DEMO))?.length).toBe(DEMO.solution.length);
  const board = boardFromPuzzle(DEMO);
  let cells = cellsFromPuzzle(DEMO);
  let cellStops = 0;
  for (const move of DEMO.solution) {
    const r = launch(board, cells, move);
    if (r.kind !== 'moved') throw new Error('demo launch did not move');
    if (r.stoppedByCube) cellStops++;
    cells = r.cells;
  }
  expect(cellStops).toBeGreaterThanOrEqual(1);
  expect(DEMO.ports).toBe('catch');
});
