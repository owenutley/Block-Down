/**
 * Showcase puzzle for the feed: a real, solvable par-4 puzzle (verified by the generator's solver and
 * an independent check), not today's daily, so nobody studies the real board before their timer starts.
 * The splash plays its full solution on a loop and shows both rules players need: amber drops into
 * its port and the clamps catch it in open space; cyan then stops against the docked amber (the
 * cell-on-cell stop every daily needs), crosses the board, and is caught by its own port.
 */
export const DEMO = {
  width: 9,
  height: 9,
  edges: 'void' as const,
  ports: 'catch' as const,
  walls: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 0, y: 1 }, { x: 2, y: 1 }, { x: 3, y: 1 }, { x: 5, y: 1 }, { x: 6, y: 1 }, { x: 0, y: 2 }, { x: 0, y: 3 }, { x: 6, y: 6 }, { x: 0, y: 7 }],
  blocks: [{ color: 'blue' as const, x: 7, y: 8 }, { color: 'yellow' as const, x: 7, y: 0 }],
  targets: [{ color: 'blue' as const, x: 1, y: 2 }, { color: 'yellow' as const, x: 7, y: 6 }],
  solution: [{ block: 1, dir: 'Down' as const }, { block: 0, dir: 'Up' as const }, { block: 0, dir: 'Left' as const }, { block: 0, dir: 'Up' as const }],
};
