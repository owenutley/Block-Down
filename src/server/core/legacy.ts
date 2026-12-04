import { redis } from '@devvit/web/server';
import { getLegacyRankForWhisps, type LegacyAward } from '../../shared/legacyAward';

/** Old (retired) currency balance key. Only read here, for conversion. */
const OLD_CURRENCY_KEY = (username: string) => `user_currency:${username}`;
/** username (lowercase) -> JSON LegacyAward. Permanent, no TTL. */
const LEGACY_AWARDS_HASH = 'legacy_awards';
/** username (lowercase) -> '1' once the player has seen the "Whisps retired" notice. */
const LEGACY_ANNOUNCED_HASH = 'legacy_awards_announced';
const MIGRATION_DONE_KEY = 'legacy_migration:v1:done';

const norm = (username: string) => username.replace(/^u\//i, '').trim().toLowerCase();

const parseAward = (raw: string | null | undefined): LegacyAward | null => {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<LegacyAward>;
    if (typeof parsed.whisps !== 'number' || parsed.whisps <= 0) return null;
    return {
      whisps: parsed.whisps,
      rank: getLegacyRankForWhisps(parsed.whisps).id,
      convertedAt: parsed.convertedAt ?? 0,
    };
  } catch {
    return null;
  }
};

/**
 * Convert an old balance into a legacy award (idempotent). If an award already exists
 * and another casing of the name also held a balance, keep the larger one.
 */
const convertBalance = async (username: string, balance: number): Promise<LegacyAward | null> => {
  if (!username || !Number.isFinite(balance) || balance <= 0) return null;
  const field = norm(username);
  const existing = parseAward(await redis.hGet(LEGACY_AWARDS_HASH, field));
  const whisps = Math.max(balance, existing?.whisps ?? 0);
  const award: LegacyAward = {
    whisps,
    rank: getLegacyRankForWhisps(whisps).id,
    convertedAt: existing?.convertedAt ?? Date.now(),
  };
  await redis.hSet(LEGACY_AWARDS_HASH, { [field]: JSON.stringify(award) });
  await redis.del(OLD_CURRENCY_KEY(username));
  return award;
};

/** Convert this player's balance if they still have one; returns their award (if any). */
export const ensureLegacyAward = async (username: string): Promise<LegacyAward | null> => {
  if (!username) return null;
  const raw = await redis.get(OLD_CURRENCY_KEY(username));
  const balance = raw ? parseInt(raw, 10) : 0;
  if (balance > 0) {
    return await convertBalance(username, balance);
  }
  return parseAward(await redis.hGet(LEGACY_AWARDS_HASH, norm(username)));
};

/** Returns the award and whether this is the first time the player is being told about it. */
export const getLegacyAwardForPlayer = async (
  username: string
): Promise<{ award: LegacyAward | null; announce: boolean }> => {
  const award = await ensureLegacyAward(username);
  if (!award) return { award: null, announce: false };
  const field = norm(username);
  const announced = await redis.hGet(LEGACY_ANNOUNCED_HASH, field);
  if (announced) return { award, announce: false };
  await redis.hSet(LEGACY_ANNOUNCED_HASH, { [field]: '1' });
  return { award, announce: true };
};

/** Look up awards for many players at once (e.g. a leaderboard). Keyed by lowercase name. */
export const getLegacyAwardsFor = async (usernames: string[]): Promise<Record<string, LegacyAward>> => {
  const fields = [...new Set(usernames.map(norm).filter(Boolean))];
  if (fields.length === 0) return {};
  const values = await redis.hMGet(LEGACY_AWARDS_HASH, fields);
  const out: Record<string, LegacyAward> = {};
  fields.forEach((f, i) => {
    const award = parseAward(values[i]);
    if (award) out[f] = award;
  });
  return out;
};

/**
 * One-time sweep: convert balances for every player the app knows about
 * (analytics player list + every daily leaderboard). Players it can't find are
 * converted the next time they open the game.
 */
export const runLegacyMigration = async (): Promise<{ checked: number; converted: number; skipped?: boolean }> => {
  if (await redis.get(MIGRATION_DONE_KEY)) return { checked: 0, converted: 0, skipped: true };

  const names = new Set<string>();
  try {
    const all = JSON.parse((await redis.get('analytics:users:all')) || '[]') as unknown;
    if (Array.isArray(all)) for (const n of all) if (typeof n === 'string' && n) names.add(n);
  } catch {
    // ignore malformed analytics list
  }
  // Old push-rules dailies kept their ids in a JSON index and leaderboards as JSON blobs.
  let dailyIds: string[] = [];
  try {
    const parsed = JSON.parse((await redis.get('puzzles:daily')) || '[]') as unknown;
    if (Array.isArray(parsed)) dailyIds = parsed.filter((id): id is string => typeof id === 'string');
  } catch {
    // ignore malformed index
  }
  for (let i = 0; i < dailyIds.length; i += 50) {
    const batch = dailyIds.slice(i, i + 50);
    const boards = await redis.mGet(batch.map((id) => `leaderboard:${id}`));
    for (const raw of boards) {
      if (!raw) continue;
      try {
        const entries = JSON.parse(raw) as { username?: string }[];
        for (const e of entries) if (e.username && e.username !== 'Player') names.add(e.username);
      } catch {
        // ignore malformed leaderboard
      }
    }
  }

  const list = [...names];
  let converted = 0;
  for (let i = 0; i < list.length; i += 100) {
    const batch = list.slice(i, i + 100);
    const balances = await redis.mGet(batch.map(OLD_CURRENCY_KEY));
    for (let j = 0; j < batch.length; j++) {
      const balance = balances[j] ? parseInt(balances[j]!, 10) : 0;
      if (balance > 0 && (await convertBalance(batch[j]!, balance))) converted++;
    }
  }

  await redis.set(MIGRATION_DONE_KEY, String(Date.now()));
  console.log(`Legacy Whisps migration: checked ${list.length} players, converted ${converted}`);
  return { checked: list.length, converted };
};
