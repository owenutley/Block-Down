import './index.css';

import { StrictMode, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { trpc } from './trpc';
import { SpaceBoard, type BoardCube, type BoardTheme } from './components/SpaceBoard';
import { boardFromPuzzle, cellsFromPuzzle, launch, toPosition } from '../shared/launchRules';
import { DEMO } from '../shared/demoPuzzle';
import { openBuilder, openGame, openPost } from './utils/navigation';
import { Streak } from './components/Icons';
import { PlanetSprite } from './components/PlanetSprite';
import { GreenHillsBg } from './components/GreenHillsBg';

type Summary = Awaited<ReturnType<typeof trpc.daily.summary.query>>;

const STEP_MS = 1500;
const SLIDE_MS = 480;
const FADE_MS = 300;

/** Board positions after each launch of the demo solution (frame 0 = start). */
const DEMO_FRAMES: number[][] = (() => {
  const board = boardFromPuzzle(DEMO);
  const frames = [cellsFromPuzzle(DEMO)];
  for (const move of DEMO.solution) {
    const r = launch(board, frames[frames.length - 1]!, move);
    frames.push(r.kind === 'moved' ? r.cells : frames[frames.length - 1]!);
  }
  return frames;
})();

/**
 * The loop, as a list of beats: `step` launches done, whether the tug is thrusting, whether the scene
 * is faded out, and how long the beat lasts. After the last launch the solved board holds, everything
 * fades out, snaps back to the start while hidden, and fades back in.
 */
type Beat = { step: number; thrust: boolean; hidden: boolean; fade: boolean; jump: boolean; ms: number };
const N = DEMO.solution.length;
const BEATS: Beat[] = [
  { step: 0, thrust: false, hidden: false, fade: true, jump: false, ms: STEP_MS },
  ...Array.from({ length: N }, (_, i) => [
    { step: i + 1, thrust: true, hidden: false, fade: false, jump: false, ms: SLIDE_MS },
    { step: i + 1, thrust: false, hidden: false, fade: false, jump: false, ms: STEP_MS - SLIDE_MS },
  ]).flat(),
  { step: N, thrust: false, hidden: false, fade: false, jump: false, ms: STEP_MS },
  { step: N, thrust: false, hidden: true, fade: true, jump: false, ms: FADE_MS + 20 },
  { step: 0, thrust: false, hidden: true, fade: false, jump: true, ms: 60 },
];
/** The solved board: the still frame for reduced motion. */
const SOLVED_BEAT = BEATS.length - 3;

const prefersReducedMotion = (): boolean => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

/**
 * A real, solvable showcase puzzle (DEMO, not today's daily, so nobody studies the real board before
 * their timer starts), playing its full solution on a loop.
 */
const DemoBoard = ({ theme = 'space' }: { theme?: BoardTheme }) => {
  const ref = useRef<HTMLDivElement>(null);
  const [still] = useState(prefersReducedMotion);
  const [beat, setBeat] = useState(still ? SOLVED_BEAT : 0);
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
    const t = setTimeout(() => setBeat((b) => (b + 1) % BEATS.length), BEATS[beat]!.ms);
    return () => clearTimeout(t);
  }, [beat, still, onScreen, tabVisible]);

  const b = BEATS[beat]!;
  const cells = DEMO_FRAMES[b.step]!;
  const solved = b.step === N;
  const lastMoved = b.step > 0 ? DEMO.solution[b.step - 1]!.block : -1;
  // The tug rides the cell it just launched until the slide ends, then hops to the next one to launch.
  const riding = b.thrust || solved ? Math.max(0, lastMoved) : DEMO.solution[b.step]!.block;
  const at = toPosition(cells[riding]!, DEMO.width);
  const cubes: BoardCube[] = DEMO.blocks.map((block, i) => {
    const p = toPosition(cells[i]!, DEMO.width);
    const t = DEMO.targets[i]!;
    return {
      color: block.color,
      x: p.x,
      y: p.y,
      home: p.x === t.x && p.y === t.y,
      hidden: b.hidden,
      slideMs: b.fade ? FADE_MS : b.thrust && i === lastMoved ? SLIDE_MS : 0,
    };
  });
  const moveMs = b.jump ? 0 : b.fade ? FADE_MS : b.thrust ? SLIDE_MS : 260;
  return (
    <div ref={ref}>
      <SpaceBoard
        width={DEMO.width}
        height={DEMO.height}
        walls={DEMO.walls}
        targets={DEMO.targets}
        cubes={cubes}
        selected={solved && !b.thrust ? -1 : riding}
        robot={{ x: at.x, y: at.y, riding: true, moveMs, thrusting: b.thrust, hidden: b.hidden }}
        theme={theme}
        label="A tug drone docking a fuel cell and an ore deposit in an asteroid field, solving a 4-launch puzzle"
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
  const isCommunity = ok?.kind === 'community';
  const latest = summary && summary.status !== 'ok' ? summary.latestPostId : null;
  const landedGreen = summary?.mission?.planetLook === 'green';

  return (
    <main className={`splash${landedGreen ? ' is-green-planet' : ''}`}>
      {landedGreen && <GreenHillsBg />}
      <h1>{isCommunity && ok?.title ? ok.title : 'BLOCK DOWN'}</h1>
      <div className="sub">
        {ok ? (
          isCommunity ? (
            <>
              <span className="chip">{ok.author ? `by u/${ok.author}` : 'Community'}</span>
              <span className="chip">par {ok.par}</span>
            </>
          ) : (
            <>
              <span className="chip">Daily #{ok.number}</span>
              <span className="chip">{ok.label}</span>
              <span className="chip">par {ok.par}</span>
            </>
          )
        ) : (
          <span className="chip">Dock blocks in deep space</span>
        )}
        {landedGreen && (
          <span className="chip is-green-planet">
            <PlanetSprite look="green" className="chip-planet" /> Landed on Green Planet
          </span>
        )}
      </div>
      <div className="board-wrap">
        <DemoBoard theme={landedGreen ? 'green' : 'space'} />
      </div>
      {ok && (
        <p className="line">
          {`${ok.solves.toLocaleString()} / ${Math.max(ok.solves, ok.started).toLocaleString()} solved`}
          {ok.streak > 0 && (
            <>
              {' · '}
              <Streak days={ok.streak} suffix="-day streak" />
            </>
          )}
        </p>
      )}
      {summary?.status === 'retired' && <p className="line">This puzzle used the old rules and is retired.</p>}
      <div className="splash-actions">
        {summary && summary.status !== 'ok' && latest ? (
          <button
            className="btn primary cta"
            onClick={(e) => {
              if (!openGame(e)) openPost(latest);
            }}
          >
            Play today’s daily
          </button>
        ) : (
          // Always enabled: opening the game doesn't need the summary, and the game view handles its own
          // loading and errors. The summary only adds detail to this page.
          <button className="btn primary cta" onClick={(e) => openGame(e)}>
            {ok?.result ? 'Play again' : isCommunity ? 'Play puzzle' : ok && !ok.isToday ? 'Play this puzzle' : 'Play today’s daily'}
          </button>
        )}
        <button
          className="btn splash-create"
          onClick={(e) => {
            if (!openBuilder(e) && latest) openPost(latest);
          }}
        >
          Create puzzle
        </button>
      </div>
    </main>
  );
};

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Splash />
  </StrictMode>
);
