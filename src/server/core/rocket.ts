import { reddit, redis } from '@devvit/web/server';
import { utcDate } from '../../shared/dailyDifficulty';
import { pickDestination, type PlanetLook } from './missionVote';

/**
 * The community rocket. Every player's first solve of today's daily delivers one fuel cell to the
 * current mission's tank (one per player per day: the first-solve claim in puzzle.complete makes
 * sure of that). When the tank fills, the rocket waits on the pad until the next launch time; then
 * a launch post goes up and takes the status post's pin. The next mission is set by hand.
 */

/** Fuel cells / resources each mission needs by default. */
export const FIRST_MISSION_GOAL = 500;

/**
 * Launch hour (UTC). A full tank launches at the first of these hours after it fills. Keep the
 * "rocket-launch" cron in devvit.json on the same hour; the hourly job retries a failed launch.
 */
export const LAUNCH_HOUR_UTC = 18;

export type MissionPhase = 'rocket' | 'planet';

export type MissionConfig = {
  goal: number;
  phase: MissionPhase;
  planetLook: PlanetLook;
  planetName: string;
  destination: string;
  resourceSingular: string;
  resourcePlural: string;
  postEntry: 'rocket' | 'mission';
  postTitle: (mission: number) => string;
};

const MISSIONS: Record<number, MissionConfig> = {
  1: {
    goal: FIRST_MISSION_GOAL,
    phase: 'rocket',
    planetLook: 'ore',
    planetName: 'Asteroid Pad',
    destination: 'a new world',
    resourceSingular: 'fuel cell',
    resourcePlural: 'fuel cells',
    postEntry: 'rocket',
    postTitle: (m) => `Mission ${m}: Fuel the rocket. Every daily solve adds a fuel cell`,
  },
  2: {
    goal: FIRST_MISSION_GOAL,
    phase: 'planet',
    planetLook: 'green',
    planetName: 'Green Planet',
    destination: 'Green Planet',
    resourceSingular: 'verdant sample',
    resourcePlural: 'verdant samples',
    postEntry: 'mission',
    postTitle: (m) => `Mission ${m}: Landed on Green Planet — Collect ${FIRST_MISSION_GOAL} verdant samples`,
  },
};

export const getMissionConfig = (mission: number): MissionConfig =>
  MISSIONS[mission] ?? {
    goal: FIRST_MISSION_GOAL,
    phase: 'planet',
    planetLook: 'green',
    planetName: 'Green Planet',
    destination: 'Green Planet',
    resourceSingular: 'verdant sample',
    resourcePlural: 'verdant samples',
    postEntry: 'mission',
    postTitle: (m) => `Mission ${m}: Green Planet — Collect ${FIRST_MISSION_GOAL} verdant samples`,
  };

export const ROCKET_KEYS = {
  MISSION: 'rocket:mission',
  GOAL: (m: number) => `rocket:goal:${m}`,
  DESTINATION: (m: number) => `rocket:destination:${m}`,
  PLANET_LOOK: (m: number) => `rocket:planet_look:${m}`,
  FUEL: (m: number) => `rocket:fuel:${m}`,
  /** Sorted set: username -> fuel cells or resources delivered this mission. */
  CREW: (m: number) => `rocket:crew:${m}`,
  STARTED: (m: number) => `rocket:started:${m}`,
  /** When the last fuel cell / resource arrived (ms). The next milestone time follows from it. */
  FULL_AT: (m: number) => `rocket:full_at:${m}`,
  LAUNCH_POST: (m: number) => `rocket:launch_post:${m}`,
  LAUNCH_LOCK: (m: number) => `rocket:launch_lock:${m}`,
  ADVANCE_LOCK: (m: number) => `rocket:advance_lock:${m}`,
  MISSION_POST: (m: number) => `rocket:mission_post:${m}`,
  STATUS_POST: 'rocket:status_post',
  STATUS_LOCK: 'rocket:status_lock',
  /** Which rocket post a post is: 'status', 'status:<mission>', or 'launch:<mission>'. */
  POST_KIND: (postId: string) => `rocket_post:${postId}`,
};

export type MissionStatus = {
  mission: number;
  goal: number;
  fuel: number;
  crew: number;
  phase: MissionPhase;
  planetName: string;
  destination: string;
  planetLook: PlanetLook;
  resourceSingular: string;
  resourcePlural: string;
  /** The tank/quota is full: no more contributions until the next mission. */
  full: boolean;
  /** When the full rocket launches or mission advances (ms), or null while still collecting. */
  launchAt: number | null;
  /** The launch post is up (for rocket phase) or mission has advanced. */
  launched: boolean;
  launchPostId: string | null;
  statusPostId: string | null;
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
  (await readInt(ROCKET_KEYS.GOAL(mission))) ?? getMissionConfig(mission).goal;

export const getMissionStatus = async (mission?: number): Promise<MissionStatus> => {
  const m = mission ?? (await getCurrentMission());
  const config = getMissionConfig(m);
  const [goal, fuel, crew, destination, rawLook, fullAt, launchPostId, missionPostId, activeStatusPostId] = await Promise.all([
    getMissionGoal(m),
    readInt(ROCKET_KEYS.FUEL(m)),
    redis.zCard(ROCKET_KEYS.CREW(m)),
    redis.get(ROCKET_KEYS.DESTINATION(m)),
    redis.get(ROCKET_KEYS.PLANET_LOOK(m)),
    readInt(ROCKET_KEYS.FULL_AT(m)),
    redis.get(ROCKET_KEYS.LAUNCH_POST(m)),
    redis.get(ROCKET_KEYS.MISSION_POST(m)),
    redis.get(ROCKET_KEYS.STATUS_POST),
  ]);
  const f = Math.min(fuel ?? 0, goal);
  const full = f >= goal;
  const planetLook: PlanetLook =
    rawLook === 'green' || rawLook === 'red' || rawLook === 'ore' ? rawLook : config.planetLook;
  return {
    mission: m,
    goal,
    fuel: f,
    crew,
    phase: config.phase,
    planetName: config.planetName,
    destination: destination || config.destination,
    planetLook,
    resourceSingular: config.resourceSingular,
    resourcePlural: config.resourcePlural,
    full,
    // A full tank/quota without a recorded time (shouldn't happen) advances at the next launch hour.
    launchAt: full ? nextLaunchTime(fullAt ?? Date.now()) : null,
    launched: Boolean(launchPostId),
    launchPostId: launchPostId ?? null,
    statusPostId: missionPostId ?? activeStatusPostId ?? null,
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
  if (status.phase !== 'rocket') return null;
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

const unpinPost = async (postId: string | null | undefined, label: string): Promise<void> => {
  if (!postId || !isPostId(postId)) return;
  try {
    const p = await reddit.getPostById(postId);
    await p.unsticky();
  } catch (err) {
    console.error(`Failed to unpin ${label} ${postId}:`, err);
  }
};

const submitMissionStatusPost = async (mission: number): Promise<{ postId: string; pinned: boolean }> => {
  const config = getMissionConfig(mission);
  const post = await reddit.submitCustomPost({
    entry: config.postEntry,
    title: config.postTitle(mission),
  });
  await Promise.all([
    redis.set(ROCKET_KEYS.POST_KIND(post.id), `status:${mission}`),
    redis.set(ROCKET_KEYS.MISSION_POST(mission), post.id),
    redis.set(ROCKET_KEYS.STATUS_POST, post.id),
  ]);
  try {
    await reddit.approve(post.id);
  } catch (err) {
    console.error(`Failed to approve mission ${mission} post ${post.id}:`, err);
  }
  let pinned = false;
  try {
    await post.sticky();
    pinned = true;
  } catch (err) {
    console.error(`Failed to pin mission ${mission} post ${post.id} (are both pin slots taken?):`, err);
  }
  return { postId: post.id, pinned };
};

/**
 * The pinned post that shows the current mission's progress. Created once (on app upgrade or
 * install, or from the mod menu); returns the existing post if there is one.
 */
export const ensureStatusPost = async (): Promise<{ created: boolean; postId: string | null }> => {
  const existing = await redis.get(ROCKET_KEYS.STATUS_POST);
  if (existing) return { created: false, postId: existing };
  if ((await redis.incrBy(ROCKET_KEYS.STATUS_LOCK, 1)) !== 1) return { created: false, postId: null };
  try {
    const mission = await getCurrentMission();
    const { postId } = await submitMissionStatusPost(mission);
    return { created: true, postId };
  } catch (err) {
    await redis.del(ROCKET_KEYS.STATUS_LOCK);
    throw err;
  }
};

/**
 * Activate `targetMission` (e.g., Mission 2 on the Green Planet) and post its mission page.
 * Used both by automatic mission progression and by the moderator test button.
 */
export const createMissionPost = async (
  targetMission: number,
  options: { forceNew?: boolean } = {}
): Promise<{ created: boolean; postId: string | null; pinned: boolean; mission: number }> => {
  const existing = await redis.get(ROCKET_KEYS.MISSION_POST(targetMission));
  const current = await getCurrentMission();
  if (existing && !options.forceNew) {
    if (current < targetMission) {
      await redis.set(ROCKET_KEYS.MISSION, String(targetMission));
      await redis.set(ROCKET_KEYS.STATUS_POST, existing);
    }
    return { created: false, postId: existing, pinned: false, mission: targetMission };
  }

  const prevStatusPostId = await redis.get(ROCKET_KEYS.STATUS_POST);
  const prevLaunchPostId = await redis.get(ROCKET_KEYS.LAUNCH_POST(current));
  const priorMissionLaunchPostId = targetMission > 1 ? await redis.get(ROCKET_KEYS.LAUNCH_POST(targetMission - 1)) : null;
  const config = getMissionConfig(targetMission);

  await Promise.all([
    redis.set(ROCKET_KEYS.MISSION, String(targetMission)),
    redis.set(ROCKET_KEYS.GOAL(targetMission), String(config.goal)),
    redis.set(ROCKET_KEYS.PLANET_LOOK(targetMission), config.planetLook),
    redis.set(ROCKET_KEYS.DESTINATION(targetMission), config.destination),
  ]);

  const toUnpin = new Set(
    [prevStatusPostId, existing, prevLaunchPostId, priorMissionLaunchPostId].filter((id): id is string => Boolean(id))
  );
  for (const id of toUnpin) {
    await unpinPost(id, 'previous mission post');
  }

  const { postId, pinned } = await submitMissionStatusPost(targetMission);
  return { created: true, postId, pinned, mission: targetMission };
};

/**
 * Once the current mission is complete (launched for rocket-phase missions, or full & due for
 * planet-phase missions), advance to the next mission and post its page.
 */
export const advanceMissionIfComplete = async (now = Date.now()): Promise<{ advanced: boolean; mission: number; postId: string | null }> => {
  const m = await getCurrentMission();
  const status = await getMissionStatus(m);
  const ready = status.phase === 'rocket' ? status.launched : status.full && status.launchAt !== null && now >= status.launchAt;
  if (!ready) return { advanced: false, mission: m, postId: null };

  if ((await redis.incrBy(ROCKET_KEYS.ADVANCE_LOCK(m), 1)) !== 1) {
    const next = await getCurrentMission();
    return { advanced: false, mission: next, postId: (await redis.get(ROCKET_KEYS.MISSION_POST(m + 1))) ?? null };
  }

  try {
    const nextMission = m + 1;
    const winner = await pickDestination(m);
    if (status.phase === 'planet' && winner) {
      await redis.set(ROCKET_KEYS.DESTINATION(m), winner.destination);
    }
    const created = await createMissionPost(nextMission);
    if (status.phase === 'rocket' && winner) {
      await redis.set(ROCKET_KEYS.PLANET_LOOK(nextMission), winner.look);
    }
    return { advanced: created.created, mission: nextMission, postId: created.postId };
  } catch (err) {
    await redis.del(ROCKET_KEYS.ADVANCE_LOCK(m));
    throw err;
  }
};

/**
 * Moderator testing helper: set the current mission's collected items to its goal (500) with a due
 * timestamp, then run the exact production launch + advance pipeline.
 */
export const simulateMissionComplete = async (
  now = Date.now()
): Promise<{ previousMission: number; mission: number; launchPostId: string | null; postId: string | null }> => {
  const m = await getCurrentMission();
  const goal = await getMissionGoal(m);
  await Promise.all([
    redis.set(ROCKET_KEYS.FUEL(m), String(goal)),
    redis.set(ROCKET_KEYS.FULL_AT(m), String(now - 25 * 3_600_000)),
  ]);
  const launchPostId = await launchIfDue(now);
  const advanced = await advanceMissionIfComplete(now);
  return {
    previousMission: m,
    mission: advanced.mission,
    launchPostId,
    postId: advanced.postId,
  };
};

export type RocketPostKind = { kind: 'status'; mission?: number } | { kind: 'launch'; mission: number } | null;

export const getRocketPostKind = async (postId: string | undefined): Promise<RocketPostKind> => {
  if (!postId) return null;
  const raw = await redis.get(ROCKET_KEYS.POST_KIND(postId));
  if (raw === 'status') return { kind: 'status' };
  if (raw?.startsWith('status:')) {
    const m = parseInt(raw.slice(7), 10);
    return Number.isFinite(m) ? { kind: 'status', mission: m } : { kind: 'status' };
  }
  const m = raw?.startsWith('launch:') ? parseInt(raw.slice(7), 10) : NaN;
  return Number.isFinite(m) ? { kind: 'launch', mission: m } : null;
};

/** A deleted rocket post frees its slot, so it can be posted again. */
export const forgetRocketPost = async (postId: string): Promise<void> => {
  const kind = await getRocketPostKind(postId);
  if (!kind) return;
  const dels = [redis.del(ROCKET_KEYS.POST_KIND(postId))];
  if (kind.kind === 'status') {
    if ((await redis.get(ROCKET_KEYS.STATUS_POST)) === postId) {
      dels.push(redis.del(ROCKET_KEYS.STATUS_POST), redis.del(ROCKET_KEYS.STATUS_LOCK));
    }
    if (kind.mission !== undefined) {
      dels.push(redis.del(ROCKET_KEYS.MISSION_POST(kind.mission)));
    }
  } else {
    dels.push(redis.del(ROCKET_KEYS.LAUNCH_POST(kind.mission)), redis.del(ROCKET_KEYS.LAUNCH_LOCK(kind.mission)));
  }
  await Promise.all(dels);
};
