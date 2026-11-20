import { redis } from '@devvit/web/server';

export type CommunityVaultStatus = {
  currentWeekSolves: number;
  weeklyGoal: number;
  progressPercent: number;
  rewardTierUnlocked: number; // 0, 1, 2, 3
  rewardThemeName: string;
  daysRemaining: number;
};

const COMMUNITY_VAULT_WEEK_KEY = (weekYear: string) => `community_vault:${weekYear}:solves`;

/**
 * Helper to get ISO week string (e.g. "2026-W46")
 */
export const getISOWeekString = (date: Date = new Date()): string => {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
};

/**
 * Increment total community solves when any puzzle is completed.
 */
export const recordCommunitySolve = async (): Promise<number> => {
  try {
    const weekKey = COMMUNITY_VAULT_WEEK_KEY(getISOWeekString());
    const count = await redis.incrBy(weekKey, 1);
    await redis.expire(weekKey, 60 * 60 * 24 * 30); // 30 days retention
    return count;
  } catch (err) {
    console.error('Failed to record community solve:', err);
    return 0;
  }
};

/**
 * Get the current Community Vault status across the entire subreddit.
 */
export const getCommunityVaultStatus = async (): Promise<CommunityVaultStatus> => {
  try {
    const weekKey = COMMUNITY_VAULT_WEEK_KEY(getISOWeekString());
    const val = await redis.get(weekKey);
    const currentWeekSolves = val ? parseInt(val, 10) : 0;
    const weeklyGoal = 5000; // 5,000 community solves per weekly cycle

    const progressPercent = Math.min(100, Math.round((currentWeekSolves / weeklyGoal) * 100));
    const rewardTierUnlocked = progressPercent >= 100 ? 3 : progressPercent >= 66 ? 2 : progressPercent >= 33 ? 1 : 0;

    // Calculate days remaining until Sunday midnight UTC
    const now = new Date();
    const dayOfWeek = now.getUTCDay();
    const daysRemaining = (7 - dayOfWeek) % 7 || 7;

    return {
      currentWeekSolves,
      weeklyGoal,
      progressPercent,
      rewardTierUnlocked,
      rewardThemeName: 'Solar Flare',
      daysRemaining,
    };
  } catch (err) {
    console.error('Failed to get community vault status:', err);
    return {
      currentWeekSolves: 0,
      weeklyGoal: 5000,
      progressPercent: 0,
      rewardTierUnlocked: 0,
      rewardThemeName: 'Solar Flare',
      daysRemaining: 7,
    };
  }
};

