import { expect } from 'vitest';
import { test } from '../test';
import { getMissionStatus, ROCKET_KEYS } from './rocket';
import { earnGold, getGold, getVoteView, goldArea, oreDeposits, pickDestination, spendGold } from './missionVote';
import { redis } from '@devvit/web/server';

test('ore deposits are the amber blocks', () => {
  const blocks = [
    { color: 'blue' as const, x: 0, y: 0 },
    { color: 'yellow' as const, x: 1, y: 0 },
    { color: 'green' as const, x: 2, y: 0 },
  ];
  expect(oreDeposits({ blocks })).toBe(1);
  expect(oreDeposits({ blocks: blocks.slice(0, 1) })).toBe(0);
});

test('gold belongs to the current area and resets on the next area after launch', async () => {
  const beforeLaunch = await getMissionStatus(1);
  expect(goldArea(beforeLaunch)).toBe(1);
  await earnGold(1, 'alice', 2);
  expect(await getGold(1, 'alice')).toEqual({ area: 1, earned: 2, spent: 0, balance: 2 });

  await redis.set(ROCKET_KEYS.LAUNCH_POST(1), 't3_launch1');
  const afterLaunch = await getMissionStatus(1);
  expect(goldArea(afterLaunch)).toBe(2);
  expect(await getGold(2, 'alice')).toEqual({ area: 2, earned: 0, spent: 0, balance: 0 });
});

test('players can spend their desired amount of area gold repeatedly without overdrawing', async () => {
  const status = await getMissionStatus(1);
  await earnGold(1, 'alice', 5);

  expect(await spendGold(status, 'alice', 'red', 2)).toEqual({ ok: true });
  expect(await spendGold(status, 'alice', 'red', 1)).toEqual({ ok: true });
  expect(await spendGold(status, 'alice', 'green', 2)).toEqual({ ok: true });
  expect(await spendGold(status, 'alice', 'green', 1)).toEqual({ ok: false, reason: 'You don’t have that much gold.' });

  const view = await getVoteView(status, 'alice');
  expect(view.gold).toEqual({ area: 1, earned: 5, spent: 5, balance: 0 });
  expect(view.totalGold).toBe(5);
  expect(view.options.find((o) => o.id === 'red')).toMatchObject({ gold: 3, mine: 3, look: 'red' });
  expect(view.options.find((o) => o.id === 'green')).toMatchObject({ gold: 2, mine: 2, look: 'green' });
});

test('voting closes at launch time and pickDestination chooses the most gold', async () => {
  const status = await getMissionStatus(1);
  await earnGold(1, 'alice', 3);
  await earnGold(1, 'bob', 2);
  await spendGold(status, 'alice', 'red', 3);
  await spendGold(status, 'bob', 'green', 2);

  const winner = await pickDestination(1);
  expect(winner).toMatchObject({ id: 'red', look: 'red', destination: 'the red rock world', gold: 3 });

  const closedStatus = { ...status, launchAt: 1000 };
  expect(await spendGold(closedStatus, 'bob', 'green', 1, 1000)).toEqual({
    ok: false,
    reason: 'Voting has closed for this mission.',
  });
});

test('Mission 2 votes on new Green Planet items using the same gold mechanic', async () => {
  const status = await getMissionStatus(2);
  await earnGold(2, 'alice', 4);
  expect(await spendGold(status, 'alice', 'dome', 3)).toEqual({ ok: true });
  expect(await spendGold(status, 'alice', 'rover', 1)).toEqual({ ok: true });

  const view = await getVoteView(status, 'alice');
  expect(view.options.map((o) => o.id)).toEqual(['dome', 'rover']);
  expect(view.options.find((o) => o.id === 'dome')).toMatchObject({ gold: 3, mine: 3, icon: 'dome' });
  expect(await pickDestination(2)).toMatchObject({ id: 'dome', label: 'Research Dome', gold: 3 });
});
