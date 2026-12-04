import { reddit, redis } from '@devvit/web/server';
import { utcDate } from '../../shared/dailyDifficulty';
import { pickDestination, type PlanetLook } from './missionVote';

/**
 * The community rocket. Every player's first solve of today's daily delivers one fuel cell to the
 * current mission's tank (one per player per day: the first-solve claim in puzzle.complete makes
 * sure of that). When the tank fills, the rocket waits on the pad until the next launch time; then
 * a launch post goes up and takes the status post's pin. The next mission is set by hand.
 */

/** Fuel cells the first mission needs. Later missions are set by hand (ROCKET_KEYS.GOAL). */
export const FIRST_MISSION_GOAL = 500;

/**
 * Launch hour (UTC). A full tank launches at the first of these hours after it fills. Keep the
 * "rocket-launch" cron in devvit.json on the same hour; the hourly job retries a failed launch.
 */
export const LAUNCH_HOUR_UTC = 18;

/** Where each mission flies to. Unlisted missions can be set with ROCKET_KEYS.DESTINATION. */
const DESTINATIONS: Record<number, string> = { 1: 'a new world' };
const FALLBACK_DESTINATION = 'a new world';

export const ROCKET_KEYS = {
  MISSION: 'rocket:mission',
  GOAL: (m: number) => `rocket:goal:${m}`,
  DESTINATION: (m: number) => `rocket:destination:${m}`,
  PLANET_LOOK: (m: number) => `rocket:planet_look:${m}`,
  FUEL: (m: number) => `rocket:fuel:${m}`,
  /** Sorted set: username -> fuel cells delivered this mission. */
  CREW: (m: number) => `rocket:crew:${m}`,
  STARTED: (m: number) => `rocket:started:${m}`,
  /** When the last fuel cell arrived (ms). The launch time follows from it. */
  FULL_AT: (m: number) => `rocket:full_at:${m}`,
  LAUNCH_POST: (m: number) => `rocket:launch_post:${m}`,
  LAUNCH_LOCK: (m: number) => `rocket:launch_lock:${m}`,
  STATUS_POST: 'rocket:status_post',
  STATUS_LOCK: 'rocket:status_lock',
  /** Which rocket post a post is: 'status' or 'launch:<mission>'. */
  POST_KIND: (postId: string) => `rocket_post:${postId}`,
};

export type MissionStatus = {
  mission: number;
  goal: number;
  fuel: number;
  crew: number;
  destination: string;
  planetLook: PlanetLook;
  /** The tank is full: no more fuel until the next mission. */
  full: boolean;
  /** When the full rocket launches (ms), or null while it's still fuelling. */
  launchAt: number | null;
  /** The launch post is up. */
  launched: boolean;
  launchPostId: string | null;
};

const isPostId = (id: string): id is `t3_${string}` => id.startsWith('t3_');

const readInt = async (key: string): Promise<number | null> => {
  const raw = await redis.get(key);
  if (raw === undefined || raw === null) return null;
  const n = parseInt(raw, 10);
  return Number.isFinite(n) ? n : null;
};

/** The first launch hour strictly after `fullAt`. */
export const nextLaunchTime = (fullAt: number): number => {
  const d = new Date(fullAt);
  const today = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), LAUNCH_HOUR_UTC);
  return today > fullAt ? today : today + 86_400_000;
};

export const getCurrentMission = async (): Promise<number> => (await readInt(ROCKET_KEYS.MISSION)) ?? 1;

export const getMissionGoal = async (mission: number): Promise<number> =>
  (await readInt(ROCKET_KEYS.GOAL(mission))) ?? FIRST_MISSION_GOAL;

export const getMissionStatus = async (mission?: number): Promise<MissionStatus> => {
  const m = mission ?? (await getCurrentMission());
  const [goal, fuel, crew, destination, rawLook, fullAt, launchPostId] = await Promise.all([
    getMissionGoal(m),
    readInt(ROCKET_KEYS.FUEL(m)),
    redis.zCard(ROCKET_KEYS.CREW(m)),
    redis.get(ROCKET_KEYS.DESTINATION(m)),
    redis.get(ROCKET_KEYS.PLANET_LOOK(m)),
    readInt(ROCKET_KEYS.FULL_AT(m)),
    redis.get(ROCKET_KEYS.LAUNCH_POST(m)),
  ]);
  const f = Math.min(fuel ?? 0, goal);
  const full = f >= goal;
  const planetLook: PlanetLook = rawLook === 'green' || rawLook === 'red' ? rawLook : 'ore';
  return {
    mission: m,
    goal,
    fuel: f,
    crew,
    destination: destination || DESTINATIONS[m] || FALLBACK_DESTINATION,
    planetLook,
    full,
    // A full tank without a recorded time (shouldn't happen) launches at the next launch hour.
    launchAt: full ? nextLaunchTime(fullAt ?? Date.now()) : null,
    launched: Boolean(launchPostId),
    launchPostId: launchPostId ?? null,
  };
};

export type FuelResult = { added: boolean; status: MissionStatus };

/**
 * Deliver one fuel cell for a verified first solve of today's daily. Once the tank is full, solves
 * stop adding fuel until the next mission is set. incrBy is atomic, so exactly one solve sees the
 * tank reach the goal, and that one records when it filled.
 */
export const addFuel = async (username: string, now = Date.now()): Promise<FuelResult> => {
  const mission = await getCurrentMission();
  const goal = await getMissionGoal(mission);
  if (((await readInt(ROCKET_KEYS.FUEL(mission))) ?? 0) >= goal) {
    return { added: false, status: await getMissionStatus(mission) };
  }
  const fuel = await redis.incrBy(ROCKET_KEYS.FUEL(mission), 1);
  if (fuel > goal) {
    // Another solve filled the tank between the check and the add: this one doesn't count.
    await redis.incrBy(ROCKET_KEYS.FUEL(mission), -1);
    return { added: false, status: await getMissionStatus(mission) };
  }
  await redis.zIncrBy(ROCKET_KEYS.CREW(mission), username, 1);
  if (!(await redis.get(ROCKET_KEYS.STARTED(mission)))) await redis.set(ROCKET_KEYS.STARTED(mission), utcDate(0, now));
  if (fuel === goal) await redis.set(ROCKET_KEYS.FULL_AT(mission), String(now));
  return { added: true, status: await getMissionStatus(mission) };
};

/**
 * Launch the full rocket once its launch time has come: post the launch, pin it, and unpin the
 * status post. The hourly job calls this, so a failed attempt is retried the next hour.
 */
export const launchIfDue = async (now = Date.now()): Promise<string | null> => {
  const m = await getCurrentMission();
  const status = await getMissionStatus(m);
  if (status.launchPostId) return status.launchPostId;
  if (!status.full || status.launchAt === null || now < status.launchAt) return null;
  if ((await redis.incrBy(ROCKET_KEYS.LAUNCH_LOCK(m), 1)) !== 1) return null;
  try {
    const winner = await pickDestination(m);
    if (winner) {
      await Promise.all([
        redis.set(ROCKET_KEYS.DESTINATION(m), winner.destination),
        redis.set(ROCKET_KEYS.PLANET_LOOK(m), winner.look),
      ]);
    }
    const post = await reddit.submitCustomPost({ entry: 'rocket', title: `Mission ${m}: Liftoff! The community's rocket is on its way` });
    await Promise.all([redis.set(ROCKET_KEYS.POST_KIND(post.id), `launch:${m}`), redis.set(ROCKET_KEYS.LAUNCH_POST(m), post.id)]);
    try {
      await reddit.approve(post.id);
    } catch (err) {
      console.error(`Failed to approve launch post ${post.id}:`, err);
    }
    // The launch post replaces the status post in the pinned slot.
    const statusPostId = await redis.get(ROCKET_KEYS.STATUS_POST);
    if (statusPostId && isPostId(statusPostId)) {
      try {
        const statusPost = await reddit.getPostById(statusPostId);
        await statusPost.unsticky();
      } catch (err) {
        console.error(`Failed to unpin rocket status post ${statusPostId}:`, err);
      }
    }
    try {
      await post.sticky();
    } catch (err) {
      console.error(`Failed to pin launch post ${post.id}:`, err);
    }
    return post.id;
  } catch (err) {
    await redis.del(ROCKET_KEYS.LAUNCH_LOCK(m));
    throw err;
  }
};

/**
 * The pinned post that shows how full the tank is. Created once (on app upgrade or install, or from
 * the mod menu); returns the existing post if there is one.
 */
export const ensureStatusPost = async (): Promise<{ created: boolean; postId: string | null }> => {
  const existing = await redis.get(ROCKET_KEYS.STATUS_POST);
  if (existing) return { created: false, postId: existing };
  if ((await redis.incrBy(ROCKET_KEYS.STATUS_LOCK, 1)) !== 1) return { created: false, postId: null };
  try {
    const mission = await getCurrentMission();
    const post = await reddit.submitCustomPost({ entry: 'rocket', title: `Mission ${mission}: Fuel the rocket. Every daily solve adds a fuel cell` });
    await Promise.all([redis.set(ROCKET_KEYS.POST_KIND(post.id), 'status'), redis.set(ROCKET_KEYS.STATUS_POST, post.id)]);
    try {
      await reddit.approve(post.id);
    } catch (err) {
      console.error(`Failed to approve rocket status post ${post.id}:`, err);
    }
    try {
      await post.sticky();
    } catch (err) {
      console.error(`Failed to pin rocket status post ${post.id} (are both pin slots taken?):`, err);
    }
    return { created: true, postId: post.id };
  } catch (err) {
    await redis.del(ROCKET_KEYS.STATUS_LOCK);
    throw err;
  }
};

export type RocketPostKind = { kind: 'status' } | { kind: 'launch'; mission: number } | null;

export const getRocketPostKind = async (postId: string | undefined): Promise<RocketPostKind> => {
  if (!postId) return null;
  const raw = await redis.get(ROCKET_KEYS.POST_KIND(postId));
  if (raw === 'status') return { kind: 'status' };
  const m = raw?.startsWith('launch:') ? parseInt(raw.slice(7), 10) : NaN;
  return Number.isFinite(m) ? { kind: 'launch', mission: m } : null;
};

/** A deleted rocket post frees its slot, so it can be posted again. */
export const forgetRocketPost = async (postId: string): Promise<void> => {
  const kind = await getRocketPostKind(postId);
  if (!kind) return;
  const dels = [redis.del(ROCKET_KEYS.POST_KIND(postId))];
  if (kind.kind === 'status') dels.push(redis.del(ROCKET_KEYS.STATUS_POST), redis.del(ROCKET_KEYS.STATUS_LOCK));
  else dels.push(redis.del(ROCKET_KEYS.LAUNCH_POST(kind.mission)), redis.del(ROCKET_KEYS.LAUNCH_LOCK(kind.mission)));
  await Promise.all(dels);
};
