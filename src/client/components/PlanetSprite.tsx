import { memo } from 'react';
import type { PlanetLook } from '../../server/core/missionVote';

const GREEN_PLANET_ROWS = [
  '.....CCCCCC.....',
  '...CCBBBBBBCC...',
  '..CBBBGGGGGBBC..',
  '.CBBGGGGGGGGBBC.',
  '.CBGGGGLLGGGGBC.',
  'CBBGGLLLLLGGGBBC',
  'CBBBGGGLLGGGGBBC',
  'CBBBBGGGGGBBBBBC',
  'CBBGGGGGBBBBBBBC',
  'CBGGGLLGGBBGGGBC',
  'CBBGGLLGGGGGGGBC',
  '.CBGGGGGGGGGGGC.',
  '.CBBBGGGGGGGBBC.',
  '..CBBBBGGGGBBC..',
  '...CCBBBBBBCC...',
  '.....CCCCCC.....',
];

const GREEN_PALETTE: Record<string, string> = {
  C: '#9ef7c8',
  B: '#1d6f8a',
  G: '#2eb872',
  L: '#7ef29d',
};

const RED_PLANET_ROWS = [
  '.....RRRRRR.....',
  '...RRDDDDDDRR...',
  '..RDDLLLLLLDDR..',
  '.RDLCCCCCCCCLDR.',
  '.RDLCCDDDDCCLDR.',
  'RDDLCCCCCCCCLDDR',
  'RDDDCCCCCCCCDDDR',
  'RDDLLCCCCCCLLDDR',
  'RDDDDLLCCLLDDDDR',
  'RDLCCCCCCCCCCLDR',
  'RDDLCCCCCCCCLDDR',
  '.RDLCCDDDDCCLDR.',
  '.RDDDCCCCCCDDDR.',
  '..RDDDDLLDDDDR..',
  '...RRDDDDDDRR...',
  '.....RRRRRR.....',
];

const RED_PALETTE: Record<string, string> = {
  R: '#ff9b7d',
  D: '#6d2522',
  C: '#b44332',
  L: '#e66c49',
};

/** Pixel-art planet for the mission vote cards. */
export const PlanetSprite = memo(({ look, className = '' }: { look: Exclude<PlanetLook, 'ore'>; className?: string }) => {
  const rows = look === 'green' ? GREEN_PLANET_ROWS : RED_PLANET_ROWS;
  const palette = look === 'green' ? GREEN_PALETTE : RED_PALETTE;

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

PlanetSprite.displayName = 'PlanetSprite';
