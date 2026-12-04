import { memo } from 'react';

/**
 * The asteroid the community rocket stands on (pixel art, 32x14). Same palette as the board's
 * asteroids. The top is flat in the middle (columns 10 to 21) so the rocket can stand on it.
 *   H highlight · L lit rock · M rock · D shadow · C crater
 */
const ART = [
  '..........HHHHHHHHHHHH..........',
  '......HHHHLLLLLLLLLLLLLLLL......',
  '....HHLLLLLMMLLLLLLLLLLLLLLL....',
  '...HLLLMMMMMMLLLLLLLLLMMLLLLM...',
  '..HLLMMMCCMMMMMLLLLLMMMMMMLLMMM.',
  '.LLMMMMCCCCMMMMMMMMMMMMCCMMMMMD.',
  '.LMMMMMMCCMMMMMDMMMMMMCCCCMMMMD.',
  'LMMMMMMMMMMMMMDDDMMMMMMCCMMMMDDD',
  'MMMMDMMMMMMMMMMDMMMMMMMMMMMMDDDD',
  '.MMDDDMMMMCCMMMMMMMMMMMMMDDDDDD.',
  '..DDDDDMMCCCCMMMMMMDDDDDDDDDDD..',
  '...DDDDDDDCCDDDDDDDDDDDDDDDDD...',
  '.....DDDDDDDDDDDDDDDDDDDDDD.....',
  '........DDDDDDDDDDDDDDDD........',
];

const PALETTE: Record<string, string> = {
  H: '#c2b5a6',
  L: '#a89a8c',
  M: '#6e6258',
  D: '#3d342e',
  C: '#2c241f',
};

type Run = { x: number; y: number; w: number; fill: string };

/** One rect per horizontal run of the same color. */
const RUNS: Run[] = ART.flatMap((row, y) => {
  const runs: Run[] = [];
  let x = 0;
  while (x < row.length) {
    const ch = row[x] ?? '.';
    let end = x + 1;
    while (end < row.length && row[end] === ch) end++;
    const fill = PALETTE[ch];
    if (fill) runs.push({ x, y, w: end - x, fill });
    x = end;
  }
  return runs;
});

const ASTEROID_SIZE = { width: ART[0]?.length ?? 32, height: ART.length };

export const Asteroid = memo(({ className }: { className?: string | undefined }) => (
  <svg
    className={['asteroid', className ?? ''].filter(Boolean).join(' ')}
    viewBox={`0 0 ${ASTEROID_SIZE.width} ${ASTEROID_SIZE.height}`}
    shapeRendering="crispEdges"
    aria-hidden="true"
  >
    {RUNS.map((r) => (
      <rect key={`${r.x}-${r.y}`} x={r.x} y={r.y} width={r.w} height={1} fill={r.fill} />
    ))}
  </svg>
));
Asteroid.displayName = 'Asteroid';
