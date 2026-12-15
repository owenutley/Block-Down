import { Hono } from 'hono';
import type { UiResponse } from '@devvit/web/shared';
import { createDailyPost } from '../core/post';
import { isModerator } from '../dev';
import { getDailyStats, getTotals } from '../core/stats';
import { ensureStatusPost, simulateMissionComplete } from '../core/rocket';

export const menu = new Hono();

/** Moderator menu: post today's daily, or jump to it if it already exists (one daily per date). */
menu.post('/post-create', async (c) => {
  try {
    if (!(await isModerator())) {
      return c.json<UiResponse>({ showToast: 'You must be a subreddit moderator to perform this action.' }, 403);
    }
    const result = await createDailyPost();
    if (!result.postId) return c.json<UiResponse>({ showToast: "Today's daily is being posted. Try again in a moment." }, 200);
    if (!result.created) {
      return c.json<UiResponse>({ showToast: "Today's daily already exists. Opening it.", navigateTo: `https://reddit.com/comments/${result.postId}` }, 200);
    }
    return c.json<UiResponse>({ navigateTo: `https://reddit.com/comments/${result.postId}` }, 200);
  } catch (error) {
    console.error(`Error creating daily post: ${error}`);
    return c.json<UiResponse>({ showToast: 'Failed to create daily post' }, 400);
  }
});

/** Moderator menu: post and pin the rocket status post, or open it if it exists. */
menu.post('/rocket-status', async (c) => {
  try {
    if (!(await isModerator())) {
      return c.json<UiResponse>({ showToast: 'You must be a subreddit moderator to perform this action.' }, 403);
    }
    const result = await ensureStatusPost();
    if (!result.postId) return c.json<UiResponse>({ showToast: 'The rocket post is being created. Try again in a moment.' }, 200);
    return c.json<UiResponse>(
      { showToast: result.created ? undefined : 'The rocket post already exists. Opening it.', navigateTo: `https://reddit.com/comments/${result.postId}` },
      200
    );
  } catch (error) {
    console.error(`Error creating rocket status post: ${error}`);
    return c.json<UiResponse>({ showToast: 'Failed to create the rocket post' }, 400);
  }
});

/** Moderator menu (testing): set current mission items to 500 and run completion/advance. */
menu.post('/mission-simulate', async (c) => {
  try {
    if (!(await isModerator())) {
      return c.json<UiResponse>({ showToast: 'You must be a subreddit moderator to perform this action.' }, 403);
    }
    const result = await simulateMissionComplete();
    if (!result.postId) return c.json<UiResponse>({ showToast: 'Could not advance to the next mission.' }, 400);
    return c.json<UiResponse>(
      {
        showToast: `Mission ${result.previousMission} filled to 500. Mission ${result.mission} is live!`,
        navigateTo: `https://reddit.com/comments/${result.postId}`,
      },
      200
    );
  } catch (error) {
    console.error(`Error simulating mission completion: ${error}`);
    return c.json<UiResponse>({ showToast: 'Failed to simulate mission completion' }, 400);
  }
});

/** Moderator menu: a one-line summary of today's daily. Full history is in the 📊 panel in any daily post. */
menu.post('/stats', async (c) => {
  try {
    if (!(await isModerator())) {
      return c.json<UiResponse>({ showToast: 'You must be a subreddit moderator to perform this action.' }, 403);
    }
    const [[today], totals] = await Promise.all([getDailyStats(1), getTotals()]);
    const all = `All-time: ${totals.solved.toLocaleString()} solves (${totals.atPar.toLocaleString()} at par).`;
    if (!today) return c.json<UiResponse>({ showToast: `No daily posted yet today. ${all}` }, 200);
    const rate = today.solveRate === null ? '' : ` (${Math.round(today.solveRate * 100)}%)`;
    return c.json<UiResponse>(
      {
        showToast: `Daily #${today.number ?? '?'} · par ${today.par}: ${today.solved} solved of ${today.players} players${rate}, ${today.atPar} at par. ${all}`,
      },
      200
    );
  } catch (error) {
    console.error(`Error reading stats: ${error}`);
    return c.json<UiResponse>({ showToast: 'Could not load stats right now' }, 400);
  }
});
