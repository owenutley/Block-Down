import { useCallback, useEffect, useState } from 'react';
import { showToast } from '@devvit/web/client';
import type { LaunchDir, LaunchMove, Position } from '../../shared/types';
import { trpc } from '../trpc';
import { SpaceBoard, type BoardTheme } from '../components/SpaceBoard';
import { PlanetSprite } from '../components/PlanetSprite';
import { Asteroid } from '../components/AsteroidSprite';
import { LegacyBadge } from '../components/LegacyBadge';
import { Icon, Streak } from '../components/Icons';
import { Rocket } from '../components/RocketSprite';
import { FuelPanel } from './FuelPanel';
import { getMuted, setMuted, setSoundTheme, playSystemsOnline } from '../utils/audio';
import { trackClientEvent } from '../utils/analytics';
import { consumeBuilderFlag, openMissionVote, openPost } from '../utils/navigation';
import { useLaunchPlay } from './useLaunchPlay';
import { HowToModal, LeaderboardModal, Modal, StatsModal } from './Modals';
import { PuzzleBuilder } from './PuzzleBuilder';
import { formatCountdown, formatTime, msUntilNextDaily, starText } from './format';
import { getLegacyRank } from '../../shared/legacyAward';

type OpenData = Awaited<ReturnType<typeof trpc.puzzle.open.mutate>>;
type Ready = Extract<OpenData, { status: 'ok' }>;
type Completion = Awaited<ReturnType<typeof trpc.puzzle.complete.mutate>>;

const store = {
  get: (k: string) => {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  set: (k: string, v: string) => {
    try {
      localStorage.setItem(k, v);
    } catch {
      // storage can be unavailable in private modes
    }
  },
};

const KEY_DIRS: Record<string, LaunchDir> = { ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right' };

export const GameApp = () => {
  const [data, setData] = useState<OpenData | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    trpc.puzzle.open
      .mutate()
      .then((d) => {
        setData(d);
        trackClientEvent('screen_view_daily');
      })
      .catch(() => setFailed(true));
  }, []);

  if (failed) {
    return (
      <div className="center-screen">
        <div className="card">
          <h1>Signal lost</h1>
          <p className="muted">Couldn't load the puzzle. Close and reopen the post to try again.</p>
        </div>
      </div>
    );
  }
  if (!data) {
    return (
      <div className="center-screen">
        <div role="status" aria-label="Loading">
          <Rocket fill={0.5} pumping className="rocket-loader" />
        </div>
      </div>
    );
  }
  if (data.status !== 'ok') {
    const latest = data.latestPostId;
    return (
      <div className="center-screen">
        <div className="card">
          <h1>No puzzle here</h1>
          <p className="muted">This post isn’t a Block Down daily.</p>
          {latest && (
            <button className="btn primary" onClick={() => openPost(latest)}>
              Play today’s daily
            </button>
          )}
        </div>
      </div>
    );
  }
  return <Game key={data.puzzle.id} data={data} />;
};

/** What a replay shows: the first solve is the one that counts. */
const replayLine = (result: Completion): string => {
  if (result.seconds === null) return 'Log in to Reddit to rank your solves.';
  if (!result.first) return 'Replays aren’t ranked. Your first solve stands.';
  const time = formatTime(result.first.seconds);
  return `Replays aren’t ranked. Your first solve: ${result.first.launches} launches${time === '–' ? '' : ` in ${time}`}.`;
};

/** Countdown to the next daily (UTC midnight), on the server's clock. */
const NextDaily = ({ clockOffset }: { clockOffset: number }) => {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  const ms = msUntilNextDaily(now + clockOffset);
  return <p className="next-daily">Next daily in {formatCountdown(ms)}</p>;
};

const Game = ({ data }: { data: Ready }) => {
  const { puzzle } = data;
  const [receivedAt] = useState(() => Date.now());
  const [result, setResult] = useState<Completion | null>(null);
  const [revealed, setRevealed] = useState(data.revealed);
  const [hint, setHint] = useState(data.result ? 'You’ve solved this one. Replays are for fun and aren’t ranked.' : 'Tap a block and the tug latches on.');
  const [muted, setMutedState] = useState(getMuted());
  const [modal, setModal] = useState<'howto' | 'leaderboard' | 'reveal' | 'stats' | null>(store.get('bd_seen_howto') ? null : 'howto');
  const [legacyBanner, setLegacyBanner] = useState(data.announceLegacyAward && Boolean(data.legacyAward));
  const [sharing, setSharing] = useState<'idle' | 'busy' | 'done'>('idle');
  const [subscribed, setSubscribed] = useState(true);
  const [now, setNow] = useState(() => Date.now());
  const [hideWin, setHideWin] = useState(false);
  const [creating, setCreating] = useState(() => consumeBuilderFlag());
  const [locationOverride, setLocationOverride] = useState<BoardTheme | null>(null);

  const onSolved = useCallback(
    (moves: LaunchMove[]) => {
      playSystemsOnline();
      trackClientEvent('game_solve_completed');
      setHint(`Docked in ${moves.length} launches.`);
      trpc.puzzle.complete
        .mutate({ puzzleId: puzzle.id, moves })
        .then((r) => {
          setResult(r);
          trpc.subreddit.isSubscribed.query().then((s) => setSubscribed(s.subscribed)).catch(() => {});
        })
        .catch(() => showToast('Your solve couldn’t be saved. Check your connection.'));
    },
    [puzzle.id]
  );
  const play = useLaunchPlay(puzzle, {
    onSolved,
    onLost: () => trackClientEvent('game_lost_in_space'),
    onLaunch: () => trackClientEvent('game_start', 60_000),
  });

  // Timer: from the server's first-open time, frozen once solved.
  const timing = !data.result && !result && play.status !== 'solved';
  useEffect(() => {
    if (!timing) return;
    const id = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(id);
  }, [timing]);
  const elapsed = Math.max(0, Math.round((data.serverNow - data.startedAt + (now - receivedAt)) / 1000));
  const shownTime = data.result ? data.result.seconds : result?.seconds ?? elapsed;

  const act = useCallback((m: string | null) => m && setHint(m), []);
  const launch = useCallback((dir: LaunchDir, startCell?: Position) => act(play.launchDir(dir, startCell)), [act, play]);
  const handleCellTap = useCallback((x: number, y: number) => act(play.tapCell(x, y)), [act, play]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (modal || e.target instanceof HTMLTextAreaElement) return;
      const dir = KEY_DIRS[e.key];
      if (dir) {
        e.preventDefault();
        launch(dir);
      } else if (e.key === ' ') {
        e.preventDefault();
        act(play.cycleSelection());
      } else if (e.key === 'u' || e.key === 'U') play.undo();
      else if (e.key === 'r' || e.key === 'R') play.restart();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [act, launch, modal, play]);

  const closeHowTo = useCallback(() => {
    store.set('bd_seen_howto', '1');
    setModal(null);
  }, []);
  const closeModal = useCallback(() => setModal(null), []);

  const reveal = async () => {
    setModal(null);
    try {
      const r = await trpc.puzzle.reveal.mutate({ puzzleId: puzzle.id });
      setRevealed(r.markedRevealed || revealed);
      setResult(null);
      setHideWin(false);
      trackClientEvent('game_solution_viewed');
      setHint(`Showing a ${puzzle.par}-launch solution.`);
      play.playback(r.solution);
    } catch {
      showToast('Couldn’t load the solution right now.');
    }
  };

  const share = async () => {
    setSharing('busy');
    try {
      const r = await trpc.puzzle.shareScore.mutate({ puzzleId: puzzle.id });
      showToast(r.success ? 'Score posted to the thread' : r.reason);
      setSharing(r.success ? 'done' : 'idle');
    } catch {
      showToast('Couldn’t post your score right now.');
      setSharing('idle');
    }
  };

  const subscribe = async () => {
    await trpc.subreddit.subscribe.mutate().catch(() => {});
    setSubscribed(true);
    showToast('Joined. See you tomorrow.');
  };

  const toggleMute = () => {
    setMuted(!muted);
    setMutedState(!muted);
  };
  const restart = () => {
    setHideWin(false);
    trackClientEvent('game_reset_used');
    play.restart();
    setHint('Tap a block and the tug latches on.');
  };
  const undo = () => {
    trackClientEvent('game_undo_used');
    play.undo();
  };

  const isCommunity = data.kind === 'community';
  const legacy = data.legacyAward ? getLegacyRank(data.legacyAward.rank) : null;
  const alreadySolved = Boolean(data.result);
  const ranked = result?.ranked ?? data.result?.ranked ?? false;
  const canShare = Boolean(result) && (ranked || revealed) && sharing !== 'done';
  // The rocket takes one first solve of today's daily per player per day (the server decides; this
  // only picks what to show while it answers).
  const activeRocket = result?.rocket ?? data.rocket;
  const isPlanetMission = activeRocket.phase === 'planet';
  const willFuel = data.isToday && !alreadySolved && !result && Boolean(data.username) && !data.rocket.full;
  const fuelNote = !data.username
    ? isPlanetMission
      ? 'Log in to Reddit to contribute to the mission.'
      : 'Log in to Reddit to fuel the rocket.'
    : !data.isToday
      ? isPlanetMission
        ? 'Only today’s daily counts toward the mission.'
        : 'Only today’s daily fuels the rocket.'
      : activeRocket.full
        ? isPlanetMission
          ? `Goal reached. Mission ${activeRocket.mission} is ready for the next phase.`
          : `Tank full. Mission ${data.rocket.mission} is ready for launch.`
        : isPlanetMission
          ? 'You’ve contributed to the mission today.'
          : 'You’ve fuelled the rocket today.';

  const defaultTheme: BoardTheme = data.rocket.planetLook === 'green' ? 'green' : 'space';
  const boardTheme: BoardTheme = locationOverride ?? defaultTheme;

  useEffect(() => {
    setSoundTheme(boardTheme);
  }, [boardTheme]);

  if (creating) {
    return <PuzzleBuilder onClose={() => setCreating(false)} loggedIn={Boolean(data.username)} />;
  }

  return (
    <div className={`game${boardTheme === 'green' ? ' is-green-planet' : ''}`}>
      <div className="game-inner">
        <header className="topbar">
          <div className="left">
            <h1>{isCommunity ? (data.title ?? 'Community Puzzle') : `Daily #${data.number}`}</h1>
            <span className="chip">{isCommunity ? (data.author ? `by u/${data.author}` : 'Community') : data.label}</span>
            {data.legacyAward && (
              <span className="chip" title={legacy?.title}>
                <LegacyBadge rank={data.legacyAward.rank} whisps={data.legacyAward.whisps} /> {legacy?.title}
              </span>
            )}
          </div>
          <div className="right">
            <button
              className={`location-toggle${boardTheme === 'green' ? ' is-green' : ''}`}
              onClick={() => setLocationOverride((prev) => ((prev ?? defaultTheme) === 'green' ? 'space' : 'green'))}
              aria-label={boardTheme === 'green' ? 'Switch to Deep Space board' : 'Switch to Green Planet board'}
              title="Toggle location art"
            >
              {boardTheme === 'green' ? <PlanetSprite look="green" /> : <Asteroid />}
              <span className="desktop-only">{boardTheme === 'green' ? 'Green Planet' : 'Deep Space'}</span>
            </button>
            {data.isModerator && (
              <button className="icon-btn" onClick={() => setModal('stats')} aria-label="Daily stats (moderators)">
                <Icon name="stats" />
              </button>
            )}
            <button className="icon-btn" onClick={() => setModal('howto')} aria-label="How to play">
              <Icon name="help" />
            </button>
            <button className="icon-btn" onClick={() => setModal('leaderboard')} aria-label="Leaderboard">
              <Icon name="trophy" />
            </button>
            <button className="icon-btn" onClick={toggleMute} aria-label={muted ? 'Turn sound on' : 'Turn sound off'}>
              <Icon name={muted ? 'soundOff' : 'soundOn'} />
            </button>
          </div>
        </header>

        {legacyBanner && legacy && data.legacyAward && (
          <div className="banner">
            <span>
              Light Whisps are retired. Your {data.legacyAward.whisps.toLocaleString()} Whisps earned you the permanent{' '}
              <b>{legacy.title}</b> badge.
            </span>
            <button className="btn" onClick={() => setLegacyBanner(false)}>
              Nice
            </button>
          </div>
        )}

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
              onCellTap={handleCellTap}
              onSwipe={launch}
              theme={boardTheme}
              label={`Puzzle board, ${puzzle.width} by ${puzzle.height}`}
            />
            {play.status === 'lost' && (
              <div className="overlay lost">
                <div>
                  <h2>Lost in space</h2>
                  <p>That block had nothing to stop it.</p>
                  <div className="row">
                    <button className="btn primary" onClick={restart} autoFocus>
                      Restart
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
              <span className="label">{data.result || result ? `solved in ${formatTime(shownTime)}` : formatTime(shownTime)}</span>
              <span className="label">
                {play.onBeacons}/{puzzle.blocks.length} docked
              </span>
            </div>
            <p className="hint desktop-only" aria-live="polite">
              {hint}
            </p>
            <div className="controls">
              <button className="btn" onClick={undo} disabled={!play.canUndo}>
                Undo
              </button>
              <button className="btn" onClick={restart}>
                <span className="mobile-only">Reset</span>
                <span className="desktop-only">Restart</span>
              </button>
              {play.status === 'solved' && hideWin && (
                <button className="btn primary" onClick={() => setHideWin(false)}>
                  Result
                </button>
              )}
              <button className="btn" onClick={() => (alreadySolved || revealed ? reveal() : setModal('reveal'))}>
                Show solution
              </button>
            </div>
            <p className="muted desktop-only" style={{ margin: 0, fontSize: 13 }}>
              {data.streak > 0 && (
                <>
                  <Streak days={data.streak} suffix="-day streak" /> ·{' '}
                </>
              )}
              Keys: arrows launch, Space switches block, U undo, R restart.
            </p>
          </div>
        </div>
      </div>

      {play.status === 'solved' && !modal && !hideWin && (
        <div className="modal-back">
          <div className="modal win-card" role="dialog" aria-modal="true" aria-label="Puzzle solved">
            <button className="icon-btn win-close" onClick={() => setHideWin(true)} aria-label="Close and view the board">
              <Icon name="close" />
            </button>
            <h2>{revealed && !alreadySolved ? 'Solved with help' : 'Docked!'}</h2>
            <div className="stars" aria-label={`${result?.stars ?? 0} stars`}>
              {result ? starText(result.stars) : '···'}
            </div>
            <p className="win-main">
              {play.launches}/{puzzle.par} launches
              {result?.isNew && result.seconds ? ` · ${formatTime(result.seconds)}` : ''}
              {result && result.streak > 0 && (
                <>
                  {' · '}
                  <Streak days={result.streak} suffix="-day streak" />
                </>
              )}
            </p>
            {!isCommunity && (
              <FuelPanel
                start={data.rocket}
                end={result?.rocket ?? null}
                pending={willFuel && !result}
                added={result?.fuelAdded ?? false}
                note={fuelNote}
                goldStart={data.gold.balance}
                goldEnd={result?.gold.balance ?? null}
                goldAdded={result?.goldAdded ?? 0}
                goldArea={result?.gold.area ?? data.gold.area}
              />
            )}
            {result?.rank && (
              <p>
                Rank <b>#{result.rank}</b>
                {result.rankedCount ? ` of ${result.rankedCount}` : ''}
                {data.isToday ? ' today' : ''}
              </p>
            )}
            {result && !result.isNew && <p>{replayLine(result)}</p>}
            <div className="row">
              {canShare && (
                <button className="btn gold" onClick={share} disabled={sharing === 'busy'}>
                  {sharing === 'busy' ? 'Posting…' : 'Share score'}
                </button>
              )}
              <button className="btn" onClick={() => setModal('leaderboard')}>
                Leaderboard
              </button>
              {!isCommunity && (
                <button
                  className="btn"
                  onClick={(e) => {
                    if (!openMissionVote(e, data.rocketStatusPostId)) showToast('Mission post isn’t up yet.');
                  }}
                >
                  Vote on mission
                </button>
              )}
              <button className="btn" onClick={restart}>
                Play again
              </button>
            </div>
            {!subscribed && (
              <button className="btn primary" onClick={subscribe}>
                Join for tomorrow’s puzzle
              </button>
            )}
            {!isCommunity && <NextDaily clockOffset={data.serverNow - receivedAt} />}
          </div>
        </div>
      )}
      {modal === 'howto' && <HowToModal onClose={closeHowTo} />}
      {modal === 'stats' && <StatsModal onClose={closeModal} />}
      {modal === 'leaderboard' && <LeaderboardModal puzzleId={puzzle.id} par={puzzle.par} onClose={closeModal} />}
      {modal === 'reveal' && (
        <Modal title="Show the solution?" onClose={closeModal}>
          <p style={{ margin: 0 }}>
            You haven’t solved this one yet. If you view the solution now, you won’t be able to appear on today’s leaderboard.
          </p>
          <div className="controls">
            <button className="btn primary" onClick={closeModal}>
              Keep trying
            </button>
            <button className="btn" onClick={reveal}>
              Show solution
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
};
