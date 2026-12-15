import './index.css';

import { StrictMode, useEffect, useState, type MouseEvent as ReactMouseEvent } from 'react';
import { createRoot } from 'react-dom/client';
import { trpc } from './trpc';
import { LaunchScene } from './components/LaunchScene';
import { PlanetSprite } from './components/PlanetSprite';
import { MissionItemSprite } from './components/MissionItemSprite';
import { Gold } from './components/Icons';
import { consumeVoteTabFlag, openGame, openPost } from './utils/navigation';
import { formatCountdown } from './game/format';

type RocketData = Awaited<ReturnType<typeof trpc.rocket.status.query>>;
type Tab = 'mission' | 'vote';

const crewLine = (crew: number) => (crew === 1 ? '1 crew member' : `${crew.toLocaleString()} crew members`);

/** Live countdown to mission milestone, on the server's clock. */
const Countdown = ({ to, clockOffset, prefix = 'Next phase in ' }: { to: number; clockOffset: number; prefix?: string }) => {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  const left = to - (now + clockOffset);
  return <>{left > 0 ? `${prefix}${formatCountdown(left)}` : 'Advancing now'}</>;
};

/** Planet mission page: resource collection progress on the Green Planet + item voting. */
export const MissionPage = () => {
  const [data, setData] = useState<RocketData | null>(null);
  const [failed, setFailed] = useState(false);
  const [clockOffset, setClockOffset] = useState(0);
  const [tab, setTab] = useState<Tab>(() => (consumeVoteTabFlag() ? 'vote' : 'mission'));
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [amount, setAmount] = useState(1);
  const [voting, setVoting] = useState(false);
  const [voteError, setVoteError] = useState<string | null>(null);
  const [simulating, setSimulating] = useState(false);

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
        <PlanetSprite look="green" />
      </main>
    );
  }

  const { status, latestPostId, vote } = data;
  const fill = status.goal > 0 ? status.fuel / status.goal : 0;

  const handlePlay = (e: ReactMouseEvent<HTMLButtonElement>) => {
    if (!openGame(e) && latestPostId) {
      openPost(latestPostId);
    }
  };

  const playButton = (
    <button className="btn primary cta" onClick={handlePlay}>
      Play
    </button>
  );

  const handleSimulateComplete = async () => {
    if (simulating) return;
    setSimulating(true);
    try {
      const res = await trpc.rocket.simulateComplete.mutate();
      if (res.postId) openPost(res.postId);
    } catch {
      setVoteError('Could not simulate mission completion.');
    } finally {
      setSimulating(false);
    }
  };

  const hasVote = vote.options.length > 0;
  const activeTab: Tab = hasVote ? tab : 'mission';
  const maxOptionGold = vote.options.reduce((m, o) => Math.max(m, o.gold), 0);
  const leader = maxOptionGold > 0 ? vote.options.find((o) => o.gold === maxOptionGold) : undefined;
  const selected = vote.options.find((o) => o.id === selectedId) ?? vote.options[0];
  const balance = vote.gold.balance;
  const spendAmount = Math.min(Math.max(1, amount), Math.max(1, balance));
  const planetLook = status.planetLook === 'red' ? 'red' : 'green';

  const handleSpend = async () => {
    if (voting || !selected) return;
    setVoting(true);
    setVoteError(null);
    try {
      const res = await trpc.rocket.vote.mutate({ optionId: selected.id, amount: spendAmount });
      setData((prev) => (prev ? { ...prev, vote: res.vote } : prev));
      if (!res.ok && res.reason) setVoteError(res.reason);
      else setAmount(1);
    } catch {
      setVoteError('Couldn’t record your vote right now.');
    } finally {
      setVoting(false);
    }
  };

  return (
    <main className={`rocket-page is-planet${hasVote ? ' is-tabbed' : ''}`}>
      <div className="rocket-head">
        <h1>MISSION {status.mission}</h1>

        {hasVote && (
          <div className="rocket-tabs" role="tablist" aria-label="Mission views">
            <button
              role="tab"
              aria-selected={tab === 'mission'}
              className={`rocket-tab ${tab === 'mission' ? 'is-active' : ''}`}
              onClick={() => setTab('mission')}
            >
              Mission
            </button>
            <button
              role="tab"
              aria-selected={tab === 'vote'}
              className={`rocket-tab ${tab === 'vote' ? 'is-active' : ''}`}
              onClick={() => setTab('vote')}
            >
              Vote
            </button>
          </div>
        )}
      </div>

      <div className="rocket-body">
        {activeTab === 'mission' ? (
          <>
            <span className="chip is-green-planet">
              {status.full && status.launchAt ? (
                <Countdown to={status.launchAt} clockOffset={clockOffset} />
              ) : (
                `Landed on ${status.planetName}`
              )}
            </span>
            <LaunchScene destination={status.planetName} look={planetLook} />
            <p className="count">
              {status.fuel.toLocaleString()} / {status.goal.toLocaleString()} {status.resourcePlural}
            </p>
            <div className="fuel-bar is-green" role="progressbar" aria-valuemin={0} aria-valuemax={status.goal} aria-valuenow={status.fuel}>
              <i style={{ width: `${Math.round(fill * 100)}%` }} />
            </div>
            <p className="line">
              {crewLine(status.crew)} collecting {status.resourcePlural} on {status.planetName}.
            </p>
            {playButton}
            {data.isModerator && (
              <div className="mod-test-row">
                <button className="btn" onClick={() => void handleSimulateComplete()} disabled={simulating}>
                  {simulating ? 'Simulating 500…' : 'Test: Set 500 & Complete'}
                </button>
              </div>
            )}
          </>
        ) : (
          <>
            <span className="chip">
              {vote.loggedIn ? (
                <>
                  Your gold: <Gold amount={vote.gold.balance} />
                </>
              ) : (
                'Log in to vote with area gold'
              )}
              {vote.open && vote.closesAt ? (
                <>
                  {' · '}
                  <Countdown to={vote.closesAt} clockOffset={clockOffset} prefix="Closes in " />
                </>
              ) : !vote.open ? (
                ' · Closed'
              ) : null}
            </span>

            <div className="vote-grid" role="radiogroup" aria-label="Mission vote items">
              {vote.options.map((opt) => {
                const pct = vote.totalGold > 0 ? Math.round((opt.gold / vote.totalGold) * 100) : 0;
                const barLook = opt.look === 'red' ? 'red' : 'green';
                const icon = opt.icon ?? (opt.look === 'red' ? 'red' : 'green');
                const isSelected = vote.open && selected?.id === opt.id;
                return (
                  <button
                    key={opt.id}
                    role="radio"
                    aria-checked={isSelected}
                    className={`vote-card${isSelected ? ' is-selected' : ''}${leader?.id === opt.id ? ' is-leading' : ''}`}
                    onClick={() => setSelectedId(opt.id)}
                    disabled={!vote.open}
                  >
                    <MissionItemSprite icon={icon} />
                    <h2>{opt.label}</h2>
                    <div className={`vote-bar is-${barLook}`}>
                      <i style={{ width: `${pct}%` }} />
                    </div>
                    <div className="vote-totals">
                      <Gold amount={opt.gold} />
                      {opt.mine > 0 && <span>{opt.mine.toLocaleString()} yours</span>}
                    </div>
                  </button>
                );
              })}
            </div>

            {!vote.open ? (
              <p className="vote-note">{leader ? `Voting closed. The crew chose ${leader.label}.` : 'Voting closed.'}</p>
            ) : !vote.loggedIn ? (
              <p className="vote-note">Log in to Reddit to vote.</p>
            ) : balance < 1 ? (
              <p className="vote-note">Solve today’s daily to refine gold, then spend it here.</p>
            ) : (
              selected && (
                <div className="vote-spend">
                  <div className="stepper" role="group" aria-label="Gold to spend">
                    <button className="icon-btn" onClick={() => setAmount(spendAmount - 1)} disabled={spendAmount <= 1} aria-label="Spend less">
                      −
                    </button>
                    <output className="stepper-value" aria-live="polite">
                      <Gold amount={spendAmount} />
                    </output>
                    <button className="icon-btn" onClick={() => setAmount(spendAmount + 1)} disabled={spendAmount >= balance} aria-label="Spend more">
                      +
                    </button>
                    <button className="btn" onClick={() => setAmount(balance)} disabled={spendAmount >= balance}>
                      All
                    </button>
                  </div>
                  <button className="btn primary" onClick={() => void handleSpend()} disabled={voting}>
                    {voting ? 'Spending…' : `Spend ${spendAmount.toLocaleString()} gold on ${selected.label}`}
                  </button>
                  <p className="vote-note">Spending is final.</p>
                </div>
              )
            )}

            {voteError && <p className="vote-msg">{voteError}</p>}
          </>
        )}
      </div>
    </main>
  );
};

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <MissionPage />
  </StrictMode>
);
