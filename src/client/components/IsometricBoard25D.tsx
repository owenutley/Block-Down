import { memo, useMemo, useRef, type TouchEvent as ReactTouchEvent, type CSSProperties } from 'react';
import { Position, BlockData, DestinationData, PuzzlePortal } from '../types';
import { ThemeId, ThemeConfig, ColorId, DEFAULT_THEME_CONFIGS, getBaseThemeId } from '../../shared/themes';
import { TrailId } from '../../shared/trails';
import { getThemeColorPalette } from './themeStyles';
import { SentinelCharacter, type SentinelFacing } from './SentinelCharacter';
import {
  PIXEL_WALL_PILLAR,
  PIXEL_GATE_LOCKED,
  PIXEL_GATE_UNLOCKED,
  PIXEL_PORTAL_ARROW,
  getFloorTileSprite,
  getCrystalBlockSprite,
  getTargetRuneSprite,
  getPortalSwirlSprite,
  getBlockGlyph,
} from './pixelArt25DSprites';
import { getIsoDepth, mapIsoSwipeToGridDirection } from './isometric';
import { PixelSprite } from './PixelSprite';

const PORTAL_ARROW_ROTATION: Record<string, number> = {
  Right: 0,
  Down: 90,
  Left: 180,
  Up: 270,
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

    const getGlyph = (blockType: BlockData['type']) =>
      getBlockGlyph(blockType, activeConfig[blockType as keyof ThemeConfig]?.shape);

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
        style={style}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        {/* Ambient Obsidian Under-Glow */}
        <div
          className="absolute inset-4 rounded-3xl pointer-events-none blur-3xl opacity-50 iso-board-glow"
          style={{
            background: isDoorUnlocked
              ? 'radial-gradient(circle, rgba(34,211,238,0.28) 0%, rgba(245,158,11,0.12) 55%, transparent 80%)'
              : 'radial-gradient(circle, rgba(56,189,248,0.16) 0%, rgba(15,23,42,0.55) 65%, transparent 85%)',
          }}
        />

        {/* Board stage: flat 3/4 view (sprites carry their own depth; no CSS 3D, which iOS WebKit paints unreliably) */}
        <div
          className="relative aspect-square"
          style={{
            width: 'var(--board-size, 100%)',
            maxWidth: 'var(--board-size, 100%)',
          }}
        >
          {/* Extruded 2.5D Obsidian Slab Front Rim */}
          <div
            className="absolute inset-x-[-6px] -bottom-[18px] h-[18px] bg-gradient-to-b from-[#3a4254] via-[#262c38] to-[#0b0e15] border-x-2 border-b-2 border-[#0b0e15] pointer-events-none"
          />

          {/* Board Frame */}
          <div
            className="relative w-full h-full bg-[#0e131d] shadow-[0_0_0_6px_#4a5265,0_0_0_8px_#0b0e15,0_28px_56px_rgba(0,0,0,0.9)]"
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
                  <PixelSprite
                    fit="fill"
                    sprite={getFloorTileSprite(x, y)}
                    className="w-full h-full"
                  />
                  {/* Pixel-Art Target Rune Socket */}
                  {dest && destHex && (
                    <div className="absolute inset-[6%] pointer-events-none">
                      <div
                        className="absolute inset-[-10%] rounded-full animate-pulse"
                        style={{ background: `radial-gradient(circle, ${destHex}55 0%, ${destHex}00 70%)` }}
                      />
                      <PixelSprite
                        sprite={getTargetRuneSprite(destHex, getGlyph(dest.type))}
                        className="relative w-full h-full"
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
                    className="absolute inset-[4%] rounded-full"
                    style={{ boxShadow: `0 0 14px 2px ${pHex}aa` }}
                  />
                  <PixelSprite
                    sprite={getPortalSwirlSprite(pHex)}
                    className="absolute inset-[4%] w-[92%] h-[92%] animate-spin"
                    style={{ animationDuration: '3.2s' }}
                  />
                  <PixelSprite
                    sprite={PIXEL_PORTAL_ARROW}
                    className="relative w-[46%] h-[46%] drop-shadow-[0_0_2px_rgba(0,0,0,0.9)]"
                    style={{ transform: `rotate(${PORTAL_ARROW_ROTATION[portal.dir] ?? 0}deg)` }}
                  />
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
                  zIndex: getIsoDepth(doorX, 0, isDoorUnlocked ? 2 : 5),
                }}
              >
                <div
                  className="w-[118%] h-[139%] flex items-end justify-center"
                  style={{
                    transformOrigin: 'bottom center',
                    transform: 'translateY(-14%)',
                  }}
                >
                  <PixelSprite
                    sprite={isDoorUnlocked ? PIXEL_GATE_UNLOCKED : PIXEL_GATE_LOCKED}
                    title="Exit Monolith Gate"
                    className={`w-full h-full ${
                      isDoorUnlocked
                        ? 'drop-shadow-[0_0_16px_rgba(34,211,238,0.95)]'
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
                  zIndex: getIsoDepth(wall.x, wall.y, 4),
                }}
              >
                <div
                  className="w-full h-[125%] flex items-end justify-center"
                  style={{
                    transformOrigin: 'bottom center',
                    transform: 'translateY(0)',
                  }}
                >
                  <PixelSprite
                    fit="fill"
                    sprite={PIXEL_WALL_PILLAR}
                    title="Obsidian Wall"
                    className="w-full h-full iso-wall-sprite"
                  />
                </div>
              </div>
            ))}

            {/* Layer 2: Pixel-Art 2.5D Crystal Sliding Blocks */}
            {blocks.map((block, idx) => {
              const colorId = getColorId(block.type);
              const hex = getColorHex(block.type);
              const dest = destByKey.get(`${block.pos.x},${block.pos.y}`);
              const isSeated = Boolean(dest && dest.type === block.type);
              const blockSprite = getCrystalBlockSprite(hex, getGlyph(block.type), isSeated);

              return (
                <div
                  key={`block-${block.type}-${idx}`}
                  className="absolute pointer-events-none flex items-end justify-center"
                  style={{
                    left: `${(block.pos.x / gridSize) * 100}%`,
                    top: `${(block.pos.y / gridSize) * 100}%`,
                    width: cellPct,
                    height: cellPct,
                      zIndex: getIsoDepth(block.pos.x, block.pos.y, 4),
                    transition: block.noTransition
                      ? 'none'
                      : 'left 135ms cubic-bezier(0.22, 1, 0.36, 1), top 135ms cubic-bezier(0.22, 1, 0.36, 1)',
                  }}
                >
                  <div
                    className="w-[94%] h-[113%] flex items-end justify-center"
                    style={{
                      transformOrigin: 'bottom center',
                      transform: 'translateY(-3%)',
                    }}
                  >
                    <PixelSprite
                      sprite={blockSprite}
                      title={`${colorId} crystal block`}
                      className="w-full h-full"
                      style={{
                        filter: isSeated
                          ? `drop-shadow(0 0 3px ${hex}) drop-shadow(0 0 12px ${hex})`
                          : 'drop-shadow(0 5px 4px rgba(0, 0, 0, 0.75))',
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
                zIndex: getIsoDepth(playerPos.x, playerPos.y, 6),
                transition:
                  'left 130ms cubic-bezier(0.22, 1, 0.36, 1), top 130ms cubic-bezier(0.22, 1, 0.36, 1)',
              }}
            >
              <div className="absolute left-[18%] right-[18%] bottom-[10%] h-[22%] rounded-[50%] bg-black/55 blur-[2px]" />
              <div
                className="w-[100%] h-[112%] flex items-end justify-center"
                style={{
                  transformOrigin: 'bottom center',
                  transform: 'translateY(-10%)',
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
