import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { LaunchDir, LaunchMove, Position, PublicPuzzle } from '../../shared/types';
import { DIRS, DX, DY, boardFromPuzzle, cellsFromPuzzle, isSolved, launch, slideStop, toPosition } from '../../shared/launchRules';
import type { BoardCube, BoardGhost } from '../components/SpaceBoard';
import { playDock, playImpact, playLatch, playLost, playRewind, playStuck, playThrust, playUndock } from '../utils/audio';

const DRIFT_MS = 1000;
const slideMsFor = (dist: number) => Math.min(520, 90 + 60 * dist);

/** Free tile nearest the centre: where the tug drone waits before latching onto a cell. */
const robotHome = (p: PublicPuzzle): Position => {
  const taken = new Set([...p.walls, ...p.blocks].map((c) => `${c.x},${c.y}`));
  let best: Position = { x: 0, y: 0 };
  let bestD = Infinity;
  for (let y = 0; y < p.height; y++)
    for (let x = 0; x < p.width; x++) {
      if (taken.has(`${x},${y}`)) continue;
      const d = Math.abs(x - (p.width - 1) / 2) + Math.abs(y - (p.height - 1) / 2) + (x + y) * 0.01;
      if (d < bestD) {
        bestD = d;
        best = { x, y };
      }
    }
  return best;
};

export type PlayStatus = 'playing' | 'solved' | 'lost';

export type LaunchPlay = ReturnType<typeof useLaunchPlay>;

/**
 * One run of a launch puzzle on the client. Movement comes from shared/launchRules, the same code
 * the server replays to verify a solve.
 */
export const useLaunchPlay = (
  puzzle: PublicPuzzle,
  handlers: { onSolved?: (moves: LaunchMove[]) => void; onLost?: () => void; onLaunch?: () => void } = {}
) => {
  const board = useMemo(() => boardFromPuzzle(puzzle), [puzzle]);
  const start = useMemo(() => cellsFromPuzzle(puzzle), [puzzle]);
  const home = useMemo(() => robotHome(puzzle), [puzzle]);

  const [cells, setCells] = useState<number[]>(start);
  const [moves, setMoves] = useState<LaunchMove[]>([]);
  const [history, setHistory] = useState<number[][]>([]);
  const [selected, setSelected] = useState(-1);
  const [status, setStatus] = useState<PlayStatus>('playing');
  const [slideMs, setSlideMs] = useState(0);
  const [robotMs, setRobotMs] = useState(0);
  const [drift, setDrift] = useState<{ cube: number; to: Position } | null>(null);
  const busy = useRef(false);
  const queued = useRef<{ dir: LaunchDir; startCell?: Position | undefined } | null>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  // Latest values for timer and event callbacks (synced after each render).
  const state = useRef({ cells, moves, selected, status, history });
  const handlersRef = useRef(handlers);
  useLayoutEffect(() => {
    state.current = { cells, moves, selected, status, history };
    handlersRef.current = handlers;
  });

  const later = (ms: number, fn: () => void) => {
    timers.current.push(setTimeout(fn, ms));
  };
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const restart = useCallback(() => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
    busy.current = false;
    queued.current = null;
    setCells(start);
    setMoves([]);
    setHistory([]);
    setSelected(-1);
    setStatus('playing');
    setDrift(null);
    setSlideMs(0);
    setRobotMs(0);
  }, [start]);


  /** Latch the tug onto cell `i`. Returns a hint for the player. */
  const select = useCallback((i: number): string | null => {
    if (busy.current || state.current.status !== 'playing' || i < 0 || i >= state.current.cells.length) return null;
    setRobotMs(220);
    setSelected(i);
    playLatch();
    return 'Swipe, use an arrow key, or tap a marker to launch.';
  }, []);

  const cycleSelection = useCallback((): string | null => {
    const { selected: s, cells: c } = state.current;
    return select((s + 1) % c.length);
  }, [select]);

  const launchDirRef = useRef<(dir: LaunchDir, startCell?: Position) => string | null>(() => null);

  /** Launch the selected cell, or the cell under `startCell` when swiping directly on a block. */
  const launchDir = useCallback(
    (dir: LaunchDir, startCell?: Position): string | null => {
      const { cells: c, moves: m, selected: s, status: st } = state.current;
      if (st !== 'playing') return null;
      if (busy.current) {
        queued.current = { dir, startCell }; // queue one input during a slide instead of dropping it
        return null;
      }
      const hit = startCell ? c.indexOf(startCell.y * board.width + startCell.x) : -1;
      const target = hit >= 0 ? hit : s;
      if (target < 0) return 'Tap a block first.';
      if (target !== s) {
        setSelected(target);
        state.current.selected = target;
      }
      const move: LaunchMove = { block: target, dir };
      const r = launch(board, c, move);
      if (r.kind === 'stuck') {
        if (target !== s) setRobotMs(220);
        playStuck();
        return "Something's right there: that block can't move that way.";
      }
      handlersRef.current.onLaunch?.();
      // Launching a docked block back out releases the port's clamps first.
      if (c[target] === board.targets[target]) playUndock();
      if (r.kind === 'flewOff') {
        const from = toPosition(c[target]!, board.width);
        const d = DIRS.indexOf(dir);
        busy.current = true;
        queued.current = null;
        setSlideMs(DRIFT_MS);
        setRobotMs(DRIFT_MS);
        setDrift({ cube: target, to: { x: from.x + DX[d]! * (board.width + 4), y: from.y + DY[d]! * (board.height + 4) } });
        setMoves([...m, move]);
        playThrust(DRIFT_MS * 0.5);
        later(DRIFT_MS * 0.4, playLost);
        later(DRIFT_MS, () => {
          busy.current = false;
          setStatus('lost');
          handlersRef.current.onLost?.();
        });
        return null;
      }
      const a = toPosition(r.from, board.width);
      const b = toPosition(r.to, board.width);
      const dist = Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
      const ms = slideMsFor(dist);
      const nextMoves = [...m, move];
      busy.current = true;
      setSlideMs(ms);
      setRobotMs(ms);
      setHistory((h) => [...h, c]);
      setCells(r.cells);
      setMoves(nextMoves);
      playThrust(ms);
      later(ms, () => {
        busy.current = false;
        setSlideMs(0);
        // Caught by its own port: the docking clamps. Otherwise it hit an asteroid or a block.
        if (r.to === board.targets[target]) playDock(r.cells.filter((cell, i) => cell === board.targets[i]).length - 1);
        else playImpact();
        if (isSolved(board, r.cells)) {
          setStatus('solved');
          handlersRef.current.onSolved?.(nextMoves);
          return;
        }
        const q = queued.current;
        queued.current = null;
        if (q) launchDirRef.current(q.dir, q.startCell);
      });
      return null;
    },
    [board]
  );
  useEffect(() => {
    launchDirRef.current = launchDir;
  }, [launchDir]);

  const undo = useCallback(() => {
    const { status: st, history: h, moves: m } = state.current;
    if (busy.current || st !== 'playing' || h.length === 0) return;
    setCells(h[h.length - 1]!);
    setHistory(h.slice(0, -1));
    setMoves(m.slice(0, -1));
    setSlideMs(0);
    playRewind();
  }, []);

  /** Tap on the board: a cell selects it, a landing marker launches toward it. */
  const tapCell = useCallback(
    (x: number, y: number): string | null => {
      const { cells: c, selected: s } = state.current;
      const cell = y * board.width + x;
      const i = c.indexOf(cell);
      if (i >= 0) return select(i);
      if (s < 0) return 'Tap a block and the tug latches on.';
      for (let d = 0; d < 4; d++) {
        if (slideStop(board, c, s, d) === cell) return launchDir(DIRS[d]!);
      }
      return null;
    },
    [board, launchDir, select]
  );

  /** Replay a solution from the start (used by "Show solution"). */
  const playback = useCallback(
    (solution: readonly LaunchMove[]) => {
      restart();
      let t = 400;
      for (const mv of solution) {
        later(t, () => select(mv.block));
        later(t + 360, () => launchDirRef.current(mv.dir));
        t += 1000;
      }
    },
    [restart, select]
  );

  const view = useMemo(() => {
    const cubes: BoardCube[] = puzzle.blocks.map((b, i) => {
      const p = toPosition(cells[i]!, board.width);
      return {
        color: b.color,
        x: p.x,
        y: p.y,
        home: cells[i] === board.targets[i],
        driftTo: drift?.cube === i ? drift.to : undefined,
        slideMs,
      };
    });
    const ghosts: BoardGhost[] = [];
    if (selected >= 0 && status === 'playing' && !drift) {
      const here = toPosition(cells[selected]!, board.width);
      for (let d = 0; d < 4; d++) {
        const stop = slideStop(board, cells, selected, d);
        const color = puzzle.blocks[selected]!.color;
        if (stop === -1) {
          const nx = here.x + DX[d]!;
          const ny = here.y + DY[d]!;
          if (nx >= 0 && ny >= 0 && nx < board.width && ny < board.height) ghosts.push({ x: nx, y: ny, dir: DIRS[d]!, kind: 'off', color });
        } else if (stop !== cells[selected]) {
          const p = toPosition(stop, board.width);
          ghosts.push({ x: p.x, y: p.y, dir: DIRS[d]!, kind: 'land', color });
        }
      }
    }
    const riding = selected >= 0;
    const robotPos = drift ? drift.to : riding ? toPosition(cells[selected]!, board.width) : home;
    return {
      cubes,
      ghosts,
      robot: { ...robotPos, riding, drifting: Boolean(drift), moveMs: robotMs, thrusting: riding && slideMs > 0 },
      onBeacons: cells.filter((c, i) => c === board.targets[i]).length,
    };
  }, [puzzle, board, cells, selected, status, drift, slideMs, robotMs, home]);

  return {
    ...view,
    selected,
    status,
    launches: moves.length,
    canUndo: history.length > 0 && status === 'playing',
    select,
    cycleSelection,
    launchDir,
    tapCell,
    undo,
    restart,
    playback,
  };
};
