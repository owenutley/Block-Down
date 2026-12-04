import './index.css';

import { StrictMode, useEffect, useState } from 'react';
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

const DemoBoard = () => {
  const [phase, setPhase] = useState<'start' | 'slid'>('start');
  const [thrusting, setThrusting] = useState(false);
  useEffect(() => {
    const timers: ReturnType<typeof setTimeout>[] = [];
    let slid = false;
    const id = setInterval(() => {
      slid = !slid;
      setPhase(slid ? 'slid' : 'start');
      if (slid) {
        setThrusting(true);
        timers.push(setTimeout(() => setThrusting(false), 420));
      }
    }, 2600);
    return () => {
      clearInterval(id);
      timers.forEach(clearTimeout);
    };
  }, []);
  const cyanX = phase === 'slid' ? 6 : 1;
  const cubes: BoardCube[] = [
    { color: 'blue', x: cyanX, y: 4, home: phase === 'slid', slideMs: phase === 'slid' ? 420 : 0 },
    { color: 'yellow', x: 4, y: 6, home: false },
  ];
  return (
    <SpaceBoard
      width={9}
      height={9}
      walls={SCENE.walls}
      targets={SCENE.targets}
      cubes={cubes}
      selected={0}
      robot={{ x: cyanX, y: 4, riding: true, moveMs: phase === 'slid' ? 420 : 0, thrusting }}
      label="A tug drone launching a glowing fuel cell through an asteroid field"
    />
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
              <Streak days={ok.streak} />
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
        <button className="btn primary cta" onClick={(e) => openGame(e)} disabled={!ok}>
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
