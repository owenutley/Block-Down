/**
 * Block Down launch rules: the single source of truth for movement.
 * The client, the server's solve verification and the generator's solver all use these functions.
 *
 * The tug latches onto a fuel cell and launches it in one of four directions. The cell slides until an
 * asteroid (wall) or another cell stops it, or (with 'catch' ports) it slides onto its own port and
 * the port's clamps catch it; other colors pass over. With 'void' edges there is no border: a cell
 * launched toward nothing flies off and the run is lost. A docked cell can be launched back out.
 */
import type { EdgeRule, LaunchDir, LaunchMove, PortRule, Position, Puzzle } from './types';

export const DIRS: readonly LaunchDir[] = ['Up', 'Down', 'Left', 'Right'];
export const DX: readonly number[] = [0, 0, -1, 1];
export const DY: readonly number[] = [-1, 1, 0, 0];
export const dirIndex = (dir: LaunchDir): number => DIRS.indexOf(dir);

/** Compact board for simulation: cells are indices `y * width + x`. */
export type LaunchBoard = {
  width: number;
  height: number;
  walls: Uint8Array;
  /** Target cell for each cube, in cube order. */
  targets: number[];
  edges: EdgeRule;
  ports: PortRule;
};

export const boardFromPuzzle = (p: Pick<Puzzle, 'width' | 'height' | 'walls' | 'targets' | 'edges' | 'ports'>): LaunchBoard => {
  const walls = new Uint8Array(p.width * p.height);
  for (const w of p.walls) walls[w.y * p.width + w.x] = 1;
  return {
    width: p.width,
    height: p.height,
    walls,
    targets: p.targets.map((t) => t.y * p.width + t.x),
    edges: p.edges,
    ports: p.ports ?? 'pass',
  };
};

export const cellsFromPuzzle = (p: Pick<Puzzle, 'width' | 'blocks'>): number[] => p.blocks.map((b) => b.y * p.width + b.x);

export const toPosition = (cell: number, width: number): Position => ({ x: cell % width, y: Math.floor(cell / width) });

/**
 * Where cell `i` stops when launched in direction `d` (cell index), or -1 if it flies off the board
 * (void edges only). Returns its own cell if it can't move. With 'catch' ports a cell stops on the
 * first tile it reaches that is its own port.
 */
export const slideStop = (board: LaunchBoard, cells: readonly number[], i: number, d: number): number => {
  const { width: W, height: H, walls } = board;
  let x = cells[i]! % W;
  let y = Math.floor(cells[i]! / W);
  for (;;) {
    const nx = x + DX[d]!;
    const ny = y + DY[d]!;
    if (nx < 0 || ny < 0 || nx >= W || ny >= H) return board.edges === 'void' ? -1 : y * W + x;
    const n = ny * W + nx;
    if (walls[n] || cells.some((c, j) => j !== i && c === n)) break;
    x = nx;
    y = ny;
    if (board.ports === 'catch' && n === board.targets[i]) break;
  }
  return y * W + x;
};

export type LaunchResult =
  | { kind: 'moved'; cells: number[]; from: number; to: number; stoppedByCube: boolean }
  | { kind: 'flewOff' }
  | { kind: 'stuck' };

/** Apply one launch: the new cells, a fly-off (run lost), or stuck (nothing happens, not counted). */
export const launch = (board: LaunchBoard, cells: readonly number[], move: LaunchMove): LaunchResult => {
  const d = dirIndex(move.dir);
  const from = cells[move.block];
  if (from === undefined || d < 0) return { kind: 'stuck' };
  const stop = slideStop(board, cells, move.block, d);
  if (stop === -1) return { kind: 'flewOff' };
  if (stop === from) return { kind: 'stuck' };
  const next = [...cells];
  next[move.block] = stop;
  const bx = (stop % board.width) + DX[d]!;
  const by = Math.floor(stop / board.width) + DY[d]!;
  const inside = bx >= 0 && by >= 0 && bx < board.width && by < board.height;
  // A cell caught by its own port didn't need the cell ahead of it, so that isn't a cell-on-cell stop.
  const caught = board.ports === 'catch' && stop === board.targets[move.block];
  const stoppedByCube = !caught && inside && next.some((c, j) => j !== move.block && c === by * board.width + bx);
  return { kind: 'moved', cells: next, from, to: stop, stoppedByCube };
};

/** Legal launch (moves and stays on the board), or null. */
export const applyLaunch = (board: LaunchBoard, cells: readonly number[], move: LaunchMove): number[] | null => {
  const r = launch(board, cells, move);
  return r.kind === 'moved' ? r.cells : null;
};

export const isSolved = (board: LaunchBoard, cells: readonly number[]): boolean =>
  cells.length > 0 && cells.every((c, i) => c === board.targets[i]);

export type ReplayResult = { solved: boolean; launches: number; flewOff: boolean };

/**
 * Replay a full move list from the start position. Stuck launches are rejected (the client never
 * sends them), a fly-off ends the run, and moves after the solve are ignored.
 */
export const replayLaunches = (
  puzzle: Pick<Puzzle, 'width' | 'height' | 'walls' | 'targets' | 'edges' | 'ports' | 'blocks'>,
  moves: readonly LaunchMove[]
): ReplayResult => {
  const board = boardFromPuzzle(puzzle);
  let cells = cellsFromPuzzle(puzzle);
  let launches = 0;
  for (const move of moves) {
    if (isSolved(board, cells)) break;
    const r = launch(board, cells, move);
    if (r.kind === 'flewOff') return { solved: false, launches: launches + 1, flewOff: true };
    if (r.kind === 'stuck') return { solved: false, launches, flewOff: false };
    cells = r.cells;
    launches++;
  }
  return { solved: isSolved(board, cells), launches, flewOff: false };
};

/** 3 stars at or under par, 2 within two launches, otherwise 1. */
export const calculateStars = (launches: number, par: number): 1 | 2 | 3 => {
  if (launches <= par) return 3;
  if (launches <= par + 2) return 2;
  return 1;
};
