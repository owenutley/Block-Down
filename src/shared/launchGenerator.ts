/**
 * Block Down "launch" rules generator.
 *
 * Rules: the robot climbs into any block and launches it in any of four directions. The block
 * slides until an asteroid (wall) or another block stops it. With `edges: 'void'` (space, the
 * default) there is no border: a block launched toward nothing flies off and the run is lost, so
 * those launches never appear in a solution. With `edges: 'wall'` the board edge stops blocks.
 * With `ports: 'catch'` (the default) a block sliding onto its own port stops there.
 * Score = number of launches. Par = the exact minimum.
 *
 * Method:
 *  1. Build a random board (walls + one target per block).
 *  2. Reverse BFS from the solved state over every block placement. That gives the exact distance
 *     (minimum launches) from every possible start to the solution, in one pass.
 *  3. Pick start placements whose distance equals the requested par, score them for quality
 *     (few optimal solutions, asteroids rather than the other block do the stopping, both blocks
 *     matter, fly-off traps on hard days), keep the best.
 *
 * State space is (W*H)^blocks: 6.5k states for 2 blocks on 9x9, 530k for 3 blocks. Both are fast.
 */
import type { CubeColor, EdgeRule, LaunchMove, PlacedCube, PortRule, Position } from './types';
import { DIRS, DX, DY, applyLaunch, isSolved, launch, type LaunchBoard } from './launchRules';

export const CUBE_COLORS: readonly CubeColor[] = ['blue', 'yellow', 'green'];

/** Generator output: the board plus a par solution and quality metrics. */
export type GeneratedLaunchPuzzle = {
  rules: 'launch';
  edges: EdgeRule;
  ports: PortRule;
  width: number;
  height: number;
  walls: Position[];
  blocks: PlacedCube[];
  targets: PlacedCube[];
  par: number;
  solution: LaunchMove[];
  metrics: LaunchMetrics;
};

export type LaunchMetrics = {
  /** Number of distinct optimal launch sequences (capped). Fewer = less luck, more thinking. */
  optimalSolutions: number;
  /** Fewest launches that stop against another block, over all optimal solutions. */
  blockStops: number;
  /** Launches from the start position that fly off the board (void edges). */
  flyOffTraps: number;
  /** Launches per block in the optimal solution. */
  perBlock: number[];
  /** Fraction of first launches (fly-offs included) that are on an optimal path. Lower = more traps. */
  firstMoveOdds: number;
};

// ------------------------------------------------------------------ seeded RNG (mulberry32)

export const createRng = (seed: number) => {
  let s = seed | 0;
  const next = (): number => {
    s = (s + 0x6d2b79f5) | 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return { next, int: (n: number) => Math.floor(next() * n) };
};
type Rng = ReturnType<typeof createRng>;

// ------------------------------------------------------------------ exact distances (reverse BFS)

const encode = (cells: readonly number[], C: number): number => cells.reduce((acc, c) => acc * C + c, 0);
const decode = (idx: number, C: number, k: number): number[] => {
  const out = new Array<number>(k);
  for (let i = k - 1; i >= 0; i--) {
    out[i] = idx % C;
    idx = Math.floor(idx / C);
  }
  return out;
};

/**
 * Minimum launches from every placement to the solved state (-1 = unsolvable / invalid).
 * Reverse edge: block i sits at p and the cell past p in direction d is blocked, so a launch
 * in direction d from any clear cell q behind p ends at p.
 */
export const distancesToGoal = (board: LaunchBoard, maxDepth = 60): Int16Array => {
  const { width: W, height: H, walls, targets } = board;
  const C = W * H;
  const k = targets.length;
  const dist = new Int16Array(C ** k).fill(-1);
  const catchPorts = board.ports === 'catch';
  const goal = encode(targets, C);
  dist[goal] = 0;
  let frontier = [goal];
  for (let depth = 0; frontier.length && depth < maxDepth; depth++) {
    const next: number[] = [];
    for (const idx of frontier) {
      const cells = decode(idx, C, k);
      const occupied = (n: number, self: number) => walls[n] === 1 || cells.some((c, j) => j !== self && c === n);
      for (let i = 0; i < k; i++) {
        const px = cells[i]! % W;
        const py = Math.floor(cells[i]! / W);
        for (let d = 0; d < 4; d++) {
          const sx = px + DX[d]!;
          const sy = py + DY[d]!;
          const outside = sx < 0 || sy < 0 || sx >= W || sy >= H;
          const stopped = outside ? board.edges === 'wall' : occupied(sy * W + sx, i);
          // With catch ports a slide also ends on the cell's own port, whatever lies beyond it.
          const caughtHere = catchPorts && cells[i] === targets[i];
          if (!stopped && !caughtHere) continue;
          for (let j = 1; ; j++) {
            const qx = px - DX[d]! * j;
            const qy = py - DY[d]! * j;
            if (qx < 0 || qy < 0 || qx >= W || qy >= H) break;
            const q = qy * W + qx;
            if (occupied(q, i)) break;
            const prev = [...cells];
            prev[i] = q;
            const pIdx = encode(prev, C);
            if (dist[pIdx] === -1) {
              dist[pIdx] = depth + 1;
              next.push(pIdx);
            }
            // A slide can start on its own port, but not beyond it: it would have been caught there.
            if (catchPorts && q === targets[i]) break;
          }
        }
      }
    }
    frontier = next;
  }
  return dist;
};

/** Forward solver used to double-check generated puzzles (independent of the reverse BFS). */
export const solveLaunch = (board: LaunchBoard, start: readonly number[], maxDepth = 40): LaunchMove[] | null => {
  const C = board.width * board.height;
  const k = start.length;
  const parent = new Map<number, { prev: number; move: LaunchMove }>();
  const s0 = encode(start, C);
  parent.set(s0, { prev: -1, move: { block: -1, dir: 'Up' } });
  let frontier = [s0];
  for (let depth = 0; depth <= maxDepth; depth++) {
    for (const idx of frontier) {
      if (isSolved(board, decode(idx, C, k))) {
        const moves: LaunchMove[] = [];
        for (let cur = idx; cur !== s0; ) {
          const link = parent.get(cur)!;
          moves.unshift(link.move);
          cur = link.prev;
        }
        return moves;
      }
    }
    const next: number[] = [];
    for (const idx of frontier) {
      const cells = decode(idx, C, k);
      for (let i = 0; i < k; i++) {
        for (const dir of DIRS) {
          const moved = applyLaunch(board, cells, { block: i, dir });
          if (!moved) continue;
          const nIdx = encode(moved, C);
          if (parent.has(nIdx)) continue;
          parent.set(nIdx, { prev: idx, move: { block: i, dir } });
          next.push(nIdx);
        }
      }
    }
    frontier = next;
  }
  return null;
};

// ------------------------------------------------------------------ quality metrics

const successors = (board: LaunchBoard, cells: readonly number[]) => {
  const out: { move: LaunchMove; cells: number[] }[] = [];
  for (let i = 0; i < cells.length; i++) {
    for (const dir of DIRS) {
      const moved = applyLaunch(board, cells, { block: i, dir });
      if (moved) out.push({ move: { block: i, dir }, cells: moved });
    }
  }
  return out;
};

const stopsOnBlock = (board: LaunchBoard, move: LaunchMove, cells: readonly number[]): boolean => {
  const d = DIRS.indexOf(move.dir);
  const end = cells[move.block]!;
  if (board.ports === 'catch' && end === board.targets[move.block]) return false; // caught by its port
  const nx = (end % board.width) + DX[d]!;
  const ny = Math.floor(end / board.width) + DY[d]!;
  if (nx < 0 || ny < 0 || nx >= board.width || ny >= board.height) return false;
  return cells.some((c, j) => j !== move.block && c === ny * board.width + nx);
};

const measure = (board: LaunchBoard, dist: Int16Array, start: number[]): { solution: LaunchMove[]; metrics: LaunchMetrics } => {
  const C = board.width * board.height;
  const k = start.length;
  const CAP = 1_000_000;
  const optimalNext = (cells: number[]) => {
    const d = dist[encode(cells, C)]!;
    return successors(board, cells).filter((s) => dist[encode(s.cells, C)] === d - 1);
  };

  // Over all optimal routes: how many there are, and the fewest block-on-block stops any of them needs.
  const memo = new Map<number, { count: number; minBlock: number }>();
  const walk = (cells: number[]): { count: number; minBlock: number } => {
    const idx = encode(cells, C);
    if (dist[idx] === 0) return { count: 1, minBlock: 0 };
    const hit = memo.get(idx);
    if (hit) return hit;
    let count = 0;
    let minBlock = Infinity;
    for (const s of optimalNext(cells)) {
      const r = walk(s.cells);
      count = Math.min(CAP, count + r.count);
      minBlock = Math.min(minBlock, r.minBlock + (stopsOnBlock(board, s.move, s.cells) ? 1 : 0));
    }
    const out = { count, minBlock };
    memo.set(idx, out);
    return out;
  };
  const root = walk(start);

  // Reference solution: an optimal route with the fewest block-on-block stops.
  const solution: LaunchMove[] = [];
  const perBlock = new Array<number>(k).fill(0);
  let cells = start;
  while (dist[encode(cells, C)]! > 0) {
    const here = walk(cells).minBlock;
    const pick = optimalNext(cells).find(
      (s) => walk(s.cells).minBlock + (stopsOnBlock(board, s.move, s.cells) ? 1 : 0) === here
    )!;
    perBlock[pick.move.block]!++;
    solution.push(pick.move);
    cells = pick.cells;
  }

  let flyOffTraps = 0;
  let tried = 0;
  for (let i = 0; i < k; i++) {
    for (const dir of DIRS) {
      const r = launch(board, start, { block: i, dir });
      if (r.kind === 'stuck') continue;
      tried++;
      if (r.kind === 'flewOff') flyOffTraps++;
    }
  }
  const good = optimalNext(start).length;
  return {
    solution,
    metrics: {
      optimalSolutions: root.count,
      blockStops: root.minBlock,
      flyOffTraps,
      perBlock,
      firstMoveOdds: tried ? good / tried : 1,
    },
  };
};

// ------------------------------------------------------------------ generation

export type LaunchGenOptions = {
  par: number;
  blocks?: 2 | 3;
  width?: number;
  height?: number;
  seed?: number;
  timeBudgetMs?: number;
  /** Wall density range (fraction of cells). */
  wallDensity?: [number, number];
  /** 'tight' (default) favours unique solutions and dead ends; 'forgiving' favours many routes to par. */
  style?: 'tight' | 'forgiving';
  /** 'void' (default, space): no border, launches toward nothing fly off. 'wall': the edge stops blocks. */
  edges?: EdgeRule;
  /** 'catch' (default): a cell stops on its own port. 'pass': ports don't stop anything. */
  ports?: PortRule;
  /** Reject puzzles whose best optimal solution needs more block-on-block stops than this. */
  maxBlockStops?: number;
  /**
   * Require every optimal solution to use at least this many block-on-block stops, so parking one
   * block as a stopper for another is the intended trick rather than an optional shortcut.
   */
  minBlockStops?: number;
};

const randomBoard = (
  rng: Rng,
  W: number,
  H: number,
  k: number,
  density: [number, number],
  edges: EdgeRule,
  ports: PortRule
): LaunchBoard | null => {
  const C = W * H;
  const walls = new Uint8Array(C);
  const want = Math.round(C * (density[0] + rng.next() * (density[1] - density[0])));
  let placed = 0;
  for (let guard = 0; placed < want && guard < 4000; guard++) {
    const x = rng.int(W);
    const y = rng.int(H);
    // Mix of single pillars and short 2-3 tile wall segments.
    const len = rng.next() < 0.55 ? 1 : 2 + rng.int(2);
    const d = rng.int(4);
    for (let n = 0; n < len; n++) {
      const cx = x + DX[d]! * n;
      const cy = y + DY[d]! * n;
      if (cx < 0 || cy < 0 || cx >= W || cy >= H) break;
      if (!walls[cy * W + cx]) {
        walls[cy * W + cx] = 1;
        placed++;
      }
    }
  }
  const targets: number[] = [];
  for (let guard = 0; targets.length < k && guard < 500; guard++) {
    const t = rng.int(C);
    if (walls[t] || targets.includes(t)) continue;
    const tx = t % W;
    const ty = Math.floor(t / W);
    // Keep targets off the outer ring (edge targets are too easy) and apart from each other.
    if (tx === 0 || ty === 0 || tx === W - 1 || ty === H - 1) continue;
    if (targets.some((o) => Math.abs((o % W) - tx) + Math.abs(Math.floor(o / W) - ty) < 3)) continue;
    targets.push(t);
  }
  return targets.length === k ? { width: W, height: H, walls, targets, edges, ports } : null;
};

const score = (m: LaunchMetrics, par: number, style: 'tight' | 'forgiving'): number => {
  // Both styles: every block matters, and walls (asteroids) do the stopping, not the other block.
  const routes = Math.log2(Math.max(1, m.optimalSolutions));
  // Every block pulls real weight: the least-used block needs ~30% of an even share or more.
  const balance = Math.min(...m.perBlock) >= Math.max(1, Math.round((par / m.perBlock.length) * 0.6)) ? 4 : -8;
  const contact = -m.blockStops * 4;
  if (style === 'forgiving') {
    // Easy days: a few routes to par, about even odds on the first launch, and a couple of
    // fly-off launches so new players meet the space rule early.
    return contact + balance - Math.abs(m.firstMoveOdds - 0.45) * 10 - Math.abs(Math.min(routes, 6) - 2) * 1.5 - Math.abs(m.flyOffTraps - 2);
  }
  // Hard days: few optimal routes, tempting dead ends, and some launches that fly off into space.
  return contact + balance - routes * 1.5 - m.firstMoveOdds * 6 + Math.min(m.flyOffTraps, 4) * 0.75;
};

/** Generate one verified puzzle whose exact par equals `options.par`. Deterministic per seed. */
export const generateLaunchPuzzle = (options: LaunchGenOptions): GeneratedLaunchPuzzle | null => {
  // 9x9 keeps tiles big on phones and the void edge close enough to matter on most launches.
  const W = options.width ?? 9;
  const H = options.height ?? 9;
  const k = options.blocks ?? 2;
  const rng = createRng(options.seed ?? Date.now());
  const budget = options.timeBudgetMs ?? 5000;
  const density = options.wallDensity ?? [0.12, 0.2];
  const started = Date.now();
  const C = W * H;
  let best: { puzzle: GeneratedLaunchPuzzle; score: number } | null = null;

  while (Date.now() - started < budget) {
    const board = randomBoard(rng, W, H, k, density, options.edges ?? 'void', options.ports ?? 'catch');
    if (!board) continue;
    const dist = distancesToGoal(board, options.par + 1);
    const starts: number[] = [];
    for (let idx = 0; idx < dist.length; idx++) if (dist[idx] === options.par) starts.push(idx);
    if (starts.length === 0) continue;
    // Sample a handful of starts per board.
    for (let n = 0; n < Math.min(12, starts.length); n++) {
      const cells = decode(starts[rng.int(starts.length)]!, C, k);
      if (cells.some((c, i) => c === board.targets[i] || board.targets.includes(c))) continue;
      const { solution, metrics } = measure(board, dist, cells);
      if (options.maxBlockStops !== undefined && metrics.blockStops > options.maxBlockStops) continue;
      if (options.minBlockStops !== undefined && metrics.blockStops < options.minBlockStops) continue;
      const s = score(metrics, options.par, options.style ?? 'tight');
      if (best && s <= best.score) continue;
      best = {
        score: s,
        puzzle: {
          rules: 'launch',
          width: W,
          height: H,
          walls: [...board.walls.keys()].filter((i) => board.walls[i]).map((i) => ({ x: i % W, y: Math.floor(i / W) })),
          blocks: cells.map((c, i) => ({ color: CUBE_COLORS[i]!, x: c % W, y: Math.floor(c / W) })),
          targets: board.targets.map((t, i) => ({ color: CUBE_COLORS[i]!, x: t % W, y: Math.floor(t / W) })),
          edges: board.edges,
          ports: board.ports,
          par: options.par,
          solution,
          metrics,
        },
      };
    }
  }
  return best?.puzzle ?? null;
};
