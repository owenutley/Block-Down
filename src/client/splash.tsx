import './index.css';

import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { trpc } from './trpc';
import { SpaceBoard, type BoardCube } from './components/SpaceBoard';
import { boardFromPuzzle, cellsFromPuzzle, launch, toPosition } from '../shared/launchRules';
import { DEMO } from '../shared/demoPuzzle';
import { openGame, openPost } from './utils/navigation';
import { starText } from './game/format';

type Summary = Awaited<ReturnType<typeof trpc.daily.summary.query>>;


const STEP_MS = 1500;
const SLIDE_MS = 480;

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

const DemoBoard = () => {
  // step 0..n: launches done; the tug latches onto the next cell, launches, and after the last
  // launch the solved board holds for a beat before the loop restarts.
  const [step, setStep] = useState(0);
  const [thrusting, setThrusting] = useState(false);
  useEffect(() => {
    const timers: ReturnType<typeof setTimeout>[] = [];
    let current = 0;
    const id = setInterval(() => {
      current = current >= DEMO.solution.length + 1 ? 0 : current + 1;
      if (current <= DEMO.solution.length) {
        setStep(Math.min(current, DEMO.solution.length));
        if (current > 0) {
          setThrusting(true);
          timers.push(setTimeout(() => setThrusting(false), SLIDE_MS));
        }
      }
    }, STEP_MS);
    return () => {
      clearInterval(id);
      timers.forEach(clearTimeout);
    };
  }, []);

  const cells = DEMO_FRAMES[step]!;
  const solved = step === DEMO.solution.length;
  const lastMoved = step > 0 ? DEMO.solution[step - 1]!.block : -1;
  // The tug rides the cell it just launched until the slide ends, then hops to the next one to launch.
  const riding = thrusting || solved ? Math.max(0, lastMoved) : DEMO.solution[step]!.block;
  const at = toPosition(cells[riding]!, DEMO.width);
  const cubes: BoardCube[] = DEMO.blocks.map((b, i) => {
    const p = toPosition(cells[i]!, DEMO.width);
    const t = DEMO.targets[i]!;
    return { color: b.color, x: p.x, y: p.y, home: p.x === t.x && p.y === t.y, slideMs: i === lastMoved ? SLIDE_MS : 0 };
  });
  return (
    <SpaceBoard
      width={DEMO.width}
      height={DEMO.height}
      walls={DEMO.walls}
      targets={DEMO.targets}
      cubes={cubes}
      selected={solved && !thrusting ? -1 : riding}
      robot={{ x: at.x, y: at.y, riding: true, moveMs: thrusting ? SLIDE_MS : 260, thrusting }}
      label="A tug drone docking two fuel cells in an asteroid field, solving a 4-launch puzzle"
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
          {ok.streak > 0 ? ` · 🔥 ${ok.streak}` : ''}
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
