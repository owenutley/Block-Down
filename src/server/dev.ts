import { reddit, redis, context } from '@devvit/web/server';

/**
 * Check if the current user is a moderator of the current subreddit.
 * Uses the Reddit API to verify moderator status rather than hardcoded usernames.
 */
export const isModerator = async (): Promise<boolean> => {
  try {
    const username = await reddit.getCurrentUsername();
    if (!username) return false;

    const subredditName = context.subredditName;
    if (!subredditName) return false;

    const modsListing = reddit.getModerators({ subredditName, username });
    const mods = await modsListing.all();
    return mods.some(
      (mod) => mod.username.toLowerCase() === username.toLowerCase()
    );
  } catch (error) {
    console.error('Error checking moderator status:', error);
    return false;
  }
};

/** Moderator check cached for an hour, for requests made on every game open. */
export const isModeratorCached = async (username: string | undefined): Promise<boolean> => {
  if (!username || !context.subredditName) return false;
  const key = `mod_check:${context.subredditName}:${username.toLowerCase()}`;
  const cached = await redis.get(key);
  if (cached) return cached === '1';
  const isMod = await isModerator();
  await redis.set(key, isMod ? '1' : '0');
  await redis.expire(key, 60 * 60);
  return isMod;
};
