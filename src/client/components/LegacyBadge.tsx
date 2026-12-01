import { memo } from 'react';
import { getLegacyRank, type LegacyRankId } from '../../shared/legacyAward';
import { LightWhispIcon } from './LightWhispIcon';

export type LegacyBadgeProps = {
  rank: LegacyRankId;
  whisps?: number | undefined;
  /** 'icon' for leaderboard rows, 'chip' for the HUD. */
  variant?: 'icon' | 'chip';
};

/** Permanent badge for players who held Light Whisps before they were retired. */
export const LegacyBadge = memo(({ rank, whisps, variant = 'icon' }: LegacyBadgeProps) => {
  const meta = getLegacyRank(rank);
  const title = whisps
    ? `${meta.title} · Legacy award for ${whisps.toLocaleString()} Light Whisps`
    : `${meta.title} · Legacy Light Whisps holder`;

  if (variant === 'icon') {
    return (
      <span title={title} aria-label={title} className="inline-flex shrink-0 align-middle" style={{ color: meta.color }}>
        <LightWhispIcon className="w-3.5 h-3.5" isCompleted />
      </span>
    );
  }

  return (
    <div
      title={title}
      className="flex items-center gap-1.5 bg-black/60 px-2 py-1 sm:px-2.5 rounded-xl backdrop-blur-md select-none shrink-0 border"
      style={{ borderColor: `${meta.color}66`, boxShadow: `0 0 12px ${meta.color}26`, color: meta.color }}
    >
      <LightWhispIcon className="w-3.5 h-3.5 shrink-0" isCompleted />
      <span className="font-mono font-bold text-[10px] sm:text-[11px] uppercase tracking-wide">{meta.title}</span>
    </div>
  );
});

LegacyBadge.displayName = 'LegacyBadge';
