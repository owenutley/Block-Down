import { useState, useEffect, useRef, useCallback, type TouchEvent as ReactTouchEvent } from 'react';
import { DuckCharacter } from '../components/DuckCharacter';
import { type DuckFacing } from '../components/duckSprites';
import { trpc } from '../trpc';
import { OriginSeal } from '../components/world/OriginSeal';
import {
  playWhispGlideSound,
  playBoundaryWarningSound,
} from '../utils/audio';
import { isWalkableWorldTile, WORLD_WIDTH, WORLD_HEIGHT } from '../../shared/world/chunkData';

export type MainGameScreenProps = {
  onOpenDevPanel?: () => void;
  onLaunchDaily?: () => void;
};

type Position = { x: number; y: number };

const MOVE_INTERVAL_MS = 120; // 120ms per tile movement on continuous hold
const MOVE_TRANSITION_MS = 140; // 140ms smooth cubic-bezier interpolation

// Floor sections defining the walkable sanctuary layout: 4 large 9x9 chambers and 4 interconnecting corridors
const FLOOR_SECTIONS = [
  // 4 Sanctuary Chambers (9x9)
  { id: 'chamber-tl', x: 3, y: 3, w: 9, h: 9 }, // Chunk 0, 0
  { id: 'chamber-tr', x: 18, y: 3, w: 9, h: 9 }, // Chunk 1, 0
  { id: 'chamber-bl', x: 3, y: 18, w: 9, h: 9 }, // Chunk 0, -1
  { id: 'chamber-br', x: 18, y: 18, w: 9, h: 9 }, // Chunk 1, -1

  // 4 Inter-Chamber Corridors
  { id: 'corridor-e-top', x: 12, y: 6, w: 6, h: 3 }, // Connecting Top Chambers (between Chunk 0,0 and 1,0)
  { id: 'corridor-s-left', x: 6, y: 12, w: 3, h: 6 }, // Connecting Left Chambers (between Chunk 0,0 and 0,-1)
  { id: 'corridor-s-right', x: 21, y: 12, w: 3, h: 6 }, // Connecting Right Chambers (between Chunk 1,0 and 1,-1)
  { id: 'corridor-e-bottom', x: 12, y: 21, w: 6, h: 3 }, // Connecting Bottom Chambers (between Chunk 0,-1 and 1,-1)
];

export const MainGameScreen = ({ onOpenDevPanel }: MainGameScreenProps) => {
  // Safe initial position restoration from localStorage
  const [playerPos, setPlayerPos] = useState<Position>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem('block_down_world_pos');
        if (saved) {
          const parsed = JSON.parse(saved);
          if (
            typeof parsed?.x === 'number' &&
            typeof parsed?.y === 'number' &&
            isWalkableWorldTile(parsed.x, parsed.y)
          ) {
            return { x: parsed.x, y: parsed.y };
          }
        }
      } catch {
        // Fall back to center of Chunk 0, 0
      }
    }
    return { x: 7, y: 7 };
  });

  // Directional facing & walking animation state
  const [facing, setFacing] = useState<DuckFacing>('right-down');
  const [isMoving, setIsMoving] = useState<boolean>(false);
  const stopMovingTimerRef = useRef<number | null>(null);

  const [isModerator, setIsModerator] = useState<boolean>(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const playerPosRef = useRef<Position>(playerPos);

  useEffect(() => {
    playerPosRef.current = playerPos;
    try {
      localStorage.setItem('block_down_world_pos', JSON.stringify(playerPos));
    } catch {
      // LocalStorage access might fail in sandbox
    }
  }, [playerPos]);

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

  // Movement handler with direction facing and walking animation trigger
  const movePlayer = useCallback(
    (dir: Position) => {
      // Dedicated facing directions: forward (up), left, and right-down
      if (dir.y < 0) {
        setFacing('forward');
      } else if (dir.x < 0) {
        setFacing('left');
      } else if (dir.x > 0 || dir.y > 0) {
        setFacing('right-down');
      }

      triggerWalkStep();

      const current = playerPosRef.current;
      const nextX = current.x + dir.x;
      const nextY = current.y + dir.y;

      if (isWalkableWorldTile(nextX, nextY)) {
        setPlayerPos({ x: nextX, y: nextY });
        playWhispGlideSound();
      } else {
        // Blocked by void (-1) or world boundary
        playBoundaryWarningSound();
      }
    },
    [triggerWalkStep]
  );

  // Active key state for continuous 120ms movement
  const heldDirectionRef = useRef<Position | null>(null);
  const lastMoveTimeRef = useRef<number>(0);
  const animFrameRef = useRef<number | null>(null);

  useEffect(() => {
    const loop = (timestamp: number) => {
      if (heldDirectionRef.current) {
        setIsMoving(true);
        if (timestamp - lastMoveTimeRef.current >= MOVE_INTERVAL_MS) {
          movePlayer(heldDirectionRef.current);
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
  }, [movePlayer]);

  const activeKeysRef = useRef<Set<string>>(new Set());

  const updateHeldDirection = useCallback(() => {
    const keys = activeKeysRef.current;
    let dx = 0;
    let dy = 0;

    if (keys.has('arrowleft') || keys.has('keya')) dx -= 1;
    if (keys.has('arrowright') || keys.has('keyd')) dx += 1;
    if (keys.has('arrowup') || keys.has('keyw')) dy -= 1;
    if (keys.has('arrowdown') || keys.has('keys')) dy += 1;

    if (dx !== 0 && dy !== 0) {
      dy = 0;
    }

    if (dx === 0 && dy === 0) {
      heldDirectionRef.current = null;
      triggerWalkStep();
    } else {
      heldDirectionRef.current = { x: dx, y: dy };
    }
  }, [triggerWalkStep]);

  // Keyboard navigation
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const code = e.code.toLowerCase();

      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'keyw', 'keya', 'keys', 'keyd'].includes(code)) {
        e.preventDefault();
        if (!activeKeysRef.current.has(code)) {
          activeKeysRef.current.add(code);
          updateHeldDirection();
          if (Date.now() - lastMoveTimeRef.current >= MOVE_INTERVAL_MS) {
            if (heldDirectionRef.current) {
              movePlayer(heldDirectionRef.current);
              lastMoveTimeRef.current = Date.now();
            }
          }
        }
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      const code = e.code.toLowerCase();
      if (activeKeysRef.current.has(code)) {
        activeKeysRef.current.delete(code);
        updateHeldDirection();
      }
    };

    window.addEventListener('keydown', handleKeyDown, { passive: false });
    window.addEventListener('keyup', handleKeyUp);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, [movePlayer, updateHeldDirection]);

  // Touch swipe gesture support
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  const handleTouchStart = (e: ReactTouchEvent) => {
    const t = e.touches[0];
    if (t) {
      touchStartRef.current = { x: t.clientX, y: t.clientY };
    }
  };

  const handleTouchEnd = (e: ReactTouchEvent) => {
    if (!touchStartRef.current) return;
    const t = e.changedTouches[0];
    if (!t) return;

    const dx = t.clientX - touchStartRef.current.x;
    const dy = t.clientY - touchStartRef.current.y;
    const absX = Math.abs(dx);
    const absY = Math.abs(dy);

    const minSwipeDistance = 20;

    if (Math.max(absX, absY) > minSwipeDistance) {
      if (absX > absY) {
        movePlayer({ x: dx > 0 ? 1 : -1, y: 0 });
      } else {
        movePlayer({ x: 0, y: dy > 0 ? 1 : -1 });
      }
    }
    touchStartRef.current = null;
  };

  const handleResetPosition = useCallback(() => {
    setPlayerPos({ x: 7, y: 7 });
    setFacing('right-down');
    playWhispGlideSound();
  }, []);

  // Focus container on mount for immediate keyboard access
  useEffect(() => {
    containerRef.current?.focus();
  }, []);

  const currentChunkX = Math.floor(playerPos.x / 15);
  const currentChunkY = -Math.floor(playerPos.y / 15); // Inverted notation for screen coordinates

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
          {/* Sanctuary Coordinate & Chunk HUD */}
          <span className="text-[10px] font-mono text-zinc-300 px-2 py-0.5 rounded-full border border-white/10 bg-black/50 backdrop-blur-sm flex items-center gap-1.5 shadow-sm">
            <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-pulse" />
            <span>
              CHUNK [{currentChunkX}, {currentChunkY}] · POS ({playerPos.x.toString().padStart(2, '0')}, {playerPos.y.toString().padStart(2, '0')})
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

      {/* Central Viewport Area: Duck is anchored at screen center, multi-chunk world scrolls beneath */}
      <div className="relative flex-1 min-h-0 w-full overflow-hidden">
        {/* The 30x30 Multi-Chunk World Container */}
        <div
          className="absolute pointer-events-auto"
          style={{
            left: '50%',
            top: '50%',
            width: `calc(var(--cell-size) * ${WORLD_WIDTH})`,
            height: `calc(var(--cell-size) * ${WORLD_HEIGHT})`,
            transform: `translate3d(calc((-0.5 - ${playerPos.x}) * var(--cell-size)), calc((-0.5 - ${playerPos.y}) * var(--cell-size)), 0px)`,
            transition: `transform ${MOVE_TRANSITION_MS}ms cubic-bezier(0.25, 1, 0.5, 1)`,
          }}
        >
          {/* ========================================================= */}
          {/* WALKABLE GRID BOARD WITH CRISP WHITE GRID LINES           */}
          {/* ========================================================= */}
          {FLOOR_SECTIONS.map((sec) => (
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

          {/* Origin Seal at Center of Chunk 0, 0 (7, 7) */}
          <div
            className="absolute pointer-events-none"
            style={{
              left: 'calc(7 * var(--cell-size))',
              top: 'calc(7 * var(--cell-size))',
              width: 'var(--cell-size)',
              height: 'var(--cell-size)',
            }}
          >
            <OriginSeal />
          </div>
        </div>

        {/* Center-Locked Animated Duck Character */}
        <div
          className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 flex items-center justify-center pointer-events-none z-30"
          style={{
            width: 'var(--cell-size)',
            height: 'var(--cell-size)',
          }}
        >
          <DuckCharacter
            facing={facing}
            isMoving={isMoving}
            className="w-full h-full"
          />
        </div>
      </div>

      {/* Bottom HUD: Navigation Hints */}
      <div className="relative z-30 pb-3 flex flex-col items-center gap-1 shrink-0 text-center">
        <p className="text-[10px] font-mono text-zinc-400/80 tracking-wider uppercase select-none drop-shadow-sm pointer-events-none">
          WASD / ARROW KEYS / SWIPE TO GLIDE
        </p>
      </div>
    </div>
  );
};
