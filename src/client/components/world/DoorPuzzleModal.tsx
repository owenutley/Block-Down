import { useEffect } from 'react';

export type DoorPuzzleModalProps = {
  isOpen: boolean;
  doorLabel: string;
  onUnlock: () => void;
  onGoBack: () => void;
};

export const DoorPuzzleModal = ({
  isOpen,
  doorLabel,
  onUnlock,
  onGoBack,
}: DoorPuzzleModalProps) => {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onGoBack();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onGoBack]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${doorLabel} Lock Puzzle`}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4"
      onClick={onGoBack}
    >
      <div
        className="relative w-full max-w-sm rounded-3xl bg-zinc-950/95 border border-white/15 p-6 text-white shadow-[0_0_50px_rgba(245,158,11,0.18)] overflow-hidden flex flex-col gap-5"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Ambient Glow */}
        <div className="absolute -top-12 left-1/2 -translate-x-1/2 w-48 h-24 rounded-full blur-2xl pointer-events-none opacity-35 bg-amber-500" />

        {/* Header */}
        <div className="flex items-start justify-between z-10">
          <div className="flex flex-col">
            <span className="text-[10px] font-mono tracking-widest uppercase font-bold text-amber-400">
              LOCKED GATE
            </span>
            <h2 className="text-lg font-black tracking-wider font-mono uppercase text-zinc-100 mt-0.5">
              {doorLabel}
            </h2>
            <p className="text-xs text-zinc-400 font-mono mt-1">
              Solve the gate mechanism to pass through to the next board.
            </p>
          </div>
          <button
            onClick={onGoBack}
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 active:scale-95 flex items-center justify-center text-zinc-300 font-mono text-sm transition-colors cursor-pointer shrink-0"
            aria-label="Go Back"
          >
            ✕
          </button>
        </div>

        {/* Placeholder Puzzle Display */}
        <div className="z-10 rounded-2xl border border-amber-500/25 bg-black/50 p-5 flex flex-col items-center justify-center gap-3 text-center">
          <div className="w-12 h-12 rounded-2xl border border-amber-400/40 bg-amber-500/10 flex items-center justify-center text-amber-300">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
              className="w-6 h-6"
            >
              <rect x="4" y="11" width="16" height="10" rx="2" />
              <path d="M8 11V7a4 4 0 0 1 8 0v4" />
            </svg>
          </div>
          <p className="text-xs font-mono text-zinc-300">
            Gate Puzzle Seal Ready
          </p>
        </div>

        {/* Two Action Buttons: Unlock & Go Back */}
        <div className="z-10 flex items-center gap-3">
          <button
            onClick={onGoBack}
            className="flex-1 rounded-xl px-4 py-2.5 text-xs font-mono font-bold uppercase tracking-wider bg-white/5 hover:bg-white/10 active:scale-95 border border-white/15 text-zinc-300 transition-all cursor-pointer"
          >
            Go Back
          </button>
          <button
            onClick={onUnlock}
            className="flex-1 rounded-xl px-4 py-2.5 text-xs font-mono font-bold uppercase tracking-wider bg-amber-500/20 hover:bg-amber-500/30 active:scale-95 border border-amber-400/50 text-amber-200 shadow-[0_0_20px_rgba(245,158,11,0.2)] transition-all cursor-pointer"
          >
            Unlock
          </button>
        </div>
      </div>
    </div>
  );
};
