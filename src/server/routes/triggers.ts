import { context, redis } from '@devvit/web/server';
import { Hono } from 'hono';
import type { OnAppInstallRequest, OnPostDeleteRequest, TriggerResponse } from '@devvit/web/shared';
import { createDailyPost } from '../core/post';
import { runLegacyMigration } from '../core/legacy';
import { KEYS, getPuzzle } from '../core/puzzle';
import { ensureStatusPost, forgetRocketPost } from '../core/rocket';

/** Post and pin the rocket status post once. Never fails the trigger it runs in. */
const ensureRocketStatusPost = async (): Promise<string> => {
  try {
    const r = await ensureStatusPost();
    return r.created ? `rocket status post ${r.postId}` : 'rocket status post already exists';
  } catch (err) {
    console.error('Failed to create the rocket status post:', err);
    return 'rocket status post failed (use the mod menu to retry)';
  }
};

export const triggers = new Hono();

triggers.post('/on-app-install', async (c) => {
  try {
    const input = await c.req.json<OnAppInstallRequest>();
    const result = await createDailyPost();
    const rocket = await ensureRocketStatusPost();
    return c.json<TriggerResponse>(
      { status: 'success', message: `Daily post ${result.postId ?? 'pending'} in ${context.subredditName}, ${rocket} (trigger: ${input.type})` },
      200
    );
  } catch (error) {
    console.error(`Error creating post: ${error}`);
    return c.json<TriggerResponse>({ status: 'error', message: 'Failed to create post' }, 400);
  }
});

/** A deleted daily frees its date, so a moderator can post that day's daily again. */
triggers.post('/on-post-delete', async (c) => {
  try {
    const { postId } = await c.req.json<OnPostDeleteRequest>();
    if (postId) {
      await forgetRocketPost(postId);
      const [puzzleId, number] = await Promise.all([redis.get(KEYS.POST_PUZZLE(postId)), redis.get(KEYS.POST_NUMBER(postId))]);
      const puzzle = puzzleId ? await getPuzzle(puzzleId) : null;
      const dels = [redis.del(KEYS.POST_PUZZLE(postId)), redis.del(KEYS.POST_NUMBER(postId))];
      if (number) dels.push(redis.del(KEYS.NUMBER_POST(parseInt(number, 10))));
      if (puzzle) {
        dels.push(redis.del(KEYS.PUZZLE_POST(puzzle.id)));
        if (puzzle.kind === 'community') {
          dels.push(redis.del(KEYS.PUZZLE(puzzle.id)));
        } else if ((await redis.get(KEYS.DATE_POST(puzzle.date))) === postId) {
          dels.push(redis.del(KEYS.DATE_POST(puzzle.date)), redis.del(`daily_lock:${puzzle.date}`));
        }
      }
      await Promise.all(dels);
    }
    return c.json<TriggerResponse>({ status: 'success', message: `Cleaned up mapping for deleted post ${postId}` }, 200);
  } catch (error) {
    console.error(`Error handling onPostDelete trigger: ${error}`);
    return c.json<TriggerResponse>({ status: 'error', message: 'Failed to handle post deletion trigger' }, 400);
  }
});

triggers.post('/on-app-upgrade', async (c) => {
  try {
    const rocket = await ensureRocketStatusPost();
    const result = await runLegacyMigration();
    return c.json<TriggerResponse>(
      {
        status: 'success',
        message: `${result.skipped ? 'Legacy Whisps migration already completed' : `Legacy Whisps migration: checked ${result.checked}, converted ${result.converted}`}; ${rocket}`,
      },
      200
    );
  } catch (error) {
    console.error(`Legacy migration failed: ${error}`);
    return c.json<TriggerResponse>({ status: 'error', message: 'Legacy migration failed' }, 400);
  }
});
