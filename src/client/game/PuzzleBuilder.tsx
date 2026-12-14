import { useEffect, useMemo, useState } from 'react';
import { showToast } from '@devvit/web/client';
import type { CubeColor, LaunchDir, PlacedCube, Position, PublicPuzzle } from '../../shared/types';
import {
  COMMUNITY_BOARD_SIZE,
  MAX_TITLE_LENGTH,
  solveCommunityPuzzle,
  validateCommunityDraft,
  type SolveResult,
} from '../../shared/communityPuzzle';
import { CubeSprite, PortSprite, RockSprite, SpaceBoard } from '../components/SpaceBoard';
import { Icon } from '../components/Icons';
import { trpc } from '../trpc';
import { openPost } from '../utils/navigation';
import { useLaunchPlay } from './useLaunchPlay';

type Tool =
  | { kind: 'rock' }
  | { kind: 'erase' }
  | { kind: 'piece'; piece: 'block' | 'port'; color: CubeColor };

type DraftSnapshot = { walls: Position[]; blocks: PlacedCube[]; targets: PlacedCube[] };

const COLOR_LABEL: Record<CubeColor, string> = { blue: 'Cyan', yellow: 'Amber', green: 'Jade' };
const COLORS: readonly CubeColor[] = ['blue', 'yellow', 'green'];

const samePos = (a: Position, b: Position) => a.x === b.x && a.y === b.y;

const KEY_DIRS: Record<string, LaunchDir> = {
  ArrowUp: 'Up',
  ArrowDown: 'Down',
  ArrowLeft: 'Left',
  ArrowRight: 'Right',
};

/** Live playtest view using the exact game rules and board component. */
const BuilderTestPlay = ({ puzzle, onBack }: { puzzle: PublicPuzzle; onBack: () => void }) => {
  const play = useLaunchPlay(puzzle);
  const [hint, setHint] = useState('Tap a block, then swipe or use arrow keys.');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const dir = KEY_DIRS[e.key];
      if (dir) {
        e.preventDefault();
        const msg = play.launchDir(dir);
        if (msg) setHint(msg);
      } else if (e.key === ' ') {
        e.preventDefault();
        const msg = play.cycleSelection();
        if (msg) setHint(msg);
      } else if (e.key === 'u' || e.key === 'U') play.undo();
      else if (e.key === 'r' || e.key === 'R') play.restart();
      else if (e.key === 'Escape') onBack();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onBack, play]);

  return (
    <div className="layout">
      <div className="board-col">
        <SpaceBoard
          width={puzzle.width}
          height={puzzle.height}
          walls={puzzle.walls}
          targets={puzzle.targets}
          cubes={play.cubes}
          selected={play.selected}
          robot={play.robot}
          ghosts={[]}
          onCellTap={(x, y) => {
            const msg = play.tapCell(x, y);
            if (msg) setHint(msg);
          }}
          onSwipe={(dir, startCell) => {
            const msg = play.launchDir(dir, startCell);
            if (msg) setHint(msg);
          }}
          label={`Test board, ${puzzle.width} by ${puzzle.height}`}
        />
        {play.status === 'lost' && (
          <div className="overlay lost">
            <div>
              <h2>Lost in space</h2>
              <p>That block had nothing to stop it.</p>
              <div className="row">
                <button className="btn primary" onClick={play.restart}>
                  Restart
                </button>
              </div>
            </div>
          </div>
        )}
        {play.status === 'solved' && (
          <div className="overlay">
            <div>
              <h2>Docked!</h2>
              <p>
                {play.launches} launches (par {puzzle.par})
              </p>
              <div className="row">
                <button className="btn primary" onClick={onBack}>
                  Back to editor
                </button>
                <button className="btn" onClick={play.restart}>
                  Replay
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
      <div className="panel">
        <div className="stats desktop-only">
          <div>
            <span className="big">{play.launches}</span> <span className="label">launches · par {puzzle.par}</span>
          </div>
          <span className="label">
            {play.onBeacons}/{puzzle.blocks.length} docked
          </span>
        </div>
        <p className="hint desktop-only" aria-live="polite">
          {hint}
        </p>
        <div className="controls">
          <button className="btn" onClick={play.undo} disabled={!play.canUndo}>
            Undo
          </button>
          <button className="btn" onClick={play.restart}>
            Restart
          </button>
          <button className="btn primary" onClick={onBack}>
            Back to editor
          </button>
        </div>
        <p className="muted desktop-only" style={{ margin: 0, fontSize: 13 }}>
          Keys: arrows launch, Space switches block, U undo, R restart.
        </p>
      </div>
    </div>
  );
};

export const PuzzleBuilder = ({ onClose, loggedIn }: { onClose: () => void; loggedIn: boolean }) => {
  const size = COMMUNITY_BOARD_SIZE;
  const [walls, setWalls] = useState<Position[]>([{ x: 6, y: 2 }]);
  const [blocks, setBlocks] = useState<PlacedCube[]>([{ color: 'blue', x: 2, y: 2 }]);
  const [targets, setTargets] = useState<PlacedCube[]>([{ color: 'blue', x: 5, y: 6 }]);
  const [history, setHistory] = useState<DraftSnapshot[]>([]);
  const [tool, setTool] = useState<Tool>({ kind: 'rock' });
  const [title, setTitle] = useState('');
  const [testing, setTesting] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [solveResult, setSolveResult] = useState<SolveResult>({ ok: false, reason: 'Checking…' });

  useEffect(() => {
    const id = setTimeout(() => {
      setSolveResult(solveCommunityPuzzle({ width: size, height: size, walls, blocks, targets }));
    }, 100);
    return () => clearTimeout(id);
  }, [size, walls, blocks, targets]);

  const applyDraft = (next: DraftSnapshot) => {
    setHistory((h) => [...h, { walls, blocks, targets }]);
    setWalls(next.walls);
    setBlocks(next.blocks);
    setTargets(next.targets);
  };

  const undo = () => {
    const prev = history[history.length - 1];
    if (!prev) return;
    setHistory((h) => h.slice(0, -1));
    setWalls(prev.walls);
    setBlocks(prev.blocks);
    setTargets(prev.targets);
  };

  const clearBoard = () => {
    if (walls.length === 0 && blocks.length === 0 && targets.length === 0) return;
    applyDraft({ walls: [], blocks: [], targets: [] });
  };

  const tapCell = (x: number, y: number) => {
    const pos = { x, y };
    if (tool.kind === 'erase') {
      const nextWalls = walls.filter((p) => !samePos(p, pos));
      const nextBlocks = blocks.filter((p) => !samePos(p, pos));
      const nextTargets = targets.filter((p) => !samePos(p, pos));
      if (nextWalls.length !== walls.length || nextBlocks.length !== blocks.length || nextTargets.length !== targets.length) {
        applyDraft({ walls: nextWalls, blocks: nextBlocks, targets: nextTargets });
      }
      return;
    }
    if (tool.kind === 'rock') {
      const hasRock = walls.some((p) => samePos(p, pos));
      applyDraft({
        walls: hasRock ? walls.filter((p) => !samePos(p, pos)) : [...walls, pos],
        blocks: blocks.filter((p) => !samePos(p, pos)),
        targets: targets.filter((p) => !samePos(p, pos)),
      });
      return;
    }
    const { piece, color } = tool;
    const nextWalls = walls.filter((p) => !samePos(p, pos));
    if (piece === 'block') {
      const sameHere = blocks.some((b) => b.color === color && samePos(b, pos));
      const filtered = blocks.filter((item) => item.color !== color && !samePos(item, pos));
      applyDraft({
        walls: nextWalls,
        blocks: sameHere ? filtered : [...filtered, { color, x, y }],
        targets,
      });
    } else {
      const sameHere = targets.some((t) => t.color === color && samePos(t, pos));
      const filtered = targets.filter((item) => item.color !== color && !samePos(item, pos));
      applyDraft({
        walls: nextWalls,
        blocks,
        targets: sameHere ? filtered : [...filtered, { color, x, y }],
      });
    }
  };

  const testPuzzle: PublicPuzzle | null = useMemo(() => {
    if (!solveResult.ok) return null;
    const checked = validateCommunityDraft({ width: size, height: size, walls, blocks, targets });
    if (!checked.ok) return null;
    return {
      id: 'draft',
      kind: 'community',
      rules: 'launch',
      edges: 'void',
      ports: 'catch',
      width: checked.normalized.width,
      height: checked.normalized.height,
      walls: checked.normalized.walls,
      blocks: checked.normalized.blocks,
      targets: checked.normalized.targets,
      par: solveResult.par,
      difficulty10: Math.min(10, Math.max(1, solveResult.par)),
      date: '',
      createdAt: 0,
    };
  }, [solveResult, size, walls, blocks, targets]);

  const publish = async () => {
    if (!solveResult.ok || publishing) return;
    if (!loggedIn) {
      showToast('Log in to Reddit to publish a puzzle.');
      return;
    }
    setPublishing(true);
    try {
      const res = await trpc.puzzle.create.mutate({
        title: title.trim() || 'Space Drift',
        width: size,
        height: size,
        walls,
        blocks,
        targets,
      });
      if (!res.ok) {
        showToast(res.reason);
        return;
      }
      showToast('Puzzle posted!');
      openPost(res.postId);
      onClose();
    } catch {
      showToast('Couldn’t publish right now.');
    } finally {
      setPublishing(false);
    }
  };

  return (
    <div className="game">
      <div className="game-inner">
        <header className="topbar">
          <div className="left">
            <h1>Create puzzle</h1>
            <span className={`chip ${solveResult.ok ? 'c-green' : ''}`}>
              {solveResult.ok ? `Par ${solveResult.par}` : solveResult.reason}
            </span>
          </div>
          <div className="right">
            <button className="icon-btn" onClick={onClose} aria-label="Back to game">
              <Icon name="close" />
            </button>
          </div>
        </header>

        {testing && testPuzzle ? (
          <BuilderTestPlay puzzle={testPuzzle} onBack={() => setTesting(false)} />
        ) : (
          <div className="layout builder-layout">
            <div className="board-col">
              <SpaceBoard
                width={size}
                height={size}
                walls={walls}
                targets={targets}
                cubes={blocks.map((b) => ({
                  color: b.color,
                  x: b.x,
                  y: b.y,
                  home: targets.some((t) => t.color === b.color && t.x === b.x && t.y === b.y),
                }))}
                selected={-1}
                robot={{ x: -10, y: -10, riding: false, hidden: true }}
                onCellTap={tapCell}
                label={`Puzzle editor board, ${size} by ${size}`}
              />
            </div>

            <div className="panel builder-panel">
              <div className="builder-row">
                <div className="builder-palette" role="radiogroup" aria-label="Board pieces">
                  <button
                    className={`builder-sprite${tool.kind === 'rock' ? ' is-active' : ''}`}
                    onClick={() => setTool({ kind: 'rock' })}
                    aria-label="Rock"
                    aria-checked={tool.kind === 'rock'}
                    role="radio"
                    title="Rock"
                  >
                    <RockSprite />
                  </button>
                  {COLORS.map((c) => {
                    const active = tool.kind === 'piece' && tool.piece === 'block' && tool.color === c;
                    return (
                      <button
                        key={`b-${c}`}
                        className={`builder-sprite c-${c}${active ? ' is-active' : ''}`}
                        onClick={() => setTool({ kind: 'piece', piece: 'block', color: c })}
                        aria-label={`${COLOR_LABEL[c]} block`}
                        aria-checked={active}
                        role="radio"
                        title={`${COLOR_LABEL[c]} block`}
                      >
                        <CubeSprite />
                      </button>
                    );
                  })}
                  {COLORS.map((c) => {
                    const active = tool.kind === 'piece' && tool.piece === 'port' && tool.color === c;
                    return (
                      <button
                        key={`p-${c}`}
                        className={`builder-sprite c-${c}${active ? ' is-active' : ''}`}
                        onClick={() => setTool({ kind: 'piece', piece: 'port', color: c })}
                        aria-label={`${COLOR_LABEL[c]} port`}
                        aria-checked={active}
                        role="radio"
                        title={`${COLOR_LABEL[c]} port`}
                      >
                        <PortSprite />
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="builder-row">
                <div className="builder-seg">
                  <button className={`btn${tool.kind === 'erase' ? ' primary' : ''}`} onClick={() => setTool({ kind: 'erase' })}>
                    Erase
                  </button>
                  <button className="btn" onClick={undo} disabled={history.length === 0}>
                    Undo
                  </button>
                  <button className="btn" onClick={clearBoard}>
                    Clear
                  </button>
                </div>
              </div>

              <div className="builder-publish">
                <input
                  type="text"
                  className="builder-input"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  maxLength={MAX_TITLE_LENGTH}
                  placeholder="Puzzle title (e.g. Twin Orbit)"
                  aria-label="Puzzle title"
                />
                <div className="controls">
                  <button className="btn" onClick={() => setTesting(true)} disabled={!testPuzzle}>
                    Test play
                  </button>
                  <button className="btn primary" onClick={() => void publish()} disabled={!solveResult.ok || publishing}>
                    {publishing ? 'Posting…' : 'Post puzzle'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
