import { useEffect, useState } from 'react';
import { type MonumentType, MONUMENTS } from './types';
import { trpc } from '../../trpc';
import { getMuted, setMuted } from '../../utils/audio';
import { getMusicMuted, setMusicMuted } from '../../utils/bgm';
import { WhispCharacter } from '../WhispCharacter';

export type MonumentModalsProps = {
  activeMonument: MonumentType | null;
  onClose: () => void;
  onLaunchDaily?: (() => void) | undefined;
  onResetPosition?: (() => void) | undefined;
};

export const MonumentModals = ({
  activeMonument,
  onClose,
  onLaunchDaily,
  onResetPosition,
}: MonumentModalsProps) => {
  const [sfxMuted, setSfxMuted] = useState<boolean>(getMuted);
  const [bgmMuted, setBgmMuted] = useState<boolean>(getMusicMuted);
  const [currency, setCurrency] = useState<number>(0);
  const [streak, setStreak] = useState<number>(0);
  const [dailyNumber, setDailyNumber] = useState<number | null>(null);

  useEffect(() => {
    if (!activeMonument) return;

    if (activeMonument === 'archive' || activeMonument === 'daily') {
      trpc.currency.get
        .query()
        .then((res) => setCurrency(res.currency))
        .catch(() => {});
      trpc.progress.getStreak
        .query()
        .then((res) => setStreak(res.currentStreak))
        .catch(() => {});
      trpc.puzzle.getDailyNumber
        .query()
        .then((num) => {
          if (typeof num === 'number' && num > 0) {
            setDailyNumber(num);
          }
        })
        .catch(() => {});
    }
  }, [activeMonument]);

  // Handle escape key to dismiss
  useEffect(() => {
    if (!activeMonument) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeMonument, onClose]);

  if (!activeMonument) return null;

  const config = MONUMENTS[activeMonument];

  const handleToggleSfx = () => {
    const next = !sfxMuted;
    setSfxMuted(next);
    setMuted(next);
  };

  const handleToggleBgm = () => {
    const next = !bgmMuted;
    setBgmMuted(next);
    setMusicMuted(next);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={config.name}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4 animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-sm rounded-3xl bg-zinc-950/95 border border-white/15 p-6 text-white shadow-2xl overflow-hidden flex flex-col gap-5"
        style={{
          boxShadow: `0 0 50px ${config.colorHex}25`,
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Accent Light */}
        <div
          className="absolute -top-12 left-1/2 -translate-x-1/2 w-48 h-24 rounded-full blur-2xl pointer-events-none opacity-40"
          style={{ backgroundColor: config.colorHex }}
        />

        {/* Header */}
        <div className="flex items-center justify-between z-10">
          <div className="flex flex-col">
            <span
              className="text-[10px] font-mono tracking-widest uppercase font-bold"
              style={{ color: config.colorHex }}
            >
              MONUMENT
            </span>
            <h2 className="text-lg font-black tracking-wider font-mono uppercase text-zinc-100">
              {config.name}
            </h2>
            <p className="text-xs text-zinc-400 font-mono mt-0.5">{config.subtitle}</p>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 active:scale-95 flex items-center justify-center text-zinc-300 font-mono text-sm transition-colors cursor-pointer"
            aria-label="Close"
          >
            ✕
          </button>
        </div>

        {/* Content specific to each Monument */}
        <div className="flex flex-col gap-4 z-10">
          {activeMonument === 'daily' && (
            <div className="flex flex-col gap-4">
              <div className="p-4 rounded-2xl bg-cyan-950/30 border border-cyan-500/25 flex flex-col gap-2 text-center">
                <span className="text-[11px] font-mono text-cyan-300 uppercase tracking-widest">
                  {dailyNumber ? `DAILY PUZZLE #${dailyNumber}` : "TODAY'S CHALLENGE"}
                </span>
                <p className="text-xs text-zinc-300 leading-relaxed">
                  Step into the sliding-block trials. Guide the blocks to their matching portals in par moves.
                </p>
                <div className="flex items-center justify-center gap-4 mt-1 text-xs font-mono text-zinc-400">
                  <span>STREAK: {streak} DAYS</span>
                </div>
              </div>

              <button
                onClick={() => {
                  onClose();
                  onLaunchDaily?.();
                }}
                className="w-full py-3.5 px-4 rounded-2xl bg-cyan-500 hover:bg-cyan-400 active:scale-98 text-black font-black text-xs font-mono uppercase tracking-widest transition-all shadow-[0_0_20px_rgba(6,182,212,0.4)] cursor-pointer flex items-center justify-center gap-2"
              >
                <span>ENTER DAILY PUZZLE</span>
                <span>&rarr;</span>
              </button>
            </div>
          )}

          {activeMonument === 'archive' && (
            <div className="flex flex-col gap-3">
              <div className="grid grid-cols-2 gap-3">
                <div className="p-3.5 rounded-2xl bg-amber-950/30 border border-amber-500/20 flex flex-col items-center text-center gap-1">
                  <div className="w-7 h-7 flex items-center justify-center mb-0.5">
                    <WhispCharacter size={26} />
                  </div>
                  <span className="text-xl font-black font-mono text-amber-200">{currency}</span>
                  <span className="text-[10px] font-mono text-zinc-400 uppercase tracking-wider">
                    LIGHT WHISPS
                  </span>
                </div>

                <div className="p-3.5 rounded-2xl bg-amber-950/30 border border-amber-500/20 flex flex-col items-center text-center gap-1">
                  <span className="text-2xl mt-1">🔥</span>
                  <span className="text-xl font-black font-mono text-amber-200">{streak}</span>
                  <span className="text-[10px] font-mono text-zinc-400 uppercase tracking-wider">
                    DAY STREAK
                  </span>
                </div>
              </div>

              <p className="text-[11px] font-mono text-zinc-400 text-center leading-relaxed mt-1">
                Collect Light Whisps by solving daily puzzles within par moves.
              </p>
            </div>
          )}

          {activeMonument === 'tuning' && (
            <div className="flex flex-col gap-3">
              <div className="flex items-center justify-between p-3 rounded-2xl bg-purple-950/20 border border-purple-500/20">
                <div className="flex flex-col">
                  <span className="text-xs font-mono font-bold text-zinc-200">SOUND EFFECTS</span>
                  <span className="text-[10px] font-mono text-zinc-400">Glide & interaction chimes</span>
                </div>
                <button
                  onClick={handleToggleSfx}
                  className={`px-3 py-1.5 rounded-xl font-mono text-xs font-bold transition-all cursor-pointer ${
                    !sfxMuted
                      ? 'bg-purple-500 text-black shadow-[0_0_12px_rgba(168,85,247,0.4)]'
                      : 'bg-white/10 text-zinc-400'
                  }`}
                >
                  {!sfxMuted ? 'ENABLED' : 'MUTED'}
                </button>
              </div>

              <div className="flex items-center justify-between p-3 rounded-2xl bg-purple-950/20 border border-purple-500/20">
                <div className="flex flex-col">
                  <span className="text-xs font-mono font-bold text-zinc-200">BACKGROUND MUSIC</span>
                  <span className="text-[10px] font-mono text-zinc-400">Sanctuary soundscape</span>
                </div>
                <button
                  onClick={handleToggleBgm}
                  className={`px-3 py-1.5 rounded-xl font-mono text-xs font-bold transition-all cursor-pointer ${
                    !bgmMuted
                      ? 'bg-purple-500 text-black shadow-[0_0_12px_rgba(168,85,247,0.4)]'
                      : 'bg-white/10 text-zinc-400'
                  }`}
                >
                  {!bgmMuted ? 'ENABLED' : 'MUTED'}
                </button>
              </div>

              {onResetPosition && (
                <button
                  onClick={() => {
                    onResetPosition();
                    onClose();
                  }}
                  className="mt-1 w-full py-2.5 px-3 rounded-xl bg-white/5 hover:bg-white/10 active:scale-98 border border-white/10 text-zinc-300 font-mono text-xs uppercase tracking-wider transition-colors cursor-pointer"
                >
                  RETURN TO SANCTUARY ORIGIN (7, 7)
                </button>
              )}
            </div>
          )}

          {activeMonument === 'hearth' && (
            <div className="flex flex-col gap-3">
              <div className="p-4 rounded-2xl bg-orange-950/30 border border-orange-500/20 flex flex-col gap-2 text-center">
                <span className="text-[11px] font-mono text-orange-300 uppercase tracking-widest">
                  COMMUNITY SANCTUARY
                </span>
                <p className="text-xs text-zinc-300 leading-relaxed">
                  Join other travelers in the Reddit comments to discuss daily solutions, submit level feedback, and share strategies.
                </p>
              </div>

              <button
                onClick={onClose}
                className="w-full py-3 px-4 rounded-2xl bg-orange-500 hover:bg-orange-400 active:scale-98 text-black font-black text-xs font-mono uppercase tracking-widest transition-all shadow-[0_0_20px_rgba(249,115,22,0.4)] cursor-pointer"
              >
                RETURN TO WORLD
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
