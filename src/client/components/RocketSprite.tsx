import { memo } from 'react';

/** Tank window in grid units (the cyan fuel rises inside it). */
const TANK = { x: 6, y: 11, w: 4, h: 9 };

export type RocketProps = {
  /** How full the tank is, 0 to 1. The level eases to new values. */
  fill: number;
  /** Fuel flowing in through the hose. */
  pumping?: boolean | undefined;
  /** Engine lit (the launch scene moves the rocket). */
  engine?: boolean | undefined;
  className?: string | undefined;
};

/**
 * The community rocket (pixel art, 16x28 grid; the hose sticks out to the left). Cyan fuel cells
 * fill its tank. Pure SVG + CSS, no assets.
 */
export const Rocket = memo(({ fill, pumping, engine, className }: RocketProps) => {
  const level = Math.max(0, Math.min(1, fill));
  const classes = ['rocket', pumping ? 'is-pumping' : '', engine ? 'is-engine' : '', className ?? ''].filter(Boolean).join(' ');
  return (
    <svg className={classes} viewBox="-4 0 20 28" shapeRendering="crispEdges" aria-hidden="true">
      {/* hose into the tank, with fuel pulses flowing along it */}
      <g className="rk-hose">
        <rect x={-4} y={14} width={8} height={2} fill="#3a4a66" />
        <rect className="rk-pulse" x={-4} y={14.5} width={1} height={1} fill="#3fd8ff" />
        <rect className="rk-pulse rk-pulse-2" x={-4} y={14.5} width={1} height={1} fill="#3fd8ff" />
      </g>
      {/* flame */}
      <g className="rk-flame">
        <rect x={5} y={25} width={6} height={1} fill="#ffc23d" />
        <rect x={6} y={26} width={4} height={1} fill="#ff7a3d" />
        <rect x={7} y={27} width={2} height={1} fill="#ff5d6c" />
      </g>
      {/* nose */}
      <rect x={7} y={0} width={2} height={2} fill="#ff5d6c" />
      <rect x={6} y={2} width={4} height={1} fill="#e9eef5" />
      <rect x={5} y={3} width={6} height={2} fill="#e9eef5" />
      <rect x={4} y={5} width={8} height={1} fill="#e9eef5" />
      {/* body, with a shaded right edge */}
      <rect x={4} y={6} width={8} height={16} fill="#cfd8e3" />
      <rect x={10} y={6} width={2} height={16} fill="#8fa0b3" />
      {/* porthole */}
      <rect x={6} y={7} width={4} height={3} fill="#0b2233" />
      <rect x={7} y={8} width={1} height={1} fill="#3fd8ff" />
      {/* fuel tank window and level */}
      <rect x={TANK.x - 1} y={TANK.y - 1} width={TANK.w + 2} height={TANK.h + 2} fill="#3a4a66" />
      <rect x={TANK.x} y={TANK.y} width={TANK.w} height={TANK.h} fill="#0b1222" />
      {/* Full-height rect scaled from the bottom: transforms animate everywhere, SVG attributes don't. */}
      <rect className="rk-fuel" x={TANK.x} y={TANK.y} width={TANK.w} height={TANK.h} fill="#3fd8ff" style={{ transform: `scaleY(${level})` }} />
      {/* fins */}
      <rect x={3} y={16} width={1} height={1} fill="#ff5d6c" />
      <rect x={2} y={17} width={2} height={1} fill="#ff5d6c" />
      <rect x={1} y={18} width={3} height={5} fill="#ff5d6c" />
      <rect x={12} y={16} width={1} height={1} fill="#c94452" />
      <rect x={12} y={17} width={2} height={1} fill="#c94452" />
      <rect x={12} y={18} width={3} height={5} fill="#c94452" />
      {/* base and nozzle */}
      <rect x={4} y={22} width={8} height={1} fill="#8fa0b3" />
      <rect x={5} y={23} width={6} height={1} fill="#6d7d8f" />
      <rect x={6} y={24} width={4} height={1} fill="#4f5d6e" />
    </svg>
  );
});
Rocket.displayName = 'Rocket';
