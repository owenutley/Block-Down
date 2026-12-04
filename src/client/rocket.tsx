import './index.css';

import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { trpc } from './trpc';
import { Rocket } from './components/RocketSprite';
import { LaunchScene } from './components/LaunchScene';
import { Asteroid } from './components/AsteroidSprite';
import { openPost } from './utils/navigation';
import { formatCountdown } from './game/format';

type RocketData = Awaited<ReturnType<typeof trpc.rocket.status.query>>;

const crewLine = (crew: number) => (crew === 1 ? '1 crew member' : `${crew.toLocaleString()} crew members`);

/** The launch time in the reader's own clock, e.g. "2:00 PM". */
const localTime = (ms: number) => new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

/** Live countdown to launch, on the server's clock. */
const Countdown = ({ to, clockOffset }: { to: number; clockOffset: number }) => {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  const left = to - (now + clockOffset);
  return <>{left > 0 ? `Launch in ${formatCountdown(left)}` : 'Launching now'}</>;
};

/** The pinned status post (how full the tank is) and the launch post (liftoff). */
export const RocketPage = () => {
  const [data, setData] = useState<RocketData | null>(null);
  const [failed, setFailed] = useState(false);
  const [clockOffset, setClockOffset] = useState(0);
  useEffect(() => {
    trpc.rocket.status
      .query()
      .then((d) => {
        setClockOffset(d.serverNow - Date.now());
        setData(d);
      })
      .catch(() => setFailed(true));
  }, []);

  if (failed) {
    return (
      <main className="rocket-page">
        <h1>MISSION CONTROL</h1>
        <p className="line">Couldn’t reach mission control. Reopen the post to try again.</p>
      </main>
    );
  }
  if (!data) {
    return (
      <main className="rocket-page" role="status" aria-label="Loading">
        <Rocket fill={0} />
      </main>
    );
  }

  const { status, latestPostId } = data;
  const fill = status.goal > 0 ? status.fuel / status.goal : 0;
  const playDaily = latestPostId ? (
    <button className="btn primary cta" onClick={() => openPost(latestPostId)}>
      Play today’s daily
    </button>
  ) : null;

  if (data.post === 'launch') {
    return (
      <main className="rocket-page">
        <h1>MISSION {status.mission}</h1>
        <LaunchScene destination={status.destination} />
        <p className="line">
          {crewLine(status.crew)} delivered {status.goal.toLocaleString()} fuel cells, one daily solve at a time. Thank you, crew. The
          next mission is coming.
        </p>
        {playDaily}
      </main>
    );
  }

  return (
    <main className="rocket-page">
      <h1>MISSION {status.mission}</h1>
      <span className="chip">
        {status.launched ? 'Launched' : status.full && status.launchAt ? <Countdown to={status.launchAt} clockOffset={clockOffset} /> : 'Fuel the rocket'}
      </span>
      <div className="rocket-perch">
        <Rocket fill={fill} pumping={!status.full} engine={status.full && !status.launched} />
        <Asteroid />
      </div>
      <p className="count">
        {status.fuel.toLocaleString()} / {status.goal.toLocaleString()} fuel cells
      </p>
      <div className="fuel-bar" role="progressbar" aria-valuemin={0} aria-valuemax={status.goal} aria-valuenow={status.fuel}>
        <i style={{ width: `${Math.round(fill * 100)}%` }} />
      </div>
      <p className="line">
        {status.launched
          ? `${crewLine(status.crew)} filled the tank. The rocket is on its way to ${status.destination}.`
          : status.full && status.launchAt
            ? `Tank full! ${crewLine(status.crew)} fuelled it. Liftoff at ${localTime(status.launchAt)} your time.`
            : `Solve the daily to deliver a fuel cell: one per player per day. ${status.crew > 0 ? `${crewLine(status.crew)} so far.` : 'Be the first.'}`}
      </p>
      {status.launched && status.launchPostId ? (
        <button className="btn primary cta" onClick={() => openPost(status.launchPostId ?? '')}>
          Watch the launch
        </button>
      ) : (
        playDaily
      )}
    </main>
  );
};

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RocketPage />
  </StrictMode>
);
