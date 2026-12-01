/**
 * Light Whisps were retired. Every player who held a balance keeps a permanent
 * legacy badge recording it, ranked by how much they had saved.
 */
export type LegacyRankId = 'whisp' | 'lantern' | 'beacon';

export type LegacyAward = {
  whisps: number;
  rank: LegacyRankId;
  convertedAt: number;
};

export type LegacyRank = {
  id: LegacyRankId;
  title: string;
  minWhisps: number;
  color: string;
};

export const LEGACY_RANKS: readonly LegacyRank[] = Object.freeze([
  { id: 'beacon', title: 'Beacon Keeper', minWhisps: 1000, color: '#fbbf24' },
  { id: 'lantern', title: 'Lantern Keeper', minWhisps: 250, color: '#22d3ee' },
  { id: 'whisp', title: 'Whisp Keeper', minWhisps: 1, color: '#a78bfa' },
]);

export const getLegacyRankForWhisps = (whisps: number): LegacyRank =>
  LEGACY_RANKS.find((r) => whisps >= r.minWhisps) ?? LEGACY_RANKS[LEGACY_RANKS.length - 1]!;

export const getLegacyRank = (id: LegacyRankId): LegacyRank =>
  LEGACY_RANKS.find((r) => r.id === id) ?? LEGACY_RANKS[LEGACY_RANKS.length - 1]!;
