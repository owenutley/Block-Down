import './index.css';

import { StrictMode, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { trpc } from './trpc';
import { SpaceBoard, type BoardCube } from './components/SpaceBoard';
import { openGame, openPost } from './utils/navigation';
import { starText } from './game/format';
import { Streak } from './components/Icons';

type Summary = Awaited<ReturnType<typeof trpc.daily.summary.query>>;

/**
 * A fixed showcase scene (not today's puzzle, so nobody studies the board before their timer starts).
 * The tug launches the cyan fuel cell right; it stops against the asteroid and docks in its port, on a loop.
 */
const SCENE = {
  walls: [
    { x: 7, y: 4 }, { x: 2, y: 1 }, { x: 3, y: 1 }, { x: 8, y: 0 }, { x: 0, y: 6 }, { x: 5, y: 7 },
    { x: 6, y: 7 }, { x: 1, y: 8 }, { x: 4, y: 3 }, { x: 8, y: 7 },
  ],
  targets: [
    { color: 'blue' as const, x: 6, y: 4 },
    { color: 'yellow' as const, x: 2, y: 6 },
  ],
};

/**
 * The loop: the tug launches the cell into its port, it docks, both fade out, then fade back in at
 * the start. Each phase says where things are, whether they're shown, and how long until the next.
 */
type Phase = 'start' | 'launch' | 'docked' | 'fade' | 'reset';
const PHASES: Record<Phase, { next: Phase; holdMs: number; x: number; home: boolean; hidden: boolean; moveMs: number }> = {
  start: { next: 'launch', holdMs: 1000, x: 1, home: false, hidden: false, moveMs: 300 },
  launch: { next: 'docked', holdMs: 420, x: 6, home: false, hidden: false, moveMs: 420 },
  docked: { next: 'fade', holdMs: 1400, x: 6, home: true, hidden: false, moveMs: 0 },
  fade: { next: 'reset', holdMs: 320, x: 6, home: true, hidden: true, moveMs: 300 },
  reset: { next: 'start', holdMs: 60, x: 1, home: false, hidden: true, moveMs: 0 },
};

const prefersReducedMotion = (): boolean => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

const DemoBoard = () => {
  const ref = useRef<HTMLDivElement>(null);
  // Reduced motion: hold the docked frame, which shows the goal without anything moving.
  const [still] = useState(prefersReducedMotion);
  const [phase, setPhase] = useState<Phase>(still ? 'docked' : 'start');
  const [onScreen, setOnScreen] = useState(true);
  const [tabVisible, setTabVisible] = useState(() => document.visibilityState !== 'hidden');

  // Pause the loop while the post is scrolled away or the tab is hidden.
  useEffect(() => {
    const el = ref.current;
    const io = el && 'IntersectionObserver' in window ? new IntersectionObserver(([e]) => setOnScreen(e?.isIntersecting ?? true)) : null;
    if (el && io) io.observe(el);
    const onVis = () => setTabVisible(document.visibilityState !== 'hidden');
    document.addEventListener('visibilitychange', onVis);
    return () => {
      io?.disconnect();
      document.removeEventListener('visibilitychange', onVis);
    };
  }, []);

  useEffect(() => {
    if (still || !onScreen || !tabVisible) return;
    const t = setTimeout(() => setPhase(PHASES[phase].next), PHASES[phase].holdMs);
    return () => clearTimeout(t);
  }, [phase, still, onScreen, tabVisible]);

  const p = PHASES[phase];
  const cubes: BoardCube[] = [
    { color: 'blue', x: p.x, y: 4, home: p.home, hidden: p.hidden, slideMs: p.moveMs },
    { color: 'yellow', x: 4, y: 6, home: false },
  ];
  return (
    <div ref={ref}>
      <SpaceBoard
        width={9}
        height={9}
        walls={SCENE.walls}
        targets={SCENE.targets}
        cubes={cubes}
        selected={0}
        robot={{ x: p.x, y: 4, riding: true, hidden: p.hidden, moveMs: p.moveMs, thrusting: phase === 'launch' }}
        label="A tug drone launching a glowing fuel cell through an asteroid field into its port"
      />
    </div>
  );
};

export const Splash = () => {
  const [summary, setSummary] = useState<Summary | null>(null);
  useEffect(() => {
    trpc.daily.summary.query().then(setSummary).catch(() => {});
  }, []);

  const ok = summary?.status === 'ok' ? summary : null;
  const latest = summary && summary.status !== 'ok' ? summary.latestPostId : null;

  return (
    <main className="splash">
      <h1>BLOCK DOWN</h1>
      <div className="sub">
        {ok ? (
          <>
            <span className="chip">Daily #{ok.number}</span>
            <span className="chip">
              {ok.difficulty10}/10 · {ok.label}
            </span>
            <span className="chip">par {ok.par}</span>
          </>
        ) : (
          <span className="chip">Dock fuel cells in deep space</span>
        )}
      </div>
      <div className="board-wrap">
        <DemoBoard />
      </div>
      {ok && (
        <p className="line">
          {ok.result
            ? `You: ${ok.result.launches} launches ${ok.result.revealed ? '(with help)' : starText(ok.result.stars)}`
            : `${ok.cubes} fuel cells · ${ok.solves} solved so far`}
          {ok.streak > 0 && (
            <>
              {' · '}
              <Streak days={ok.streak} suffix="-day streak" />
            </>
          )}
        </p>
      )}
      {summary?.status === 'retired' && <p className="line">This puzzle used the old rules and is retired.</p>}
      {summary && summary.status !== 'ok' && latest ? (
        <button className="btn primary cta" onClick={() => openPost(latest)}>
          Play today’s daily
        </button>
      ) : (
        // Always enabled: opening the game doesn't need the summary, and the game view handles its own
        // loading and errors. The summary only adds detail to this page.
        <button className="btn primary cta" onClick={(e) => openGame(e)}>
          {ok?.result ? 'Play again' : ok && !ok.isToday ? 'Play this puzzle' : 'Launch'}
        </button>
      )}
    </main>
  );
};

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Splash />
  </StrictMode>
);
