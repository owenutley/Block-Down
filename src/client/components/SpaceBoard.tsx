import { memo, useMemo, useRef, type CSSProperties, type PointerEvent } from 'react';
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

export type BoardTheme = 'space' | 'green';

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
  onSwipe?: ((dir: LaunchDir, startCell?: Position) => void) | undefined;
  label?: string | undefined;
  className?: string | undefined;
  theme?: BoardTheme | undefined;
};

const ARROW: Record<LaunchDir, string> = { Up: '▲', Down: '▼', Left: '◀', Right: '▶' };

/** Same rock palette as AsteroidSprite so board obstacles and the rocket perch match. */
const ROCK_PALETTE: Record<string, string> = {
  H: '#c2b5a6',
  L: '#a89a8c',
  M: '#6e6258',
  D: '#3d342e',
  C: '#2c241f',
};

const ROCK_VARIANTS: readonly (readonly string[])[] = [
  [
    '.....HHHHHH.....',
    '...HHLLLLLLHH...',
    '..HLLLMMMMLLLH..',
    '.HLLMMCCMMMLLMD.',
    '.LLMMCCCCMMMMLD.',
    'HLLMMMCCMMMMMMDD',
    'LLMMMMMMMMMMMMDD',
    'LMMMMMDDMMMMCCMD',
    'LMMMMDDDMMMMCCMD',
    'MMMMDDDDMMMMMMDD',
    '.MMMDDDDDDDDDDD.',
    '.MMDDDCCDDDDDDD.',
    '..DDDDCCDDDDDD..',
    '...DDDDDDDDDD...',
    '.....DDDDDD.....',
    '................',
  ],
  [
    '....HHHHHHH.....',
    '..HHLLLLLLLMH...',
    '.HLLLLMMMMMMMD..',
    '.LLMMCCMMMMMMMD.',
    'HLLMMCCMMMMMMMMD',
    'LLMMMMMMMMCCMMMD',
    'LMMMMMDDMMCCMMMD',
    'LMMMMDDDMMMMMMDD',
    'MMMMDDDDMMMMMMMD',
    'MMMCCDDDDDMMMMDD',
    'MMCCCCDDDDDDDDD.',
    '.MMCCDDDDDDDDDD.',
    '..DDDDDDDDDDDD..',
    '...DDDDDDDDDD...',
    '.....DDDDDD.....',
    '................',
  ],
  [
    '......HHHHH.....',
    '...HHHLLLLLLH...',
    '..HLLLMMMMMLLH..',
    '.HLLMMMMMMMMMLD.',
    '.LLMMCCMMMMMMLMD',
    'HLLMMCCMMMMMMMDD',
    'LLMMMMMMCCMMMMDD',
    'LMMMMMMMCCMMMMDD',
    'LMMMDDMMMMMMMDDD',
    'MMMMDDDMMCCMMDDD',
    '.MMDDDDMMCCDDDD.',
    '.MDDDDDDDDDDDDD.',
    '..DDDDDDDDDDDD..',
    '....DDDDDDDDD...',
    '......DDDDD.....',
    '................',
  ],
  [
    '...HHHHHH.......',
    '..HLLLLLLHHH....',
    '.HLLMMMMLLLLH...',
    '.LLMMMMCCMMMLD..',
    'HLLMMMMCCMMMMMD.',
    'LLMMMMMMMMMMMMDD',
    'LMMCCMMMMMDDMMDD',
    'LMMCCMMMMDDDMMDD',
    'MMMMMMMMDDDDMMDD',
    '.MMMMMDDDDCCMMDD',
    '.MMMDDDDDDCCDDD.',
    '..DDDDDDDDDDDD..',
    '...DDDDDDDDDD...',
    '....DDDDDDDD....',
    '......DDDD......',
    '................',
  ],
];

type PixelRun = { x: number; y: number; w: number; fill: string };

const compileRuns = (rows: readonly string[], palette: Record<string, string>): PixelRun[] =>
  rows.flatMap((row, y) => {
    const runs: PixelRun[] = [];
    let x = 0;
    while (x < row.length) {
      const ch = row[x] ?? '.';
      let end = x + 1;
      while (end < row.length && row[end] === ch) end++;
      const fill = palette[ch];
      if (fill) runs.push({ x, y, w: end - x, fill });
      x = end;
    }
    return runs;
  });

const ROCK_RUNS = ROCK_VARIANTS.map((rows) => compileRuns(rows, ROCK_PALETTE));

/** Green Planet crystal-flora obstacles (16x16, 4 variants). */
const GREEN_PALETTE: Record<string, string> = {
  C: '#9ef7c8',
  L: '#7ef29d',
  G: '#2eb872',
  M: '#1b6647',
  D: '#0f3b28',
  B: '#1d6f8a',
};

const GREEN_VARIANTS: readonly (readonly string[])[] = [
  [
    '.......CC.......',
    '......CLLC......',
    '.....CLGGLC.....',
    '....CGGGGGGC....',
    '..CCGGGGGGGGCC..',
    '.CLLGGGGGGGGLLC.',
    '.LGGGGMMMMGGGGL.',
    'CGGGMMMMMMMMGGGC',
    'GGGMMMMMMMMMMGGG',
    'GMMDDDDDDDDDDMMG',
    'MMMDDDDDDDDDDMMM',
    '.MMDDDDCCDDDDMM.',
    '.DDDDCCCCCCDDDD.',
    '..DDDDDDDDDDDD..',
    '....DDDDDDDD....',
    '................',
  ],
  [
    '....CC....CC....',
    '...CLLC..CLLC...',
    '...CGGC..CGGC...',
    '..CGGGGCCGGGGC..',
    '..GGGGGGGGGGGG..',
    '.CGGMMMMMMMMGGC.',
    '.GGMMMMMMMMMMGG.',
    'GGGMMMCCCCMMMGGG',
    'GGMMMMCCCCMMMMGG',
    'MMDDDDDDDDDDDDMM',
    'MMDDDDDDDDDDDDMM',
    '.DDDDDDDDDDDDDD.',
    '..DDDDDDDDDDDD..',
    '...DDDDDDDDDD...',
    '.....DDDDDD.....',
    '................',
  ],
  [
    '......CCCC......',
    '....CCLLLLCC....',
    '...CLLGGGGLLC...',
    '..CGGGGGGGGGGC..',
    '.CGGGMMMMMMGGGC.',
    '.GGMMMMMMMMMMGG.',
    'CGGMMBBBBBBMMGGC',
    'GGGMMBCCCCBMMGGG',
    'GGGMMBBBBBBMMGGG',
    'MMMMDDDDDDDDMMMM',
    '.MMMDDDDDDDDMMM.',
    '.DDDDDDDDDDDDDD.',
    '..DDDDDDDDDDDD..',
    '....DDDDDDDD....',
    '................',
    '................',
  ],
  [
    '.....CCCCCC.....',
    '...CCLLLLLLCC...',
    '..CLLGGGGGGLLC..',
    '.CGGGGMMMMGGGGC.',
    '.GGGMMMMMMMMGGG.',
    'CGGMMCCCCCCMMGGC',
    'GGMMMCCCCCCMMMGG',
    'GGMMMMMMMMMMMMGG',
    'MMMDDDDDDDDDDMMM',
    '.MMDDDDCCDDDDMM.',
    '.DDDDCCCCCCDDDD.',
    '..DDDDDDDDDDDD..',
    '...DDDDDDDDDD...',
    '....DDDDDDDD....',
    '................',
    '................',
  ],
];

const GREEN_RUNS = GREEN_VARIANTS.map((rows) => compileRuns(rows, GREEN_PALETTE));

/** Pixel-art obstacle (16x16, 4 variants; asteroid rock in space, crystal flora on Green Planet). */
export const RockSprite = memo(({ variant = 0, theme = 'space' }: { variant?: number; theme?: BoardTheme }) => {
  const runs = theme === 'green' ? GREEN_RUNS[variant]! : ROCK_RUNS[variant]!;
  return (
    <svg viewBox="0 0 16 16" shapeRendering="crispEdges" aria-hidden="true">
      {runs.map((r) => (
        <rect key={`${r.x}-${r.y}`} x={r.x} y={r.y} width={r.w} height={1} fill={r.fill} />
      ))}
    </svg>
  );
});
RockSprite.displayName = 'RockSprite';

/** Pixel-art Green Planet bio-sample capsule (16x16), using currentColor for the glowing specimen. */
export const SamplePodSprite = memo(() => (
  <svg viewBox="0 0 16 16" shapeRendering="crispEdges" aria-hidden="true">
    {/* top brass cap & handle */}
    <rect x="6" y="1" width="4" height="1" fill="#e5c158" />
    <rect x="4" y="2" width="8" height="2" fill="#b88b32" />
    <rect x="5" y="2" width="6" height="1" fill="#f3d678" />
    {/* glass & moss-trimmed capsule body */}
    <rect x="3" y="4" width="10" height="8" fill="#174534" />
    <rect x="2" y="5" width="12" height="6" fill="#174534" />
    <rect x="4" y="4" width="8" height="8" fill="#081c14" />
    {/* glowing bio-specimen core */}
    <g className="sb-cube-core">
      <rect x="5" y="5" width="6" height="6" fill="currentColor" />
      <rect x="6" y="4" width="4" height="1" fill="currentColor" fillOpacity="0.75" />
      <rect x="5" y="5" width="2" height="2" fill="#ffffff" fillOpacity="0.65" />
      <rect x="5" y="10" width="6" height="1" fill="#000000" fillOpacity="0.25" />
    </g>
    {/* glass highlight & bottom brass base */}
    <rect x="3" y="5" width="1" height="5" fill="#9ef7c8" fillOpacity="0.35" />
    <rect x="4" y="12" width="8" height="2" fill="#8f6a24" />
    <rect x="5" y="14" width="6" height="1" fill="#5e4314" />
  </svg>
));
SamplePodSprite.displayName = 'SamplePodSprite';

/** Pixel-art Green Planet bio-extractor pad (16x16) with moss-trimmed clamps that lock inward when docked. */
export const ExtractorPortSprite = memo(() => (
  <svg viewBox="0 0 16 16" shapeRendering="crispEdges" aria-hidden="true">
    {/* mossy stone ring */}
    <rect x="3" y="2" width="10" height="12" fill="#1b5941" />
    <rect x="2" y="3" width="12" height="10" fill="#1b5941" />
    <rect x="3" y="3" width="10" height="10" fill="#0f3627" />
    <rect x="4" y="4" width="8" height="8" fill="#071b13" />
    {/* pulsing bio-intake pad */}
    <g className="sb-port-pad">
      <rect x="5" y="5" width="6" height="6" fill="currentColor" fillOpacity="0.35" />
      <rect x="6" y="6" width="4" height="4" fill="currentColor" fillOpacity="0.85" />
      <rect x="7" y="7" width="2" height="2" fill="#ffffff" fillOpacity="0.7" />
    </g>
    {/* 4 clamps that slide inward on .is-docked */}
    <rect className="n" x="6" y="0" width="4" height="2" fill="currentColor" />
    <rect className="s" x="6" y="14" width="4" height="2" fill="currentColor" />
    <rect className="w" x="0" y="6" width="2" height="4" fill="currentColor" />
    <rect className="e" x="14" y="6" width="2" height="4" fill="currentColor" />
  </svg>
));
ExtractorPortSprite.displayName = 'ExtractorPortSprite';

/** Pixel-art fuel canister (16x16), using currentColor for the glowing core. */
export const CubeSprite = memo(() => (
  <svg viewBox="0 0 16 16" shapeRendering="crispEdges" aria-hidden="true">
    {/* outer metallic casing */}
    <rect x="3" y="1" width="10" height="1" fill="#e9eef5" />
    <rect x="2" y="2" width="12" height="12" fill="#cfd8e3" />
    <rect x="3" y="14" width="10" height="1" fill="#6d7d8f" />
    {/* right/bottom metallic shading */}
    <rect x="12" y="2" width="2" height="12" fill="#8fa0b3" />
    <rect x="2" y="13" width="12" height="1" fill="#8fa0b3" />
    {/* top and bottom end-cap bands */}
    <rect x="4" y="2" width="8" height="1" fill="#3a4a66" />
    <rect x="4" y="13" width="8" height="1" fill="#3a4a66" />
    {/* dark window recess */}
    <rect x="4" y="4" width="8" height="8" fill="#0b1222" />
    {/* glowing fuel core */}
    <g className="sb-cube-core">
      <rect x="5" y="5" width="6" height="6" fill="currentColor" />
      <rect x="5" y="5" width="2" height="2" fill="#ffffff" fillOpacity="0.6" />
      <rect x="5" y="10" width="6" height="1" fill="#000000" fillOpacity="0.25" />
    </g>
  </svg>
));
CubeSprite.displayName = 'CubeSprite';

/** Pixel-art docking port socket (16x16) with 4 clamps that lock inward when docked. */
export const PortSprite = memo(() => (
  <svg viewBox="0 0 16 16" shapeRendering="crispEdges" aria-hidden="true">
    {/* socket bezel */}
    <rect x="3" y="2" width="10" height="12" fill="#3a4a66" />
    <rect x="2" y="3" width="12" height="10" fill="#3a4a66" />
    <rect x="3" y="3" width="10" height="10" fill="#1c2740" />
    <rect x="4" y="4" width="8" height="8" fill="#0b1222" />
    {/* pulsing intake pad */}
    <g className="sb-port-pad">
      <rect x="5" y="5" width="6" height="6" fill="currentColor" fillOpacity="0.35" />
      <rect x="6" y="6" width="4" height="4" fill="currentColor" fillOpacity="0.8" />
      <rect x="7" y="7" width="2" height="2" fill="#ffffff" fillOpacity="0.65" />
    </g>
    {/* 4 clamps that slide inward on .is-docked */}
    <rect className="n" x="6" y="0" width="4" height="2" fill="currentColor" />
    <rect className="s" x="6" y="14" width="4" height="2" fill="currentColor" />
    <rect className="w" x="0" y="6" width="2" height="4" fill="currentColor" />
    <rect className="e" x="14" y="6" width="2" height="4" fill="currentColor" />
  </svg>
));
PortSprite.displayName = 'PortSprite';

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
  const { width: W, height: H, walls, targets, cubes, selected, robot, ghosts = [], onCellTap, onSwipe, label, className, theme = 'space' } = props;
  const boardRef = useRef<HTMLDivElement>(null);
  const down = useRef<{ x: number; y: number; cell?: Position | undefined } | null>(null);
  const at = (x: number, y: number): CSSProperties => ({
    left: `${(x * 100) / W}%`,
    top: `${(y * 100) / H}%`,
    width: `${100 / W}%`,
    height: `${100 / H}%`,
  });
  const slideAt = (x: number, y: number): CSSProperties => ({
    left: 0,
    top: 0,
    width: `${100 / W}%`,
    height: `${100 / H}%`,
    transform: `translate3d(${x * 100}%, ${y * 100}%, 0)`,
  });

  const cellAt = (clientX: number, clientY: number): Position | undefined => {
    const r = boardRef.current?.getBoundingClientRect();
    if (!r) return undefined;
    const x = Math.floor(((clientX - r.left) / r.width) * W);
    const y = Math.floor(((clientY - r.top) / r.height) * H);
    return x >= 0 && y >= 0 && x < W && y < H ? { x, y } : undefined;
  };

  const wallNodes = useMemo(
    () =>
      walls.map((w) => (
        <div
          key={`r${w.x},${w.y}`}
          className="sb-cell sb-rock"
          style={{ left: `${(w.x * 100) / W}%`, top: `${(w.y * 100) / H}%`, width: `${100 / W}%`, height: `${100 / H}%` }}
        >
          <RockSprite variant={(w.x * 7 + w.y * 3) % ROCK_RUNS.length} theme={theme} />
        </div>
      )),
    [walls, W, H, theme]
  );

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    down.current = { x: e.clientX, y: e.clientY, cell: cellAt(e.clientX, e.clientY) };
  };
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const start = down.current;
    if (!start) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    if (Math.hypot(dx, dy) > 22) {
      down.current = null;
      onSwipe?.(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'Right' : 'Left') : dy > 0 ? 'Down' : 'Up', start.cell);
    }
  };
  const onPointerUp = (e: PointerEvent<HTMLDivElement>) => {
    const start = down.current;
    down.current = null;
    if (!start || !boardRef.current) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    if (Math.hypot(dx, dy) > 22) {
      onSwipe?.(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'Right' : 'Left') : dy > 0 ? 'Down' : 'Up', start.cell);
      return;
    }
    const tapped = cellAt(e.clientX, e.clientY);
    if (tapped) onCellTap?.(tapped.x, tapped.y);
  };
  const onPointerCancel = () => {
    down.current = null;
  };

  const interactive = Boolean(onCellTap || onSwipe);
  return (
    <div
      ref={boardRef}
      className={`space-board${theme === 'green' ? ' is-green' : ''}${className ? ` ${className}` : ''}`}
      style={{ aspectRatio: `${W} / ${H}` }}
      role={interactive ? 'application' : 'img'}
      aria-label={label}
      onPointerDown={interactive ? onPointerDown : undefined}
      onPointerMove={interactive ? onPointerMove : undefined}
      onPointerUp={interactive ? onPointerUp : undefined}
      onPointerCancel={interactive ? onPointerCancel : undefined}
    >
      <div className="sb-grid" style={{ backgroundSize: `${100 / W}% ${100 / H}%` }} />
      {wallNodes}
      {targets.map((t) => {
        const docked = cubes.some((c) => c.home && c.color === t.color && c.x === t.x && c.y === t.y);
        return (
          <div key={`t${t.color}`} className={`sb-cell sb-port c-${t.color}${docked ? ' is-docked' : ''}`} style={at(t.x, t.y)}>
            {theme === 'green' ? <ExtractorPortSprite /> : <PortSprite />}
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
            style={{ ...slideAt(pos.x, pos.y), transitionDuration: `${c.slideMs ?? 0}ms` }}
          >
            {theme === 'green' ? <SamplePodSprite /> : <CubeSprite />}
          </div>
        );
      })}
      <div
        className={`sb-cell sb-robot${robot.riding ? ' is-riding' : ''}${robot.drifting ? ' is-lost' : ''}${robot.thrusting ? ' is-thrusting' : ''}${robot.hidden ? ' is-hidden' : ''}`}
        style={{ ...slideAt(robot.x, robot.y), transitionDuration: `${robot.moveMs ?? 0}ms` }}
      >
        <RobotSprite />
      </div>
    </div>
  );
});
SpaceBoard.displayName = 'SpaceBoard';
