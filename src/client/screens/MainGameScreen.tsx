import { useState, useEffect, useRef, useCallback, type TouchEvent as ReactTouchEvent } from 'react';
import { showToast } from '@devvit/web/client';
import { DuckCharacter } from '../components/DuckCharacter';
import { type DuckFacing } from '../components/duckSprites';
import { trpc } from '../trpc';
import { OriginSeal } from '../components/world/OriginSeal';
import { WorldDoor } from '../components/world/WorldDoor';
import { GameTableBlock } from '../components/world/GameTableBlock';
import { DoorPuzzleModal } from '../components/world/DoorPuzzleModal';
import {
  type BoardId,
  type CardinalDirection,
  type DoorConfig,
  CARDINAL_OFFSETS,
  WORLD_BOARDS,
  isWalkableWorldTile,
  getInteractableInFront,
} from '../../shared/world/chunkData';

export type MainGameScreenProps = {
  onOpenDevPanel?: () => void;
  onLaunchDaily?: () => void;
};

type Position = { x: number; y: number };

const MOVE_INTERVAL_MS = 120; // 120ms per tile movement on continuous hold
const TURN_HOLD_DELAY_MS = 95; // Brief hold threshold so quick taps turn in place without feeling sluggish
const MOVE_TRANSITION_MS = 140; // 140ms smooth cubic-bezier interpolation

const toVisualFacing = (dir: CardinalDirection): DuckFacing => {
  if (dir === 'up') return 'forward';
  if (dir === 'down') return 'down';
  if (dir === 'left') return 'left';
  return 'right-down';
};

const isValidBoardId = (value: unknown): value is BoardId =>
  value === 'sanctuary-1' || value === 'sanctuary-2';

export const MainGameScreen = ({ onOpenDevPanel, onLaunchDaily }: MainGameScreenProps) => {
  // Active board ID restored safely from localStorage
  const [currentBoardId, setCurrentBoardId] = useState<BoardId>(() => {
    if (typeof window !== 'undefined') {
      try {
        const savedBoard = localStorage.getItem('block_down_world_board');
        if (isValidBoardId(savedBoard)) {
          return savedBoard;
        }
      } catch {
        // Fall back to sanctuary-1
      }
    }
    return 'sanctuary-1';
  });

  // Safe initial position restoration from localStorage
  const [playerPos, setPlayerPos] = useState<Position>(() => {
    if (typeof window !== 'undefined') {
      try {
        const savedBoard = localStorage.getItem('block_down_world_board');
        const initialBoard: BoardId = isValidBoardId(savedBoard) ? savedBoard : 'sanctuary-1';
        const saved = localStorage.getItem('block_down_world_pos');
        if (saved) {
          const parsed = JSON.parse(saved);
          if (
            typeof parsed?.x === 'number' &&
            typeof parsed?.y === 'number' &&
            isWalkableWorldTile(parsed.x, parsed.y, initialBoard)
          ) {
            return { x: parsed.x, y: parsed.y };
          }
        }
      } catch {
        // Fall back to default spawn
      }
    }
    return { x: 7, y: 7 };
  });

  // 4-way logical facing (for interactions) + visual sprite facing
  const [cardinalFacing, setCardinalFacing] = useState<CardinalDirection>('down');
  const [isMoving, setIsMoving] = useState<boolean>(false);
  const stopMovingTimerRef = useRef<number | null>(null);

  // Door unlock state persisted locally
  const [unlockedDoors, setUnlockedDoors] = useState<Record<string, boolean>>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem('block_down_unlocked_doors');
        if (saved) {
          const parsed = JSON.parse(saved);
          if (parsed && typeof parsed === 'object') {
            return parsed;
          }
        }
      } catch {
        // Ignore storage errors
      }
    }
    return {};
  });

  const [activeDoorModal, setActiveDoorModal] = useState<DoorConfig | null>(null);
  const [isModerator, setIsModerator] = useState<boolean>(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const currentBoard = WORLD_BOARDS[currentBoardId];
  const playerPosRef = useRef<Position>(playerPos);
  const currentBoardIdRef = useRef<BoardId>(currentBoardId);
  const cardinalFacingRef = useRef<CardinalDirection>(cardinalFacing);
  const activeDoorModalRef = useRef<DoorConfig | null>(activeDoorModal);

  useEffect(() => {
    playerPosRef.current = playerPos;
    try {
      localStorage.setItem('block_down_world_pos', JSON.stringify(playerPos));
    } catch {
      // LocalStorage access might fail in sandbox
    }
  }, [playerPos]);

  useEffect(() => {
    currentBoardIdRef.current = currentBoardId;
    try {
      localStorage.setItem('block_down_world_board', currentBoardId);
    } catch {
      // LocalStorage access might fail in sandbox
    }
  }, [currentBoardId]);

  useEffect(() => {
    cardinalFacingRef.current = cardinalFacing;
  }, [cardinalFacing]);

  useEffect(() => {
    activeDoorModalRef.current = activeDoorModal;
  }, [activeDoorModal]);

  useEffect(() => {
    try {
      localStorage.setItem('block_down_unlocked_doors', JSON.stringify(unlockedDoors));
    } catch {
      // LocalStorage access might fail in sandbox
    }
  }, [unlockedDoors]);

  // Clean up walking timer on unmount
  useEffect(() => {
    return () => {
      if (stopMovingTimerRef.current !== null) {
        window.clearTimeout(stopMovingTimerRef.current);
      }
    };
  }, []);

  // Check moderator status for the discreet [Dev] pill
  useEffect(() => {
    trpc.dev.checkAuth
      .query()
      .then((res) => setIsModerator(res.isModerator))
      .catch(() => {});
  }, []);

  const triggerWalkStep = useCallback(() => {
    setIsMoving(true);
    if (stopMovingTimerRef.current !== null) {
      window.clearTimeout(stopMovingTimerRef.current);
    }
    stopMovingTimerRef.current = window.setTimeout(() => {
      setIsMoving(false);
    }, 200);
  }, []);

  const stepInDirection = useCallback(
    (dir: CardinalDirection) => {
      cardinalFacingRef.current = dir;
      setCardinalFacing(dir);
      triggerWalkStep();

      const offset = CARDINAL_OFFSETS[dir];
      const current = playerPosRef.current;
      const nextX = current.x + offset.x;
      const nextY = current.y + offset.y;

      if (isWalkableWorldTile(nextX, nextY, currentBoardIdRef.current)) {
        setPlayerPos({ x: nextX, y: nextY });
      }
    },
    [triggerWalkStep]
  );

  const enterDoor = useCallback((door: DoorConfig) => {
    currentBoardIdRef.current = door.targetBoardId;
    playerPosRef.current = door.targetSpawn;
    cardinalFacingRef.current = door.targetFacing;
    setCurrentBoardId(door.targetBoardId);
    setPlayerPos(door.targetSpawn);
    setCardinalFacing(door.targetFacing);
  }, []);

  const isDoorLocked = useCallback(
    (door: DoorConfig) => door.lockedByDefault && !unlockedDoors[door.id],
    [unlockedDoors]
  );

  const facingInteractable = getInteractableInFront(
    playerPos.x,
    playerPos.y,
    cardinalFacing,
    currentBoardId
  );

  const handleInteract = useCallback(() => {
    if (activeDoorModalRef.current) return;

    const interactable = getInteractableInFront(
      playerPosRef.current.x,
      playerPosRef.current.y,
      cardinalFacingRef.current,
      currentBoardIdRef.current
    );

    if (!interactable) return;

    if (interactable.type === 'door') {
      const { door } = interactable;
      if (isDoorLocked(door)) {
        setActiveDoorModal(door);
      } else {
        enterDoor(door);
      }
      return;
    }

    if (interactable.type === 'game-table') {
      if (onLaunchDaily) {
        onLaunchDaily();
      } else {
        showToast('Game Table (G) — Ready for puzzles!');
      }
    }
  }, [enterDoor, isDoorLocked, onLaunchDaily]);

  const handleUnlockDoor = useCallback(() => {
    if (!activeDoorModal) return;
    const door = activeDoorModal;
    setUnlockedDoors((prev) => ({ ...prev, [door.id]: true }));
    setActiveDoorModal(null);
    enterDoor(door);
  }, [activeDoorModal, enterDoor]);

  // Active key state for turn-in-place + smooth 120ms continuous movement
  const heldDirectionRef = useRef<CardinalDirection | null>(null);
  const turnHoldStartRef = useRef<number | null>(null);
  const lastMoveTimeRef = useRef<number>(0);
  const animFrameRef = useRef<number | null>(null);

  useEffect(() => {
    const loop = (timestamp: number) => {
      if (!activeDoorModalRef.current && heldDirectionRef.current) {
        if (turnHoldStartRef.current !== null) {
          if (timestamp - turnHoldStartRef.current >= TURN_HOLD_DELAY_MS) {
            turnHoldStartRef.current = null;
            stepInDirection(heldDirectionRef.current);
            lastMoveTimeRef.current = timestamp;
          }
        } else if (timestamp - lastMoveTimeRef.current >= MOVE_INTERVAL_MS) {
          stepInDirection(heldDirectionRef.current);
          lastMoveTimeRef.current = timestamp;
        }
      }
      animFrameRef.current = requestAnimationFrame(loop);
    };

    animFrameRef.current = requestAnimationFrame(loop);

    return () => {
      if (animFrameRef.current !== null) {
        cancelAnimationFrame(animFrameRef.current);
      }
    };
  }, [stepInDirection]);

  const activeKeysRef = useRef<Set<string>>(new Set());

  const resolveDirectionFromKeys = (): CardinalDirection | null => {
    const keys = activeKeysRef.current;
    const left = keys.has('arrowleft') || keys.has('keya');
    const right = keys.has('arrowright') || keys.has('keyd');
    const up = keys.has('arrowup') || keys.has('keyw');
    const down = keys.has('arrowdown') || keys.has('keys');

    if (left && !right) return 'left';
    if (right && !left) return 'right';
    if (up && !down) return 'up';
    if (down && !up) return 'down';
    return null;
  };

  // Keyboard navigation + interaction shortcut
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (activeDoorModalRef.current) return;

      const code = e.code.toLowerCase();

      if (code === 'space' || code === 'enter' || code === 'keye') {
        e.preventDefault();
        handleInteract();
        return;
      }

      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'keyw', 'keya', 'keys', 'keyd'].includes(code)) {
        e.preventDefault();
        if (!activeKeysRef.current.has(code)) {
          activeKeysRef.current.add(code);
          const dir = resolveDirectionFromKeys();
          heldDirectionRef.current = dir;

          if (dir) {
            const now = performance.now();
            if (cardinalFacingRef.current !== dir) {
              // First press in a new direction turns in place immediately without stepping
              cardinalFacingRef.current = dir;
              setCardinalFacing(dir);
              turnHoldStartRef.current = now;
            } else {
              // Already facing this direction: step immediately (respecting cadence)
              turnHoldStartRef.current = null;
              if (now - lastMoveTimeRef.current >= MOVE_INTERVAL_MS) {
                stepInDirection(dir);
                lastMoveTimeRef.current = now;
              }
            }
          }
        }
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      const code = e.code.toLowerCase();
      if (activeKeysRef.current.has(code)) {
        activeKeysRef.current.delete(code);
        const dir = resolveDirectionFromKeys();
        heldDirectionRef.current = dir;
        if (!dir) {
          turnHoldStartRef.current = null;
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown, { passive: false });
    window.addEventListener('keyup', handleKeyUp);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, [handleInteract, stepInDirection]);

  // Touch swipe gesture support (swipes step directly for mobile responsiveness)
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  const handleTouchStart = (e: ReactTouchEvent) => {
    const t = e.touches[0];
    if (t) {
      touchStartRef.current = { x: t.clientX, y: t.clientY };
    }
  };

  const handleTouchEnd = (e: ReactTouchEvent) => {
    if (!touchStartRef.current || activeDoorModalRef.current) return;
    const t = e.changedTouches[0];
    if (!t) return;

    const dx = t.clientX - touchStartRef.current.x;
    const dy = t.clientY - touchStartRef.current.y;
    const absX = Math.abs(dx);
    const absY = Math.abs(dy);

    const minSwipeDistance = 20;

    if (Math.max(absX, absY) > minSwipeDistance) {
      if (absX > absY) {
        stepInDirection(dx > 0 ? 'right' : 'left');
      } else {
        stepInDirection(dy > 0 ? 'down' : 'up');
      }
    }
    touchStartRef.current = null;
  };

  const handleResetPosition = useCallback(() => {
    currentBoardIdRef.current = 'sanctuary-1';
    playerPosRef.current = { x: 7, y: 7 };
    cardinalFacingRef.current = 'down';
    setCurrentBoardId('sanctuary-1');
    setPlayerPos({ x: 7, y: 7 });
    setCardinalFacing('down');
  }, []);

  // Focus container on mount for immediate keyboard access
  useEffect(() => {
    containerRef.current?.focus();
  }, []);

  const visualFacing = toVisualFacing(cardinalFacing);

  return (
    <div
      ref={containerRef}
      tabIndex={-1}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      className="relative flex h-[100dvh] w-full flex-col items-center justify-between bg-gradient-to-b from-[#020617] via-[#08152e] via-[#0d2146] to-[#241d18] text-white select-none overflow-hidden outline-none touch-none"
      style={{
        ['--cell-size' as string]:
          'clamp(1.75rem, calc((min(96vw, 84dvh - 60px)) / 9), 4.5rem)',
      }}
    >
      {/* Golden Horizon Dawn lower ambient atmosphere glow */}
      <div className="absolute inset-x-0 bottom-0 h-48 bg-gradient-to-t from-amber-900/20 via-indigo-950/20 to-transparent pointer-events-none" />

      {/* Top Header Bar: Minimal, unobtrusive */}
      <div className="relative z-30 w-full flex items-center justify-between px-3 py-2 sm:px-4 sm:py-3 max-w-2xl shrink-0">
        <div className="flex items-center gap-2">
          <span className="text-xs sm:text-sm font-black tracking-widest text-zinc-200 font-mono uppercase drop-shadow-[0_0_8px_rgba(255,255,255,0.3)]">
            BLOCK DOWN
          </span>
          {/* Sanctuary Coordinate HUD */}
          <span className="text-[10px] font-mono text-zinc-300 px-2 py-0.5 rounded-full border border-white/10 bg-black/50 backdrop-blur-sm flex items-center gap-1.5 shadow-sm">
            <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-pulse" />
            <span>
              {currentBoard.name} · POS ({playerPos.x.toString().padStart(2, '0')}, {playerPos.y.toString().padStart(2, '0')})
            </span>
          </span>
        </div>

        {/* Right Header: Respawn button & Dev Panel button */}
        <div className="flex items-center gap-2">
          <button
            onClick={handleResetPosition}
            className="rounded-lg px-2 py-0.5 text-[10px] font-mono text-zinc-300 hover:text-white bg-white/5 hover:bg-white/10 border border-white/15 transition-all hover:scale-105 active:scale-95 cursor-pointer shadow-sm"
            title="Reset position to origin (7, 7)"
          >
            Origin
          </button>

          {isModerator && onOpenDevPanel && (
            <button
              onClick={onOpenDevPanel}
              className="rounded-lg px-2 py-0.5 text-xs font-mono font-bold bg-amber-500/20 border border-amber-500/40 hover:bg-amber-500/30 text-amber-300 shadow-sm transition-all hover:scale-105 active:scale-95 cursor-pointer"
              title="Open Developer & Moderator Panel"
            >
              [Dev]
            </button>
          )}
        </div>
      </div>

      {/* Central Viewport Area: 3D Perspective Stage */}
      <div
        className="relative flex-1 min-h-0 w-full overflow-hidden flex items-center justify-center"
        style={{
          perspective: '1000px',
          perspectiveOrigin: '50% 62%',
        }}
      >
        {/* 3D Tilted Board Stage (28° Tilt into the Screen) */}
        <div
          className="relative w-full h-full"
          style={{
            transformStyle: 'preserve-3d',
            transform: 'rotateX(28deg)',
          }}
        >
          {/* Active World Board Container */}
          <div
            className="absolute pointer-events-auto"
            style={{
              left: '50%',
              top: '50%',
              width: `calc(var(--cell-size) * ${currentBoard.width})`,
              height: `calc(var(--cell-size) * ${currentBoard.height})`,
              transform: `translate3d(calc((-0.5 - ${playerPos.x}) * var(--cell-size)), calc((-0.5 - ${playerPos.y}) * var(--cell-size)), 0px)`,
              transition: `transform ${MOVE_TRANSITION_MS}ms cubic-bezier(0.25, 1, 0.5, 1)`,
              transformStyle: 'preserve-3d',
            }}
          >
            {/* Walkable Grid Board with Crisp White Grid Lines */}
            {currentBoard.floorSections.map((sec) => (
              <div
                key={sec.id}
                className="absolute pointer-events-none bg-[#030712]/95"
                style={{
                  left: `calc(${sec.x} * var(--cell-size))`,
                  top: `calc(${sec.y} * var(--cell-size))`,
                  width: `calc(${sec.w} * var(--cell-size))`,
                  height: `calc(${sec.h} * var(--cell-size))`,
                  backgroundImage: `
                    linear-gradient(to right, rgba(255, 255, 255, 0.45) 1px, transparent 1px),
                    linear-gradient(to bottom, rgba(255, 255, 255, 0.45) 1px, transparent 1px)
                  `,
                  backgroundSize: 'var(--cell-size) var(--cell-size)',
                  boxShadow:
                    'inset -1px -1px 0 0 rgba(255, 255, 255, 0.45), inset 1px 1px 0 0 rgba(255, 255, 255, 0.45)',
                }}
              />
            ))}

            {/* 3D Extruded South Cliff Slabs */}
            {currentBoard.southCliffEdges.map((edge) => (
              <div
                key={edge.id}
                className="absolute pointer-events-none bg-gradient-to-b from-[#1e293b] via-[#0f172a] to-[#020617] border-x border-b border-white/20 shadow-[0_12px_24px_rgba(0,0,0,0.85)]"
                style={{
                  left: `calc(${edge.x} * var(--cell-size))`,
                  top: `calc(${edge.y} * var(--cell-size))`,
                  width: `calc(${edge.w} * var(--cell-size))`,
                  height: 'clamp(10px, calc(var(--cell-size) * 0.35), 20px)',
                  backgroundImage: `
                    linear-gradient(to right, rgba(255, 255, 255, 0.15) 1px, transparent 1px),
                    linear-gradient(to bottom, rgba(255, 255, 255, 0.35) 0%, transparent 20%, rgba(0, 0, 0, 0.75) 100%)
                  `,
                  backgroundSize: 'var(--cell-size) 100%, 100% 100%',
                }}
              />
            ))}

            {/* Origin Seal (when present on current board) */}
            {currentBoard.originSeal && (
              <div
                className="absolute pointer-events-none"
                style={{
                  left: `calc(${currentBoard.originSeal.x} * var(--cell-size))`,
                  top: `calc(${currentBoard.originSeal.y} * var(--cell-size))`,
                  width: 'var(--cell-size)',
                  height: 'var(--cell-size)',
                }}
              >
                <OriginSeal />
              </div>
            )}

            {/* World Doors */}
            {currentBoard.doors.map((door) => (
              <div
                key={door.id}
                className="absolute pointer-events-none"
                style={{
                  left: `calc(${door.x} * var(--cell-size))`,
                  top: `calc(${door.y} * var(--cell-size))`,
                  width: 'var(--cell-size)',
                  height: 'var(--cell-size)',
                  transformStyle: 'preserve-3d',
                }}
              >
                <WorldDoor isLocked={isDoorLocked(door)} label={door.label} />
              </div>
            ))}

            {/* Game Table Blocks ('G') */}
            {currentBoard.gameTables.map((table) => (
              <div
                key={table.id}
                className="absolute pointer-events-none"
                style={{
                  left: `calc(${table.x} * var(--cell-size))`,
                  top: `calc(${table.y} * var(--cell-size))`,
                  width: 'var(--cell-size)',
                  height: 'var(--cell-size)',
                  transformStyle: 'preserve-3d',
                }}
              >
                <GameTableBlock label={table.label} />
              </div>
            ))}
          </div>

          {/* Center-Locked Animated Duck Character */}
          <div
            className="absolute top-1/2 left-1/2 flex items-center justify-center pointer-events-none z-30"
            style={{
              width: 'var(--cell-size)',
              height: 'var(--cell-size)',
              transformStyle: 'preserve-3d',
              transform: 'translate3d(-50%, -50%, 0px)',
            }}
          >
            {/* Upright Billboarded Duck: Anchored at its feet (bottom center) and counteracting the 28° floor tilt to stand vertically above the board plane */}
            <div
              className="w-full h-full flex items-center justify-center transition-transform duration-100"
              style={{
                transformStyle: 'preserve-3d',
                transformOrigin: 'bottom center',
                transform: 'translate3d(0, 0, 12px) rotateX(-28deg)',
              }}
            >
              <DuckCharacter
                facing={visualFacing}
                isMoving={isMoving}
                className="w-full h-full"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Bottom HUD: Context Interaction Prompt (absolute so it never shifts the board) & Navigation Hints */}
      <div className="relative z-30 pb-3 flex flex-col items-center gap-2 shrink-0 text-center">
        {facingInteractable && !activeDoorModal && (
          <button
            onClick={handleInteract}
            className={`absolute bottom-full mb-2 left-1/2 -translate-x-1/2 whitespace-nowrap px-3.5 py-1.5 rounded-full border backdrop-blur-md text-xs font-mono font-bold tracking-wider uppercase shadow-lg transition-all hover:scale-105 active:scale-95 cursor-pointer flex items-center gap-2 ${
              facingInteractable.type === 'door'
                ? isDoorLocked(facingInteractable.door)
                  ? 'bg-amber-500/20 border-amber-400/60 text-amber-200 shadow-[0_0_20px_rgba(245,158,11,0.3)]'
                  : 'bg-cyan-500/20 border-cyan-400/60 text-cyan-200 shadow-[0_0_20px_rgba(6,182,212,0.3)]'
                : 'bg-emerald-500/20 border-emerald-400/60 text-emerald-200 shadow-[0_0_20px_rgba(16,185,129,0.3)]'
            }`}
          >
            <span className="px-1.5 py-0.5 rounded bg-black/50 border border-white/20 text-[10px]">
              SPACE / E
            </span>
            <span>
              {facingInteractable.type === 'door'
                ? isDoorLocked(facingInteractable.door)
                  ? `Unlock ${facingInteractable.door.label}`
                  : `Enter ${facingInteractable.door.label}`
                : `Play ${facingInteractable.table.label}`}
            </span>
          </button>
        )}

        <p className="text-[10px] font-mono text-zinc-400/80 tracking-wider uppercase select-none drop-shadow-sm pointer-events-none">
          TAP TO TURN · HOLD WASD / ARROWS TO GLIDE
        </p>
      </div>

      {/* Door Lock Puzzle Modal */}
      <DoorPuzzleModal
        isOpen={activeDoorModal !== null}
        doorLabel={activeDoorModal?.label ?? 'Chamber Door'}
        onUnlock={handleUnlockDoor}
        onGoBack={() => setActiveDoorModal(null)}
      />
    </div>
  );
};
