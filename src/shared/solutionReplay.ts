import { dirToVector, getNextPosWithPortalsDetails } from './puzzle';
import { Position, Puzzle } from './types';

/**
 * Headless replay of a move list using the same movement rules as GameBoard.movePlayer
 * (walking, ice-slide pushes, directional portals, player teleports). Used to verify that
 * generated / hand-written puzzles are solvable by their stored solution.
 */
export type ReplayablePuzzle = Pick<Puzzle, 'width' | 'height' | 'player' | 'walls' | 'blocks' | 'targets' | 'portals'>;

export type ReplayResult = {
  solved: boolean;
  pushes: number;
  movesUsed: number;
};

const posKey = (p: Position) => `${p.x},${p.y}`;
const normColor = (c: string) => {
  const lc = c.toLowerCase();
  if (lc === 'cyan') return 'blue';
  if (lc === 'grey') return 'gray';
  return lc;
};

type Block = { pos: Position; color: string };

export const replaySolution = (puzzle: ReplayablePuzzle, moves: readonly string[]): ReplayResult => {
  const size = Math.max(puzzle.width || 9, puzzle.height || 9);
  const wallSet = new Set(puzzle.walls.map(posKey));
  const portals = puzzle.portals ?? [];
  const targets = puzzle.targets.filter((t) => normColor(t.color) !== 'gray');
  let player = { ...puzzle.player };
  let blocks: Block[] = puzzle.blocks.map((b) => ({ pos: { x: b.x, y: b.y }, color: normColor(b.color) }));
  let pushes = 0;

  const inBounds = (p: Position) => p.x >= 0 && p.y >= 0 && p.x < size && p.y < size;
  const isSolved = () =>
    targets.length > 0 &&
    targets.every((t) => blocks.some((b) => b.pos.x === t.x && b.pos.y === t.y && b.color === normColor(t.color)));
  const blockIndexAt = (p: Position) => blocks.findIndex((b) => b.pos.x === p.x && b.pos.y === p.y);
  const slide = (idx: number, dir: Position) =>
    getNextPosWithPortalsDetails(blocks[idx]!.pos, dir, size, wallSet, blocks.map((b) => b.pos), portals).finalPos;

  for (let i = 0; i < moves.length; i++) {
    if (isSolved()) return { solved: true, pushes, movesUsed: i };
    const dir = dirToVector(moves[i] ?? '');
    if (dir.x === 0 && dir.y === 0) continue;

    // Standing on a portal and walking against its facing teleports the player.
    const here = portals.find((p) => p.x === player.x && p.y === player.y);
    if (here) {
      const pv = dirToVector(here.dir);
      if (pv.x === -dir.x && pv.y === -dir.y) {
        const exit = portals.find((p) => p.color.toLowerCase() === here.color.toLowerCase() && p.id !== here.id);
        const exitPos = exit ? { x: exit.x, y: exit.y } : null;
        if (exit && exitPos && inBounds(exitPos) && !wallSet.has(posKey(exitPos))) {
          const bi = blockIndexAt(exitPos);
          if (bi >= 0) {
            const to = slide(bi, dirToVector(exit.dir));
            if (to.x !== exitPos.x || to.y !== exitPos.y) {
              blocks = blocks.map((b, j) => (j === bi ? { ...b, pos: to } : b));
              player = exitPos;
              pushes++;
            }
          } else {
            player = exitPos;
          }
          continue;
        }
      }
    }

    const next = { x: player.x + dir.x, y: player.y + dir.y };
    if (!inBounds(next) || wallSet.has(posKey(next))) continue;
    const bi = blockIndexAt(next);
    if (bi >= 0) {
      const to = slide(bi, dir);
      if (to.x === next.x && to.y === next.y) continue;
      blocks = blocks.map((b, j) => (j === bi ? { ...b, pos: to } : b));
      pushes++;
    }
    player = next;
  }
  return { solved: isSolved(), pushes, movesUsed: moves.length };
};
