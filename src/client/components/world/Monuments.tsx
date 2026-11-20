

export const ChronoMonolithVisual = ({ isNear }: { isNear: boolean }) => {
  return (
    <div className="relative w-full h-full flex items-center justify-center pointer-events-none select-none">
      {/* Floor Aura */}
      <div
        className={`absolute inset-[-40%] rounded-full transition-opacity duration-300 pointer-events-none ${
          isNear ? 'opacity-100' : 'opacity-40'
        } bg-gradient-to-t from-cyan-500/20 to-transparent blur-md`}
      />

      <svg
        viewBox="0 0 64 64"
        className={`w-full h-full overflow-visible transition-transform duration-300 ${
          isNear ? 'scale-110 drop-shadow-[0_0_12px_rgba(6,182,212,0.9)]' : 'drop-shadow-[0_0_8px_rgba(6,182,212,0.5)]'
        }`}
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        {/* Base Pedestal */}
        <polygon points="16,56 48,56 52,60 12,60" fill="#0F172A" stroke="#06B6D4" strokeWidth="1" />
        <polygon points="20,52 44,52 48,56 16,56" fill="#1E293B" stroke="#38BDF8" strokeWidth="0.8" />

        {/* Central Obelisk Body */}
        <polygon points="24,18 40,18 44,52 20,52" fill="#090D16" stroke="#0EA5E9" strokeWidth="1" />
        <polygon points="24,18 32,8 40,18" fill="#0F172A" stroke="#38BDF8" strokeWidth="1" />

        {/* Floating Puzzle Glyphs */}
        <rect
          x="28"
          y="24"
          width="8"
          height="8"
          rx="1.5"
          fill="#06B6D4"
          fillOpacity={isNear ? '0.9' : '0.6'}
          stroke="#E0F2FE"
          strokeWidth="0.8"
          className="animate-pulse"
        />
        <rect
          x="26"
          y="35"
          width="6"
          height="6"
          rx="1"
          fill="#0284C7"
          fillOpacity="0.7"
          stroke="#BAE6FD"
          strokeWidth="0.6"
        />
        <rect
          x="33"
          y="38"
          width="5"
          height="5"
          rx="1"
          fill="#38BDF8"
          fillOpacity="0.75"
          stroke="#FFFFFF"
          strokeWidth="0.6"
        />

        {/* Apex Cap Crystal */}
        <polygon points="32,4 36,9 32,14 28,9" fill="#E0F2FE" className="animate-bounce" />
      </svg>
    </div>
  );
};

export const ArchiveAltarVisual = ({ isNear }: { isNear: boolean }) => {
  return (
    <div className="relative w-full h-full flex items-center justify-center pointer-events-none select-none">
      {/* Floor Aura */}
      <div
        className={`absolute inset-[-40%] rounded-full transition-opacity duration-300 pointer-events-none ${
          isNear ? 'opacity-100' : 'opacity-40'
        } bg-gradient-to-t from-amber-500/20 to-transparent blur-md`}
      />

      <svg
        viewBox="0 0 64 64"
        className={`w-full h-full overflow-visible transition-transform duration-300 ${
          isNear ? 'scale-110 drop-shadow-[0_0_12px_rgba(245,158,11,0.9)]' : 'drop-shadow-[0_0_8px_rgba(245,158,11,0.5)]'
        }`}
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        {/* Tiered Base */}
        <polygon points="14,56 50,56 54,60 10,60" fill="#1C1917" stroke="#F59E0B" strokeWidth="1" />
        <rect x="22" y="44" width="20" height="12" fill="#292524" stroke="#D97706" strokeWidth="0.8" />

        {/* Levitating Relic Crystal */}
        <polygon
          points="32,16 44,28 32,40 20,28"
          fill="#FEF3C7"
          fillOpacity={isNear ? '0.95' : '0.75'}
          stroke="#F59E0B"
          strokeWidth="1.2"
          className="animate-pulse"
        />
        {/* Core Jewel */}
        <polygon points="32,22 38,28 32,34 26,28" fill="#F59E0B" />

        {/* Orbital Sparkle Particles */}
        <circle cx="18" cy="22" r="1.5" fill="#FDE68A" className="animate-ping" />
        <circle cx="46" cy="34" r="1.5" fill="#FDE68A" className="animate-ping" />
      </svg>
    </div>
  );
};

export const TuningStoneVisual = ({ isNear }: { isNear: boolean }) => {
  return (
    <div className="relative w-full h-full flex items-center justify-center pointer-events-none select-none">
      {/* Floor Aura */}
      <div
        className={`absolute inset-[-40%] rounded-full transition-opacity duration-300 pointer-events-none ${
          isNear ? 'opacity-100' : 'opacity-40'
        } bg-gradient-to-t from-purple-500/20 to-transparent blur-md`}
      />

      <svg
        viewBox="0 0 64 64"
        className={`w-full h-full overflow-visible transition-transform duration-300 ${
          isNear ? 'scale-110 drop-shadow-[0_0_12px_rgba(168,85,247,0.9)]' : 'drop-shadow-[0_0_8px_rgba(168,85,247,0.5)]'
        }`}
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        {/* Base */}
        <ellipse cx="32" cy="56" rx="20" ry="5" fill="#1E1B4B" stroke="#A855F7" strokeWidth="1" />

        {/* Triple Tuning Prongs */}
        {/* Left Prong */}
        <rect x="20" y="24" width="4" height="28" rx="2" fill="#312E81" stroke="#C084FC" strokeWidth="0.8" />
        {/* Center Prong (Taller) */}
        <rect x="30" y="16" width="4" height="36" rx="2" fill="#4338CA" stroke="#E9D5FF" strokeWidth="1" />
        {/* Right Prong */}
        <rect x="40" y="24" width="4" height="28" rx="2" fill="#312E81" stroke="#C084FC" strokeWidth="0.8" />

        {/* Harmonic Resonance Rings */}
        <ellipse
          cx="32"
          cy="18"
          rx="12"
          ry="3"
          stroke="#C084FC"
          strokeWidth="0.6"
          strokeDasharray="2 2"
          className="animate-spin"
        />
        <ellipse
          cx="32"
          cy="26"
          rx="16"
          ry="4"
          stroke="#A855F7"
          strokeWidth="0.5"
          strokeDasharray="3 3"
        />
      </svg>
    </div>
  );
};

export const CommunityHearthVisual = ({ isNear }: { isNear: boolean }) => {
  return (
    <div className="relative w-full h-full flex items-center justify-center pointer-events-none select-none">
      {/* Floor Aura */}
      <div
        className={`absolute inset-[-40%] rounded-full transition-opacity duration-300 pointer-events-none ${
          isNear ? 'opacity-100' : 'opacity-40'
        } bg-gradient-to-t from-orange-500/25 to-transparent blur-md`}
      />

      <svg
        viewBox="0 0 64 64"
        className={`w-full h-full overflow-visible transition-transform duration-300 ${
          isNear ? 'scale-110 drop-shadow-[0_0_14px_rgba(249,115,22,0.9)]' : 'drop-shadow-[0_0_8px_rgba(249,115,22,0.5)]'
        }`}
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        {/* Stone Basin */}
        <ellipse cx="32" cy="52" rx="20" ry="6" fill="#1C1917" stroke="#EA580C" strokeWidth="1" />
        <path d="M14,48 Q32,58 50,48 Q44,38 32,38 Q20,38 14,48 Z" fill="#292524" stroke="#F97316" strokeWidth="0.8" />

        {/* Sacred Flame */}
        <path
          d="M32,16 C38,24 42,32 36,40 C34,42 30,42 28,40 C22,32 26,24 32,16 Z"
          fill="#F97316"
          fillOpacity={isNear ? '0.95' : '0.8'}
        />
        <path
          d="M32,24 C36,28 38,34 34,38 C33,39 31,39 30,38 C26,34 28,28 32,24 Z"
          fill="#FDE047"
          className="animate-pulse"
        />

        {/* Rising Embers */}
        <circle cx="30" cy="12" r="1.2" fill="#FDBA74" className="animate-ping" />
        <circle cx="36" cy="14" r="1" fill="#FDE047" className="animate-ping" />
      </svg>
    </div>
  );
};
