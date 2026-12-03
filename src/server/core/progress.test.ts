import { expect } from 'vitest';
import { test } from '../test';
import { redis } from '@devvit/web/server';
import {
  getCompletedPuzzles,
  markPuzzleCompleted,
  getAttemptedPuzzles,
  markPuzzleAttempted,
  clearUserProgress,
  getUserStars,
  recordPuzzleStars,
  getUserStreak,
  recordDailyStreak,
  getUserPodiums,
  awardPodiumFinish,
  getUserDistinctStats,
  recordDistinctStats,
  getUserStreakHistory,
  getUserFreezes,
} from './progress';

test('Should track unique attempts', async () => {
  const username = 'test-user';
  
  // Initially no attempts
  let attempted = await getAttemptedPuzzles(username);
  expect(attempted).toEqual([]);
  
  // First attempt
  let isNew = await markPuzzleAttempted(username, 'puzzle-1');
  expect(isNew).toBe(true);
  
  attempted = await getAttemptedPuzzles(username);
  expect(attempted).toEqual(['puzzle-1']);
  
  // Second attempt should not be new
  isNew = await markPuzzleAttempted(username, 'puzzle-1');
  expect(isNew).toBe(false);

  // 10 subsequent attempts should all return false
  for (let i = 0; i < 10; i++) {
    const res = await markPuzzleAttempted(username, 'puzzle-1');
    expect(res).toBe(false);
  }
  
  attempted = await getAttemptedPuzzles(username);
  expect(attempted).toEqual(['puzzle-1']);
});

test('Should track unique completions', async () => {
  const username = 'test-user';
  
  // Initially no completions
  const completed = await getCompletedPuzzles(username);
  expect(completed).toEqual([]);
  
  // First completion
  let result = await markPuzzleCompleted(username, 'puzzle-1');
  expect(result.isNew).toBe(true);
  expect(result.completed).toEqual(['puzzle-1']);
  
  // Second completion should not be new
  result = await markPuzzleCompleted(username, 'puzzle-1');
  expect(result.isNew).toBe(false);
  expect(result.completed).toEqual(['puzzle-1']);
});

test('Should return no completions for malformed progress data', async () => {
  const username = 'malformed-progress-user';
  await clearUserProgress(username);
  await redis.set(`user_progress:${username}`, '{not-json');

  await expect(getCompletedPuzzles(username)).resolves.toEqual([]);
});

test('Should clear progress and attempts', async () => {
  const username = 'test-user';
  
  await markPuzzleAttempted(username, 'puzzle-1');
  await markPuzzleCompleted(username, 'puzzle-1');
  
  await clearUserProgress(username);
  
  const attempted = await getAttemptedPuzzles(username);
  const completed = await getCompletedPuzzles(username);
  
  expect(attempted).toEqual([]);
  expect(completed).toEqual([]);
});

test('Should track star ratings', async () => {
  const username = 'star-user';
  await clearUserProgress(username);

  // Initial stars
  const stars = await getUserStars(username);
  expect(stars).toEqual({});

  // Record 2 stars
  let res = await recordPuzzleStars(username, 'level-1', 2);
  expect(res.currentStars).toBe(2);
  expect(res.isNewRecord).toBe(true);

  // Upgrade to 3 stars
  res = await recordPuzzleStars(username, 'level-1', 3);
  expect(res.currentStars).toBe(3);
  expect(res.isNewRecord).toBe(true);

  // Lower star attempt should not decrease
  res = await recordPuzzleStars(username, 'level-1', 1);
  expect(res.currentStars).toBe(3);
  expect(res.isNewRecord).toBe(false);
});

test('Should track daily streak', async () => {
  const username = 'streak-user';
  await clearUserProgress(username);

  // Initial streak
  const streak = await getUserStreak(username);
  expect(streak.currentStreak).toBe(0);

  // Day 1
  let res = await recordDailyStreak(username, '2026-08-17');
  expect(res.currentStreak).toBe(1);
  expect(res.maxStreak).toBe(1);
  expect(res.isNewDay).toBe(true);

  // Playing again on the same day does not advance streak
  res = await recordDailyStreak(username, '2026-08-17');
  expect(res.currentStreak).toBe(1);
  expect(res.isNewDay).toBe(false);
  // Consecutive Day 2
  res = await recordDailyStreak(username, '2026-08-18');
  expect(res.currentStreak).toBe(2);
  expect(res.isNewDay).toBe(true);
  // Consecutive Day 3
  res = await recordDailyStreak(username, '2026-08-19');
  expect(res.currentStreak).toBe(3);

  // Day 7
  await redis.set(`user_streak:${username}`, JSON.stringify({ currentStreak: 6, maxStreak: 6, lastSolvedDate: '2026-08-19' }));
  res = await recordDailyStreak(username, '2026-08-20');
  expect(res.currentStreak).toBe(7);

  // Day 14
  await redis.set(`user_streak:${username}`, JSON.stringify({ currentStreak: 13, maxStreak: 13, lastSolvedDate: '2026-08-20' }));
  res = await recordDailyStreak(username, '2026-08-21');
  expect(res.currentStreak).toBe(14);

  // Day 30
  await redis.set(`user_streak:${username}`, JSON.stringify({ currentStreak: 29, maxStreak: 29, lastSolvedDate: '2026-08-21' }));
  res = await recordDailyStreak(username, '2026-08-22');
  expect(res.currentStreak).toBe(30);

  // Day 60
  await redis.set(`user_streak:${username}`, JSON.stringify({ currentStreak: 59, maxStreak: 59, lastSolvedDate: '2026-08-22' }));
  res = await recordDailyStreak(username, '2026-08-23');
  expect(res.currentStreak).toBe(60);

  // Day 150
  await redis.set(`user_streak:${username}`, JSON.stringify({ currentStreak: 149, maxStreak: 149, lastSolvedDate: '2026-08-23' }));
  res = await recordDailyStreak(username, '2026-08-24');
  expect(res.currentStreak).toBe(150);

  // Day 151
  await redis.set(`user_streak:${username}`, JSON.stringify({ currentStreak: 150, maxStreak: 150, lastSolvedDate: '2026-08-24' }));
  res = await recordDailyStreak(username, '2026-08-25');
  expect(res.currentStreak).toBe(151);

  // Day 300
  await redis.set(`user_streak:${username}`, JSON.stringify({ currentStreak: 299, maxStreak: 299, lastSolvedDate: '2026-08-25' }));
  res = await recordDailyStreak(username, '2026-08-26');
  expect(res.currentStreak).toBe(300);
});

test('Should track player podium finishes (1st, 2nd, and 3rd place)', async () => {
  const username = 'podium-user';
  await clearUserProgress(username);

  // Initially 0 for all
  let stats = await getUserPodiums(username);
  expect(stats).toEqual({ firstPlace: 0, secondPlace: 0, thirdPlace: 0 });

  // Award 1st place
  stats = await awardPodiumFinish(username, 1);
  expect(stats.firstPlace).toBe(1);

  // Award 2nd place twice
  await awardPodiumFinish(username, 2);
  stats = await awardPodiumFinish(username, 2);
  expect(stats.secondPlace).toBe(2);

  // Award 3rd place
  stats = await awardPodiumFinish(username, 3);
  expect(stats.thirdPlace).toBe(1);

  // Read back
  stats = await getUserPodiums(username);
  expect(stats).toEqual({ firstPlace: 1, secondPlace: 2, thirdPlace: 1 });
});

test('Should automatically apply streak freeze when days are missed', async () => {
  const username = 'freeze-test-user';
  await clearUserProgress(username);

  // Day 1: Solve
  let res = await recordDailyStreak(username, '2026-09-01');
  expect(res.currentStreak).toBe(1);

  // Miss Day 2 (2026-09-02) and Day 3 (2026-09-03). Solve on Day 4 (2026-09-04)
  res = await recordDailyStreak(username, '2026-09-04');
  expect(res.currentStreak).toBe(2);
  expect(res.freezesApplied).toBe(2);

  const freezes = await getUserFreezes(username);
  expect(freezes.length).toBe(2);
  expect(freezes.map((f) => f.date)).toEqual(['2026-09-02', '2026-09-03']);

  const streakData = await getUserStreak(username, '2026-09-04');
  expect(streakData.freezesUsedIn30Days).toBe(2);
  expect(streakData.availableFreezes).toBe(1);

  // Now miss 2 more days (2026-09-05 and 2026-09-06). User only has 1 freeze left!
  // Solve on Day 7 (2026-09-07) -> missed 2 days, exceeds 1 available freeze -> streak breaks!
  res = await recordDailyStreak(username, '2026-09-07');
  expect(res.currentStreak).toBe(1); // Streak reset
});

test('Should track distinct user stats correctly', async () => {
  const username = 'distinct-stats-user';
  await clearUserProgress(username);

  let stats = await getUserDistinctStats(username);
  expect(stats.totalPuzzlesSolved).toBe(0);

  await markPuzzleCompleted(username, 'level-1');
  await markPuzzleCompleted(username, 'level-2');

  await recordDistinctStats(username, {
    targetBlocksCompleted: 5,
    blockPushes: 12,
    pieceMoves: 20,
  });

  stats = await getUserDistinctStats(username);
  expect(stats.totalPuzzlesSolved).toBe(2);
  expect(stats.totalTargetBlocksCompleted).toBe(5);
  expect(stats.totalBlockPushes).toBe(12);
  expect(stats.totalPieceMoves).toBe(20);
});

test('Should return streak history calendar for past 60 days', async () => {
  const username = 'calendar-user';
  await clearUserProgress(username);

  await recordDailyStreak(username, '2026-09-01');
  await recordDailyStreak(username, '2026-09-04'); // Freezes 09-02 and 09-03

  const history = await getUserStreakHistory(username, 5, '2026-09-04');
  expect(history.length).toBe(5);
  // Dates: 08-31 (missed), 09-01 (solved), 09-02 (frozen), 09-03 (frozen), 09-04 (solved)
  expect(history.map((h) => h.status)).toEqual(['missed', 'solved', 'frozen', 'frozen', 'solved']);
});

