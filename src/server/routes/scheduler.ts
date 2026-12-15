import { Hono } from 'hono';
import { createDailyPost } from '../core/post';
import { advanceDailyPipeline } from '../core/dailyPipeline';
import { advanceMissionIfComplete, launchIfDue } from '../core/rocket';

export const scheduler = new Hono();

scheduler.post('/daily-post', async (c) => {
  try {
    const result = await createDailyPost();
    return c.json({ status: 'success', ...result }, 200);
  } catch (error) {
    console.error(`Error running daily post scheduler: ${error}`);
    return c.json({ error: String(error) }, 500);
  }
});

/** Daily at the launch hour (rocket.ts LAUNCH_HOUR_UTC): launch the rocket if its tank is full, and advance if complete. */
scheduler.post('/rocket-launch', async (c) => {
  try {
    const launchPostId = await launchIfDue();
    const missionAdvance = await advanceMissionIfComplete();
    return c.json({ status: 'success', launchPostId, missionAdvance }, 200);
  } catch (error) {
    console.error(`Rocket launch failed, the hourly job will retry: ${error}`);
    return c.json({ error: String(error) }, 500);
  }
});

/** Runs hourly: pre-generates the next days' dailies so midnight never waits on the generator. */
scheduler.post('/daily-pipeline', async (c) => {
  try {
    // A full rocket launches at its launch hour; a failed launch is retried the next hour.
    const launchPostId = await launchIfDue().catch((err: unknown) => {
      console.error('Rocket launch failed, retrying next hour:', err);
      return null;
    });
    const missionAdvance = await advanceMissionIfComplete().catch((err: unknown) => {
      console.error('Mission advance failed, retrying next hour:', err);
      return null;
    });
    const ready = await advanceDailyPipeline(12000);
    return c.json({ status: 'success', ready, launchPostId, missionAdvance }, 200);
  } catch (error) {
    console.error(`Error running daily puzzle pipeline: ${error}`);
    return c.json({ error: String(error) }, 500);
  }
});
