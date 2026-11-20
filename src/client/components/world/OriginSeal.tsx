export const OriginSeal = ({ className = '' }: { className?: string }) => {
  return (
    <div
      className={`relative w-full h-full flex items-center justify-center select-none pointer-events-none ${className}`}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 100 100"
        className="w-full h-full overflow-visible opacity-35"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <radialGradient id="sealCenterGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.25" />
            <stop offset="70%" stopColor="#94A3B8" stopOpacity="0.08" />
            <stop offset="100%" stopColor="#0F172A" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Ambient Center Glow */}
        <circle cx="50" cy="50" r="46" fill="url(#sealCenterGlow)" />

        {/* Outer Fine Ring */}
        <circle
          cx="50"
          cy="50"
          r="45"
          stroke="#94A3B8"
          strokeWidth="0.8"
          strokeDasharray="2 3"
        />

        {/* Secondary Solid Ring */}
        <circle
          cx="50"
          cy="50"
          r="38"
          stroke="#E2E8F0"
          strokeWidth="0.6"
          strokeOpacity="0.5"
        />

        {/* Inner Ticked Ring */}
        <circle
          cx="50"
          cy="50"
          r="26"
          stroke="#94A3B8"
          strokeWidth="0.75"
          strokeDasharray="1 2.5"
        />

        {/* Four Cardinal Point Diamond Markers */}
        <polygon points="50,6 52,10 50,14 48,10" fill="#E2E8F0" fillOpacity="0.8" />
        <polygon points="50,94 52,90 50,86 48,90" fill="#E2E8F0" fillOpacity="0.8" />
        <polygon points="6,50 10,48 14,50 10,52" fill="#E2E8F0" fillOpacity="0.8" />
        <polygon points="94,50 90,48 86,50 90,52" fill="#E2E8F0" fillOpacity="0.8" />

        {/* Intersecting Subtle Square Quadrants */}
        <rect
          x="23"
          y="23"
          width="54"
          height="54"
          stroke="#CBD5E1"
          strokeWidth="0.5"
          strokeOpacity="0.3"
          transform="rotate(45 50 50)"
        />
        <rect
          x="23"
          y="23"
          width="54"
          height="54"
          stroke="#94A3B8"
          strokeWidth="0.4"
          strokeOpacity="0.2"
        />

        {/* Central Core Rune */}
        <circle cx="50" cy="50" r="10" stroke="#FFFFFF" strokeWidth="0.8" strokeOpacity="0.7" />
        <circle cx="50" cy="50" r="3" fill="#FFFFFF" fillOpacity="0.9" />
      </svg>
    </div>
  );
};
