import { expect, vi } from 'vitest';
import { test } from '../test';
import { media, redis, reddit } from '@devvit/web/server';
import { createDailyPost, finalizePreviousDailyLeaderboards } from './post';
import { KEYS, dailyPuzzleId, getPuzzle, getPuzzleForPost } from './puzzle';
import { recordRankedSolve } from './leaderboard';
import { getUserPodiums } from './progress';
import { getBankPuzzle } from './puzzleBank';

const mockReddit = () => {
  let n = 0;
  const submitPost = vi.spyOn(reddit, 'submitCustomPost').mockImplementation(async () => {
    n++;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return { id: `t3_post${n}` } as any;
  });
  vi.spyOn(reddit, 'approve').mockImplementation(async () => {});
  const submitComment = vi.spyOn(reddit, 'submitComment').mockImplementation(async () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return { id: 't1_comment', distinguish: async () => {} } as any;
  });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  vi.spyOn(media, 'upload').mockImplementation(async () => ({ mediaId: 'm', mediaUrl: 'https://i.redd.it/x.png' }) as any);
  return { submitPost, submitComment };
};

/** Seed the pipeline so posting doesn't spend time generating. */
const seedReady = async (date: string) => {
  const bank = getBankPuzzle(6, date);
  await redis.set(`daily_pipeline:ready:${date}`, JSON.stringify({ ...bank, rules: 'launch', metrics: {} }));
};

test('posts the daily once per date, even when asked twice', async () => {
  const { submitPost } = mockReddit();
  const date = '2030-01-08';
  await seedReady(date);

  const first = await createDailyPost(date);
  const second = await createDailyPost(date);

  expect(first.created).toBe(true);
  expect(second.created).toBe(false);
  expect(second.postId).toBe(first.postId);
  expect(submitPost).toHaveBeenCalledTimes(1);
  expect(await redis.get(KEYS.DAILY_COUNTER)).toBe('1');

  const lookup = await getPuzzleForPost(first.postId ?? undefined);
  expect(lookup.kind).toBe('puzzle');
  if (lookup.kind === 'puzzle') {
    expect(lookup.number).toBe(1);
    expect(lookup.puzzle.rules).toBe('launch');
    expect(lookup.puzzle.date).toBe(date);
  }
});

test('concurrent post attempts for the same date create one post', async () => {
  const { submitPost } = mockReddit();
  const date = '2030-01-09';
  await seedReady(date);
  const results = await Promise.all([createDailyPost(date), createDailyPost(date), createDailyPost(date)]);
  expect(results.filter((r) => r.created)).toHaveLength(1);
  expect(submitPost).toHaveBeenCalledTimes(1);
});

test('a failed post releases the lock so the next attempt can post', async () => {
  mockReddit();
  const date = '2030-01-10';
  await seedReady(date);
  vi.spyOn(reddit, 'submitCustomPost').mockRejectedValueOnce(new Error('reddit down'));
  await expect(createDailyPost(date)).rejects.toThrow('reddit down');
  const retry = await createDailyPost(date);
  expect(retry.created).toBe(true);
});

test('a failed post gives back its puzzle number', async () => {
  mockReddit();
  const date = '2030-01-11';
  await seedReady(date);
  vi.spyOn(reddit, 'submitCustomPost').mockRejectedValueOnce(new Error('reddit down'));
  await expect(createDailyPost(date)).rejects.toThrow('reddit down');
  expect(await redis.get(KEYS.DAILY_COUNTER)).toBe('0');
  const retry = await createDailyPost(date);
  expect(retry.number).toBe(1);
});

test('a failed approve still links the post, so a retry does not post again', async () => {
  const { submitPost } = mockReddit();
  const date = '2030-01-12';
  await seedReady(date);
  vi.spyOn(reddit, 'approve').mockRejectedValueOnce(new Error('not allowed'));

  const first = await createDailyPost(date);
  const retry = await createDailyPost(date);

  expect(first.created).toBe(true);
  expect(retry.created).toBe(false);
  expect(retry.postId).toBe(first.postId);
  expect(submitPost).toHaveBeenCalledTimes(1);
  expect((await getPuzzleForPost(first.postId ?? undefined)).kind).toBe('puzzle');
});

test('a post that cannot be linked keeps the lock, so a retry does not post again', async () => {
  const { submitPost } = mockReddit();
  const date = '2030-01-13';
  await seedReady(date);
  const realSet = redis.set.bind(redis);
  const setSpy = vi.spyOn(redis, 'set').mockImplementation(async (key, value, opts) => {
    if (key === KEYS.DATE_POST(date)) throw new Error('redis down');
    return realSet(key, value, opts);
  });

  await expect(createDailyPost(date)).rejects.toThrow('redis down');
  setSpy.mockRestore();
  const retry = await createDailyPost(date);

  expect(retry.created).toBe(false);
  expect(submitPost).toHaveBeenCalledTimes(1);
});

test('a daily gets a puzzle even with nothing pre-generated', async () => {
  mockReddit();
  const date = '2030-01-07'; // Monday: 6/10, par 7
  const result = await createDailyPost(date);
  const puzzle = await getPuzzle(dailyPuzzleId(date));
  expect(result.created).toBe(true);
  expect(puzzle?.difficulty10).toBe(6);
  expect(puzzle?.par).toBe(7);
  expect(puzzle?.solution.length).toBe(puzzle?.par);
});

test('old push-rules posts are retired, unknown posts are none', async () => {
  await redis.set('post_puzzle:t3_old', 'daily-2026-01-01');
  expect((await getPuzzleForPost('t3_old')).kind).toBe('retired');
  expect((await getPuzzleForPost('t3_unknown')).kind).toBe('none');
});

test('finalizes the previous days once: podium awards and a winners comment', async () => {
  const { submitComment } = mockReddit();
  const date = '2030-02-01';
  await seedReady(date);
  const posted = await createDailyPost(date);
  const id = dailyPuzzleId(date);
  await recordRankedSolve(id, 'alice', 7, 40);
  await recordRankedSolve(id, 'bob', 7, 55);
  await recordRankedSolve(id, 'carol', 8, 20);
  await recordRankedSolve(id, 'dave', 9, 10);
  submitComment.mockClear();

  await finalizePreviousDailyLeaderboards('2030-02-02');
  await finalizePreviousDailyLeaderboards('2030-02-02');

  expect((await getUserPodiums('alice')).firstPlace).toBe(1);
  expect((await getUserPodiums('bob')).secondPlace).toBe(1);
  expect((await getUserPodiums('carol')).thirdPlace).toBe(1);
  expect((await getUserPodiums('dave')).firstPlace + (await getUserPodiums('dave')).thirdPlace).toBe(0);
  expect(submitComment).toHaveBeenCalledTimes(1);
  expect(submitComment.mock.calls[0]?.[0].id).toBe(posted.postId);
});
