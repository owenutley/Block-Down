import { redis } from '@devvit/web/server';
import type { Puzzle } from '../../shared/types';
import type { MissionStatus } from './rocket';

/**
 * Area gold and the destination vote.
 *
 * Each mission happens in an area. Amber blocks are unrefined ore deposits: each one docked in a
 * player's first solve of today's daily refines into gold the player keeps for that area (the same
 * once-per-player-per-day rule as rocket fuel). Players spend their gold on where the rocket goes
 * next, any amount on any destination, until launch time. The destination with the most gold wins
 * and becomes the launch's destination. Once the rocket has launched, new gold belongs to the next
 * area, and the old area's gold is obsolete.
 */

export const GOLD_PER_ORE = 1;

export type PlanetLook = 'ore' | 'green' | 'red';
export type VoteIcon = 'green' | 'red' | 'dome' | 'rover';
export type VoteOption = { id: string; label: string; destination: string; blurb: string; look: PlanetLook; icon?: VoteIcon };

/** What each mission's crew can vote for. Edit to set the next mission's choices. */
export const MISSION_VOTES: Record<number, VoteOption[]> = {
  1: [
    { id: 'green', label: 'Green Planet', destination: 'the verdant world', blurb: 'A planet full of green life.', look: 'green', icon: 'green' },
    { id: 'red', label: 'Red Planet', destination: 'the red rock world', blurb: 'A planet full of red rock.', look: 'red', icon: 'red' },
  ],
  2: [
    { id: 'dome', label: 'Research Dome', destination: 'the Research Dome', blurb: 'A pressurized lab to study Green Planet flora.', look: 'green', icon: 'dome' },
    { id: 'rover', label: 'Rover Bay', destination: 'the Rover Bay', blurb: 'A scout garage to explore the verdant plains.', look: 'green', icon: 'rover' },
  ],
};

export const GOLD_KEYS = {
  /** Sorted sets per area: username (lowercase) -> gold refined / gold spent. */
  EARNED: (area: number) => `gold:${area}:earned`,
  SPENT: (area: number) => `gold:${area}:spent`,
  /** Sorted set per mission: option id -> gold spent on it. */
  VOTES: (mission: number) => `vote:${mission}:totals`,
  /** Hash per mission and player: option id -> gold they spent on it. */
  MY_VOTES: (mission: number, user: string) => `vote:${mission}:by:${user.toLowerCase()}`,
};

/** Ore deposits in a puzzle: its amber blocks. */
export const oreDeposits = (puzzle: Pick<Puzzle, 'blocks'>): number => puzzle.blocks.filter((b) => b.color === 'yellow').length;

/** The area new gold belongs to: the mission's own, or the next one once it has launched. */
export const goldArea = (status: Pick<MissionStatus, 'mission' | 'launched'>): number => (status.launched ? status.mission + 1 : status.mission);

export type GoldBalance = { area: number; earned: number; spent: number; balance: number };

export const getGold = async (area: number, username: string | undefined): Promise<GoldBalance> => {
  if (!username) return { area, earned: 0, spent: 0, balance: 0 };
  const member = username.toLowerCase();
  const [earned, spent] = await Promise.all([redis.zScore(GOLD_KEYS.EARNED(area), member), redis.zScore(GOLD_KEYS.SPENT(area), member)]);
  const e = earned ?? 0;
  const s = spent ?? 0;
  return { area, earned: e, spent: s, balance: Math.max(0, e - s) };
};

/** Refine a verified solve's ore into the player's gold for `area`. */
export const earnGold = async (area: number, username: string, ore: number): Promise<{ added: number; gold: GoldBalance }> => {
  const added = Math.max(0, ore) * GOLD_PER_ORE;
  if (added > 0) await redis.zIncrBy(GOLD_KEYS.EARNED(area), username.toLowerCase(), added);
  return { added, gold: await getGold(area, username) };
};

/** Voting runs during the mission's own area: until launch time, if the mission has choices. */
export const voteOpen = (status: Pick<MissionStatus, 'mission' | 'launched' | 'launchAt'>, now = Date.now()): boolean =>
  Boolean(MISSION_VOTES[status.mission]?.length) && !status.launched && (status.launchAt === null || now < status.launchAt);

export type VoteView = {
  mission: number;
  open: boolean;
  /** When voting closes (launch time), once the tank is full. */
  closesAt: number | null;
  options: (VoteOption & { gold: number; mine: number })[];
  totalGold: number;
  gold: GoldBalance;
  loggedIn: boolean;
};

export const getVoteView = async (status: MissionStatus, username: string | undefined, now = Date.now()): Promise<VoteView> => {
  const m = status.mission;
  const choices = MISSION_VOTES[m] ?? [];
  const [totals, mine, gold] = await Promise.all([
    redis.zRange(GOLD_KEYS.VOTES(m), 0, -1, { by: 'rank' }),
    username ? redis.hGetAll(GOLD_KEYS.MY_VOTES(m, username)) : Promise.resolve<Record<string, string>>({}),
    getGold(m, username),
  ]);
  const byId = new Map(totals.map((t) => [t.member, t.score]));
  const options = choices.map((opt) => ({
    ...opt,
    gold: byId.get(opt.id) ?? 0,
    mine: parseInt(mine[opt.id] ?? '0', 10) || 0,
  }));
  return {
    mission: m,
    open: voteOpen(status, now),
    closesAt: status.full ? status.launchAt : null,
    options,
    totalGold: options.reduce((sum, o) => sum + o.gold, 0),
    gold,
    loggedIn: Boolean(username),
  };
};

export type SpendResult = { ok: true } | { ok: false; reason: string };

/**
 * Spend `amount` of the player's area gold on a destination. Spending is final. The spent counter
 * goes up first and is checked against what they've earned, so two spends at once can't overdraw.
 */
export const spendGold = async (
  status: MissionStatus,
  username: string,
  optionId: string,
  amount: number,
  now = Date.now()
): Promise<SpendResult> => {
  const m = status.mission;
  if (!voteOpen(status, now)) return { ok: false, reason: 'Voting has closed for this mission.' };
  if (!MISSION_VOTES[m]?.some((o) => o.id === optionId)) return { ok: false, reason: 'That destination isn’t on the ballot.' };
  if (!Number.isInteger(amount) || amount < 1) return { ok: false, reason: 'Spend at least 1 gold.' };

  const member = username.toLowerCase();
  const spent = await redis.zIncrBy(GOLD_KEYS.SPENT(m), member, amount);
  const earned = (await redis.zScore(GOLD_KEYS.EARNED(m), member)) ?? 0;
  if (spent > earned) {
    await redis.zIncrBy(GOLD_KEYS.SPENT(m), member, -amount);
    return { ok: false, reason: 'You don’t have that much gold.' };
  }
  await Promise.all([redis.zIncrBy(GOLD_KEYS.VOTES(m), optionId, amount), redis.hIncrBy(GOLD_KEYS.MY_VOTES(m, username), optionId, amount)]);
  return { ok: true };
};

/** The winning destination: the most gold, ties to the one listed first; with no votes, the first. */
export const pickDestination = async (mission: number): Promise<(VoteOption & { gold: number }) | null> => {
  const choices = MISSION_VOTES[mission] ?? [];
  if (choices.length === 0) return null;
  const totals = await redis.zRange(GOLD_KEYS.VOTES(mission), 0, -1, { by: 'rank' });
  const byId = new Map(totals.map((t) => [t.member, t.score]));
  let best = { ...choices[0]!, gold: byId.get(choices[0]!.id) ?? 0 };
  for (const c of choices.slice(1)) {
    const gold = byId.get(c.id) ?? 0;
    if (gold > best.gold) best = { ...c, gold };
  }
  return best;
};
