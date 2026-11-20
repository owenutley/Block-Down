export type MonumentType = 'daily' | 'archive' | 'tuning' | 'hearth';

export type MonumentConfig = {
  id: MonumentType;
  name: string;
  subtitle: string;
  x: number;
  y: number;
  colorHex: string;
  glowClass: string;
};

export const MONUMENTS: Record<MonumentType, MonumentConfig> = {
  daily: {
    id: 'daily',
    name: 'Chrono Monolith',
    subtitle: "Today's Daily Puzzle",
    x: 22,
    y: 22,
    colorHex: '#06B6D4', // Cyan
    glowClass: 'shadow-[0_0_24px_rgba(6,182,212,0.4)]',
  },
  archive: {
    id: 'archive',
    name: 'Archive Altar',
    subtitle: 'Stats, Streaks & Whisps',
    x: 22,
    y: 7,
    colorHex: '#F59E0B', // Amber
    glowClass: 'shadow-[0_0_24px_rgba(245,158,11,0.4)]',
  },
  tuning: {
    id: 'tuning',
    name: 'Tuning Stone',
    subtitle: 'Harmonics & Settings',
    x: 7,
    y: 22,
    colorHex: '#A855F7', // Purple
    glowClass: 'shadow-[0_0_24px_rgba(168,85,247,0.4)]',
  },
  hearth: {
    id: 'hearth',
    name: 'Community Hearth',
    subtitle: 'Vault & Discussion',
    x: 7,
    y: 4,
    colorHex: '#F97316', // Orange
    glowClass: 'shadow-[0_0_24px_rgba(249,115,22,0.4)]',
  },
};
