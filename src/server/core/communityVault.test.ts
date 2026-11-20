import { expect } from 'vitest';
import { test } from '../test';
import { getISOWeekString, recordCommunitySolve, getCommunityVaultStatus } from './communityVault';

test('Community Vault increments solve count and calculates tier progression', async () => {
  const week = getISOWeekString();
  expect(week).toMatch(/^\d{4}-W\d{2}$/);

  const initial = await getCommunityVaultStatus();
  expect(initial.currentWeekSolves).toBeGreaterThanOrEqual(0);

  // Record 5 solves
  for (let i = 0; i < 5; i++) {
    await recordCommunitySolve();
  }

  const updated = await getCommunityVaultStatus();
  expect(updated.currentWeekSolves).toBe(initial.currentWeekSolves + 5);
  expect(updated.weeklyGoal).toBe(5000);
});

