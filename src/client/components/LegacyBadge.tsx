import { memo } from 'react';
import { getLegacyRank, type LegacyRankId } from '../../shared/legacyAward';

/** Permanent badge for players who held Light Whisps before they were retired. */
export const LegacyBadge = memo(({ rank, whisps }: { rank: LegacyRankId; whisps?: number | undefined }) => {
  const meta = getLegacyRank(rank);
  const title = whisps ? `${meta.title} · legacy award for ${whisps.toLocaleString()} Light Whisps` : `${meta.title} · legacy Light Whisps holder`;
  return <span className="legacy" title={title} aria-label={title} style={{ color: meta.color }} />;
});
LegacyBadge.displayName = 'LegacyBadge';
