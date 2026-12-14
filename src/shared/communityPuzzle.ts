import type { CubeColor, LaunchMove, PlacedCube, Position } from './types';
import { DIRS, boardFromPuzzle, cellsFromPuzzle, isSolved, launch } from './launchRules';

export const COMMUNITY_BOARD_SIZE = 9;
export const MAX_BLOCKS = 3;
export const MIN_COMMUNITY_PAR = 2;
export const MAX_TITLE_LENGTH = 24;
export const COMMUNITY_COLORS: readonly CubeColor[] = ['blue', 'yellow', 'green'];

export type CommunityDraft = {
  width: number;
  height: number;
  walls: Position[];
  blocks: PlacedCube[];
  targets: PlacedCube[];
};

export type SolveResult =
  | { ok: true; par: number; solution: LaunchMove[] }
  | { ok: false; reason: string };

export const sanitizePuzzleTitle = (raw: string): string =>
  raw.replace(/\s+/g, ' ').trim().slice(0, MAX_TITLE_LENGTH);

const key = (p: Position) => `${p.x},${p.y}`;
const inBounds = (p: Position, w: number, h: number) => Number.isInteger(p.x) && Number.isInteger(p.y) && p.x >= 0 && p.y >= 0 && p.x < w && p.y < h;

/** Validate geometry, color pairing, and non-triviality before running the solver. */
export const validateCommunityDraft = (draft: CommunityDraft): { ok: true; normalized: CommunityDraft } | { ok: false; reason: string } => {
  const { width: W, height: H, walls, blocks, targets } = draft;
  if (W !== COMMUNITY_BOARD_SIZE || H !== COMMUNITY_BOARD_SIZE) {
    return { ok: false, reason: `Must be ${COMMUNITY_BOARD_SIZE}x${COMMUNITY_BOARD_SIZE}` };
  }
  if (blocks.length < 1 || blocks.length > MAX_BLOCKS) {
    return { ok: false, reason: `Add 1–${MAX_BLOCKS} blocks` };
  }
  const wallSet = new Set<string>();
  const cleanWalls: Position[] = [];
  for (const w of walls) {
    if (!inBounds(w, W, H)) return { ok: false, reason: 'Out of bounds' };
    const k = key(w);
    if (wallSet.has(k)) continue;
    wallSet.add(k);
    cleanWalls.push({ x: w.x, y: w.y });
  }

  const blockByColor = new Map<CubeColor, PlacedCube>();
  const blockCells = new Set<string>();
  for (const b of blocks) {
    if (!COMMUNITY_COLORS.includes(b.color)) return { ok: false, reason: 'Invalid color' };
    if (!inBounds(b, W, H)) return { ok: false, reason: 'Out of bounds' };
    const k = key(b);
    if (wallSet.has(k)) return { ok: false, reason: 'Blocked cell' };
    if (blockCells.has(k)) return { ok: false, reason: 'Overlapping blocks' };
    if (blockByColor.has(b.color)) return { ok: false, reason: 'Duplicate color' };
    blockCells.add(k);
    blockByColor.set(b.color, { color: b.color, x: b.x, y: b.y });
  }

  const targetByColor = new Map<CubeColor, PlacedCube>();
  const targetCells = new Set<string>();
  for (const t of targets) {
    if (!COMMUNITY_COLORS.includes(t.color)) return { ok: false, reason: 'Invalid color' };
    if (!inBounds(t, W, H)) return { ok: false, reason: 'Out of bounds' };
    const k = key(t);
    if (wallSet.has(k)) return { ok: false, reason: 'Blocked cell' };
    if (targetCells.has(k)) return { ok: false, reason: 'Overlapping ports' };
    if (targetByColor.has(t.color)) return { ok: false, reason: 'Duplicate color' };
    targetCells.add(k);
    targetByColor.set(t.color, { color: t.color, x: t.x, y: t.y });
  }

  for (const color of blockByColor.keys()) {
    if (!targetByColor.has(color)) return { ok: false, reason: `Need ${color === 'blue' ? 'cyan' : color === 'yellow' ? 'amber' : 'jade'} port` };
  }
  for (const color of targetByColor.keys()) {
    if (!blockByColor.has(color)) return { ok: false, reason: `Need ${color === 'blue' ? 'cyan' : color === 'yellow' ? 'amber' : 'jade'} block` };
  }

  // Align blocks and targets in a deterministic color order so indices match.
  const orderedColors = COMMUNITY_COLORS.filter((c) => blockByColor.has(c));
  const alignedBlocks = orderedColors.map((c) => blockByColor.get(c)!);
  const alignedTargets = orderedColors.map((c) => targetByColor.get(c)!);

  if (alignedBlocks.every((b, i) => b.x === alignedTargets[i]!.x && b.y === alignedTargets[i]!.y)) {
    return { ok: false, reason: 'Already solved' };
  }

  return {
    ok: true,
    normalized: { width: W, height: H, walls: cleanWalls, blocks: alignedBlocks, targets: alignedTargets },
  };
};

const encode = (cells: readonly number[], C: number): number => cells.reduce((acc, c) => acc * C + c, 0);

/**
 * Validate and find a shortest solution for a player-created board using forward BFS over
 * `launchRules.launch`. Fast enough to run live in the editor and authoritatively on the server.
 */
export const solveCommunityPuzzle = (draft: CommunityDraft, maxStates = 80_000, maxDepth = 35): SolveResult => {
  const checked = validateCommunityDraft(draft);
  if (!checked.ok) return checked;
  const { normalized } = checked;

  const spec = {
    rules: 'launch' as const,
    edges: 'void' as const,
    ports: 'catch' as const,
    ...normalized,
  };
  const board = boardFromPuzzle(spec);
  const start = cellsFromPuzzle(spec);
  const C = board.width * board.height;

  const startCode = encode(start, C);
  const visited = new Set<number>([startCode]);
  const queue: number[][] = [start];
  const depths: number[] = [0];
  const parent: number[] = [-1];
  const moveFromParent: (LaunchMove | null)[] = [null];

  let head = 0;
  while (head < queue.length) {
    const cur = queue[head]!;
    const depth = depths[head]!;
    if (depth >= maxDepth) {
      head++;
      continue;
    }

    for (let block = 0; block < cur.length; block++) {
      for (const dir of DIRS) {
        const move: LaunchMove = { block, dir };
        const res = launch(board, cur, move);
        if (res.kind !== 'moved') continue;

        if (isSolved(board, res.cells)) {
          const solution: LaunchMove[] = [move];
          let p = head;
          while (p > 0) {
            const mv = moveFromParent[p];
            if (mv) solution.push(mv);
            p = parent[p]!;
          }
          solution.reverse();
          if (solution.length < MIN_COMMUNITY_PAR) {
            return { ok: false, reason: `Needs ${MIN_COMMUNITY_PAR}+ moves` };
          }
          return { ok: true, par: solution.length, solution };
        }

        const code = encode(res.cells, C);
        if (!visited.has(code)) {
          if (visited.size >= maxStates) {
            return { ok: false, reason: 'Too complex' };
          }
          visited.add(code);
          queue.push(res.cells);
          depths.push(depth + 1);
          parent.push(head);
          moveFromParent.push(move);
        }
      }
    }
    head++;
  }

  return { ok: false, reason: 'Unsolvable' };
};
