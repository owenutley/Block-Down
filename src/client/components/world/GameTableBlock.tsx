export type GameTableBlockProps = {
  label: string;
};

export const GameTableBlock = ({ label }: GameTableBlockProps) => {
  return (
    <div
      className="w-full h-full flex items-center justify-center pointer-events-none select-none"
      style={{
        transformStyle: 'preserve-3d',
        transform: 'translate3d(0, 0, 10px)',
      }}
      aria-label={label}
    >
      <div className="relative w-[86%] h-[86%] flex flex-col">
        {/* Tabletop Surface */}
        <div className="flex-1 rounded-t-lg rounded-b-sm bg-gradient-to-br from-emerald-900/95 via-slate-900 to-slate-950 border-2 border-emerald-400/75 shadow-[0_0_16px_rgba(16,185,129,0.35)] flex items-center justify-center">
          <span className="font-mono font-black text-base sm:text-xl text-emerald-300 tracking-tight drop-shadow-[0_0_8px_rgba(52,211,153,0.75)]">
            G
          </span>
        </div>

        {/* Extruded Table Front Thickness */}
        <div className="h-2.5 sm:h-3 w-full rounded-b-md bg-gradient-to-b from-emerald-950 to-slate-950 border-x-2 border-b-2 border-emerald-500/40 shadow-[0_6px_12px_rgba(0,0,0,0.8)]" />
      </div>
    </div>
  );
};
