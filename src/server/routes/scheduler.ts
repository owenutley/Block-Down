import { Hono } from 'hono';
import { createDailyPost } from '../core/post';
import { advanceDailyPipeline } from '../core/dailyPipeline';

export const scheduler = new Hono();

scheduler.post('/daily-post', async (c) => {
  try {
    await createDailyPost();
    return c.json({ status: 'success' }, 200);
  } catch (error) {
    console.error(`Error running daily post scheduler: ${error}`);
    return c.json({ error: String(error) }, 500);
  }
});



/**
 * Runs every few minutes: pre-generates the next days' daily puzzles in short slices
 * (hard puzzles need ~1 minute of generator time in total).
 */
scheduler.post('/daily-pipeline', async (c) => {
  try {
    const ready = await advanceDailyPipeline(12000);
    return c.json({ status: 'success', ready }, 200);
  } catch (error) {
    console.error(`Error running daily puzzle pipeline: ${error}`);
    return c.json({ error: String(error) }, 500);
  }
});
