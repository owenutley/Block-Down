export type WorldDoorProps = {
  isLocked: boolean;
  label: string;
};

export const WorldDoor = ({ isLocked, label }: WorldDoorProps) => {
  return (
    <div
      className="w-full h-full flex items-end justify-center pointer-events-none select-none"
      style={{
        transformStyle: 'preserve-3d',
        transformOrigin: 'bottom center',
        transform: 'translate3d(0, 0, 10px) rotateX(-28deg)',
      }}
      aria-label={label}
    >
      <div
        className={`relative w-[84%] h-[92%] rounded-t-xl border-2 flex flex-col items-center justify-center transition-all duration-300 ${
          isLocked
            ? 'bg-gradient-to-b from-amber-950/95 via-zinc-900/95 to-zinc-950 border-amber-400/70 shadow-[0_0_18px_rgba(245,158,11,0.45)]'
            : 'bg-gradient-to-b from-cyan-950/90 via-indigo-950/90 to-slate-950 border-cyan-400/80 shadow-[0_0_20px_rgba(6,182,212,0.55)]'
        }`}
      >
        {/* Inner Archway Frame */}
        <div
          className={`w-[72%] h-[76%] rounded-t-lg border flex items-center justify-center ${
            isLocked
              ? 'border-amber-500/30 bg-amber-950/30'
              : 'border-cyan-300/40 bg-cyan-500/20'
          }`}
        >
          {isLocked ? (
            /* Clean SVG Padlock Icon */
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2.2}
              strokeLinecap="round"
              strokeLinejoin="round"
              className="w-4 h-4 sm:w-5 sm:h-5 text-amber-300 drop-shadow-[0_0_6px_rgba(251,191,36,0.7)]"
            >
              <rect x="4" y="11" width="16" height="10" rx="2" />
              <path d="M8 11V7a4 4 0 0 1 8 0v4" />
            </svg>
          ) : (
            /* Clean SVG Portal / Open Door Icon */
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2.2}
              strokeLinecap="round"
              strokeLinejoin="round"
              className="w-4 h-4 sm:w-5 sm:h-5 text-cyan-300 drop-shadow-[0_0_8px_rgba(34,211,238,0.85)]"
            >
              <path d="M13 4h3a2 2 0 0 1 2 2v14" />
              <path d="M2 20h3" />
              <path d="M13 20h9" />
              <path d="M10 12v.01" />
              <path d="M13 4.562v16.157a1 1 0 0 1-1.242.97L5 20V5.562a2 2 0 0 1 1.515-1.94l4-1A2 2 0 0 1 13 4.561Z" />
            </svg>
          )}
        </div>

        {/* Threshold Step */}
        <div
          className={`w-full h-1.5 mt-auto rounded-b-sm ${
            isLocked ? 'bg-amber-500/40' : 'bg-cyan-400/50'
          }`}
        />
      </div>
    </div>
  );
};
