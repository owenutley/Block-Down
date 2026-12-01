import './index.css';

import { safeRequestExpandedMode } from './utils/navigation';
import { StrictMode, useEffect, useState, type MouseEvent as ReactMouseEvent } from 'react';
import { createRoot } from 'react-dom/client';
import { trpc } from './trpc';
import { trackClientEvent } from './utils/analytics';
import dailySplashImg from './assets/daily-splash.jpg';
import loadingSplashImg from './assets/loading-splash.jpg';
import { DailyTier, DailyFormatVersion } from '../shared/types';
import { getTierMeta } from '../shared/difficultyTiers';
import { SplashLoader } from './components/SplashLoader';

export const Splash = () => {
  const [launchingTarget, setLaunchingTarget] = useState<string | null>(null);
  const [dailyNumber, setDailyNumber] = useState<number | null>(null);
  const [selectedTier, setSelectedTier] = useState<DailyTier>(() => {
    try {
      const saved = localStorage.getItem('block_down_selected_tier');
      if (
        saved &&
        (saved === 'very-easy' ||
          saved === 'easy' ||
          saved === 'medium' ||
          saved === 'hard' ||
          saved === 'very-hard' ||
          saved === 'extreme' ||
          saved === 'standard')
      ) {
        return saved;
      }
    } catch {
      // ignore
    }
    return 'very-easy';
  });
  const [dailyFormat, setDailyFormat] = useState<DailyFormatVersion>('single_daily');
  const [isSplashLoading, setIsSplashLoading] = useState<boolean>(true);

  useEffect(() => {
    document.documentElement.classList.add('splash-mode');
    document.body.classList.add('splash-mode');
  }, []);

  // Safeguard: auto-clear launching loading overlay after 3.5s if expanded transition does not unload inline view
  useEffect(() => {
    if (!launchingTarget) return;
    const timer = setTimeout(() => {
      setLaunchingTarget(null);
    }, 3500);
    return () => clearTimeout(timer);
  }, [launchingTarget]);

  // When returning to inline presentation (expanded modal closed), dismiss any residual loader
  useEffect(() => {
    const handleFocus = () => {
      setLaunchingTarget(null);
    };
    window.addEventListener('focus', handleFocus);
    return () => {
      window.removeEventListener('focus', handleFocus);
    };
  }, []);

  useEffect(() => {
    const fetchSplash = async () => {
      trackClientEvent('screen_view_daily');

      try {
        // Fetch puzzle with a 6-second timeout safeguard so stalled proxies never freeze the splash page
        const timeoutPromise = new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error('Splash fetch timeout')), 6000)
        );

        const postPuzzle = await Promise.race([
          trpc.puzzle.getForPost.query(),
          timeoutPromise,
        ]);

        if (postPuzzle) {
          setDailyNumber(postPuzzle.number);
          if (postPuzzle.tier) {
            setSelectedTier(postPuzzle.tier);
          }
          if ('dailyFormat' in postPuzzle && postPuzzle.dailyFormat) {
            setDailyFormat(postPuzzle.dailyFormat);
          }
        }
      } catch (e) {
        console.error('Failed to load puzzle for splash:', e);
      } finally {
        setIsSplashLoading(false);
      }
    };

    void fetchSplash();
  }, []);

  if (isSplashLoading) {
    return (
      <div className="relative flex h-full w-full overflow-hidden items-center justify-center bg-[#090710] select-none">
        <img
          src={loadingSplashImg}
          alt="Pixel art Rune Sentinel charging a crystal rune in a dark obsidian chamber"
          className="h-full w-full object-cover object-center [image-rendering:pixelated]"
          draggable={false}
        />
      </div>
    );
  }

  const handleLaunchDaily = (e: ReactMouseEvent<HTMLElement>) => {
    const tierMeta = getTierMeta(selectedTier);
    setLaunchingTarget(dailyFormat === 'single_daily' ? 'Daily Puzzle' : `Daily ${tierMeta.name}`);
    try {
      localStorage.setItem('block_down_selected_tier', selectedTier);
    } catch {
      // ignore
    }
    void trpc.puzzle.setSelectedTier.mutate({ tier: selectedTier }).catch(() => {});
    const ok = safeRequestExpandedMode(e, 'game');
    if (!ok) {
      setLaunchingTarget(null);
    }
  };

  const startButtonLabel =
    dailyNumber !== null && dailyNumber > 0 ? `Start Puzzle #${dailyNumber}` : 'Start Puzzle';

  return (
    <div
      onClick={handleLaunchDaily}
      className="relative flex h-full w-full overflow-hidden flex-col items-center justify-end bg-[#0b0918] select-none cursor-pointer group"
    >
      {launchingTarget && (
        <SplashLoader
          fullScreen
          message={`LAUNCHING ${launchingTarget.toUpperCase()}...`}
          subText="ENTERING PUZZLE"
          onDismiss={() => setLaunchingTarget(null)}
        />
      )}

      {/* Pixel-Art 2.5D Daily Splash Art Preview */}
      <img
        src={dailySplashImg}
        alt="Pixel art Rune Sentinel pushing a glowing cyan crystal block across a 2.5D obsidian puzzle board"
        className="absolute inset-0 w-full h-full object-cover object-center [image-rendering:pixelated] transition-transform duration-500 group-hover:scale-[1.02]"
        draggable={false}
      />

      {/* Subtle Bottom Gradient for Button Legibility */}
      <div className="absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-black/85 via-black/40 to-transparent pointer-events-none" />

      {/* Start Puzzle # Button */}
      <div className="relative z-20 w-full max-w-xs px-4 pb-4 sm:pb-5 flex justify-center">
        <button
          onClick={(e) => {
            e.stopPropagation();
            handleLaunchDaily(e);
          }}
          className="relative flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-500 via-amber-400 to-yellow-400 hover:from-amber-400 hover:to-yellow-300 active:scale-98 text-slate-950 font-black text-sm sm:text-base uppercase tracking-wider transition-all shadow-[0_0_28px_rgba(245,158,11,0.55)] hover:shadow-[0_0_38px_rgba(251,191,36,0.75)] border border-amber-200/80"
        >
          <span>{startButtonLabel}</span>
          <span className="font-mono text-base">&rarr;</span>
        </button>
      </div>
    </div>
  );
};

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Splash />
  </StrictMode>
);
