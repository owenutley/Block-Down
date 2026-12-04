import { useEffect, useState, type ReactNode } from 'react';
import { SpaceBoard, type BoardCube, type BoardGhost } from '../components/SpaceBoard';
import { LegacyBadge } from '../components/LegacyBadge';
import { Icon } from '../components/Icons';
import { trpc } from '../trpc';
import { formatTime } from './format';

export const Modal = ({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="modal-back" onClick={onClose}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h2>{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Close" autoFocus>
            <Icon name="close" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
};

/** Tiny 5x3 boards that illustrate each rule with the real board component. */
const demo = (cubes: BoardCube[], ghosts: BoardGhost[], walls: { x: number; y: number }[], riding: boolean) => (
  <SpaceBoard
    width={5}
    height={3}
    walls={walls}
    targets={[{ color: 'blue', x: 3, y: 1 }]}
    cubes={cubes}
    selected={riding ? 0 : -1}
    robot={riding ? { x: cubes[0]!.x, y: cubes[0]!.y, riding: true } : { x: 2, y: 2, riding: false }}
    ghosts={ghosts}
  />
);

export const HowToModal = ({ onClose }: { onClose: () => void }) => (
  <Modal title="How to play" onClose={onClose}>
    <div className="step">
      {demo([{ color: 'blue', x: 0, y: 1, home: false }], [], [{ x: 4, y: 0 }], false)}
      <p>
        <b>Tap a block.</b> The tug drone latches on.
      </p>
    </div>
    <div className="step">
      {demo([{ color: 'blue', x: 0, y: 1, home: false }], [{ x: 3, y: 1, dir: 'Right', kind: 'land', color: 'blue' }], [{ x: 4, y: 0 }], true)}
      <p>
        <b>Launch it.</b> Swipe, use the arrow keys, or tap a marker. Nothing slows it down in space, so it drifts until an asteroid or another block stops it, or its own port catches it.
      </p>
    </div>
    <div className="step">
      {demo([{ color: 'blue', x: 1, y: 1, home: false }], [{ x: 1, y: 0, dir: 'Up', kind: 'off', color: 'blue' }], [{ x: 4, y: 0 }, { x: 1, y: 2 }], true)}
      <p>
        <b>Space has no walls.</b> Launch toward nothing and the block is lost. Red ✕ markers warn you.
      </p>
    </div>
    <p className="muted" style={{ margin: 0 }}>
      Dock every block in its matching port: cyan blocks are fuel cells, amber blocks are unrefined ore deposits. Ports only catch
      their own color; other blocks slide right over them, and a docked block can be launched back out. Par is the fewest launches
      possible. Every daily needs at least one block parked so another can stop against it. Your first solve goes on the
      leaderboard, timed from when you first open the puzzle, and delivers a fuel cell to the community rocket.
    </p>
    <button className="btn primary" onClick={onClose}>
      Got it
    </button>
  </Modal>
);

type Board = Awaited<ReturnType<typeof trpc.puzzle.leaderboard.query>>;

export const LeaderboardModal = ({ puzzleId, par, onClose }: { puzzleId: string; par: number; onClose: () => void }) => {
  const [data, setData] = useState<Board | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    trpc.puzzle.leaderboard
      .query({ puzzleId })
      .then(setData)
      .catch(() => setFailed(true));
  }, [puzzleId]);
  const youInTop = data?.you && data.top.some((e) => e.username === data.you?.username);
  return (
    <Modal title="Leaderboard" onClose={onClose}>
      {failed && <p className="muted">Couldn't load the leaderboard. Try again in a moment.</p>}
      {!data && !failed && <p className="muted">Loading…</p>}
      {data && data.top.length === 0 && <p className="muted">No ranked solves yet. Be the first.</p>}
      {data && data.top.length > 0 && (
        <table className="lb">
          <tbody>
            {data.top.map((e) => (
              <tr key={e.username} className={e.username === data.you?.username ? 'you' : ''}>
                <td className="rank">{e.rank}</td>
                <td>
                  u/{e.username}
                  {e.legacyRank && <LegacyBadge rank={e.legacyRank} />}
                </td>
                <td className="num">
                  {e.launches} {e.launches <= par ? '★' : ''}
                </td>
                <td className="num">{formatTime(e.seconds)}</td>
              </tr>
            ))}
            {data.you && !youInTop && (
              <tr className="you">
                <td className="rank">{data.you.rank}</td>
                <td>You</td>
                <td className="num">{data.you.launches}</td>
                <td className="num">{formatTime(data.you.seconds)}</td>
              </tr>
            )}
          </tbody>
        </table>
      )}
      {data && (
        <p className="muted" style={{ margin: 0 }}>
          Ranked by launches, then time. {data.solves} solved · {data.ranked} ranked · par {par}.
        </p>
      )}
    </Modal>
  );
};

type Stats = Awaited<ReturnType<typeof trpc.stats.daily.query>>;

const pct = (v: number | null) => (v === null ? '–' : `${Math.round(v * 100)}%`);

/** Moderator-only: how each daily is doing (players, solves, par rate, averages). */
export const StatsModal = ({ onClose }: { onClose: () => void }) => {
  const [data, setData] = useState<Stats | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    trpc.stats.daily
      .query({ days: 14 })
      .then(setData)
      .catch(() => setFailed(true));
  }, []);
  return (
    <Modal title="Daily stats" onClose={onClose}>
      {failed && <p className="muted">Couldn't load stats. Only moderators can see them.</p>}
      {!data && !failed && <p className="muted">Loading…</p>}
      {data && (
        <>
          <div className="stat-tiles">
            <div>
              <b>{data.totals.solved.toLocaleString()}</b>
              <span>solves all-time</span>
            </div>
            <div>
              <b>{data.totals.atPar.toLocaleString()}</b>
              <span>at par</span>
            </div>
            <div>
              <b>{data.rows[0]?.solved ?? 0}</b>
              <span>solved today</span>
            </div>
          </div>
          {data.rows.length === 0 ? (
            <p className="muted">No launch-rules dailies yet. Numbers start with the first new daily.</p>
          ) : (
            <div className="scroll">
              <table className="lb stats-table">
                <thead>
                  <tr>
                    <td>Daily</td>
                    <td className="num">Par</td>
                    <td className="num">Players</td>
                    <td className="num">Solved</td>
                    <td className="num">At par</td>
                    <td className="num">Avg</td>
                    <td className="num">Time</td>
                    <td className="num">Help</td>
                  </tr>
                </thead>
                <tbody>
                  {data.rows.map((r) => (
                    <tr key={r.date}>
                      <td>
                        #{r.number ?? '?'} <span className="muted">{r.date.slice(5)}</span>
                      </td>
                      <td className="num">{r.par}</td>
                      <td className="num">{r.players}</td>
                      <td className="num">
                        {r.solved} <span className="muted">{pct(r.solveRate)}</span>
                      </td>
                      <td className="num">{r.atPar}</td>
                      <td className="num">{r.avgLaunches ?? '–'}</td>
                      <td className="num">{formatTime(r.avgSeconds)}</td>
                      <td className="num">{r.revealed}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="muted" style={{ margin: 0, fontSize: 13 }}>
            Players = signed-in people who opened the daily. Solved = first solves (replays never count). Avg = launches per
            solve. Time = average ranked solve time. Help = solved after revealing the solution. Last 14 days, UTC.
          </p>
        </>
      )}
    </Modal>
  );
};
