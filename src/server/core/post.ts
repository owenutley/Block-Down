import { redis, reddit, media } from '@devvit/web/server';
import { PREVIEW_DATA_URL } from './previewAsset';
import { KEYS, dailyPuzzleId, ensureDailyPuzzle, getPuzzle, savePuzzle } from './puzzle';
import { getTopEntries } from './leaderboard';
import { awardPodiumFinish } from './progress';
import { getDailyLevel, utcDate } from '../../shared/dailyDifficulty';
import {
  sanitizePuzzleTitle,
  solveCommunityPuzzle,
  validateCommunityDraft,
  type CommunityDraft,
} from '../../shared/communityPuzzle';
import type { Puzzle } from '../../shared/types';

const SHARE_IMAGE_CACHE_KEY = 'post_share_image_url_v6';
const LOCK_KEY = (date: string) => `daily_lock:${date}`;
const LOCK_TTL_SECONDS = 60 * 60 * 48;
export const SCORES_COMMENT_KEY = (postId: string) => `post_scores_comment:${postId}`;

const formatTime = (sec: number) => (sec < 60 ? `${sec}s` : `${Math.floor(sec / 60)}m ${String(sec % 60).padStart(2, '0')}s`);

export const getDailyPuzzleCounter = async (): Promise<number> =>
  parseInt((await redis.get(KEYS.DAILY_COUNTER)) ?? '0', 10) || 0;

/** Upload the share image to Reddit's CDN once and cache the URL. */
export const getOrUploadShareImageUrl = async (): Promise<string | undefined> => {
  try {
    const cached = await redis.get(SHARE_IMAGE_CACHE_KEY);
    if (cached) return cached;
    const uploaded = await media.upload({ url: PREVIEW_DATA_URL, type: 'image' });
    if (uploaded?.mediaUrl) {
      await redis.set(SHARE_IMAGE_CACHE_KEY, uploaded.mediaUrl);
      return uploaded.mediaUrl;
    }
  } catch (error) {
    console.error('Failed to upload share image to Reddit CDN:', error);
  }
  return undefined;
};

export type DailyPostResult = { created: boolean; postId: string | null; number: number | null };

/**
 * Post the daily for `date` (default: today, UTC), at most once per date. Scheduler retries, a
 * moderator pressing the menu item, and app install all go through this lock.
 */
export const createDailyPost = async (date = utcDate()): Promise<DailyPostResult> => {
  const existing = await redis.get(KEYS.DATE_POST(date));
  if (existing) return { created: false, postId: existing, number: null };

  // incrBy is atomic: exactly one caller sees 1 and gets to post.
  const lock = await redis.incrBy(LOCK_KEY(date), 1);
  await redis.expire(LOCK_KEY(date), LOCK_TTL_SECONDS);
  if (lock !== 1) return { created: false, postId: (await redis.get(KEYS.DATE_POST(date))) ?? null, number: null };

  let number: number | null = null;
  let postId: string | null = null;
  try {
    const puzzle = await ensureDailyPuzzle(date);
    const level = getDailyLevel(puzzle.difficulty10);
    number = await redis.incrBy(KEYS.DAILY_COUNTER, 1);
    const shareImageUrl = await getOrUploadShareImageUrl();
    const post = await reddit.submitCustomPost({
      title: `Daily Puzzle #${number} · ${level.label}`,
      styles: shareImageUrl ? { shareImageUrl } : undefined,
    });
    postId = post.id;
    // Link the post before anything else can fail: once DATE_POST is set, retries find this post
    // instead of creating a second one.
    await Promise.all([
      redis.set(KEYS.POST_PUZZLE(post.id), puzzle.id),
      redis.set(KEYS.PUZZLE_POST(puzzle.id), post.id),
      redis.set(KEYS.POST_NUMBER(post.id), String(number)),
      redis.set(KEYS.NUMBER_POST(number), post.id),
      redis.set(KEYS.DATE_POST(date), post.id),
    ]);

    try {
      await reddit.approve(post.id);
    } catch (err) {
      console.error(`Failed to approve daily post ${post.id}:`, err);
    }

    try {
      const scores = await reddit.submitComment({
        id: post.id,
        text:
          `🏆 **Scores for Daily Puzzle #${number}** · ${puzzle.difficulty10}/10 ${level.label} · par ${puzzle.par} launches\n\n` +
          `Share your result from the game and it lands here. Bug reports welcome too: say what happened and which device you're on.`,
      });
      await scores.distinguish(true);
      await redis.set(SCORES_COMMENT_KEY(post.id), scores.id);
    } catch (err) {
      console.error('Failed to post the scores comment:', err);
    }

    try {
      await finalizePreviousDailyLeaderboards(date);
    } catch (err) {
      console.error('Failed to finalize previous daily leaderboards:', err);
    }
    return { created: true, postId: post.id, number };
  } catch (err) {
    if (postId) {
      // The post exists but linking it failed. Keep the lock so a retry can't post a duplicate;
      // a moderator needs to look at it.
      console.error(`Daily ${date}: post ${postId} was created but could not be linked to its puzzle.`, err);
      throw err;
    }
    // Nothing was posted. Give back the puzzle number if nobody has taken a later one, then let
    // a later attempt (scheduler retry or the mod menu) try again.
    if (number !== null && (await getDailyPuzzleCounter()) === number) {
      await redis.incrBy(KEYS.DAILY_COUNTER, -1);
    }
    await redis.del(LOCK_KEY(date));
    throw err;
  }
};

/**
 * For each of the last 7 days before `today`: award podium places from that day's leaderboard and
 * post a winners comment, once per date.
 */
export const finalizePreviousDailyLeaderboards = async (today = utcDate()): Promise<void> => {
  const todayMs = Date.parse(`${today}T00:00:00Z`);
  for (let i = 1; i <= 7; i++) {
    const date = utcDate(0, todayMs - i * 86400000);
    const postId = await redis.get(KEYS.DATE_POST(date));
    if (!postId) continue;
    const puzzle = await getPuzzle(dailyPuzzleId(date));
    if (!puzzle) continue; // old push-rules day
    if ((await redis.incrBy(`podium_finalized:${date}`, 1)) !== 1) continue;

    const top = await getTopEntries(puzzle.id, 3);
    for (const [i2, entry] of top.entries()) await awardPodiumFinish(entry.username, (i2 + 1) as 1 | 2 | 3);

    const number = await redis.get(KEYS.POST_NUMBER(postId));
    const medals = ['🥇', '🥈', '🥉'];
    const lines = top.length
      ? top.map((e, idx) => `${medals[idx]} u/${e.username} · ${e.launches} launches · ${formatTime(e.seconds)}`).join('\n\n')
      : '_No ranked solves this time._';
    try {
      const comment = await reddit.submitComment({
        id: postId as `t3_${string}`,
        text: `### 🏆 Daily Puzzle ${number ? `#${number}` : date} winners\n\n${lines}\n\nPar was ${puzzle.par}. Today's puzzle is live now.`,
      });
      await comment.distinguish(true);
    } catch (err) {
      console.error(`Failed to post winners comment on ${postId}:`, err);
    }
  }
};

const COMMUNITY_DAILY_LIMIT = 3;
const COMMUNITY_LIMIT_KEY = (username: string, date: string) => `community_created:${username.toLowerCase()}:${date}`;

export type CreateCommunityPostResult =
  | { ok: true; postId: string; puzzleId: string; par: number }
  | { ok: false; reason: string };

/**
 * Validate, solve, and publish a player-created puzzle as a user-owned Reddit post (`runAs: 'USER'`)
 * so the author retains full ownership and can delete it anytime.
 */
export const createCommunityPuzzlePost = async (
  username: string,
  rawTitle: string,
  draft: CommunityDraft
): Promise<CreateCommunityPostResult> => {
  const checked = validateCommunityDraft(draft);
  if (!checked.ok) return checked;
  const solved = solveCommunityPuzzle(checked.normalized);
  if (!solved.ok) return solved;

  const date = utcDate();
  const limitKey = COMMUNITY_LIMIT_KEY(username, date);
  const count = await redis.incrBy(limitKey, 1);
  await redis.expire(limitKey, 60 * 60 * 48);
  if (count > COMMUNITY_DAILY_LIMIT) {
    await redis.incrBy(limitKey, -1);
    return { ok: false, reason: `You can post up to ${COMMUNITY_DAILY_LIMIT} puzzles per day.` };
  }

  const title = sanitizePuzzleTitle(rawTitle) || 'Space Drift';
  const postTitle = `Community Puzzle: ${title} · par ${solved.par}`;
  let post: Awaited<ReturnType<typeof reddit.submitCustomPost>> | null = null;
  try {
    const shareImageUrl = await getOrUploadShareImageUrl();
    post = await reddit.submitCustomPost({
      title: postTitle,
      runAs: 'USER',
      styles: shareImageUrl ? { shareImageUrl } : undefined,
    });
    if (post.authorName.toLowerCase() !== username.toLowerCase()) {
      await post.delete();
      await redis.incrBy(limitKey, -1);
      return { ok: false, reason: 'Reddit did not allow posting on your behalf.' };
    }

    const puzzleId = `community-${post.id.replace(/^t3_/, '')}`;
    const puzzle: Puzzle = {
      id: puzzleId,
      kind: 'community',
      author: username,
      title,
      rules: 'launch',
      edges: 'void',
      ports: 'catch',
      width: checked.normalized.width,
      height: checked.normalized.height,
      walls: checked.normalized.walls,
      blocks: checked.normalized.blocks,
      targets: checked.normalized.targets,
      par: solved.par,
      solution: solved.solution,
      difficulty10: Math.min(10, Math.max(1, solved.par)),
      date,
      createdAt: Date.now(),
    };
    await savePuzzle(puzzle);
    await Promise.all([redis.set(KEYS.POST_PUZZLE(post.id), puzzle.id), redis.set(KEYS.PUZZLE_POST(puzzle.id), post.id)]);

    try {
      await reddit.approve(post.id);
    } catch (err) {
      console.error(`Failed to approve community post ${post.id}:`, err);
    }
    try {
      const scores = await reddit.submitComment({
        id: post.id,
        text:
          `🏆 **Scores for ${title}** · by u/${username} · par ${solved.par} launches\n\n` +
          `Share your result from the game and it lands here.`,
      });
      await scores.distinguish(true);
      await redis.set(SCORES_COMMENT_KEY(post.id), scores.id);
    } catch (err) {
      console.error('Failed to post community scores comment:', err);
    }

    return { ok: true, postId: post.id, puzzleId: puzzle.id, par: solved.par };
  } catch (err) {
    await redis.incrBy(limitKey, -1);
    if (post) {
      try {
        await post.delete();
      } catch {
        // ignore cleanup failure
      }
    }
    console.error('Failed to create community puzzle post:', err);
    return { ok: false, reason: 'Could not publish your puzzle right now.' };
  }
};
