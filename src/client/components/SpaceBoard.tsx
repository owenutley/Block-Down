import { memo, useRef, type CSSProperties, type PointerEvent } from 'react';
import type { CubeColor, LaunchDir, Position } from '../../shared/types';

export type BoardCube = {
  color: CubeColor;
  x: number;
  y: number;
  home: boolean;
  /** Set while the cube drifts off into space: where it is heading (off the board). */
  driftTo?: Position | undefined;
  slideMs?: number | undefined;
  /** Fade the cube out (over slideMs). Used by the splash demo loop. */
  hidden?: boolean | undefined;
};

export type BoardGhost = { x: number; y: number; dir: LaunchDir; kind: 'land' | 'off'; color: CubeColor };

export type SpaceBoardProps = {
  width: number;
  height: number;
  walls: readonly Position[];
  targets: readonly { color: CubeColor; x: number; y: number }[];
  cubes: readonly BoardCube[];
  selected: number;
  /** The tug drone. `thrusting` while it pushes a cell across the board. */
  robot: { x: number; y: number; riding: boolean; drifting?: boolean | undefined; moveMs?: number | undefined; thrusting?: boolean | undefined; hidden?: boolean | undefined };
  ghosts?: readonly BoardGhost[] | undefined;
  onCellTap?: ((x: number, y: number) => void) | undefined;
  onSwipe?: ((dir: LaunchDir) => void) | undefined;
  label?: string | undefined;
  className?: string | undefined;
};

const ARROW: Record<LaunchDir, string> = { Up: '▲', Down: '▼', Left: '◀', Right: '▶' };
const ROCK_SHAPES = [
  '46% 54% 42% 58% / 52% 44% 56% 48%',
  '58% 42% 55% 45% / 45% 57% 43% 55%',
  '40% 60% 50% 50% / 60% 40% 60% 40%',
  '52% 48% 61% 39% / 41% 52% 48% 59%',
];

/** The tug drone that latches onto fuel cells (pixel art, 16x16). The flame shows while thrusting. */
export const RobotSprite = memo(() => (
  <svg viewBox="0 0 16 16" shapeRendering="crispEdges" aria-hidden="true">
    <g className="tug-flame">
      <rect x="6" y="13" width="4" height="1" fill="#ffc23d" />
      <rect x="7" y="14" width="2" height="2" fill="#ff7a3d" />
    </g>
    <rect x="7" y="1" width="2" height="2" fill="#8193a6" />
    <rect x="7" y="0" width="2" height="1" fill="#ffc23d" />
    <rect x="4" y="3" width="8" height="1" fill="#e9eef5" />
    <rect x="3" y="4" width="10" height="7" fill="#cfd8e3" />
    <rect x="3" y="10" width="10" height="2" fill="#8fa0b3" />
    <rect x="5" y="5" width="6" height="3" fill="#0b2233" />
    <rect x="6" y="6" width="1" height="1" fill="#3fd8ff" />
    <rect x="9" y="6" width="1" height="1" fill="#3fd8ff" />
    <rect x="1" y="6" width="2" height="4" fill="#6d7d8f" />
    <rect x="13" y="6" width="2" height="4" fill="#6d7d8f" />
    <rect x="1" y="7" width="1" height="1" fill="#ffc23d" />
    <rect x="14" y="7" width="1" height="1" fill="#ffc23d" />
    <rect x="4" y="12" width="1" height="2" fill="#6d7d8f" />
    <rect x="11" y="12" width="1" height="2" fill="#6d7d8f" />
  </svg>
));
RobotSprite.displayName = 'RobotSprite';

export const SpaceBoard = memo((props: SpaceBoardProps) => {
  const { width: W, height: H, walls, targets, cubes, selected, robot, ghosts = [], onCellTap, onSwipe, label, className } = props;
  const boardRef = useRef<HTMLDivElement>(null);
  const down = useRef<{ x: number; y: number } | null>(null);
  const at = (x: number, y: number): CSSProperties => ({
    left: `${(x * 100) / W}%`,
    top: `${(y * 100) / H}%`,
    width: `${100 / W}%`,
    height: `${100 / H}%`,
  });

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    down.current = { x: e.clientX, y: e.clientY };
  };
  const onPointerUp = (e: PointerEvent<HTMLDivElement>) => {
    const start = down.current;
    down.current = null;
    if (!start || !boardRef.current) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    if (Math.hypot(dx, dy) > 24) {
      onSwipe?.(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'Right' : 'Left') : dy > 0 ? 'Down' : 'Up');
      return;
    }
    const r = boardRef.current.getBoundingClientRect();
    const x = Math.floor(((e.clientX - r.left) / r.width) * W);
    const y = Math.floor(((e.clientY - r.top) / r.height) * H);
    if (x >= 0 && y >= 0 && x < W && y < H) onCellTap?.(x, y);
  };

  const interactive = Boolean(onCellTap || onSwipe);
  return (
    <div
      ref={boardRef}
      className={`space-board${className ? ` ${className}` : ''}`}
      style={{ aspectRatio: `${W} / ${H}` }}
      role={interactive ? 'application' : 'img'}
      aria-label={label}
      onPointerDown={interactive ? onPointerDown : undefined}
      onPointerUp={interactive ? onPointerUp : undefined}
    >
      <div className="sb-grid" style={{ backgroundSize: `${100 / W}% ${100 / H}%` }} />
      {walls.map((w) => (
        <div key={`r${w.x},${w.y}`} className="sb-cell sb-rock" style={at(w.x, w.y)}>
          <div style={{ borderRadius: ROCK_SHAPES[(w.x * 7 + w.y * 3) % 4], transform: `rotate(${(w.x * 37 + w.y * 53) % 360}deg)` }} />
        </div>
      ))}
      {targets.map((t) => {
        const docked = cubes.some((c) => c.home && c.color === t.color && c.x === t.x && c.y === t.y);
        return (
          <div key={`t${t.color}`} className={`sb-cell sb-port c-${t.color}${docked ? ' is-docked' : ''}`} style={at(t.x, t.y)}>
            <i />
            <b className="n" />
            <b className="e" />
            <b className="s" />
            <b className="w" />
          </div>
        );
      })}
      {ghosts.map((g) => (
        <div key={`g${g.dir}`} className={`sb-cell sb-ghost ${g.kind === 'off' ? 'is-off' : `c-${g.color}`}`} style={at(g.x, g.y)}>
          <div>{g.kind === 'off' ? '✕' : ARROW[g.dir]}</div>
        </div>
      ))}
      {cubes.map((c, i) => {
        const pos = c.driftTo ?? c;
        return (
          <div
            key={`c${i}`}
            className={`sb-cell sb-cube c-${c.color}${i === selected ? ' is-sel' : ''}${c.home ? ' is-home' : ''}${c.driftTo ? ' is-lost' : ''}${c.hidden ? ' is-hidden' : ''}`}
            style={{ ...at(pos.x, pos.y), transitionDuration: `${c.slideMs ?? 0}ms` }}
          >
            <div>
              <i />
            </div>
          </div>
        );
      })}
      <div
        className={`sb-cell sb-robot${robot.riding ? ' is-riding' : ''}${robot.drifting ? ' is-lost' : ''}${robot.thrusting ? ' is-thrusting' : ''}${robot.hidden ? ' is-hidden' : ''}`}
        style={{ ...at(robot.x, robot.y), transitionDuration: `${robot.moveMs ?? 0}ms` }}
      >
        <RobotSprite />
      </div>
    </div>
  );
});
SpaceBoard.displayName = 'SpaceBoard';
