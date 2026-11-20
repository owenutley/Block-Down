import { Hono } from 'hono';
import type { UiResponse } from '@devvit/web/shared';
import { createDailyPost } from '../core/post';
import { isModerator } from '../dev';

export const menu = new Hono();

menu.post('/post-create', async (c) => {
  try {
    const isMod = await isModerator();
    if (!isMod) {
      return c.json<UiResponse>(
        {
          showToast: 'You must be a subreddit moderator to perform this action.',
        },
        403
      );
    }

    const post = await createDailyPost();

    return c.json<UiResponse>(
      {
        navigateTo: `https://reddit.com/comments/${post.id}`,
      },
      200
    );
  } catch (error) {
    console.error(`Error creating daily post: ${error}`);
    return c.json<UiResponse>(
      {
        showToast: 'Failed to create daily post',
      },
      400
    );
  }
});

