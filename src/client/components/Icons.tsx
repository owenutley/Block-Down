import { memo } from 'react';

/**
 * Pixel-art UI icons on a 12x12 grid, drawn in currentColor so they take the color of their button
 * or text. They match the tug sprite and the Pixelify font. '#' is a filled pixel.
 */
const ART = {
  stats: [
    '............',
    '.........##.',
    '.........##.',
    '.....##..##.',
    '.....##..##.',
    '.....##..##.',
    '.##..##..##.',
    '.##..##..##.',
    '.##..##..##.',
    '.##..##..##.',
    '############',
    '............',
  ],
  help: [
    '...######...',
    '..##....##..',
    '..##....##..',
    '........##..',
    '.......##...',
    '......##....',
    '.....##.....',
    '.....##.....',
    '............',
    '.....##.....',
    '.....##.....',
    '............',
  ],
  trophy: [
    '..########..',
    '##.######.##',
    '#..######..#',
    '.#.######.#.',
    '...######...',
    '....####....',
    '.....##.....',
    '.....##.....',
    '....####....',
    '...######...',
    '...######...',
    '............',
  ],
  soundOn: [
    '............',
    '.....#......',
    '....##...#..',
    '...###....#.',
    '######.#..#.',
    '######..#.#.',
    '######..#.#.',
    '######.#..#.',
    '...###....#.',
    '....##...#..',
    '.....#......',
    '............',
  ],
  soundOff: [
    '............',
    '.....#......',
    '....##......',
    '...###......',
    '######.#...#',
    '######..#.#.',
    '######...#..',
    '######..#.#.',
    '...###.#...#',
    '....##......',
    '.....#......',
    '............',
  ],
  close: [
    '............',
    '.##......##.',
    '.###....###.',
    '..###..###..',
    '...######...',
    '....####....',
    '....####....',
    '...######...',
    '..###..###..',
    '.###....###.',
    '.##......##.',
    '............',
  ],
  flame: [
    '.....#......',
    '.....##.....',
    '....###.....',
    '....####....',
    '...#####.#..',
    '...#######..',
    '..########..',
    '..###..###..',
    '..##....##..',
    '..###..###..',
    '...######...',
    '....####....',
  ],
  gold: [
    '............',
    '............',
    '............',
    '...######...',
    '..########..',
    '..########..',
    '.##########.',
    '.##########.',
    '############',
    '############',
    '............',
    '............',
  ],
  plus: [
    '............',
    '.....##.....',
    '.....##.....',
    '.....##.....',
    '.....##.....',
    '.##########.',
    '.##########.',
    '.....##.....',
    '.....##.....',
    '.....##.....',
    '.....##.....',
    '............',
  ],
} satisfies Record<string, string[]>;

export type IconName = keyof typeof ART;

type Run = { x: number; y: number; w: number };

/** One rect per horizontal run of filled pixels. */
const toRuns = (rows: readonly string[]): Run[] => {
  const runs: Run[] = [];
  rows.forEach((row, y) => {
    let start = -1;
    for (let x = 0; x <= row.length; x++) {
      const filled = row[x] === '#';
      if (filled && start < 0) start = x;
      if (!filled && start >= 0) {
        runs.push({ x: start, y, w: x - start });
        start = -1;
      }
    }
  });
  return runs;
};

const RUNS: Record<IconName, Run[]> = {
  stats: toRuns(ART.stats),
  help: toRuns(ART.help),
  trophy: toRuns(ART.trophy),
  soundOn: toRuns(ART.soundOn),
  soundOff: toRuns(ART.soundOff),
  close: toRuns(ART.close),
  flame: toRuns(ART.flame),
  gold: toRuns(ART.gold),
  plus: toRuns(ART.plus),
};

export const Icon = memo(({ name, className }: { name: IconName; className?: string | undefined }) => (
  <svg viewBox="0 0 12 12" shapeRendering="crispEdges" fill="currentColor" aria-hidden="true" className={className}>
    {RUNS[name].map((r) => (
      <rect key={`${r.x}-${r.y}`} x={r.x} y={r.y} width={r.w} height={1} />
    ))}
  </svg>
));
Icon.displayName = 'Icon';

/** A gold amount with the gold bar icon, for inline use in text. */
export const Gold = ({ amount, prefix = '' }: { amount: number; prefix?: string }) => (
  <span className="gold">
    <Icon name="gold" />
    {prefix}
    {amount.toLocaleString()} gold
  </span>
);

/** A streak count with the flame icon, for inline use in text. */
export const Streak = ({ days, suffix = '' }: { days: number; suffix?: string }) => (
  <span className="streak">
    <Icon name="flame" />
    {days}
    {suffix}
  </span>
);
