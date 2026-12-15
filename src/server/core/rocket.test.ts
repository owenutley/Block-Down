import { expect, vi } from 'vitest';
import { test } from '../test';
import { reddit, redis } from '@devvit/web/server';
import {
  FIRST_MISSION_GOAL,
  LAUNCH_HOUR_UTC,
  ROCKET_KEYS,
  addFuel,
  advanceMissionIfComplete,
  createMissionPost,
  ensureStatusPost,
  forgetRocketPost,
  getMissionStatus,
  getRocketPostKind,
  launchIfDue,
  nextLaunchTime,
  simulateMissionComplete,
} from './rocket';

const mockPosts = () => {
  let n = 0;
  const sticky = vi.fn(async () => {});
  const unsticky = vi.fn(async () => {});
  const submit = vi.spyOn(reddit, 'submitCustomPost').mockImplementation(async () => {
    n++;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return { id: `t3_rocket${n}`, sticky } as any;
  });
  vi.spyOn(reddit, 'approve').mockImplementation(async () => {});
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const getPost = vi.spyOn(reddit, 'getPostById').mockImplementation(async (id) => ({ id, unsticky }) as any);
  return { submit, sticky, unsticky, getPost };
};

const setGoal = (goal: number) => redis.set(ROCKET_KEYS.GOAL(1), String(goal));
const at = (iso: string) => Date.parse(iso);

test('the launch is at the first launch hour after the tank fills', () => {
  const hh = String(LAUNCH_HOUR_UTC).padStart(2, '0');
  expect(nextLaunchTime(at('2030-01-07T09:30:00Z'))).toBe(at(`2030-01-07T${hh}:00:00Z`));
  expect(nextLaunchTime(at(`2030-01-07T${hh}:00:00Z`))).toBe(at(`2030-01-08T${hh}:00:00Z`));
  expect(nextLaunchTime(at('2030-01-07T23:59:00Z'))).toBe(at(`2030-01-08T${hh}:00:00Z`));
});

test('each delivery adds one fuel cell and counts the crew member', async () => {
  mockPosts();
  const a = await addFuel('alice');
  await addFuel('bob');
  expect(a.added).toBe(true);
  expect(await getMissionStatus()).toMatchObject({ mission: 1, fuel: 2, crew: 2, full: false, launchAt: null, launched: false });
});

test('a full tank waits for its launch time, then stops taking fuel', async () => {
  const { submit } = mockPosts();
  await setGoal(2);
  await addFuel('alice');
  const filled = await addFuel('bob', at('2030-01-07T09:30:00Z'));
  const after = await addFuel('cara');

  expect(filled).toMatchObject({ added: true, status: { fuel: 2, full: true, launched: false } });
  expect(filled.status.launchAt).toBe(nextLaunchTime(at('2030-01-07T09:30:00Z')));
  expect(after.added).toBe(false);
  expect(submit).not.toHaveBeenCalled();
});

test('at launch time the launch post goes up once and takes the status post pin', async () => {
  const { submit, sticky, unsticky, getPost } = mockPosts();
  await ensureStatusPost(); // t3_rocket1, pinned
  sticky.mockClear();
  await setGoal(1);
  await addFuel('alice', at('2030-01-07T09:30:00Z'));
  const launchAt = nextLaunchTime(at('2030-01-07T09:30:00Z'));

  expect(await launchIfDue(launchAt - 60_000)).toBeNull();
  expect(await launchIfDue(launchAt + 17 * 60_000)).toBe('t3_rocket2');
  expect(await launchIfDue(launchAt + 77 * 60_000)).toBe('t3_rocket2');

  expect(submit).toHaveBeenCalledTimes(2);
  expect(submit.mock.calls[1]?.[0]).toMatchObject({ entry: 'rocket' });
  expect(getPost).toHaveBeenCalledWith('t3_rocket1');
  expect(unsticky).toHaveBeenCalledTimes(1);
  expect(sticky).toHaveBeenCalledTimes(1);
  expect(await getRocketPostKind('t3_rocket2')).toEqual({ kind: 'launch', mission: 1 });
  expect(await getMissionStatus()).toMatchObject({ launched: true, launchPostId: 't3_rocket2' });
});

test('solves racing for the last fuel cells never overfill the tank', async () => {
  mockPosts();
  await setGoal(2);
  const results = await Promise.all(['a', 'b', 'c', 'd', 'e'].map((u) => addFuel(u)));
  expect(results.filter((r) => r.added)).toHaveLength(2);
  expect((await getMissionStatus()).fuel).toBe(2);
  expect(await redis.get(ROCKET_KEYS.FUEL(1))).toBe('2');
});

test('a failed launch is retried on the next run', async () => {
  const { submit } = mockPosts();
  await setGoal(1);
  await addFuel('alice', at('2030-01-07T09:30:00Z'));
  const due = nextLaunchTime(at('2030-01-07T09:30:00Z')) + 60_000;
  submit.mockRejectedValueOnce(new Error('reddit down'));

  await expect(launchIfDue(due)).rejects.toThrow('reddit down');
  expect(await launchIfDue(due + 3_600_000)).toBe('t3_rocket1');
});

test('the status post is created and pinned once', async () => {
  const { submit, sticky } = mockPosts();
  const first = await ensureStatusPost();
  const again = await ensureStatusPost();
  expect(first).toEqual({ created: true, postId: 't3_rocket1' });
  expect(again).toEqual({ created: false, postId: 't3_rocket1' });
  expect(submit).toHaveBeenCalledTimes(1);
  expect(sticky).toHaveBeenCalledTimes(1);
  expect(await getRocketPostKind('t3_rocket1')).toEqual({ kind: 'status', mission: 1 });
});

test('a status post that cannot be pinned is still posted', async () => {
  const { sticky } = mockPosts();
  sticky.mockRejectedValueOnce(new Error('no free slot'));
  expect(await ensureStatusPost()).toEqual({ created: true, postId: 't3_rocket1' });
});

test('deleting the status post lets it be posted again', async () => {
  mockPosts();
  await ensureStatusPost();
  await forgetRocketPost('t3_rocket1');
  expect(await ensureStatusPost()).toEqual({ created: true, postId: 't3_rocket2' });
});

test('advancing after Mission 1 launch posts Mission 2 on the Green Planet with goal 500', async () => {
  const { submit, sticky } = mockPosts();
  await ensureStatusPost();
  await setGoal(1);
  await addFuel('alice', at('2030-01-07T09:30:00Z'));
  const due = nextLaunchTime(at('2030-01-07T09:30:00Z')) + 60_000;
  await launchIfDue(due);
  sticky.mockClear();

  const res = await advanceMissionIfComplete(due);
  expect(res).toEqual({ advanced: true, mission: 2, postId: 't3_rocket3' });
  expect(submit.mock.calls[2]?.[0]).toMatchObject({ entry: 'mission' });
  expect(sticky).toHaveBeenCalledTimes(1);
  expect(await getRocketPostKind('t3_rocket3')).toEqual({ kind: 'status', mission: 2 });
  expect(await getMissionStatus()).toMatchObject({
    mission: 2,
    goal: FIRST_MISSION_GOAL,
    fuel: 0,
    phase: 'planet',
    planetLook: 'green',
    planetName: 'Green Planet',
    resourcePlural: 'verdant samples',
  });
});

test('createMissionPost with forceNew creates and pins a test Mission 2 post', async () => {
  const { submit, sticky } = mockPosts();
  const first = await createMissionPost(2, { forceNew: true });
  const second = await createMissionPost(2, { forceNew: true });
  expect(first).toEqual({ created: true, postId: 't3_rocket1', pinned: true, mission: 2 });
  expect(second).toEqual({ created: true, postId: 't3_rocket2', pinned: true, mission: 2 });
  expect(submit).toHaveBeenCalledTimes(2);
  expect(sticky).toHaveBeenCalledTimes(2);
  expect(submit.mock.calls[1]?.[0]).toMatchObject({ entry: 'mission' });
});

test('simulateMissionComplete sets collected items to 500 and advances to Mission 2', async () => {
  mockPosts();
  await ensureStatusPost(); // t3_rocket1
  const res = await simulateMissionComplete(at('2030-01-07T19:00:00Z'));
  expect(res).toEqual({
    previousMission: 1,
    mission: 2,
    launchPostId: 't3_rocket2',
    postId: 't3_rocket3',
  });
  expect(await redis.get(ROCKET_KEYS.FUEL(1))).toBe('500');
  expect(await getMissionStatus()).toMatchObject({
    mission: 2,
    goal: 500,
    planetLook: 'green',
    statusPostId: 't3_rocket3',
  });
});
