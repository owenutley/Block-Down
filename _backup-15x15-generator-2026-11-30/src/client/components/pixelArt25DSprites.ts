import { type SentinelFacing } from './SentinelCharacter';

/**
 * Pixel-art sprites for the 2.5D board, authored as character grids and
 * rendered as crisp inline SVG by <PixelSprite> (no image files or URLs).
 *
 * Grid legend: each character maps to a palette color; '.' is transparent.
 */

type Palette = Record<string, string>;

/** One horizontal run of same-colored pixels. */
export type PixelRun = { x: number; y: number; w: number; fill: string };

/**
 * A sprite as plain pixel data. Rendered as inline <svg> by <PixelSprite>, so it never
 * depends on image URLs (data: URLs are blocked by some webviews, e.g. Reddit on iOS).
 */
export type PixelSpriteData = {
  width: number;
  height: number;
  /** Solid fill behind every pixel (most common color), or null when the sprite has transparency. */
  background: string | null;
  runs: PixelRun[];
};

const svgFromGrid = (rows: readonly string[], palette: Palette): PixelSpriteData => {
  const height = rows.length;
  const width = Math.max(...rows.map((r) => r.length));
  // If every pixel is opaque, paint the most common color once as a background
  // and only emit runs for the other colors.
  let opaque = true;
  const counts = new Map<string, number>();
  for (const row of rows) {
    for (let x = 0; x < width; x++) {
      const ch = row[x] ?? '.';
      if (ch === '.' || !palette[ch]) {
        opaque = false;
        continue;
      }
      counts.set(ch, (counts.get(ch) ?? 0) + 1);
    }
  }
  let bgChar: string | null = null;
  if (opaque) {
    let best = 0;
    for (const [ch, n] of counts) {
      if (n > best) {
        best = n;
        bgChar = ch;
      }
    }
  }
  const runs: PixelRun[] = [];
  rows.forEach((row, y) => {
    let x = 0;
    while (x < row.length) {
      const ch = row[x] ?? '.';
      const color = palette[ch];
      if (ch === '.' || !color || ch === bgChar) {
        x++;
        continue;
      }
      let run = 1;
      while (x + run < row.length && row[x + run] === ch) run++;
      runs.push({ x, y, w: run, fill: color });
      x += run;
    }
  });
  return { width, height, background: bgChar ? (palette[bgChar] ?? null) : null, runs };
};

/** Build a mutable char grid. */
const grid = (w: number, h: number, fill = '.'): string[][] =>
  Array.from({ length: h }, () => Array.from({ length: w }, () => fill));

const set = (g: string[][], x: number, y: number, ch: string) => {
  const row = g[y];
  if (row && x >= 0 && x < row.length) row[x] = ch;
};

const toRows = (g: string[][]): string[] => g.map((r) => r.join(''));

// ---------------------------------------------------------------------------
// Color helpers
// ---------------------------------------------------------------------------

const hexToRgb = (hex: string): [number, number, number] => {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h.slice(0, 6);
  const n = parseInt(full, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

const mix = (hex: string, target: string, t: number): string => {
  const a = hexToRgb(hex);
  const b = hexToRgb(target);
  const c = a.map((v, i) => Math.round(v + ((b[i] ?? 0) - v) * t));
  return `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
};

const lighten = (hex: string, t: number) => mix(hex, '#ffffff', t);
const darken = (hex: string, t: number) => mix(hex, '#000000', t);

// ---------------------------------------------------------------------------
// Glyphs (7x7) — each block color carries a distinct symbol so pieces are
// readable without relying on color alone.
// ---------------------------------------------------------------------------

export type BlockGlyph = 'heart' | 'diamond' | 'crescent' | 'circle' | 'cross' | 'square' | 'star' | 'neutral';

const GLYPHS: Record<BlockGlyph, readonly string[]> = {
  heart: ['.XX.XX.', 'XXXXXXX', 'XXXXXXX', 'XXXXXXX', '.XXXXX.', '..XXX..', '...X...'],
  diamond: ['...X...', '..XXX..', '.XXXXX.', 'XXXXXXX', '.XXXXX.', '..XXX..', '...X...'],
  crescent: ['..XXXX.', '.XXX...', 'XXX....', 'XXX....', 'XXX....', '.XXX...', '..XXXX.'],
  circle: ['..XXX..', '.XXXXX.', 'XXXXXXX', 'XXXXXXX', 'XXXXXXX', '.XXXXX.', '..XXX..'],
  cross: ['..XXX..', '..XXX..', 'XXXXXXX', 'XXXXXXX', 'XXXXXXX', '..XXX..', '..XXX..'],
  square: ['XXXXXXX', 'X.....X', 'X.XXX.X', 'X.XXX.X', 'X.XXX.X', 'X.....X', 'XXXXXXX'],
  star: ['...X...', '..XXX..', 'XXXXXXX', '.XXXXX.', '..XXX..', '.XX.XX.', '.X...X.'],
  neutral: ['X.....X', '.X...X.', '..X.X..', '...X...', '..X.X..', '.X...X.', 'X.....X'],
};

const COLOR_GLYPH: Record<string, BlockGlyph> = {
  red: 'heart',
  crimson: 'heart',
  rose: 'heart',
  pink: 'heart',
  blue: 'diamond',
  cobalt: 'diamond',
  sky: 'diamond',
  indigo: 'diamond',
  yellow: 'crescent',
  amber: 'crescent',
  purple: 'circle',
  fuchsia: 'circle',
  green: 'cross',
  emerald: 'cross',
  lime: 'cross',
  teal: 'cross',
  orange: 'square',
  cyan: 'star',
  white: 'star',
  gray: 'neutral',
  slate: 'neutral',
  stone: 'neutral',
};

/** Resolve the glyph for a block type ('red-heart') or a bare color ('red'). */
export const getBlockGlyph = (typeOrColor: string, shape?: string): BlockGlyph => {
  if (shape && shape in GLYPHS) return shape as BlockGlyph;
  const [color = '', typeShape = ''] = typeOrColor.split('-');
  if (typeShape === 'neutral') return 'neutral';
  if (typeShape in GLYPHS) return typeShape as BlockGlyph;
  return COLOR_GLYPH[color] ?? 'star';
};

// ---------------------------------------------------------------------------
// Crystal block (15 x 18): bevelled top face + front face with glyph
// ---------------------------------------------------------------------------

const BLOCK_W = 15;
const BLOCK_H = 18;
const blockCache = new Map<string, PixelSpriteData>();

export const getCrystalBlockSprite = (hex: string, glyph: BlockGlyph, lit = false): PixelSpriteData => {
  const key = `${hex}|${glyph}|${lit ? 1 : 0}`;
  const cached = blockCache.get(key);
  if (cached) return cached;

  const isNeutral = glyph === 'neutral';
  const base = isNeutral ? '#7c8597' : hex;
  const pal: Palette = {
    K: darken(base, 0.78), // outline
    H: lighten(base, lit ? 0.85 : 0.7), // top highlight
    T: lighten(base, lit ? 0.55 : 0.38), // top face
    t: lighten(base, lit ? 0.4 : 0.22), // top face shade
    E: lighten(base, lit ? 0.32 : 0.12), // bevel edge
    M: lit ? lighten(base, 0.12) : base, // front face
    m: lighten(base, lit ? 0.3 : 0.2), // front left facet
    D: darken(base, 0.28), // front shade
    d: darken(base, 0.45), // deep shade
    G: isNeutral ? darken(base, 0.55) : lighten(base, 0.88), // glyph
    g: isNeutral ? lighten(base, 0.35) : darken(base, 0.5), // glyph emboss shadow
  };

  const g = grid(BLOCK_W, BLOCK_H);
  // Outline + faces
  for (let x = 1; x < BLOCK_W - 1; x++) {
    set(g, x, 0, 'K');
    set(g, x, BLOCK_H - 1, 'K');
  }
  for (let y = 1; y < BLOCK_H - 1; y++) {
    set(g, 0, y, 'K');
    set(g, BLOCK_W - 1, y, 'K');
    for (let x = 1; x < BLOCK_W - 1; x++) {
      let ch: string;
      if (y <= 5) {
        ch = y === 1 ? 'H' : y >= 4 ? 't' : 'T';
        if (y === 2 && x >= 2 && x <= 4) ch = 'H';
      } else if (y === 6) {
        ch = 'E';
      } else if (y >= BLOCK_H - 3) {
        ch = y === BLOCK_H - 2 ? 'd' : 'D';
      } else {
        ch = x === 1 ? 'm' : x === BLOCK_W - 2 ? 'D' : 'M';
      }
      set(g, x, y, ch);
    }
  }
  // Glyph centered on the front face, with emboss shadow
  const glyphRows = GLYPHS[glyph];
  const gx = 4;
  const gy = 8;
  glyphRows.forEach((row, ry) => {
    [...row].forEach((c, rx) => {
      if (c !== 'X') return;
      const sx = gx + rx;
      const sy = gy + ry + 1;
      const below = glyphRows[ry + 1]?.[rx];
      if (below !== 'X' && sy < BLOCK_H - 2) set(g, sx, sy, 'g');
    });
  });
  glyphRows.forEach((row, ry) => {
    [...row].forEach((c, rx) => {
      if (c === 'X') set(g, gx + rx, gy + ry, 'G');
    });
  });

  const url = svgFromGrid(toRows(g), pal);
  blockCache.set(key, url);
  return url;
};

// ---------------------------------------------------------------------------
// Target rune socket (15 x 15) and portal swirl (15 x 15)
// ---------------------------------------------------------------------------

const runeCache = new Map<string, PixelSpriteData>();

export const getTargetRuneSprite = (hex: string, glyph: BlockGlyph): PixelSpriteData => {
  const key = `${hex}|${glyph}`;
  const cached = runeCache.get(key);
  if (cached) return cached;
  const pal: Palette = {
    R: hex,
    r: darken(hex, 0.35),
    I: mix(hex, '#05070c', 0.82),
    G: lighten(hex, 0.25),
  };
  const size = 15;
  const c = 7;
  const g = grid(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const d = Math.hypot(x - c, y - c);
      if (d <= 7.3 && d > 6.1) set(g, x, y, 'R');
      else if (d <= 6.1 && d > 5.2) set(g, x, y, 'r');
      else if (d <= 5.2) set(g, x, y, 'I');
    }
  }
  // Notches on the ring (N, E, S, W) for a carved-rune feel
  for (const [x, y] of [[7, 0], [14, 7], [7, 14], [0, 7]] as const) set(g, x, y, 'I');
  GLYPHS[glyph].forEach((row, ry) => {
    [...row].forEach((ch, rx) => {
      if (ch === 'X') set(g, 4 + rx, 4 + ry, 'G');
    });
  });
  const url = svgFromGrid(toRows(g), pal);
  runeCache.set(key, url);
  return url;
};

const portalCache = new Map<string, PixelSpriteData>();

export const getPortalSwirlSprite = (hex: string): PixelSpriteData => {
  const cached = portalCache.get(hex);
  if (cached) return cached;
  const pal: Palette = {
    O: darken(hex, 0.4),
    A: hex,
    B: lighten(hex, 0.55),
    C: mix(hex, '#05070c', 0.6),
    W: '#ffffff',
  };
  const size = 15;
  const c = 7;
  const g = grid(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = x - c;
      const dy = y - c;
      const d = Math.hypot(dx, dy);
      if (d > 7.3) continue;
      if (d > 6.2) {
        set(g, x, y, 'O');
        continue;
      }
      // Two-armed spiral: angle offset by radius
      const ang = Math.atan2(dy, dx) + d * 0.55;
      const arm = Math.cos(ang * 2);
      set(g, x, y, d < 3.2 ? 'C' : arm > 0.35 ? 'B' : arm > -0.3 ? 'A' : 'C');
    }
  }
  const url = svgFromGrid(toRows(g), pal);
  portalCache.set(hex, url);
  return url;
};

/** Small exit-direction chevron (7 x 7) drawn pointing right; rotate in CSS. */
export const PIXEL_PORTAL_ARROW = svgFromGrid(
  ['.KK....', 'KWWK...', '.KWWK..', '..KWWK.', '.KWWK..', 'KWWK...', '.KK....'],
  { K: '#05070c', W: '#ffffff' }
);

// ---------------------------------------------------------------------------
// Floor tiles (16 x 16) — dungeon flagstones with deterministic variation
// ---------------------------------------------------------------------------

const FLOOR_PAL: Palette = {
  H: '#2d3850', // lit edge
  B: '#1d2536', // stone
  b: '#222b3e', // stone light speckle
  s: '#171e2c', // stone dark speckle
  G: '#0e131d', // grout
  c: '#131926', // crack
};

const buildFloor = (seed: number): PixelSpriteData => {
  const g = grid(16, 16, 'B');
  let r = seed * 9301 + 49297;
  const rand = () => {
    r = (r * 9301 + 49297) % 233280;
    return r / 233280;
  };
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      if (x === 15 || y === 15) set(g, x, y, 'G');
      else if (x === 0 || y === 0) set(g, x, y, 'H');
      else {
        const n = rand();
        if (n < 0.07) set(g, x, y, 'b');
        else if (n < 0.13) set(g, x, y, 's');
      }
    }
  }
  if (seed % 3 === 1) {
    // hairline crack
    let cx = 3 + Math.floor(rand() * 8);
    for (let y = 4; y < 11; y++) {
      set(g, cx, y, 'c');
      if (rand() > 0.6) cx += rand() > 0.5 ? 1 : -1;
    }
  }
  if (seed % 3 === 2) {
    // inset flagstone seam
    for (let x = 1; x < 15; x++) set(g, x, 8, 'G');
    for (let x = 1; x < 15; x++) set(g, x, 9, 'H');
  }
  return svgFromGrid(toRows(g), FLOOR_PAL);
};

export const PIXEL_FLOOR_TILES: readonly PixelSpriteData[] = [buildFloor(0), buildFloor(1), buildFloor(2), buildFloor(3)];
export const PIXEL_FLOOR_TILE: PixelSpriteData = buildFloor(0);

export const getFloorTileSprite = (x: number, y: number): PixelSpriteData =>
  PIXEL_FLOOR_TILES[(x * 7 + y * 13 + ((x * y) % 5)) % PIXEL_FLOOR_TILES.length] ?? PIXEL_FLOOR_TILE;

// ---------------------------------------------------------------------------
// Wall pillar (16 x 20) — heavy masonry, deliberately matte so it never
// reads as a pushable crystal.
// ---------------------------------------------------------------------------

const buildWall = (): PixelSpriteData => {
  const W = 16;
  const H = 20;
  const g = grid(W, H);
  const pal: Palette = {
    K: '#0b0e15',
    H: '#9aa3b5',
    T: '#727c90',
    t: '#636c80',
    E: '#565f72',
    B: '#4a5265',
    b: '#3f4658',
    L: '#576074',
    M: '#262b37',
    D: '#353c4c',
    V: '#2f8f87', // moss
  };
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (y === 0 || y === H - 1 || x === 0 || x === W - 1) {
        set(g, x, y, 'K');
        continue;
      }
      if (y <= 5) {
        set(g, x, y, y === 1 ? 'H' : y >= 4 ? 't' : 'T');
        continue;
      }
      if (y === 6) {
        set(g, x, y, 'E');
        continue;
      }
      // Brick courses: rows 7-9, 11-13, 15-17 with mortar on 10, 14, 18
      const course = y <= 9 ? 0 : y <= 13 ? 1 : 2;
      const isMortarRow = y === 10 || y === 14 || y === 18;
      if (isMortarRow) {
        set(g, x, y, 'M');
        continue;
      }
      const joints = course === 1 ? [3, 9, 14] : [6, 11];
      if (joints.includes(x)) {
        set(g, x, y, 'M');
        continue;
      }
      const topOfBrick = y === 7 || y === 11 || y === 15;
      const shade = course === 2 ? 'D' : (x + course) % 5 === 0 ? 'b' : 'B';
      set(g, x, y, topOfBrick ? 'L' : shade);
    }
  }
  // Cap cracks + a little moss creeping over the edge
  set(g, 5, 3, 't');
  set(g, 6, 3, 't');
  set(g, 11, 2, 't');
  for (const x of [2, 3, 12]) set(g, x, 6, 'V');
  set(g, 2, 7, 'V');
  return svgFromGrid(toRows(g), pal);
};

export const PIXEL_WALL_PILLAR = buildWall();

// ---------------------------------------------------------------------------
// Exit gate (22 x 26) — stone archway, sealed or glowing open
// ---------------------------------------------------------------------------

const buildGate = (open: boolean): PixelSpriteData => {
  const W = 22;
  const H = 26;
  const g = grid(W, H);
  const cx = 10.5;
  const cy = 11;
  const pal: Palette = {
    K: '#0b0e15',
    S: '#6b7488',
    s: '#545d70',
    h: '#8f98ab',
    D: '#0a0d14',
    I: '#3b4254', // iron bars
    i: '#596276',
    R: '#f59e0b', // seal rune
    r: '#b45309',
    C: '#a5f3fc',
    c: '#22d3ee',
    q: '#0e7490',
    W: '#ffffff',
    Y: '#fbbf24', // keystone gem
  };
  const inside = (x: number, y: number) =>
    y <= cy ? Math.hypot(x - cx, y - cy) <= 6.6 : x >= 5 && x <= 16;
  const solid = (x: number, y: number) =>
    y <= cy ? Math.hypot(x - cx, y - cy) <= 10.6 : x >= 0 && x <= 21;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (!solid(x, y)) continue;
      if (inside(x, y)) {
        if (open) {
          const glow = y < 8 ? 'C' : y < 16 ? 'c' : 'q';
          set(g, x, y, (x + y) % 7 === 0 && y > 4 ? 'W' : glow);
        } else {
          const bar = x === 7 || x === 10 || x === 11 || x === 14;
          set(g, x, y, bar ? (y % 4 === 0 ? 'i' : 'I') : 'D');
        }
        continue;
      }
      const edge = !solid(x - 1, y) || !solid(x + 1, y) || !solid(x, y - 1) || y === H - 1;
      const innerEdge = inside(x - 1, y) || inside(x + 1, y) || inside(x, y + 1);
      if (edge) set(g, x, y, 'K');
      else if (innerEdge) set(g, x, y, 'K');
      else set(g, x, y, (y % 5 === 0 || (x + Math.floor(y / 5)) % 6 === 0) ? 's' : y < 6 ? 'h' : 'S');
    }
  }
  // Keystone gem
  set(g, 10, 2, 'Y');
  set(g, 11, 2, 'Y');
  set(g, 10, 3, open ? 'C' : 'r');
  set(g, 11, 3, open ? 'C' : 'r');
  if (!open) {
    // Amber seal rune across the bars
    const seal = ['..RR..', '.RrrR.', 'RrRRrR', 'RrRRrR', '.RrrR.', '..RR..'];
    seal.forEach((row, ry) =>
      [...row].forEach((ch, rx) => {
        if (ch !== '.') set(g, 8 + rx, 13 + ry, ch);
      })
    );
  }
  return svgFromGrid(toRows(g), pal);
};

export const PIXEL_GATE_LOCKED = buildGate(false);
export const PIXEL_GATE_UNLOCKED = buildGate(true);

// ---------------------------------------------------------------------------
// Rune Sentinel (16 x 18) — 4 facings, left is mirrored from right
// ---------------------------------------------------------------------------

const SENTINEL_PAL: Palette = {
  K: '#0b0f17',
  S: '#dbe4f0',
  s: '#9aa8bd',
  d: '#5f6b80',
  C: '#67f3ff',
  c: '#1aa7c9',
  W: '#ffffff',
  G: '#fbbf24',
  g: '#b7791f',
};

const SENTINEL_DOWN = [
  '......KGGK......',
  '.......KK.......',
  '....KKKKKKKK....',
  '...KSSSSSSSSK...',
  '..KSSWSSSSSSsK..',
  '..KSKKKKKKKKsK..',
  '..KSKCCWCCCKsK..',
  '..KSKcCCCCcKsK..',
  '..KsSKKKKKKsdK..',
  '...KsssssssdK...',
  '.KGKSSSSSSSsKGK.',
  'KgKSSSKCCKSssKgK',
  'KKKsSKCWCCKsdKKK',
  '..KssSKCCKsddK..',
  '..KdsssssssddK..',
  '...KKdK..KdKK...',
  '...KsdK..KsdK...',
  '...KKKK..KKKK...',
];

const SENTINEL_UP = [
  '......KGGK......',
  '.......KK.......',
  '....KKKKKKKK....',
  '...KsSSSSSSsK...',
  '..KsSSSSSSSSsK..',
  '..KsSSGGGGSSsK..',
  '..KsSSgggGSSsK..',
  '..KsSSSSSSSSsK..',
  '..KdsSSSSSSsdK..',
  '...KdssssssdK...',
  '.KGKSSSSSSSsKGK.',
  'KgKsSSSSSSSssKgK',
  'KKKsSSKKKKSsdKKK',
  '..KssSKddKsddK..',
  '..KdsssssssddK..',
  '...KKdK..KdKK...',
  '...KsdK..KsdK...',
  '...KKKK..KKKK...',
];

const SENTINEL_RIGHT = [
  '.......KGGK.....',
  '........KK......',
  '.....KKKKKKKK...',
  '....KSSSSSSSSK..',
  '...KSSWSSSSSSSK.',
  '...KSSSSSKKKKKK.',
  '...KSSSSKCCCWCK.',
  '...KsSSSKcCCCCK.',
  '...KssSSSKKKKKK.',
  '....KsssssssdK..',
  '....KKKKKKKKK...',
  '...KSSSKGGKsK...',
  '...KSSSKgGKsdK..',
  '...KsSSSKKssdK..',
  '...KdsssssssdK..',
  '....KKdK.KdKK...',
  '....KsdK.KsdK...',
  '....KKKK.KKKK...',
];

const mirror = (rows: readonly string[]) => rows.map((r) => [...r].reverse().join(''));

export const PIXEL_SENTINEL_SPRITES: Record<SentinelFacing, PixelSpriteData> = {
  down: svgFromGrid(SENTINEL_DOWN, SENTINEL_PAL),
  up: svgFromGrid(SENTINEL_UP, SENTINEL_PAL),
  right: svgFromGrid(SENTINEL_RIGHT, SENTINEL_PAL),
  left: svgFromGrid(mirror(SENTINEL_RIGHT), SENTINEL_PAL),
};

// ---------------------------------------------------------------------------
// Back-compat: color-keyed crystal blocks used by HUD / splash / tutorial
// ---------------------------------------------------------------------------

const DEFAULT_BLOCK_HEX: Record<string, string> = {
  red: '#f43f5e',
  crimson: '#dc2626',
  rose: '#fb7185',
  pink: '#f472b6',
  blue: '#3b82f6',
  cobalt: '#2563eb',
  sky: '#38bdf8',
  indigo: '#6366f1',
  yellow: '#facc15',
  amber: '#f59e0b',
  purple: '#a855f7',
  fuchsia: '#d946ef',
  green: '#22c55e',
  emerald: '#10b981',
  lime: '#84cc16',
  teal: '#14b8a6',
  orange: '#f97316',
  cyan: '#22d3ee',
  white: '#e2e8f0',
  gray: '#94a3b8',
  slate: '#64748b',
  stone: '#78716c',
};

export const PIXEL_CRYSTAL_BLOCKS: Record<string, PixelSpriteData> = Object.fromEntries(
  Object.entries(DEFAULT_BLOCK_HEX).map(([color, hex]) => [
    color,
    getCrystalBlockSprite(hex, getBlockGlyph(color)),
  ])
);
