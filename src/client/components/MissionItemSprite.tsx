import { memo } from 'react';
import type { VoteIcon } from '../../server/core/missionVote';
import { PlanetSprite } from './PlanetSprite';

const DOME_ROWS = [
  '......CCCC......',
  '....CCGGGGCC....',
  '...CGGLLLLGGC...',
  '..CGGLLLLLLGGC..',
  '.CGLLLLLLLLLLGC.',
  '.CGLCCCCCCCCLGC.',
  'CGLCCCCCCCCCCLGC',
  'CGLCCCCCCCCCCLGC',
  'CBBBBBBBBBBBBBBC',
  'CBBBBDDCCDDBBBBC',
  'CBBBBDDCCDDBBBBC',
  'CMMMMMMMMMMMMMMC',
  '.CCCCCCCCCCCCCC.',
  '................',
  '................',
  '................',
];

const DOME_PALETTE: Record<string, string> = {
  C: '#9ef7c8',
  G: '#2eb872',
  L: '#7ef29d',
  B: '#1d6f8a',
  D: '#0d2b3e',
  M: '#6e7b8b',
};

const ROVER_ROWS = [
  '................',
  '.........CC.....',
  '.........CC.....',
  '....BBBBBBBB....',
  '...BLLLLLLLLB...',
  '..BLLCCCCCCLLB..',
  '..BCCCCCCCCCCB..',
  '.GGGGGGGGGGGGGG.',
  '.GGGCCCCCCCCGGG.',
  'GGGGGGGGGGGGGGGG',
  '..DDDD....DDDD..',
  '.DDLLDD..DDLLDD.',
  '.DDLLDD..DDLLDD.',
  '..DDDD....DDDD..',
  '................',
  '................',
];

const ROVER_PALETTE: Record<string, string> = {
  C: '#9ef7c8',
  B: '#1d6f8a',
  L: '#7ef29d',
  G: '#2eb872',
  D: '#3d342e',
};

/** Pixel-art icon for mission vote cards (planets or Green Planet build items). */
export const MissionItemSprite = memo(({ icon, className = '' }: { icon: VoteIcon; className?: string }) => {
  if (icon === 'green' || icon === 'red') {
    return <PlanetSprite look={icon} className={className} />;
  }
  const rows = icon === 'dome' ? DOME_ROWS : ROVER_ROWS;
  const palette = icon === 'dome' ? DOME_PALETTE : ROVER_PALETTE;

  return (
    <svg
      viewBox="0 0 16 16"
      shapeRendering="crispEdges"
      className={`planet-sprite ${className}`}
      aria-hidden="true"
    >
      {rows.map((row, y) =>
        Array.from(row).map((ch, x) => {
          const fill = palette[ch];
          return fill ? <rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} fill={fill} /> : null;
        })
      )}
    </svg>
  );
});

MissionItemSprite.displayName = 'MissionItemSprite';
