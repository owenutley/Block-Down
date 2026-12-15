import { memo } from 'react';

/**
 * Pixel-art Green Planet landscape background: ~20% starry twilight sky at the top,
 * ~80% layered rolling green hills below.
 */
export const GreenHillsBg = memo(() => (
  <svg
    className="splash-bg"
    viewBox="0 0 160 100"
    preserveAspectRatio="xMidYMid slice"
    shapeRendering="crispEdges"
    aria-hidden="true"
  >
    {/* Top ~1/5: deep twilight sky */}
    <rect x="0" y="0" width="160" height="24" fill="#06161b" />
    <rect x="0" y="12" width="160" height="12" fill="#092126" />
    <rect x="18" y="4" width="1" height="1" fill="#9ef7c8" fillOpacity="0.8" />
    <rect x="47" y="7" width="1" height="1" fill="#ffffff" fillOpacity="0.6" />
    <rect x="82" y="3" width="1" height="1" fill="#9ef7c8" fillOpacity="0.7" />
    <rect x="114" y="9" width="1" height="1" fill="#ffffff" fillOpacity="0.65" />
    <rect x="142" y="5" width="1" height="1" fill="#7ef29d" fillOpacity="0.75" />
    <rect x="64" y="13" width="1" height="1" fill="#9ef7c8" fillOpacity="0.5" />
    {/* Small distant moon */}
    <rect x="128" y="4" width="6" height="6" fill="#9ef7c8" fillOpacity="0.22" />
    <rect x="129" y="5" width="4" height="4" fill="#7ef29d" fillOpacity="0.35" />

    {/* Distant hill ridge (starts around y=18..22, ~1/5 down) */}
    <path
      fill="#103d2c"
      d="M0 22 h12 v-1 h14 v-1 h16 v1 h14 v2 h18 v1 h16 v-2 h14 v-1 h18 v-1 h14 v1 h14 v2 h10 v77 H0 Z"
    />
    {/* Distant ridge highlight */}
    <path
      fill="#1b5941"
      d="M12 21 h14 v1 h-14 Z M26 20 h16 v1 h-16 Z M104 21 h14 v1 h-14 Z M118 20 h18 v1 h-18 Z M136 21 h14 v1 h-14 Z"
    />

    {/* Mid-ground rolling green hills (y=30..44) */}
    <path
      fill="#144d36"
      d="M0 36 h10 v-2 h12 v-2 h16 v-1 h14 v2 h12 v2 h16 v2 h18 v-2 h14 v-2 h16 v-1 h14 v2 h18 v68 H0 Z"
    />
    <path
      fill="#206b4b"
      d="M22 32 h16 v1 h-16 Z M38 31 h14 v1 h-14 Z M112 33 h14 v1 h-14 Z M126 32 h16 v1 h-16 Z M142 34 h18 v1 h-18 Z"
    />

    {/* Foreground lush dark-green hills (y=50..100) */}
    <path
      fill="#0d3826"
      d="M0 54 h14 v-2 h16 v-2 h18 v2 h14 v3 h16 v2 h18 v1 h16 v-2 h16 v-2 h18 v2 h14 v48 H0 Z"
    />
    <path
      fill="#195c3f"
      d="M14 52 h16 v1 h-16 Z M30 50 h18 v1 h-18 Z M128 54 h18 v1 h-18 Z"
    />

    {/* Deepest foreground hill base (y=72..100) */}
    <path
      fill="#082619"
      d="M0 74 h18 v2 h18 v2 h20 v1 h22 v-2 h20 v-2 h20 v-2 h22 v2 h20 v25 H0 Z"
    />

    {/* Pixel flora / bioluminescent accents on the hills */}
    <rect x="16" y="42" width="2" height="1" fill="#4be3a0" fillOpacity="0.45" />
    <rect x="44" y="38" width="2" height="1" fill="#7ef29d" fillOpacity="0.5" />
    <rect x="118" y="44" width="2" height="1" fill="#4be3a0" fillOpacity="0.45" />
    <rect x="26" y="64" width="2" height="1" fill="#7ef29d" fillOpacity="0.55" />
    <rect x="134" y="62" width="2" height="1" fill="#4be3a0" fillOpacity="0.5" />
    <rect x="12" y="84" width="2" height="1" fill="#4be3a0" fillOpacity="0.4" />
    <rect x="88" y="86" width="2" height="1" fill="#7ef29d" fillOpacity="0.4" />
    <rect x="144" y="82" width="2" height="1" fill="#4be3a0" fillOpacity="0.45" />
  </svg>
));

GreenHillsBg.displayName = 'GreenHillsBg';
