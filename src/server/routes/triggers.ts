import { context, redis } from '@devvit/web/server';
import { Hono } from 'hono';
import type { OnAppInstallRequest, OnPostDeleteRequest, TriggerResponse } from '@devvit/web/shared';

import { createPost } from '../core/post';
import { runLegacyMigration } from '../core/legacy';

export const triggers = new Hono();

triggers.post('/on-app-install', async (c) => {
  try {
    const post = await createPost();

    const input = await c.req.json<OnAppInstallRequest>();

    return c.json<TriggerResponse>(
      {
        status: 'success',
        message: `Post created in subreddit ${context.subredditName} with id ${post.id} (trigger: ${input.type})`,
      },
      200
    );
  } catch (error) {
    console.error(`Error creating post: ${error}`);
    return c.json<TriggerResponse>(
      {
        status: 'error',
        message: 'Failed to create post',
      },
      400
    );
  }
});

triggers.post('/on-post-delete', async (c) => {
  try {
    const input = await c.req.json<OnPostDeleteRequest>();
    const { postId } = input;

    if (postId) {
      const storedNum = await redis.get(`post_number:${postId}`);
      const promises = [
        redis.del(`post_puzzle:${postId}`),
        redis.del(`post_number:${postId}`),
        redis.del(`main_app_post:${postId}`),
      ];
      if (storedNum) {
        promises.push(redis.del(`number_post:${storedNum}`));
      }
      await Promise.all(promises);
    }

    return c.json<TriggerResponse>(
      {
        status: 'success',
        message: `Cleaned up mapping for deleted post ${postId}`,
      },
      200
    );
  } catch (error) {
    console.error(`Error handling onPostDelete trigger: ${error}`);
    return c.json<TriggerResponse>(
      {
        status: 'error',
        message: 'Failed to handle post deletion trigger',
      },
      400
    );
  }
});

triggers.post('/on-comment-create', async (c) => {
  return c.json<TriggerResponse>(
    {
      status: 'success',
      message: 'Comment creation auto-verification disabled.',
    },
    200
  );
});

triggers.post('/on-app-upgrade', async (c) => {
  try {
    const result = await runLegacyMigration();
    return c.json<TriggerResponse>(
      {
        status: 'success',
        message: result.skipped
          ? 'Legacy Whisps migration already completed'
          : `Legacy Whisps migration: checked ${result.checked}, converted ${result.converted}`,
      },
      200
    );
  } catch (error) {
    console.error(`Legacy migration failed: ${error}`);
    return c.json<TriggerResponse>({ status: 'error', message: 'Legacy migration failed' }, 400);
  }
});
