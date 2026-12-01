/**
 * Block Down level generator (15x15, two blocks: blue + yellow, no portals).
 *
 * Method (see "game gen 2.0"):
 *  1. Start from the solved state (both blocks on their targets).
 *  2. Scramble backward with legal "pulls": a pull is only allowed when a wall/edge would stop the
 *     forward push exactly on the block's current tile, the slide lane is clear, and the player can
 *     reach the pushing tile (flood fill). The generator may place a brake wall where it needs one.
 *  3. Prune walls no slide ever stopped against, spawn the player near the centre, add decorative
 *     walls outside every lane/route the plan uses.
 *  4. Solve the finished board once (push-count BFS, ~5k states for two blocks) and keep it only if
 *     the TRUE minimum lands on the requested difficulty. Par = that minimum; the solution is the
 *     solver's route. Backward rules alone can't prevent shortcuts, so the solver is the guarantee.
 *
 * Difficulty runs 1-20; par = difficulty + 1 (difficulty 20 = 21+ pushes).
 */
import type { GeneratedPuzzle, Position } from './types';

export const BOARD_SIZE = 15;
export const MIN_DIFFICULTY = 1;
export const MAX_DIFFICULTY = 20;

export type BlockColor = 'blue' | 'yellow';
const COLORS: readonly BlockColor[] = ['blue', 'yellow'];
type MoveName = 'Up' | 'Down' | 'Left' | 'Right';
const DX = [0, 0, -1, 1];
const DY = [-1, 1, 0, 0];
const DIR_NAMES: readonly MoveName[] = ['Up', 'Down', 'Left', 'Right'];

// ------------------------------------------------------------------ difficulty settings

export type DifficultySettings = {
  difficulty: number;
  /** Accepted range for the solver-verified minimum push count. */
  parRange: [number, number];
  /** Backward pulls planned per block (the solver usually finds a slightly shorter route). */
  pullsPerBlock: [number, number];
  /** Each block must need at least this many pushes in the optimal solution. */
  minPushesEach: number;
  anchorWalls: number;
  decorWalls: number;
};

export const clampDifficulty = (d: number): number =>
  Math.min(MAX_DIFFICULTY, Math.max(MIN_DIFFICULTY, Math.round(Number.isFinite(d) ? d : MIN_DIFFICULTY)));

export const getDifficultySettings = (difficultyInput: number): DifficultySettings => {
  const d = clampDifficulty(difficultyInput);
  const par = d + 1;
  const plan = Math.max(1, Math.ceil(d / 2) + (d >= 6 ? 1 : 0));
  const hard = d >= 15;
  return {
    difficulty: d,
    parRange: d >= MAX_DIFFICULTY ? [par, par + 2] : [par, par],
    pullsPerBlock: hard ? [10, 11] : [plan, plan + (d >= 4 || d === 2 ? 1 : 0)],
    minPushesEach: Math.max(1, Math.floor(par * 0.35)),
    anchorWalls: hard ? 14 : 6 + Math.round(d * 0.6),
    decorWalls: hard ? 12 : 6 + Math.round(d * 0.5),
  };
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
  const int = (n: number) => Math.floor(next() * n);
  return { next, int };
};
type Rng = ReturnType<typeof createRng>;

// ------------------------------------------------------------------ board helpers

const N = BOARD_SIZE;
const key = (p: Position) => p.y * N + p.x;
const fromKey = (k: number): Position => ({ x: k % N, y: Math.floor(k / N) });
const step = (p: Position, d: number, n = 1): Position => ({ x: p.x + (DX[d] ?? 0) * n, y: p.y + (DY[d] ?? 0) * n });
const inBounds = (p: Position) => p.x >= 0 && p.y >= 0 && p.x < N && p.y < N;
const same = (a: Position, b: Position) => a.x === b.x && a.y === b.y;
const axisOf = (d: number) => (d < 2 ? 0 : 1);

type Blocks = Record<BlockColor, Position>;
type Board = { walls: Set<number>; blocks: Blocks };

const otherColor = (c: BlockColor): BlockColor => (c === 'blue' ? 'yellow' : 'blue');
const isOccupied = (b: Board, p: Position) =>
  !inBounds(p) || b.walls.has(key(p)) || same(b.blocks.blue, p) || same(b.blocks.yellow, p);
const stopsBlock = (b: Board, p: Position, self: BlockColor) =>
  !inBounds(p) || b.walls.has(key(p)) || same(b.blocks[otherColor(self)], p);
const slideEnd = (b: Board, from: Position, d: number, self: BlockColor): Position => {
  let cur = from;
  while (!stopsBlock(b, step(cur, d), self)) cur = step(cur, d);
  return cur;
};
const floodFrom = (b: Board, from: Position): Set<number> => {
  const seen = new Set([key(from)]);
  const queue = [from];
  for (let i = 0; i < queue.length; i++) {
    const c = queue[i]!;
    for (let d = 0; d < 4; d++) {
      const n = step(c, d);
      if (!isOccupied(b, n) && !seen.has(key(n))) {
        seen.add(key(n));
        queue.push(n);
      }
    }
  }
  return seen;
};
const walkPath = (b: Board, from: Position, to: Position): number[] | null => {
  const prev = new Map<number, { from: number; dir: number }>([[key(from), { from: -1, dir: -1 }]]);
  const queue = [from];
  for (let i = 0; i < queue.length; i++) {
    const c = queue[i]!;
    if (same(c, to)) break;
    for (let d = 0; d < 4; d++) {
      const n = step(c, d);
      if (!isOccupied(b, n) && !prev.has(key(n))) {
        prev.set(key(n), { from: key(c), dir: d });
        queue.push(n);
      }
    }
  }
  if (!prev.has(key(to))) return null;
  const dirs: number[] = [];
  for (let cur = key(to); cur !== key(from); ) {
    const link = prev.get(cur);
    if (!link) return null;
    dirs.unshift(link.dir);
    cur = link.from;
  }
  return dirs;
};

// ------------------------------------------------------------------ backward scramble (one attempt)

type PlannedPush = { color: BlockColor; from: Position; to: Position; dir: number; pusher: Position };
type Candidate = { walls: Set<number>; targets: Blocks; start: Blocks; player: Position };

const buildCandidate = (rng: Rng, settings: DifficultySettings): Candidate | null => {
  const center: Position = { x: Math.floor(N / 2), y: Math.floor(N / 2) };
  const walls = new Set<number>();
  const usedStoppers = new Set<number>();
  const protectedCells = new Set<number>([key(center)]);

  // 1. Targets: off the outer two rings, away from centre, apart from each other.
  const targets: Blocks = { blue: { x: -1, y: -1 }, yellow: { x: -1, y: -1 } };
  for (const c of COLORS) {
    let placed = false;
    for (let t = 0; t < 200 && !placed; t++) {
      const p = { x: 2 + rng.int(N - 4), y: 2 + rng.int(N - 4) };
      if (Math.abs(p.x - center.x) + Math.abs(p.y - center.y) <= 1) continue;
      if (c === 'yellow' && Math.abs(p.x - targets.blue.x) + Math.abs(p.y - targets.blue.y) < 4) continue;
      targets[c] = p;
      placed = true;
    }
    if (!placed) return null;
  }

  // 2. One backboard wall per target, clear final approach lane, scattered anchor walls.
  for (const c of COLORS) {
    const d = rng.int(4);
    walls.add(key(step(targets[c], d)));
    protectedCells.add(key(targets[c]));
    for (let dd = 0; dd < 4; dd++) if (dd !== d) protectedCells.add(key(step(targets[c], dd)));
    for (let n = 1; n <= 4; n++) protectedCells.add(key(step(targets[c], d, -n)));
  }
  for (let tries = 0; walls.size < settings.anchorWalls && tries < 2000; tries++) {
    const p = { x: rng.int(N), y: rng.int(N) };
    if (!protectedCells.has(key(p))) walls.add(key(p));
  }

  const board: Board = { walls, blocks: { blue: { ...targets.blue }, yellow: { ...targets.yellow } } };
  const plan: PlannedPush[] = []; // forward order
  const reserved = new Set<number>(protectedCells);
  const chains: Record<BlockColor, Position[]> = { blue: [{ ...targets.blue }], yellow: [{ ...targets.yellow }] };
  const order: BlockColor[] = rng.int(2) === 0 ? ['blue', 'yellow'] : ['yellow', 'blue'];

  for (const color of order) {
    const [lo, hi] = settings.pullsPerBlock;
    const goal = lo + rng.int(hi - lo + 1);
    const visited = new Set<number>([key(board.blocks[color])]);
    let lastAxis = -1;
    for (let count = 0; count < goal; count++) {
      const block = board.blocks[color];
      const nextPusher = plan[0]?.pusher ?? null;
      type Option = { d: number; start: Position; pusher: Position; stopper: Position; len: number; newWall: boolean };
      const options: Option[] = [];
      for (let d = 0; d < 4; d++) {
        if (axisOf(d) === lastAxis) continue; // must turn every push
        const stopper = step(block, d);
        let newWall = false;
        if (inBounds(stopper) && !board.walls.has(key(stopper))) {
          if (reserved.has(key(stopper)) || same(stopper, board.blocks[otherColor(color)])) continue;
          newWall = true; // place a brake here
        }
        const wallsWith = newWall ? new Set([...board.walls, key(stopper)]) : board.walls;
        const without: Board = { walls: wallsWith, blocks: { ...board.blocks, [color]: { x: -9, y: -9 } } };
        for (let n = 2; n < N; n++) {
          const start = step(block, d, -n);
          if (!inBounds(start) || isOccupied(without, start)) break;
          const pusher = step(start, d, -1);
          if (isOccupied(without, pusher)) continue;
          if (visited.has(key(start))) continue; // never revisit
          const after: Board = { walls: wallsWith, blocks: board.blocks };
          if (nextPusher && !floodFrom(after, start).has(key(nextPusher))) continue;
          // local shortcut lookahead (1-2 pushes) on this block's own path
          const pre: Board = { walls: wallsWith, blocks: { ...board.blocks, [color]: start } };
          const later = chains[color];
          const one = [0, 1, 2, 3].map((dd) => slideEnd(pre, start, dd, color));
          if (one.some((e) => later.slice(1).some((q) => same(q, e)))) continue;
          const two = one.flatMap((p1) => {
            const b1: Board = { walls: wallsWith, blocks: { ...board.blocks, [color]: p1 } };
            return [0, 1, 2, 3].map((dd) => slideEnd(b1, p1, dd, color));
          });
          if (two.some((e) => later.slice(2).some((q) => same(q, e)))) continue;
          options.push({ d, start, pusher, stopper, len: n, newWall });
        }
      }
      if (options.length === 0) return null;
      options.sort((a, b) => Number(a.newWall) - Number(b.newWall) || b.len - a.len);
      const pick = options[Math.min(options.length - 1, rng.int(Math.min(4, options.length)))]!;
      if (pick.newWall) board.walls.add(key(pick.stopper));
      if (inBounds(pick.stopper)) usedStoppers.add(key(pick.stopper));
      for (let c = pick.start; ; c = step(c, pick.d)) {
        reserved.add(key(c));
        if (same(c, block)) break;
      }
      reserved.add(key(pick.pusher));
      plan.unshift({ color, from: pick.start, to: { ...block }, dir: pick.d, pusher: pick.pusher });
      chains[color].unshift(pick.start);
      board.blocks[color] = pick.start;
      visited.add(key(pick.start));
      lastAxis = axisOf(pick.d);
    }
  }

  // 3a. Prune walls nothing stopped against.
  for (const w of [...board.walls]) if (!usedStoppers.has(w)) board.walls.delete(w);

  // 3b. Spawn the player near the centre (rings outward) with a route to the first push.
  const start: Blocks = { blue: { ...board.blocks.blue }, yellow: { ...board.blocks.yellow } };
  const firstPusher = plan[0]?.pusher;
  if (!firstPusher) return null;
  let spawn: Position | null = null;
  const startBoard: Board = { walls: board.walls, blocks: start };
  for (let r = 0; r <= center.x && !spawn; r++) {
    for (let y = center.y - r; y <= center.y + r && !spawn; y++) {
      for (let x = center.x - r; x <= center.x + r && !spawn; x++) {
        if (Math.max(Math.abs(x - center.x), Math.abs(y - center.y)) !== r) continue;
        const p = { x, y };
        if (!isOccupied(startBoard, p) && floodFrom(startBoard, p).has(key(firstPusher))) spawn = p;
      }
    }
  }
  if (!spawn) return null;

  // 3c. Decorative walls, never on any lane, pushing tile, walking route, or next to a target.
  const forbidden = new Set<number>([key(spawn)]);
  const fwd: Board = { walls: board.walls, blocks: { blue: { ...start.blue }, yellow: { ...start.yellow } } };
  let player = spawn;
  for (const p of plan) {
    const walk = walkPath(fwd, player, p.pusher);
    if (!walk) return null;
    let cur = player;
    for (const d of walk) {
      cur = step(cur, d);
      forbidden.add(key(cur));
    }
    for (let c = p.from; ; c = step(c, p.dir)) {
      forbidden.add(key(c));
      if (same(c, p.to)) break;
    }
    fwd.blocks[p.color] = p.to;
    player = p.from;
  }
  for (const c of COLORS) {
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) forbidden.add(key({ x: targets[c].x + dx, y: targets[c].y + dy }));
  }
  let placed = 0;
  for (let guard = 0; placed < settings.decorWalls && guard < 500; guard++) {
    const p = { x: rng.int(N), y: rng.int(N) };
    const cluster = [p, step(p, rng.int(4))];
    if (cluster.some((c) => !inBounds(c) || forbidden.has(key(c)) || board.walls.has(key(c)))) continue;
    for (const c of cluster) {
      board.walls.add(key(c));
      placed++;
    }
  }

  return { walls: board.walls, targets, start, player: spawn };
};

// ------------------------------------------------------------------ exact solver (push-count BFS)

export type SolverPush = { color: BlockColor; dir: number };

/**
 * Minimum number of pushes to put both blocks on their targets (walking is free).
 * Returns the optimal push sequence, or null if unsolvable. ~5k states on a 15x15 two-block board.
 */
export const solvePushes = (
  walls: Set<number>,
  targets: Blocks,
  start: Blocks,
  player: Position,
  maxDepth = 60
): SolverPush[] | null => {
  const tB = key(targets.blue);
  const tY = key(targets.yellow);
  const region = (b: number, y: number, p: number) => {
    const seen = new Uint8Array(N * N);
    seen[p] = 1;
    const stack = [p];
    let min = p;
    while (stack.length) {
      const c = stack.pop()!;
      const cx = c % N;
      const cy = Math.floor(c / N);
      for (let d = 0; d < 4; d++) {
        const nx = cx + (DX[d] ?? 0);
        const ny = cy + (DY[d] ?? 0);
        if (nx < 0 || ny < 0 || nx >= N || ny >= N) continue;
        const n = ny * N + nx;
        if (seen[n] || walls.has(n) || n === b || n === y) continue;
        seen[n] = 1;
        if (n < min) min = n;
        stack.push(n);
      }
    }
    return { seen, min };
  };
  type Node = { b: number; y: number; p: number; parent: number; color: BlockColor | null; dir: number; depth: number };
  const b0 = key(start.blue);
  const y0 = key(start.yellow);
  const p0 = key(player);
  const nodes: Node[] = [{ b: b0, y: y0, p: p0, parent: -1, color: null, dir: -1, depth: 0 }];
  const seenStates = new Set<number>([(b0 * N * N + y0) * N * N + region(b0, y0, p0).min]);
  for (let head = 0; head < nodes.length; head++) {
    const node = nodes[head]!;
    if (node.b === tB && node.y === tY) {
      const pushes: SolverPush[] = [];
      for (let i = head; i > 0; i = nodes[i]!.parent) {
        const n = nodes[i]!;
        if (n.color) pushes.unshift({ color: n.color, dir: n.dir });
      }
      return pushes;
    }
    if (node.depth >= maxDepth) continue;
    const reg = region(node.b, node.y, node.p);
    for (const color of COLORS) {
      const pos = color === 'blue' ? node.b : node.y;
      const other = color === 'blue' ? node.y : node.b;
      const px = pos % N;
      const py = Math.floor(pos / N);
      for (let d = 0; d < 4; d++) {
        const bx = px - (DX[d] ?? 0);
        const by = py - (DY[d] ?? 0);
        if (bx < 0 || by < 0 || bx >= N || by >= N || !reg.seen[by * N + bx]) continue;
        let cx = px;
        let cy = py;
        for (;;) {
          const nx = cx + (DX[d] ?? 0);
          const ny = cy + (DY[d] ?? 0);
          if (nx < 0 || ny < 0 || nx >= N || ny >= N) break;
          const m = ny * N + nx;
          if (walls.has(m) || m === other) break;
          cx = nx;
          cy = ny;
        }
        if (cx === px && cy === py) continue;
        const moved = cy * N + cx;
        const nb = color === 'blue' ? moved : node.b;
        const ny2 = color === 'yellow' ? moved : node.y;
        const k = (nb * N * N + ny2) * N * N + region(nb, ny2, pos).min;
        if (seenStates.has(k)) continue;
        seenStates.add(k);
        nodes.push({ b: nb, y: ny2, p: pos, parent: head, color, dir: d, depth: node.depth + 1 });
      }
    }
  }
  return null;
};

/** Expand an optimal push list into exact arrow-key moves (shortest walks between pushes). */
const pushesToMoves = (walls: Set<number>, start: Blocks, player: Position, pushes: SolverPush[]): MoveName[] | null => {
  const board: Board = { walls, blocks: { blue: { ...start.blue }, yellow: { ...start.yellow } } };
  let p = player;
  const moves: MoveName[] = [];
  for (const push of pushes) {
    const block = board.blocks[push.color];
    const walk = walkPath(board, p, step(block, push.dir, -1));
    if (!walk) return null;
    for (const d of walk) moves.push(DIR_NAMES[d]!);
    moves.push(DIR_NAMES[push.dir]!);
    const from = { ...block };
    board.blocks[push.color] = slideEnd(board, block, push.dir, push.color);
    p = from;
  }
  return moves;
};

// ------------------------------------------------------------------ public API

export type GenerateOptions = {
  seed?: number;
  /** Wall-clock budget. Hard levels (15+) can take 1-4 minutes; easy ones a few seconds. */
  timeBudgetMs?: number;
  /** Stop after this many accepted candidates and return the best-scoring one. */
  maxAccepted?: number;
};

export type GenerateResult = {
  /** Puzzle whose verified par is inside the difficulty's range, or null if none was found in budget. */
  puzzle: GeneratedPuzzle | null;
  /** Closest verified puzzle found (par nearest the target), usable as a fallback. */
  closest: GeneratedPuzzle | null;
  attempts: number;
  elapsedMs: number;
};

const toPuzzle = (c: Candidate, pushes: SolverPush[], moves: MoveName[]): GeneratedPuzzle => ({
  width: N,
  height: N,
  player: c.player,
  walls: [...c.walls].sort((a, b) => a - b).map(fromKey),
  blocks: COLORS.map((color, i) => ({ id: `b_${color}_${i}`, color, x: c.start[color].x, y: c.start[color].y })),
  targets: COLORS.map((color, i) => ({ id: `t_${color}_${i}`, color, x: c.targets[color].x, y: c.targets[color].y })),
  portals: [],
  solutionMoves: moves,
  par: pushes.length,
});

/**
 * Generate a verified puzzle for `difficulty` (1-20). Deterministic for a given seed and budget.
 * Prefers puzzles where the two blocks interact and there's less walking.
 */
export const generateBlockDownLevel = (difficulty: number, options: GenerateOptions = {}): GenerateResult => {
  const settings = getDifficultySettings(difficulty);
  const rng = createRng(options.seed ?? Date.now());
  const budget = options.timeBudgetMs ?? 20000;
  const maxAccepted = options.maxAccepted ?? 1;
  const started = Date.now();
  const [lo, hi] = settings.parRange;
  let best: { puzzle: GeneratedPuzzle; score: number } | null = null;
  let closest: { puzzle: GeneratedPuzzle; gap: number } | null = null;
  let accepted = 0;
  let attempts = 0;

  while (Date.now() - started < budget && accepted < maxAccepted) {
    attempts++;
    const cand = buildCandidate(rng, settings);
    if (!cand) continue;
    const pushes = solvePushes(cand.walls, cand.targets, cand.start, cand.player);
    if (!pushes || pushes.length === 0) continue;
    const moves = pushesToMoves(cand.walls, cand.start, cand.player, pushes);
    if (!moves) continue;
    const par = pushes.length;
    const puzzle = toPuzzle(cand, pushes, moves);
    const gap = par < lo ? lo - par : par > hi ? par - hi : 0;
    if (!closest || gap < closest.gap) closest = { puzzle, gap };
    const perBlock = COLORS.map((c) => pushes.filter((p) => p.color === c).length);
    if (gap !== 0 || Math.min(...perBlock) < settings.minPushesEach) continue;
    let switches = 0;
    for (let i = 1; i < pushes.length; i++) if (pushes[i]!.color !== pushes[i - 1]!.color) switches++;
    const score = switches * 6 - (moves.length - par) * 0.15;
    accepted++;
    if (!best || score > best.score) best = { puzzle, score };
  }

  return {
    puzzle: best?.puzzle ?? null,
    closest: best?.puzzle ?? closest?.puzzle ?? null,
    attempts,
    elapsedMs: Date.now() - started,
  };
};
