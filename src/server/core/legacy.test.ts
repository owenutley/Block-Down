import { expect } from 'vitest';
import { redis } from '@devvit/web/server';
import { test } from '../test';
import {
  ensureLegacyAward,
  getLegacyAwardForPlayer,
  getLegacyAwardsFor,
  runLegacyMigration,
} from './legacy';
import { createPuzzle } from './puzzle';

test('converts an old Light Whisps balance into a permanent legacy award', async () => {
  await redis.set('user_currency:Alice', '1200');

  const award = await ensureLegacyAward('Alice');
  expect(award?.whisps).toBe(1200);
  expect(award?.rank).toBe('beacon');
  // Old balance is gone; the award stays.
  expect(await redis.get('user_currency:Alice')).toBeUndefined();
  expect((await ensureLegacyAward('Alice'))?.whisps).toBe(1200);
});

test('players without a balance get no award', async () => {
  expect(await ensureLegacyAward('NoWhisps')).toBeNull();
  await redis.set('user_currency:Zero', '0');
  expect(await ensureLegacyAward('Zero')).toBeNull();
});

test('ranks by balance', async () => {
  await redis.set('user_currency:small', '40');
  await redis.set('user_currency:mid', '250');
  expect((await ensureLegacyAward('small'))?.rank).toBe('whisp');
  expect((await ensureLegacyAward('mid'))?.rank).toBe('lantern');
});

test('announces the award only once', async () => {
  await redis.set('user_currency:Dana', '90');
  expect((await getLegacyAwardForPlayer('Dana')).announce).toBe(true);
  const second = await getLegacyAwardForPlayer('Dana');
  expect(second.announce).toBe(false);
  expect(second.award?.whisps).toBe(90);
});

test('leaderboard lookup is case-insensitive', async () => {
  await redis.set('user_currency:MixedCase', '500');
  await ensureLegacyAward('MixedCase');
  const awards = await getLegacyAwardsFor(['mixedcase', 'u/MixedCase', 'nobody']);
  expect(awards['mixedcase']?.rank).toBe('lantern');
  expect(awards['nobody']).toBeUndefined();
});

test('one-time migration converts known players from analytics and daily leaderboards', async () => {
  await redis.set('analytics:users:all', JSON.stringify(['bob']));
  await redis.set('user_currency:bob', '300');
  await createPuzzle({
    id: 'daily-2026-11-01',
    name: 'Daily',
    difficulty: 'daily',
    width: 9,
    height: 9,
    player: { x: 0, y: 0 },
    walls: [],
    blocks: [],
    targets: [],
    createdAt: 0,
  });
  await redis.set(
    'leaderboard:daily-2026-11-01',
    JSON.stringify([{ username: 'Carol', score: 5, solveTime: 30, moveCount: 20, timestamp: 0 }])
  );
  await redis.set('user_currency:Carol', '5');

  const result = await runLegacyMigration();
  expect(result.converted).toBe(2);
  const awards = await getLegacyAwardsFor(['bob', 'Carol']);
  expect(awards['bob']?.rank).toBe('lantern');
  expect(awards['carol']?.whisps).toBe(5);

  // Second run is a no-op
  expect((await runLegacyMigration()).skipped).toBe(true);
});
