/* eslint-disable @typescript-eslint/no-explicit-any */
import './index.css';

import { safeRequestExpandedMode } from './utils/navigation';
import { StrictMode, useEffect, useState, useRef, useMemo, type MouseEvent as ReactMouseEvent } from 'react';
import { createRoot } from 'react-dom/client';
import { trpc } from './trpc';
import { trackClientEvent } from './utils/analytics';
import { convertPuzzleToLevelConfig, getNextPosWithPortalsDetails, dirToVector, colorToBlockType } from './utils/puzzle';
import { ThemeBoardRenderer, THEME_STYLES, getWallStyle, getDestinationStyle } from './components/ThemeBoardRenderer';
import { computeWallNeighbors, computeWallCornerRadii } from './utils/wallAutotiling';
import { HexagonBlock } from './components/HexagonBlock';
import { THEMES, DEFAULT_THEME_CONFIGS, getThemeBgClass, getBaseThemeId, ThemeId, ThemeConfig, BaseThemeId } from '../shared/themes';
import { LEVEL_CONFIGS } from './constants/levels';
import { SlideMatchInstructionsModal } from './components/SlideMatchInstructionsModal';
import { SurveySplash } from './components/SurveySplash';
import { ShardIcon } from './components/ShardIcon';
import { PuzzleShape } from './components/PuzzleShape';
import { SlideMatchPuzzle, DailyTier, DailyTierInfo, DailyFormatVersion } from '../shared/types';
import { DailyTierSelector } from './components/DailyTierSelector';
import { TierGlyph } from './components/TierGlyph';
import { DailyDifficultyTier, getTierMeta } from '../shared/difficultyTiers';
import { calculateBlockSlide, solveSlideMatch } from '../shared/slideMatch';
import { SplashLoader } from './components/SplashLoader';
import { WhispCharacter } from './components/WhispCharacter';
import { cn } from './utils';

const positionKey = (x: number, y: number) => `${x},${y}`;

const getNextState = (
  player: { x: number; y: number },
  blocks: any[],
  dir: { x: number; y: number },
  levelConfig: any
) => {
  if (!dir || (dir.x === 0 && dir.y === 0)) {
    return { player, blocks, action: 'none' as const, blockTrajectory: null };
  }

  const wallSet = new Set<string>(levelConfig.walls.map((w: any) => positionKey(w.x, w.y)));
  const blockMap = new Map(blocks.map((block, idx) => [positionKey(block.pos.x, block.pos.y), idx]));
  const portals = levelConfig.portals || [];

  const canOccupy = (pos: { x: number; y: number }, includeBlocks = true) => {
    if (pos.x < 0 || pos.x >= levelConfig.gridSize || pos.y < 0 || pos.y >= levelConfig.gridSize) {
      return false;
    }
    if (wallSet.has(positionKey(pos.x, pos.y))) {
      return false;
    }
    if (includeBlocks && blockMap.has(positionKey(pos.x, pos.y))) {
      return false;
    }
    return true;
  };

  // 1. Check if character is standing on a portal and moving into it
  const portalOnCurrentCell = portals.find(
    (p: any) => p.x === player.x && p.y === player.y
  );

  if (portalOnCurrentCell) {
    const portalVec = dirToVector(portalOnCurrentCell.dir);
    if (portalVec.x === -dir.x && portalVec.y === -dir.y) {
      const exitPortal = portals.find(
        (p: any) => p.color.toLowerCase() === portalOnCurrentCell.color.toLowerCase() && p.id !== portalOnCurrentCell.id
      );

      if (exitPortal) {
        const exitPos = { x: exitPortal.x, y: exitPortal.y };
        const isExitWallOrBound =
          exitPos.x < 0 || exitPos.x >= levelConfig.gridSize ||
          exitPos.y < 0 || exitPos.y >= levelConfig.gridSize ||
          wallSet.has(positionKey(exitPos.x, exitPos.y));

        if (!isExitWallOrBound) {
          const blockIdxAtExit = blockMap.get(positionKey(exitPos.x, exitPos.y));
          const newBlockPositions = [...blocks];
          let blockTrajectory = null;

          if (blockIdxAtExit !== undefined) {
            const block = blocks[blockIdxAtExit];
            if (block) {
              const exitDir = dirToVector(exitPortal.dir);
              const trajectory = getNextPosWithPortalsDetails(
                block.pos,
                exitDir,
                levelConfig.gridSize,
                wallSet,
                blocks.map((b: any) => b.pos),
                portals
              );
              const blockNewPos = trajectory.finalPos;

              if (blockNewPos.x !== block.pos.x || blockNewPos.y !== block.pos.y) {
                newBlockPositions[blockIdxAtExit] = { ...block, pos: blockNewPos, noTransition: false };
                blockTrajectory = { blockIdx: blockIdxAtExit, block, trajectory, blockNewPos };
              } else {
                return { player, blocks, action: 'none' as const, blockTrajectory: null };
              }
            }
          }

          return { player: exitPos, blocks: newBlockPositions, action: 'teleport' as const, blockTrajectory };
        }
      }
    }
  }

  // 2. Normal step
  const newPos = { x: player.x + dir.x, y: player.y + dir.y };
  if (!canOccupy(newPos, false)) {
    return { player, blocks, action: 'none' as const, blockTrajectory: null };
  }

  const newBlockPositions = [...blocks];
  let blockTrajectory = null;

  const blockIdx = blockMap.get(positionKey(newPos.x, newPos.y));
  if (blockIdx !== undefined) {
    const block = blocks[blockIdx];
    if (!block) return { player, blocks, action: 'none' as const, blockTrajectory: null };
    const oldBlockPos = block.pos;
    const trajectory = getNextPosWithPortalsDetails(
      oldBlockPos,
      dir,
      levelConfig.gridSize,
      wallSet,
      blocks.map((b: any) => b.pos),
      portals
    );
    const blockNewPos = trajectory.finalPos;

    if (blockNewPos.x === oldBlockPos.x && blockNewPos.y === oldBlockPos.y) {
      return { player, blocks, action: 'none' as const, blockTrajectory: null };
    }

    newBlockPositions[blockIdx] = { ...block, pos: blockNewPos, noTransition: false };
    blockTrajectory = { blockIdx, block, trajectory, blockNewPos };
  }

  return { player: newPos, blocks: newBlockPositions, action: 'move' as const, blockTrajectory };
};

const DEFAULT_DEMO_PUZZLE: SlideMatchPuzzle = {
  id: 'demo-4x4',
  name: 'Demo Stage',
  difficulty: 'easy',
  width: 4,
  height: 4,
  walls: [
    { x: 3, y: 0 },
    { x: 0, y: 3 },
  ],
  blocks: [
    { id: 'b_blue', color: 'blue', x: 0, y: 1 },
    { id: 'b_purple', color: 'purple', x: 1, y: 3 },
  ],
  targets: [
    { id: 't_blue', color: 'blue', x: 3, y: 1 },
    { id: 't_purple', color: 'purple', x: 1, y: 0 },
  ],
  portals: [],
  par: 2,
};

const SlideMatchDemoBoard = ({
  activeTheme = 'neon',
  baseThemeId = 'neon',
  themeConfig,
  puzzle,
}: {
  activeTheme?: ThemeId;
  baseThemeId?: BaseThemeId;
  themeConfig?: ThemeConfig;
  puzzle?: SlideMatchPuzzle | null;
}) => {
  const activePuzzle = puzzle || DEFAULT_DEMO_PUZZLE;
  const gridWidth = activePuzzle.width || 4;
  const gridHeight = activePuzzle.height || 4;
  const maxDim = Math.max(gridWidth, gridHeight);

  const [currentBlocks, setCurrentBlocks] = useState<Array<{ id: string; color: string; x: number; y: number }>>(
    () => activePuzzle.blocks.map((b) => ({ id: b.id, color: b.color, x: b.x, y: b.y }))
  );
  const [isSolved, setIsSolved] = useState(false);

  const wallSet = useMemo(() => new Set((activePuzzle.walls || []).map((w) => `${w.x},${w.y}`)), [activePuzzle]);
  const targets = useMemo(() => activePuzzle.targets || [], [activePuzzle]);

  // Determine solution moves: either stored in puzzle or solved on the fly
  const solutionMoves = useMemo(() => {
    if (activePuzzle.solutionMoves && activePuzzle.solutionMoves.length > 0) {
      return activePuzzle.solutionMoves;
    }
    const res = solveSlideMatch(activePuzzle);
    return res.solvable ? res.solutionMoves : [];
  }, [activePuzzle]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    let isCancelled = false;

    const runSimulation = () => {
      if (isCancelled) return;

      // Reset to initial block positions
      const initialBlocks = activePuzzle.blocks.map((b) => ({ id: b.id, color: b.color, x: b.x, y: b.y }));
      setCurrentBlocks(initialBlocks);
      setIsSolved(false);

      if (solutionMoves.length === 0) {
        return;
      }

      let simulatedBlocks = [...initialBlocks];

      const playMove = (moveIndex: number) => {
        if (isCancelled) return;
        if (moveIndex >= solutionMoves.length) {
          setIsSolved(true);
          // Hold celebration for 2.2s then restart
          timer = setTimeout(() => {
            runSimulation();
          }, 2200);
          return;
        }

        const move = solutionMoves[moveIndex];
        if (!move) return;

        timer = setTimeout(() => {
          if (isCancelled) return;
          const slideRes = calculateBlockSlide(
            move.blockId,
            move.dir,
            gridWidth,
            gridHeight,
            wallSet,
            simulatedBlocks,
            activePuzzle.portals || []
          );

          if (slideRes.moved) {
            simulatedBlocks = simulatedBlocks.map((b) =>
              b.id === move.blockId ? { ...b, x: slideRes.finalPos.x, y: slideRes.finalPos.y } : b
            );
            setCurrentBlocks([...simulatedBlocks]);
          }

          playMove(moveIndex + 1);
        }, moveIndex === 0 ? 800 : 900);
      };

      playMove(0);
    };

    runSimulation();

    return () => {
      isCancelled = true;
      clearTimeout(timer);
    };
  }, [activePuzzle, solutionMoves, gridWidth, gridHeight, wallSet]);

  const config = themeConfig || DEFAULT_THEME_CONFIGS[baseThemeId] || DEFAULT_THEME_CONFIGS.neon;
  const styles = THEME_STYLES[baseThemeId] || THEME_STYLES.neon;
  const wallStyleClass = getWallStyle(baseThemeId) || styles.wallClass;

  const boardStyle: Record<string, string | number> = {
    '--demo-cell-size': `clamp(2.1rem, calc((min(100dvh - 210px, 84vw) - 28px) / ${maxDim + 0.2}), 4.85rem)`,
    '--grid-padding': '0.5rem',
    display: 'grid',
    gridTemplateColumns: `repeat(${gridWidth}, 1fr)`,
    gap: '1px',
    width: 'fit-content',
    borderRadius: 'calc(var(--demo-cell-size) * 0.35)',
    borderWidth: 'calc(var(--demo-cell-size) * 0.12)',
    borderStyle: 'solid',
    padding: 'var(--grid-padding)',
  };

  return (
    <div className="relative flex flex-col items-center justify-center my-auto w-full py-1">
      {/* Thematic Flexible Game Board */}
      <div
        className={cn(`relative ${styles.panelClass} transition-all shadow-2xl`)}
        style={boardStyle}
      >
        {/* Floor Cells, Autotiled Walls & Destination Targets */}
        {Array.from({ length: gridWidth * gridHeight }).map((_, i) => {
          const x = i % gridWidth;
          const y = Math.floor(i / gridWidth);
          const key = `${x},${y}`;
          const isWall = wallSet.has(key);
          const target = targets.find((t) => t.x === x && t.y === y);
          const wallNeighbors = isWall ? computeWallNeighbors(x, y, wallSet) : undefined;
          const radiusVal = 'calc(var(--demo-cell-size) * 0.16)';
          const cellBorderRadius = computeWallCornerRadii(isWall, wallNeighbors, radiusVal);
          const targetColorId = target ? target.color : 'blue';
          const targetBlockType = colorToBlockType(targetColorId);
          const destStyle = target ? getDestinationStyle(config, activeTheme, targetBlockType) : null;

          return (
            <div
              key={key}
              className={cn(
                'relative aspect-square flex items-center justify-center transition-all z-0',
                isWall
                  ? wallStyleClass
                  : `${styles.cellClass} shadow-[inset_0_1px_2px_rgba(255,255,255,0.1)]`
              )}
              style={{
                width: 'var(--demo-cell-size)',
                height: 'var(--demo-cell-size)',
                borderRadius: isWall ? cellBorderRadius : 'calc(var(--demo-cell-size) * 0.14)',
              }}
            >
              {/* 3D Wall Autotiling, Seam Bridges & Perimeter Bevel Lighting */}
              {isWall && (
                <>
                  {wallNeighbors?.right && (
                    <div className={cn('absolute top-0 bottom-0 -right-[1px] w-[1px] pointer-events-none z-1', wallStyleClass)} />
                  )}
                  {wallNeighbors?.bottom && (
                    <div className={cn('absolute left-0 right-0 -bottom-[1px] h-[1px] pointer-events-none z-1', wallStyleClass)} />
                  )}
                  {wallNeighbors?.right && wallNeighbors?.bottom && wallNeighbors?.bottomRight && (
                    <div className={cn('absolute -right-[1px] -bottom-[1px] w-[1px] h-[1px] pointer-events-none z-1', wallStyleClass)} />
                  )}
                  <div
                    className="absolute inset-0 pointer-events-none overflow-hidden z-1"
                    style={{ borderRadius: cellBorderRadius }}
                  >
                    {!wallNeighbors?.top && (
                      <div className="absolute top-0 inset-x-0 h-[30%] bg-gradient-to-b from-white/35 to-transparent pointer-events-none" />
                    )}
                    {!wallNeighbors?.left && (
                      <div className="absolute left-0 inset-y-0 w-[30%] bg-gradient-to-r from-white/35 to-transparent pointer-events-none" />
                    )}
                    {!wallNeighbors?.bottom && (
                      <div className="absolute bottom-0 inset-x-0 h-[35%] bg-gradient-to-t from-black/90 to-transparent pointer-events-none" />
                    )}
                    {!wallNeighbors?.right && (
                      <div className="absolute right-0 inset-y-0 w-[35%] bg-gradient-to-l from-black/90 to-transparent pointer-events-none" />
                    )}
                  </div>
                </>
              )}

              {/* Thematic Circular Destination Target Zone Matching Circular Blocks */}
              {!isWall && target && destStyle && (
                <div className="absolute inset-0 w-full h-full flex items-center justify-center pointer-events-none p-1">
                  <div
                    className="w-[84%] h-[84%] rounded-full border-2 border-dashed flex items-center justify-center transition-all animate-pulse"
                    style={{
                      borderColor: destStyle.colorHex,
                      backgroundColor: `${destStyle.colorHex}22`,
                      boxShadow: isSolved
                        ? `inset 0 0 14px ${destStyle.colorHex}55, 0 0 12px ${destStyle.colorHex}40`
                        : `inset 0 0 8px ${destStyle.colorHex}30, 0 0 6px ${destStyle.colorHex}25`,
                    }}
                  >
                    <div
                      className="w-1/2 h-1/2 rounded-full border border-dotted opacity-60 flex items-center justify-center"
                      style={{ borderColor: destStyle.colorHex }}
                    >
                      <div
                        className="w-1.5 h-1.5 rounded-full"
                        style={{ backgroundColor: destStyle.colorHex }}
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>
          );
        })}

        {/* Sliding Round Pieces Layer */}
        <div
          className="absolute overflow-visible z-10 pointer-events-none"
          style={{
            top: 'var(--grid-padding)',
            left: 'var(--grid-padding)',
            right: 'var(--grid-padding)',
            bottom: 'var(--grid-padding)',
            width: 'calc(100% - 2 * var(--grid-padding))',
            height: 'calc(100% - 2 * var(--grid-padding))',
          }}
        >
          {currentBlocks.map((block) => {
            const blockType = colorToBlockType(block.color);
            const blockConfig = blockType in config ? config[blockType as keyof ThemeConfig] : undefined;
            const isBlockOnTarget = targets.some((t) => t.x === block.x && t.y === block.y && t.color === block.color);

            return (
              <div
                key={block.id}
                className="absolute aspect-square flex items-center justify-center transition-transform duration-300 ease-out"
                style={{
                  width: 'var(--demo-cell-size)',
                  height: 'var(--demo-cell-size)',
                  transform: `translate3d(calc(${block.x} * (var(--demo-cell-size) + 1px)), calc(${block.y} * (var(--demo-cell-size) + 1px)), 0px)`,
                }}
              >
                <HexagonBlock
                  blockType={blockType}
                  colorId={block.color as any}
                  baseThemeId={baseThemeId}
                  isSolved={isBlockOnTarget}
                  isCircular={true}
                  shape={blockConfig?.shape || 'diamond'}
                />
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

const SlideMatchSplash = ({
  activeTheme,
  onLaunch,
}: {
  activeTheme: ThemeId;
  onLaunch?: (target: string | null) => void;
}) => {
  const [showInstructions, setShowInstructions] = useState(false);
  const [featuredStage, setFeaturedStage] = useState<SlideMatchPuzzle | null>(null);
  const [stats, setStats] = useState<{
    highScore: number;
    highestStage: number;
    dailyRewardAvailable: boolean;
  } | null>(null);

  const activeThemeStyle = THEMES.find((t) => t.id === activeTheme);
  const baseThemeId = getBaseThemeId(activeTheme);
  const config = DEFAULT_THEME_CONFIGS[baseThemeId] || DEFAULT_THEME_CONFIGS.neon;
  const bgClass = getThemeBgClass(activeTheme, activeThemeStyle);

  useEffect(() => {
    trpc.slideMatch.getPostStage
      .query()
      .then((res) => {
        if (res) {
          setFeaturedStage(res);
        }
      })
      .catch((err) => console.warn('Could not fetch Slide Match post stage:', err));

    trpc.slideMatch.getEndlessStats
      .query()
      .then((res) => {
        if (res) {
          setStats({
            highScore: res.highScore,
            highestStage: res.highestStage,
            dailyRewardAvailable: res.dailyRewardAvailable ?? false,
          });
        }
      })
      .catch((err) => console.warn('Could not fetch Slide Match stats:', err));
  }, []);

  return (
    <div
      className={`relative flex h-[100dvh] w-full overflow-hidden flex-col items-center justify-between ${bgClass} px-4 py-3 select-none font-sans text-white`}
    >
      {/* Background Ambient Glow */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden">
        <div className="absolute -top-24 left-1/2 -translate-x-1/2 w-80 h-80 bg-fuchsia-500/15 rounded-full blur-3xl animate-pulse" />
        <div className="absolute -bottom-24 left-1/2 -translate-x-1/2 w-80 h-80 bg-cyan-500/15 rounded-full blur-3xl" />
      </div>

      {/* Top Header */}
      <div className="relative z-20 flex flex-col items-center text-center mt-1 sm:mt-2">
        <h1 className="text-3xl sm:text-4xl font-black neon-text-title tracking-tight drop-shadow-md">
          Slide Match
        </h1>
        <p className="text-[11px] sm:text-xs text-zinc-400 font-mono tracking-widest uppercase mt-0.5">
          {featuredStage?.name ? `Featured: ${featuredStage.name}` : 'Endless Speed Runner'}
        </p>
      </div>

      {/* Interactive Simulation Board Showcase (Direct, No Dark Card Wrapper) */}
      <div className="relative z-10 flex flex-col items-center justify-center my-auto">
        <SlideMatchDemoBoard
          activeTheme={activeTheme}
          baseThemeId={baseThemeId}
          themeConfig={config}
          puzzle={featuredStage}
        />
      </div>

      {/* Bottom Action Section */}
      <div className="relative z-20 flex flex-col items-center gap-2 w-full max-w-xs mb-2">
        <button
          onClick={(e) => {
            onLaunch?.('Slide Match');
            const ok = safeRequestExpandedMode(e, 'slide-match');
            if (!ok) onLaunch?.(null);
          }}
          className="relative flex h-11 sm:h-12 w-full max-w-xs cursor-pointer items-center justify-center gap-2.5 rounded-2xl bg-gradient-to-r from-cyan-600 via-indigo-600 to-purple-600 hover:from-cyan-500 hover:to-purple-500 active:scale-98 text-white font-black text-sm sm:text-base uppercase tracking-wider transition-all shadow-[0_0_25px_rgba(99,102,241,0.4)] hover:shadow-[0_0_35px_rgba(6,182,212,0.6)] border border-cyan-400/60 group"
        >
          <span>Play Speed Runner</span>
          {stats?.dailyRewardAvailable && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-amber-400/25 border border-amber-400/50 text-amber-300 text-xs font-black tracking-normal shadow-sm group-hover:bg-amber-400/40 transition-colors">
              <ShardIcon className="w-3.5 h-3.5 text-cyan-300" />
              <span>+15</span>
            </span>
          )}
        </button>

        <button
          onClick={() => setShowInstructions(true)}
          className="text-xs text-cyan-300/80 hover:text-cyan-200 underline font-mono cursor-pointer pt-0.5 flex items-center gap-1"
        >
          <span>How to Move &amp; Play</span>
          <span>&rarr;</span>
        </button>
      </div>

      {/* Instructions Modal */}
      <SlideMatchInstructionsModal
        isOpen={showInstructions}
        onClose={() => setShowInstructions(false)}
      />
    </div>
  );
};

const MainGameSplash = ({
  onLaunch,
}: {
  onLaunch?: (target: string | null) => void;
}) => {
  return (
    <div className="relative flex h-[100dvh] w-full overflow-hidden flex-col items-center justify-between bg-gradient-to-b from-[#020617] via-[#08152e] via-[#0d2146] to-[#241d18] text-white select-none px-4 py-3 font-sans">
      {/* Background Dawn Horizon & Ambient Atmosphere */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden">
        <div className="absolute inset-x-0 bottom-0 h-48 bg-gradient-to-t from-amber-900/20 via-indigo-950/20 to-transparent" />
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-80 h-80 bg-indigo-500/10 rounded-full blur-3xl animate-pulse" />
      </div>

      {/* Top Header */}
      <div className="relative z-20 flex flex-col items-center text-center mt-1 sm:mt-2">
        <h1 className="text-xl sm:text-2xl font-black tracking-widest text-zinc-100 font-mono uppercase drop-shadow-[0_0_12px_rgba(255,255,255,0.4)]">
          BLOCK DOWN
        </h1>
        <p className="text-[10px] sm:text-xs text-indigo-300/80 font-mono tracking-widest uppercase mt-0.5">
          Open World · 9x9 View
        </p>
      </div>

      {/* Atmospheric Void Preview with Centered White & Grey Whisp */}
      <div className="relative z-10 flex flex-col items-center justify-center my-auto">
        <div className="relative w-48 h-48 sm:w-56 sm:h-56 flex items-center justify-center bg-black rounded-2xl shadow-[0_0_40px_rgba(0,0,0,0.85)]">
          <WhispCharacter size={54} className="drop-shadow-[0_0_20px_rgba(255,255,255,0.9)]" />
        </div>
      </div>

      {/* Bottom CTA */}
      <div className="relative z-20 flex flex-col items-center gap-2 w-full max-w-xs mb-2">
        <button
          onClick={(e) => {
            onLaunch?.('Main Game');
            const ok = safeRequestExpandedMode(e, 'main-game');
            if (!ok) onLaunch?.(null);
          }}
          className="relative flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-2xl bg-zinc-900/90 hover:bg-zinc-800 active:scale-98 text-white font-black text-xs sm:text-sm uppercase tracking-wider transition-all shadow-[0_0_25px_rgba(255,255,255,0.15)] hover:shadow-[0_0_35px_rgba(255,255,255,0.25)] border border-white/20 group"
        >
          <span className="tracking-widest">ENTER WORLD</span>
          <span className="text-[11px] font-mono text-zinc-400 group-hover:translate-x-0.5 transition-transform">
            &rarr;
          </span>
        </button>
      </div>
    </div>
  );
};

export const Splash = () => {
  const [launchingTarget, setLaunchingTarget] = useState<string | null>(null);
  const [levelConfig, setLevelConfig] = useState<any>(null);
  const [playerPos, setPlayerPos] = useState<any>(null);
  const [blockPositions, setBlockPositions] = useState<any[]>([]);
  const [dailyNumber, setDailyNumber] = useState<number | null>(null);
  const [currency, setCurrency] = useState<number | null>(null);

  const [selectedTier, setSelectedTier] = useState<DailyTier>(() => {
    try {
      const saved = localStorage.getItem('block_down_selected_tier');
      if (
        saved &&
        (saved === 'very-easy' ||
          saved === 'easy' ||
          saved === 'medium' ||
          saved === 'hard' ||
          saved === 'very-hard' ||
          saved === 'extreme' ||
          saved === 'standard')
      ) {
        return saved as DailyTier;
      }
    } catch {
      // ignore
    }
    return 'very-easy';
  });
  const [tiersData, setTiersData] = useState<{ easy: DailyTierInfo; standard: DailyTierInfo } | null>(null);
  const [allTiersData, setAllTiersData] = useState<DailyTierInfo[]>([]);
  // Daily format version & difficulty
  const [dailyFormat, setDailyFormat] = useState<DailyFormatVersion>('single_daily');
  const [dailyDifficulty, setDailyDifficulty] = useState<'medium' | 'hard'>('medium');
  const [easyLevelConfig, setEasyLevelConfig] = useState<any>(null);
  const [standardLevelConfig, setStandardLevelConfig] = useState<any>(null);

  const [lastAction, setLastAction] = useState<'move' | 'teleport' | 'reset'>('reset');
  const prevPlayerPos = useRef<any>(null);
  const prevBlockPositions = useRef<any[]>([]);
  const [isCompleted, setIsCompleted] = useState<boolean>(false);
  const [totalCompletions, setTotalCompletions] = useState<number>(0);
  const [totalStarts, setTotalStarts] = useState<number>(0);
  const [streak, setStreak] = useState<number>(0);
  const [isCurrentDaily, setIsCurrentDaily] = useState<boolean>(false);
  const [hasClaimedDailyStartBonus, setHasClaimedDailyStartBonus] = useState<boolean>(false);
  const [isMainGameScreen, setIsMainGameScreen] = useState<boolean>(false);
  const [isSlideMatchPost, setIsSlideMatchPost] = useState<boolean>(false);
  const [isSurveyPost, setIsSurveyPost] = useState<boolean>(false);
  const [surveyId, setSurveyId] = useState<string | undefined>(undefined);
  const loadedNumberRef = useRef<number | null>(null);

  const dailyNumVal = dailyNumber || 1;
  const themeIndex = (dailyNumVal - 1) % THEMES.length;
  const activeTheme = levelConfig?.theme || THEMES[themeIndex]?.id || 'neon';
  const baseTheme = getBaseThemeId(activeTheme);
  const activeThemeStyle = THEMES.find((t) => t.id === activeTheme) || THEMES[themeIndex];
  const themeConfig = DEFAULT_THEME_CONFIGS[baseTheme] || DEFAULT_THEME_CONFIGS.neon;
  const activeCharacter = levelConfig?.character || levelConfig?.theme || THEMES[themeIndex]?.id || 'neon';
  const isLowSolveRate = totalStarts > 0 && totalCompletions / totalStarts < 0.5;
  const statColorClass = isLowSolveRate ? 'text-red-400' : 'text-emerald-400';

  const trajectoryGuide = useMemo(() => {
    if (!levelConfig?.blocks?.length || !levelConfig?.destinations?.length) return null;
    for (const block of levelConfig.blocks) {
      const matchingDest = levelConfig.destinations.find(
        (d: any) =>
          (d.color === block.type || d.type === block.type || d.color === block.color) &&
          (d.pos.x !== block.pos.x || d.pos.y !== block.pos.y)
      );
      if (matchingDest) {
        const themeBlockCfg = themeConfig?.[block.type as keyof ThemeConfig];
        const color = themeBlockCfg?.color || '#38bdf8';
        return {
          from: block.pos,
          to: matchingDest.pos,
          color,
        };
      }
    }
    return null;
  }, [levelConfig, themeConfig]);

  const activeTrajectoryGuide = lastAction === 'reset' ? trajectoryGuide : null;

  const handleSwitchTier = async (tier: DailyTier, _level?: DailyDifficultyTier) => {
    if (tier === selectedTier) return;
    setSelectedTier(tier);
    void trpc.puzzle.setSelectedTier.mutate({ tier }).catch(() => { });

    // 1. Check allTiersData for matching puzzle
    const matchingTier = allTiersData.find((t) => t.tier === tier);
    if (matchingTier) {
      try {
        const puz = await trpc.puzzle.getById.query(matchingTier.puzzleId);
        if (puz) {
          const converted = convertPuzzleToLevelConfig(puz);
          setLevelConfig(converted);
          setPlayerPos(converted.startPos);
          setBlockPositions(converted.blocks);
          prevPlayerPos.current = converted.startPos;
          prevBlockPositions.current = converted.blocks;
          setLastAction('reset');
          return;
        }
      } catch (e) {
        console.error('Failed to load selected tier puzzle:', e);
      }
    }

    // 2. Fallback to cached configs
    const targetConfig = tier === 'easy' ? (easyLevelConfig || levelConfig) : (standardLevelConfig || levelConfig);
    if (targetConfig) {
      setLevelConfig(targetConfig);
      setPlayerPos(targetConfig.startPos);
      setBlockPositions(targetConfig.blocks);
      prevPlayerPos.current = targetConfig.startPos;
      prevBlockPositions.current = targetConfig.blocks;
      setLastAction('reset');
    }
  };

  useEffect(() => {
    document.documentElement.classList.add('splash-mode');
    document.body.classList.add('splash-mode');
  }, []);

  // Safeguard: auto-clear launching loading overlay after 3.5s if expanded transition does not unload inline view
  useEffect(() => {
    if (!launchingTarget) return;
    const timer = setTimeout(() => {
      setLaunchingTarget(null);
    }, 3500);
    return () => clearTimeout(timer);
  }, [launchingTarget]);

  // When returning to inline presentation (expanded modal closed), dismiss any residual loader
  useEffect(() => {
    const handleFocus = () => {
      setLaunchingTarget(null);
    };
    window.addEventListener('focus', handleFocus);
    return () => {
      window.removeEventListener('focus', handleFocus);
    };
  }, []);

  useEffect(() => {
    const fetchSplash = async () => {
      trackClientEvent('screen_view_daily');

      try {
        // Fetch puzzle and currency with a 6-second timeout safeguard so stalled proxies never freeze the splash page
        const timeoutPromise = new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error('Splash fetch timeout')), 6000)
        );

        const fetchPromise = Promise.all([
          trpc.puzzle.getForPost.query(),
          currency === null ? trpc.currency.get.query().catch(() => null) : Promise.resolve(null),
        ]);

        const [postPuzzle, currencyRes] = await Promise.race([
          fetchPromise,
          timeoutPromise,
        ]);

        if (currencyRes) {
          setCurrency(currencyRes.currency);
        }

        if (postPuzzle) {
          loadedNumberRef.current = postPuzzle.number;
          setDailyNumber(postPuzzle.number);
          setIsCompleted(postPuzzle.isCompleted);
          setTotalCompletions(postPuzzle.totalCompletions);
          setTotalStarts(postPuzzle.totalAttempts || postPuzzle.totalCompletions || 0);
          if (postPuzzle.tier) {
            setSelectedTier(postPuzzle.tier);
          }
          if (postPuzzle.tiers) {
            setTiersData(postPuzzle.tiers);
          }
          if ((postPuzzle as any).dailyFormat) {
            setDailyFormat((postPuzzle as any).dailyFormat);
          }
          if ((postPuzzle as any).difficulty) {
            setDailyDifficulty((postPuzzle as any).difficulty);
          }
          if ((postPuzzle as any).allTiers) {
            setAllTiersData((postPuzzle as any).allTiers);
          }
          if (postPuzzle.easyPuzzle) {
            const easyConverted = convertPuzzleToLevelConfig(postPuzzle.easyPuzzle);
            setEasyLevelConfig(easyConverted);
          }
          if (postPuzzle.standardPuzzle) {
            const stdConverted = convertPuzzleToLevelConfig(postPuzzle.standardPuzzle);
            setStandardLevelConfig(stdConverted);
          }
          if (postPuzzle.streak?.currentStreak !== undefined) {
            setStreak(postPuzzle.streak.currentStreak);
          }
          if (postPuzzle.isCurrentDaily !== undefined) {
            setIsCurrentDaily(postPuzzle.isCurrentDaily);
          }
          if (postPuzzle.hasClaimedDailyStartBonus !== undefined) {
            setHasClaimedDailyStartBonus(postPuzzle.hasClaimedDailyStartBonus);
          }
          if ((postPuzzle as any).isMainGameScreen !== undefined) {
            setIsMainGameScreen(Boolean((postPuzzle as any).isMainGameScreen));
          } else if ((postPuzzle as any).isMainAppPost !== undefined) {
            setIsMainGameScreen(Boolean((postPuzzle as any).isMainAppPost));
          }
          if (postPuzzle.isSlideMatchPost !== undefined) {
            setIsSlideMatchPost(postPuzzle.isSlideMatchPost);
          }
          if (postPuzzle.isSurveyPost !== undefined) {
            setIsSurveyPost(postPuzzle.isSurveyPost);
          }
          if (postPuzzle.surveyId) {
            setSurveyId(postPuzzle.surveyId);
          }
          if (postPuzzle.puzzle) {
            const converted = convertPuzzleToLevelConfig(postPuzzle.puzzle);
            setLevelConfig(converted);
            setPlayerPos(converted.startPos);
            setBlockPositions(converted.blocks);
            prevPlayerPos.current = converted.startPos;
            prevBlockPositions.current = converted.blocks;
            return;
          }
        }
      } catch (e) {
        console.error('Failed to load puzzle for splash, using fallback level:', e);
      }

      // Safe static fallback
      const fallback = LEVEL_CONFIGS.daily;
      setLevelConfig(fallback);
      setPlayerPos(fallback.startPos);
      setBlockPositions(fallback.blocks);
      prevPlayerPos.current = fallback.startPos;
      prevBlockPositions.current = fallback.blocks;
    };

    void fetchSplash();
  }, []);

  // Solver playback simulation loop
  useEffect(() => {
    if (!levelConfig || !levelConfig.startPos || !levelConfig.blocks) return;

    // Reset positions to puzzle initial state
    setPlayerPos(levelConfig.startPos);
    setBlockPositions(levelConfig.blocks);
    prevPlayerPos.current = levelConfig.startPos;
    prevBlockPositions.current = levelConfig.blocks;

    let currentIndex = 0;
    let timeoutId: any = null;

    const splashLimit = typeof levelConfig.splashMovesCount === 'number' && levelConfig.splashMovesCount >= 0
      ? levelConfig.splashMovesCount
      : 3;
    const movesToPlay = (levelConfig.moves || []).slice(0, splashLimit);

    if (movesToPlay.length === 0) return;

    let simPlayer = { ...levelConfig.startPos };
    let simBlocks = levelConfig.blocks.map((b: any) => ({ ...b, pos: { ...b.pos } }));

    const scheduleNextMove = (delay: number) => {
      if (timeoutId) clearTimeout(timeoutId);
      timeoutId = setTimeout(() => {
        if (document.hidden) return;

        if (currentIndex >= movesToPlay.length) {
          setLastAction('reset');
          simPlayer = { ...levelConfig.startPos };
          simBlocks = levelConfig.blocks.map((b: any) => ({ ...b, pos: { ...b.pos } }));
          setPlayerPos(simPlayer);
          setBlockPositions(simBlocks);
          prevPlayerPos.current = simPlayer;
          prevBlockPositions.current = simBlocks;
          currentIndex = 0;
          scheduleNextMove(2500); // Pause before replaying
          return;
        }

        const move = movesToPlay[currentIndex];
        const dir = dirToVector(move);
        if (dir && (dir.x !== 0 || dir.y !== 0)) {
          const next = getNextState(simPlayer, simBlocks, dir, levelConfig);
          prevPlayerPos.current = simPlayer;
          prevBlockPositions.current = simBlocks;
          simPlayer = next.player;
          simBlocks = next.blocks;
          if (next.action !== 'none') {
            setLastAction(next.action);
          }
          setPlayerPos(simPlayer);
          setBlockPositions(simBlocks);
        }

        currentIndex++;
        scheduleNextMove(650);
      }, delay);
    };

    const handleVisibilityChange = () => {
      if (!document.hidden && currentIndex < movesToPlay.length) {
        scheduleNextMove(300);
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);

    // Initial load grace period (800ms) before first move
    scheduleNextMove(800);

    return () => {
      if (timeoutId) clearTimeout(timeoutId);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [levelConfig]);



  // 0. If viewing a Community Survey / Poll Post -> Interactive Survey Splash Card
  if (isSurveyPost) {
    return <SurveySplash activeTheme={activeTheme} surveyId={surveyId} />;
  }

  // 1. If viewing the Slide Match Dedicated Speed Runner Post -> Slide Match Animated Showcase
  if (isSlideMatchPost) {
    return (
      <>
        {launchingTarget && (
          <SplashLoader
            fullScreen
            message={`LAUNCHING ${launchingTarget.toUpperCase()}...`}
            subText="ENTERING SPEED ARENA"
            onDismiss={() => setLaunchingTarget(null)}
          />
        )}
        <SlideMatchSplash activeTheme={activeTheme} onLaunch={setLaunchingTarget} />
      </>
    );
  }

  // 2. If viewing the Main Game Screen (15x15 Open World Void) -> Atmospheric Whisp Showcase
  if (isMainGameScreen) {
    return (
      <>
        {launchingTarget && (
          <SplashLoader
            fullScreen
            message={`OPENING ${launchingTarget.toUpperCase()}...`}
            subText="ENTERING THE VOID"
            onDismiss={() => setLaunchingTarget(null)}
          />
        )}
        <MainGameSplash onLaunch={setLaunchingTarget} />
      </>
    );
  }

  const handleLaunchDaily = (e: ReactMouseEvent<HTMLElement>) => {
    const tierMeta = getTierMeta(selectedTier);
    setLaunchingTarget(dailyFormat === 'single_daily' ? 'Daily Puzzle' : `Daily ${tierMeta.name}`);
    try {
      localStorage.setItem('block_down_selected_tier', selectedTier);
    } catch {
      // ignore
    }
    void trpc.puzzle.setSelectedTier.mutate({ tier: selectedTier }).catch(() => { });
    const ok = safeRequestExpandedMode(e, 'game');
    if (!ok) {
      setLaunchingTarget(null);
    }
  };

  const renderPlayButton = (extraClass = '') => (
    <div className={cn('flex justify-center items-center shrink-0 w-full z-20', extraClass)}>
      {!levelConfig ? (
        <div className="relative flex h-11 sm:h-12 w-full max-w-xs items-center justify-center gap-2 rounded-2xl bg-cyan-950/50 border border-cyan-500/30 text-cyan-400/60 font-black text-xs uppercase tracking-wider overflow-hidden">
          <div className="absolute inset-0 bg-gradient-to-r from-transparent via-cyan-400/15 to-transparent animate-splash-progress w-full" />
          <span className="font-mono text-xs tracking-widest text-cyan-300/80">CONNECTING TO GRID...</span>
        </div>
      ) : (
        <button
          className="relative flex h-11 sm:h-12 w-full max-w-xs cursor-pointer items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-cyan-500 via-indigo-600 to-fuchsia-600 hover:from-cyan-400 hover:via-indigo-500 hover:to-fuchsia-500 active:scale-98 text-white font-black text-xs sm:text-sm uppercase tracking-wider transition-all shadow-[0_0_25px_rgba(99,102,241,0.5)] hover:shadow-[0_0_35px_rgba(6,182,212,0.7)] border border-cyan-300/70 group overflow-hidden"
          onClick={handleLaunchDaily}
        >
          {/* Subtle sweep highlight */}
          <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/15 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-1000 pointer-events-none" />

          <svg className="w-4 h-4 text-cyan-200 fill-current shrink-0 group-hover:scale-110 transition-transform" viewBox="0 0 24 24">
            <path d="M8 5v14l11-7z" />
          </svg>
          <span className="tracking-wide">
            {isCompleted
              ? (dailyFormat === 'single_daily' ? 'Replay Daily Puzzle' : `Replay ${getTierMeta(selectedTier).name}`)
              : (dailyFormat === 'single_daily' ? `Play Daily (${dailyDifficulty.toUpperCase()})` : `Play ${getTierMeta(selectedTier).name}`)}
          </span>
          {isCurrentDaily && !hasClaimedDailyStartBonus && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-amber-400/30 border border-amber-300/60 text-amber-200 text-xs font-black tracking-normal shadow-sm group-hover:bg-amber-400/40 transition-colors">
              <ShardIcon className="w-3.5 h-3.5 text-amber-300" />
              <span>+{dailyFormat === 'single_daily' ? (dailyDifficulty === 'hard' ? 25 : 15) : getTierMeta(selectedTier).shardsReward}</span>
            </span>
          )}
        </button>
      )}
    </div>
  );

  return (
    <div className={`relative flex h-[100dvh] w-full overflow-hidden flex-col items-center justify-between gap-1 sm:gap-1.5 ${getThemeBgClass(activeTheme, activeThemeStyle)} px-2 sm:px-4 py-1.5 sm:py-3 select-none`}>
      {launchingTarget && (
        <SplashLoader
          fullScreen
          message={`LAUNCHING ${launchingTarget.toUpperCase()}...`}
          subText="ENTERING QUANTUM ARENA"
          onDismiss={() => setLaunchingTarget(null)}
        />
      )}
      {/* Top Header Bar */}
      <div className="w-full max-w-sm flex items-center justify-between px-3.5 py-1.5 bg-slate-950/75 backdrop-blur-md rounded-2xl border border-white/10 shadow-[0_0_15px_rgba(0,0,0,0.4)] shrink-0 z-30">
        <div className="flex items-center gap-2">
          <span className="text-xs sm:text-sm font-black tracking-wider neon-text-title text-cyan-300">
            BLOCK DOWN
          </span>
          <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-cyan-500/20 border border-cyan-400/40 text-cyan-200 shadow-[0_0_8px_rgba(6,182,212,0.25)]">
            {dailyNumber !== null && dailyNumber > 0 ? `DAILY #${dailyNumber}` : 'DAILY'}
          </span>
        </div>
        {streak > 0 && (
          <div className="flex items-center gap-1 text-[10px] font-mono font-bold text-red-200 bg-red-950/40 border border-red-500/40 px-2 py-0.5 rounded-full shadow-[0_0_8px_rgba(239,68,68,0.25)]">
            <PuzzleShape shape="fire" className="w-3 h-3 text-red-400" />
            <span>{streak}d STREAK</span>
          </div>
        )}
      </div>

      {/* Main Content Area: Side-by-side 2-column on Desktop (>=600px), Vertical Stack on Mobile (<600px) */}
      <div className="w-full flex-1 min-h-0 flex flex-col min-[600px]:flex-row items-center justify-between min-[600px]:justify-center gap-1.5 min-[600px]:gap-3 min-[720px]:gap-5 max-w-4xl px-2 min-[600px]:px-3 min-[720px]:px-4 overflow-hidden">
        {/* Left Side (Desktop) / Top Section (Mobile): Puzzle Header, Info & Tiers */}
        <div className="w-full max-w-[340px] min-[600px]:max-w-none min-[600px]:w-[240px] min-[720px]:w-[260px] shrink-0 flex flex-col items-center justify-center gap-1.5 min-[600px]:gap-2 z-20">
          {!levelConfig ? (
            <div className="flex flex-col items-center gap-1.5 py-0.5">
              <div className="h-6 w-44 rounded-lg bg-cyan-950/60 border border-cyan-500/30 animate-pulse flex items-center justify-center">
                <span className="text-[10px] font-mono font-bold tracking-widest text-cyan-400/80 uppercase">DECODING SECTOR...</span>
              </div>
              <div className="h-3 w-28 rounded-full bg-white/5 animate-pulse" />
            </div>
          ) : (
            <>
              {/* Top Banner: Daily Number, Streak Badge & Challenge Title */}
              <div className="w-full flex flex-col items-center text-center gap-0.5">
                <div className="flex items-center justify-center gap-1.5 w-full flex-wrap">
                  <span className="px-2.5 py-0.5 rounded-full bg-cyan-500/20 border border-cyan-400/40 text-cyan-300 font-mono font-bold text-[10px] tracking-wider uppercase shadow-[0_0_8px_rgba(6,182,212,0.25)]">
                    {dailyNumber !== null && dailyNumber > 0 ? `Daily #${dailyNumber}` : 'Challenge'}
                  </span>
                  {dailyFormat === 'single_daily' && (
                    <span
                      className={cn(
                        'px-2.5 py-0.5 rounded-full font-mono font-bold text-[10px] tracking-wider uppercase shadow-sm border',
                        dailyDifficulty === 'hard'
                          ? 'bg-amber-500/20 border-amber-400/50 text-amber-300 shadow-[0_0_8px_rgba(245,158,11,0.25)]'
                          : 'bg-blue-500/20 border-blue-400/50 text-blue-300 shadow-[0_0_8px_rgba(59,130,246,0.25)]'
                      )}
                    >
                      {dailyDifficulty.toUpperCase()}
                    </span>
                  )}
                  {(dailyNumber !== null && dailyNumber > 0 || isCurrentDaily) && (
                    <span
                      className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-red-500/20 border border-red-500/40 text-red-200 font-mono font-bold text-[10px] shadow-[0_0_8px_rgba(239,68,68,0.25)]"
                      title={`Daily Streak: ${streak} days (+${Math.min(150, Math.max(1, (streak || 0) + (isCompleted ? 0 : 1)))} Whisps)`}
                    >
                      <PuzzleShape shape="fire" className="w-3 h-3 text-red-400" />
                      <span>{streak > 0 ? `${streak}d Streak` : 'Daily Streak'}</span>
                    </span>
                  )}
                </div>
                <div className="flex items-center justify-center gap-1.5 w-full mt-0.5">
                  {dailyFormat !== 'single_daily' && (
                    <TierGlyph
                      tier={getTierMeta(selectedTier).tier}
                      colorHex={getTierMeta(selectedTier).colorHex}
                      className="w-4 h-4 shrink-0 drop-shadow-[0_0_6px_rgba(255,255,255,0.4)]"
                    />
                  )}
                  <h1 className="text-base sm:text-xl font-black neon-text-title tracking-tight leading-tight truncate">
                    {dailyFormat === 'single_daily'
                      ? (dailyNumber !== null && dailyNumber > 0 ? `Daily Puzzle #${dailyNumber}` : 'Daily Challenge')
                      : getTierMeta(selectedTier).name}
                  </h1>
                </div>
                {(!dailyNumber || dailyNumber <= 0) && levelConfig?.author && levelConfig.author !== 'system' && levelConfig.author !== 'admin' && (
                  <span className="text-[10px] text-zinc-400 font-mono font-medium -mt-0.5">
                    by {levelConfig.author}
                  </span>
                )}
              </div>

              {/* Provocative Plain-English Gameplay & Challenge Hook */}
              <div className="w-full text-center px-2 py-1 sm:py-1.5 rounded-xl bg-cyan-950/40 border border-cyan-500/25 text-cyan-200 text-[11px] sm:text-xs font-semibold leading-tight shadow-sm select-none">
                <span className="text-zinc-300 font-normal">Push blocks into matching frames. </span>
                <span className="text-white font-black">
                  Can you beat Par {levelConfig?.par || 0}?
                </span>
              </div>

              {/* Multi-Tier Hub Selector: Only for legacy v2_six_tier posts */}
              {dailyFormat === 'v2_six_tier' && dailyNumber !== null && dailyNumber > 0 && (
                <div className="w-full flex flex-col gap-0.5">
                  <div className="flex items-center justify-between text-[10px] font-mono text-zinc-400 px-1">
                    <span>Difficulty:</span>
                    <span className="text-amber-300 font-bold">+{getTierMeta(selectedTier).shardsReward} Shards</span>
                  </div>
                  <DailyTierSelector
                    selectedTier={selectedTier}
                    onSelectTier={handleSwitchTier}
                    tiersData={allTiersData.length > 0 ? allTiersData : tiersData}
                    compact={true}
                    columns="strip"
                    className="w-full"
                  />
                </div>
              )}

              {/* Unified Stats Pill: Target & Solved Stats */}
              <div className="w-full py-1.5 px-3 rounded-2xl bg-black/60 border border-white/10 backdrop-blur-md shadow-inner flex items-center justify-between gap-2 text-[11px] font-mono select-none">
                <div className="flex items-center gap-1.5">
                  <span className="text-zinc-400">Target:</span>
                  <span className="text-amber-300 font-bold">Par {levelConfig?.par || 0}</span>
                </div>
                <div className="h-3 w-px bg-white/20" />
                <div className="flex items-center gap-1.5 font-bold">
                  {(tiersData ? (selectedTier === 'easy' ? tiersData.easy.completed : tiersData.standard.completed) : isCompleted) ? (
                    <span className="text-emerald-400 flex items-center gap-1">
                      <svg className="w-3 h-3 text-emerald-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                      </svg>
                      <span>Solved</span>
                    </span>
                  ) : (
                    <span className={statColorClass}>
                      {totalStarts > 0 && selectedTier !== 'very-easy'
                        ? `Avg: ${(levelConfig?.par || 8) + Math.max(3, Math.round((1 - totalCompletions / totalStarts) * 6))} Pushes`
                        : `${totalCompletions} Solved`}
                    </span>
                  )}
                </div>
              </div>

              {/* Desktop Play Button */}
              {renderPlayButton('hidden min-[600px]:flex pt-0.5')}
            </>
          )}
        </div>

        {/* Right Side (Desktop) / Center (Mobile): Game Preview Board with Single-Focus Tap-to-Play */}
        <div
          onClick={handleLaunchDaily}
          className="splash-board-container relative group cursor-pointer flex-1 w-full h-full min-h-0 min-w-0 flex items-center justify-center select-none p-1 sm:p-2 overflow-hidden transition-all duration-300 hover:scale-[1.01] active:scale-[0.99]"
          title="Click to Play Today's Puzzle"
        >
          {/* Ambient Radial Backlight Glow */}
          <div className="absolute inset-0 pointer-events-none flex items-center justify-center overflow-hidden">
            <div className="w-56 h-56 sm:w-80 sm:h-80 rounded-full bg-cyan-500/15 group-hover:bg-cyan-500/30 blur-3xl transition-all duration-500" />
          </div>

          <div className="relative z-10 flex items-center justify-center w-full h-full max-w-full max-h-full">
            {!levelConfig ? (
              <SplashLoader />
            ) : (
              <div className="pointer-events-none flex justify-center items-center max-w-full max-h-full animate-fade-in relative">
                {playerPos && blockPositions && (
                  <ThemeBoardRenderer
                    gridSize={levelConfig.gridSize}
                    walls={levelConfig.walls}
                    destinations={levelConfig.destinations}
                    blocks={blockPositions}
                    portals={levelConfig.portals}
                    playerPos={playerPos}
                    activeTheme={activeTheme}
                    themeConfig={themeConfig}
                    isAnimated={true}
                    cellSize="var(--splash-cell-size)"
                    prevBlocks={prevBlockPositions.current}
                    prevPlayerPos={prevPlayerPos.current}
                    activeThemeStyle={activeThemeStyle}
                    lastAction={lastAction}
                    activeCharacter={activeCharacter}
                    showTrails={false}
                    isPreview={true}
                    trajectoryGuide={activeTrajectoryGuide}
                  />
                )}
              </div>
            )}
          </div>
        </div>

        {/* Mobile Play Button */}
        {renderPlayButton('flex min-[600px]:hidden mb-1 max-w-[340px]')}
      </div>
    </div>
  );
};

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Splash />
  </StrictMode>
);
