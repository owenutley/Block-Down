import { memo, useMemo, useRef, type TouchEvent as ReactTouchEvent, type CSSProperties } from 'react';
import { Position, BlockData, DestinationData, PuzzlePortal } from '../types';
import { ThemeId, ThemeConfig, ColorId, DEFAULT_THEME_CONFIGS, getBaseThemeId } from '../../shared/themes';
import { TrailId } from '../../shared/trails';
import { getThemeColorPalette } from './themeStyles';
import { SentinelCharacter, type SentinelFacing } from './SentinelCharacter';
import {
  PIXEL_FLOOR_TILE,
  PIXEL_WALL_PILLAR,
  PIXEL_GATE_LOCKED,
  PIXEL_GATE_UNLOCKED,
  PIXEL_CRYSTAL_BLOCKS,
} from './pixelArt25DSprites';

export const ISO_TILE_W = 48;
export const ISO_TILE_H = 44;

export type IsoPoint = {
  x: number;
  y: number;
};

/**
 * Projects a 2D grid coordinate (x, y) onto the horizontal-axis 2.5D board.
 */
export const gridToIso = (
  gx: number,
  gy: number,
  tileW: number = ISO_TILE_W,
  tileH: number = ISO_TILE_H
): IsoPoint => ({
  x: gx * tileW,
  y: gy * tileH,
});

/**
 * Deterministic row-based depth key so lower rows overlap upper rows naturally in 2.5D.
 */
export const getIsoDepth = (_gx: number, gy: number, layer: number = 0): number =>
  gy * 10 + layer;

export const getIsoBoardDimensions = (gridSize: number) => {
  const width = gridSize * ISO_TILE_W;
  const height = gridSize * ISO_TILE_H;
  return { width, height, originX: 0, originY: 0 };
};

/**
 * Maps a screen-space swipe delta onto the horizontal/vertical grid axes.
 */
export const mapIsoSwipeToGridDirection = (dx: number, dy: number): Position => {
  if (Math.abs(dx) > Math.abs(dy)) {
    return { x: dx > 0 ? 1 : -1, y: 0 };
  }
  return { x: 0, y: dy > 0 ? 1 : -1 };
};

const PORTAL_HEX: Record<string, string> = {
  red: '#f43f5e',
  blue: '#38bdf8',
  yellow: '#facc15',
  purple: '#c084fc',
  green: '#34d399',
  orange: '#fb923c',
  cyan: '#22d3ee',
};

export type IsometricBoard25DProps = {
  gridSize: number;
  walls: Position[];
  destinations: DestinationData[];
  blocks: BlockData[];
  portals?: PuzzlePortal[];
  playerPos: Position;
  playerFacing?: SentinelFacing;
  isPlayerMoving?: boolean;
  isPlayerPushing?: boolean;
  isDoorUnlocked?: boolean;
  showTopDoor?: boolean;
  showCoordinates?: boolean;
  activeTheme?: ThemeId | undefined;
  themeConfig?: ThemeConfig | undefined;
  activeTrail?: TrailId | undefined;
  onCellTap?: (pos: Position) => void;
  onSwipeDirection?: (dir: Position) => void;
  className?: string;
  style?: CSSProperties;
};

export const IsometricBoard25D = memo(
  ({
    gridSize,
    walls,
    destinations,
    blocks,
    portals = [],
    playerPos,
    playerFacing = 'down',
    isPlayerMoving = false,
    isPlayerPushing = false,
    isDoorUnlocked = false,
    showTopDoor = false,
    showCoordinates = false,
    activeTheme = 'neon',
    themeConfig,
    onCellTap,
    onSwipeDirection,
    className = '',
    style,
  }: IsometricBoard25DProps) => {
    const baseThemeId = getBaseThemeId(activeTheme);
    const activeConfig = themeConfig || DEFAULT_THEME_CONFIGS[baseThemeId] || DEFAULT_THEME_CONFIGS.neon;
    const doorX = Math.floor(gridSize / 2);
    const touchStartRef = useRef<{ x: number; y: number } | null>(null);

    const handleTouchStart = (e: ReactTouchEvent) => {
      const t = e.touches[0];
      if (t) {
        touchStartRef.current = { x: t.clientX, y: t.clientY };
      }
    };

    const handleTouchEnd = (e: ReactTouchEvent) => {
      if (!touchStartRef.current || !onSwipeDirection) return;
      const t = e.changedTouches[0];
      if (!t) return;
      const dx = t.clientX - touchStartRef.current.x;
      const dy = t.clientY - touchStartRef.current.y;
      touchStartRef.current = null;
      if (Math.hypot(dx, dy) < 22) return;
      onSwipeDirection(mapIsoSwipeToGridDirection(dx, dy));
    };

    const wallSet = useMemo(
      () => new Set(walls.map((w) => `${w.x},${w.y}`)),
      [walls]
    );

    const destByKey = useMemo(() => {
      const map = new Map<string, DestinationData>();
      for (const d of destinations) {
        map.set(`${d.pos.x},${d.pos.y}`, d);
      }
      return map;
    }, [destinations]);

    const getColorId = (blockType: BlockData['type']): ColorId => {
      const cellCfg = activeConfig[blockType as keyof ThemeConfig];
      return (cellCfg?.color || blockType.split('-')[0] || 'blue') as ColorId;
    };

    const getColorHex = (blockType: BlockData['type']): string =>
      getThemeColorPalette(baseThemeId, getColorId(blockType)).colorHex;

    const floorCells = useMemo(() => {
      const cells: Position[] = [];
      for (let y = 0; y < gridSize; y++) {
        for (let x = 0; x < gridSize; x++) {
          cells.push({ x, y });
        }
      }
      return cells;
    }, [gridSize]);

    const cellPct = `${100 / gridSize}%`;

    return (
      <div
        className={`relative flex items-center justify-center select-none touch-none ${className}`}
        style={{
          perspective: '880px',
          perspectiveOrigin: '50% 56%',
          ...style,
        }}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        {/* Ambient Obsidian Under-Glow */}
        <div
          className="absolute inset-4 rounded-3xl pointer-events-none blur-3xl opacity-50"
          style={{
            background: isDoorUnlocked
              ? 'radial-gradient(circle, rgba(34,211,238,0.28) 0%, rgba(245,158,11,0.12) 55%, transparent 80%)'
              : 'radial-gradient(circle, rgba(56,189,248,0.16) 0%, rgba(15,23,42,0.55) 65%, transparent 85%)',
          }}
        />

        {/* Horizontal-Axis 2.5D Tilted Board Stage */}
        <div
          className="relative w-full aspect-square max-w-[min(86vw,54dvh)]"
          style={{
            transformStyle: 'preserve-3d',
            transform: 'rotateX(32deg)',
          }}
        >
          {/* Extruded 2.5D Obsidian Slab Front Rim */}
          <div
            className="absolute inset-x-0 -bottom-3 h-3 bg-gradient-to-b from-[#1e293b] to-[#060911] border-x-2 border-b-2 border-[#334155] pointer-events-none"
            style={{ transform: 'translateZ(-2px)' }}
          />

          {/* Board Frame */}
          <div
            className="relative w-full h-full bg-[#070b14] border-2 border-[#334155] shadow-[0_24px_48px_rgba(0,0,0,0.85)]"
            style={{ transformStyle: 'preserve-3d' }}
          >
            {/* Optional Coordinate Labels */}
            {showCoordinates && (
              <div className="absolute -top-5 inset-x-0 flex justify-around text-[9px] font-mono font-bold text-slate-400/75 pointer-events-none">
                {Array.from({ length: gridSize }, (_, i) => (
                  <span key={i}>{String.fromCharCode(65 + i)}</span>
                ))}
              </div>
            )}

            {/* Layer 0: Pixel-Art Obsidian Floor Tiles, Etched Target Runes & Portals */}
            {floorCells.map(({ x, y }) => {
              const isWalkable = !wallSet.has(`${x},${y}`);
              const dest = destByKey.get(`${x},${y}`);
              const destHex = dest ? getColorHex(dest.type) : null;

              return (
                <div
                  key={`floor-${x}-${y}`}
                  onClick={isWalkable && onCellTap ? () => onCellTap({ x, y }) : undefined}
                  className={`absolute ${isWalkable && onCellTap ? 'cursor-pointer' : 'pointer-events-none'}`}
                  style={{
                    left: `${(x / gridSize) * 100}%`,
                    top: `${(y / gridSize) * 100}%`,
                    width: cellPct,
                    height: cellPct,
                    zIndex: 1,
                  }}
                >
                  <img
                    src={PIXEL_FLOOR_TILE}
                    alt=""
                    draggable={false}
                    className="w-full h-full object-cover [image-rendering:pixelated]"
                  />
                  {/* Pixel-Art Target Rune */}
                  {destHex && (
                    <div
                      className="absolute inset-[16%] flex items-center justify-center pointer-events-none"
                      style={{
                        border: `2px solid ${destHex}`,
                        backgroundColor: `${destHex}26`,
                        boxShadow: `inset 0 0 8px ${destHex}80, 0 0 10px ${destHex}55`,
                      }}
                    >
                      <div
                        className="w-2.5 h-2.5 rotate-45"
                        style={{ backgroundColor: destHex }}
                      />
                    </div>
                  )}
                </div>
              );
            })}

            {/* Portals */}
            {portals.map((portal) => {
              const pHex = PORTAL_HEX[portal.color] || '#38bdf8';
              return (
                <div
                  key={portal.id}
                  className="absolute pointer-events-none flex items-center justify-center"
                  style={{
                    left: `${(portal.x / gridSize) * 100}%`,
                    top: `${(portal.y / gridSize) * 100}%`,
                    width: cellPct,
                    height: cellPct,
                    zIndex: 3,
                  }}
                >
                  <div
                    className="w-[68%] h-[68%] flex items-center justify-center animate-pulse"
                    style={{
                      border: `2px solid ${pHex}`,
                      backgroundColor: `${pHex}25`,
                      boxShadow: `0 0 12px ${pHex}`,
                    }}
                  >
                    <div className="w-[42%] h-[42%]" style={{ backgroundColor: pHex }} />
                  </div>
                </div>
              );
            })}

            {/* 2.5D Pixel-Art Exit Monolith Gate at (doorX, 0) */}
            {showTopDoor && (
              <div
                className="absolute pointer-events-none flex items-end justify-center"
                style={{
                  left: `${(doorX / gridSize) * 100}%`,
                  top: `${(0 / gridSize) * 100}%`,
                  width: cellPct,
                  height: cellPct,
                  transformStyle: 'preserve-3d',
                  zIndex: getIsoDepth(doorX, 0, isDoorUnlocked ? 2 : 5),
                }}
              >
                <div
                  className="w-[115%] h-[135%] flex items-end justify-center"
                  style={{
                    transformOrigin: 'bottom center',
                    transform: 'translate3d(0, -18%, 10px) rotateX(-32deg)',
                  }}
                >
                  <img
                    src={isDoorUnlocked ? PIXEL_GATE_UNLOCKED : PIXEL_GATE_LOCKED}
                    alt="Exit Monolith Gate"
                    draggable={false}
                    className={`w-full h-full object-contain [image-rendering:pixelated] ${
                      isDoorUnlocked
                        ? 'drop-shadow-[0_0_14px_rgba(34,211,238,0.85)]'
                        : 'drop-shadow-[0_6px_10px_rgba(0,0,0,0.85)]'
                    }`}
                  />
                </div>
              </div>
            )}

            {/* Layer 1: Pixel-Art 2.5D Extruded Walls */}
            {walls.map((wall) => (
              <div
                key={`wall-${wall.x}-${wall.y}`}
                className="absolute pointer-events-none flex items-end justify-center"
                style={{
                  left: `${(wall.x / gridSize) * 100}%`,
                  top: `${(wall.y / gridSize) * 100}%`,
                  width: cellPct,
                  height: cellPct,
                  transformStyle: 'preserve-3d',
                  zIndex: getIsoDepth(wall.x, wall.y, 4),
                }}
              >
                <div
                  className="w-full h-[132%] flex items-end justify-center"
                  style={{
                    transformOrigin: 'bottom center',
                    transform: 'translate3d(0, 0, 8px) rotateX(-22deg)',
                  }}
                >
                  <img
                    src={PIXEL_WALL_PILLAR}
                    alt="Obsidian Wall"
                    draggable={false}
                    className="w-full h-full object-fill [image-rendering:pixelated] drop-shadow-[0_6px_8px_rgba(0,0,0,0.85)]"
                  />
                </div>
              </div>
            ))}

            {/* Layer 2: Pixel-Art 2.5D Crystal Sliding Blocks */}
            {blocks.map((block, idx) => {
              const colorId = getColorId(block.type);
              const hex = getColorHex(block.type);
              const blockSprite = PIXEL_CRYSTAL_BLOCKS[colorId] || PIXEL_CRYSTAL_BLOCKS.blue;
              const dest = destByKey.get(`${block.pos.x},${block.pos.y}`);
              const isSeated = Boolean(dest && dest.type === block.type);

              return (
                <div
                  key={`block-${block.type}-${idx}`}
                  className="absolute pointer-events-none flex items-end justify-center"
                  style={{
                    left: `${(block.pos.x / gridSize) * 100}%`,
                    top: `${(block.pos.y / gridSize) * 100}%`,
                    width: cellPct,
                    height: cellPct,
                    transformStyle: 'preserve-3d',
                    zIndex: getIsoDepth(block.pos.x, block.pos.y, 4),
                    transition: block.noTransition
                      ? 'none'
                      : 'left 135ms cubic-bezier(0.22, 1, 0.36, 1), top 135ms cubic-bezier(0.22, 1, 0.36, 1)',
                  }}
                >
                  <div
                    className="w-[92%] h-[112%] flex items-end justify-center"
                    style={{
                      transformOrigin: 'bottom center',
                      transform: 'translate3d(0, -4%, 8px) rotateX(-24deg)',
                    }}
                  >
                    <img
                      src={blockSprite}
                      alt={`${colorId} crystal block`}
                      draggable={false}
                      className="w-full h-full object-contain [image-rendering:pixelated]"
                      style={{
                        filter: isSeated
                          ? `drop-shadow(0 0 12px ${hex})`
                          : 'drop-shadow(0 5px 8px rgba(0, 0, 0, 0.8))',
                      }}
                    />
                  </div>
                </div>
              );
            })}

            {/* Layer 3: Upright Billboarded Pixel-Art 2.5D Rune Sentinel */}
            <div
              className="absolute pointer-events-none flex items-end justify-center"
              style={{
                left: `${(playerPos.x / gridSize) * 100}%`,
                top: `${(playerPos.y / gridSize) * 100}%`,
                width: cellPct,
                height: cellPct,
                transformStyle: 'preserve-3d',
                zIndex: getIsoDepth(playerPos.x, playerPos.y, 6),
                transition:
                  'left 130ms cubic-bezier(0.22, 1, 0.36, 1), top 130ms cubic-bezier(0.22, 1, 0.36, 1)',
              }}
            >
              <div
                className="w-[108%] h-[122%] flex items-end justify-center"
                style={{
                  transformOrigin: 'bottom center',
                  transform: 'translate3d(0, -6%, 10px) rotateX(-32deg)',
                }}
              >
                <SentinelCharacter
                  facing={playerFacing}
                  isMoving={isPlayerMoving}
                  isPushing={isPlayerPushing}
                  className="w-full h-full"
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }
);

IsometricBoard25D.displayName = 'IsometricBoard25D';
