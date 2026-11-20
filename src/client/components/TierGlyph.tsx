import React from 'react';
import { DailyDifficultyTier } from '../../shared/difficultyTiers';

export type TierGlyphProps = {
  tier: DailyDifficultyTier | number | string;
  className?: string;
  colorHex?: string;
};

/**
 * Geometric signature glyphs for each of the 6 difficulty tiers:
 * - Tier 1 (Very Easy): Spark / Seedling Diamond (Single Prism)
 * - Tier 2 (Easy): Dual Horizontal Shards
 * - Tier 3 (Medium): Tri-Shard Pyramid Matrix
 * - Tier 4 (Hard): Quad-Rune Diamond Core
 * - Tier 5 (Very Hard): Concentric Vortex / Hypercube
 * - Tier 6 (Extreme): Nova Star / Supernova Fracture
 */
export const TierGlyph: React.FC<TierGlyphProps> = ({ tier, className = 'w-4 h-4', colorHex }) => {
  const num = typeof tier === 'number'
    ? Math.max(1, Math.min(6, Math.floor(tier)))
    : tier === 'very-easy' || tier === '1' ? 1
      : tier === 'easy' || tier === '2' ? 2
        : tier === 'medium' || tier === '3' ? 3
          : tier === 'hard' || tier === '4' ? 4
            : tier === 'very-hard' || tier === '5' ? 5
              : 6;

  const strokeColor = colorHex || 'currentColor';
  const fillColor = colorHex ? `${colorHex}33` : 'currentColor';

  switch (num) {
    case 1:
      // Single Gentle Diamond Spark (Very Easy)
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" stroke={strokeColor} strokeWidth={2}>
          <path
            d="M12 3 L19 12 L12 21 L5 12 Z"
            fill={fillColor}
            strokeLinejoin="round"
          />
          <circle cx="12" cy="12" r="2" fill={strokeColor} />
        </svg>
      );

    case 2:
      // Dual Shards / Split Crystal (Easy)
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" stroke={strokeColor} strokeWidth={2}>
          <path d="M7 4 L11 12 L7 20 L3 12 Z" fill={fillColor} strokeLinejoin="round" />
          <path d="M17 4 L21 12 L17 20 L13 12 Z" fill={fillColor} strokeLinejoin="round" />
        </svg>
      );

    case 3:
      // Tri-Shard Matrix / Delta Crystal (Medium)
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" stroke={strokeColor} strokeWidth={2}>
          <polygon points="12,3 21,19 3,19" fill={fillColor} strokeLinejoin="round" />
          <polygon points="12,9 16.5,17 7.5,17" fill="none" stroke={strokeColor} strokeWidth={1.5} />
        </svg>
      );

    case 4:
      // Quad-Rune Core / Intersecting Diamonds (Hard)
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" stroke={strokeColor} strokeWidth={2}>
          <rect x="4" y="4" width="16" height="16" rx="2" transform="rotate(45 12 12)" fill={fillColor} strokeLinejoin="round" />
          <line x1="12" y1="5" x2="12" y2="19" stroke={strokeColor} strokeWidth={1.5} />
          <line x1="5" y1="12" x2="19" y2="12" stroke={strokeColor} strokeWidth={1.5} />
        </svg>
      );

    case 5:
      // Concentric Vortex / Hypercube (Very Hard)
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" stroke={strokeColor} strokeWidth={2}>
          <rect x="3" y="3" width="18" height="18" rx="2" fill={fillColor} />
          <polygon points="12,4 20,12 12,20 4,12" stroke={strokeColor} strokeWidth={1.5} fill="none" />
          <circle cx="12" cy="12" r="2.5" fill={strokeColor} />
        </svg>
      );

    case 6:
    default:
      // Nova Star / Supernova Fracture (Extreme)
      return (
        <svg className={className} viewBox="0 0 24 24" fill="none" stroke={strokeColor} strokeWidth={2}>
          <path
            d="M12 2 L14.5 9.5 L22 12 L14.5 14.5 L12 22 L9.5 14.5 L2 12 L9.5 9.5 Z"
            fill={fillColor}
            strokeLinejoin="round"
          />
          <circle cx="12" cy="12" r="2.5" fill={strokeColor} />
        </svg>
      );
  }
};

