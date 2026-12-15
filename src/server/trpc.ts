import { initTRPC, TRPCError } from '@trpc/server';
import { context, reddit, redis } from '@devvit/web/server';
import { z } from 'zod';
import { transformer } from '../shared/transformer';
import type { Context } from './context';
import { ANALYTICS_EVENTS, type LaunchMove } from '../shared/types';
import { calculateStars, replayLaunches } from '../shared/launchRules';
import { getDailyLevel, utcDate } from '../shared/dailyDifficulty';
import { ensureDailyPuzzle, getLatestDailyPostId, getPuzzle, getPuzzleForPost, toPublicPuzzle, KEYS } from './core/puzzle';
import {
  UNTIMED_SECONDS,
  countSolve,
  elapsedSeconds,
  getPlayerEntry,
  getRankedCount,
  getSolveCount,
  getTopEntries,
  markRunStart,
  recordRankedSolve,
} from './core/leaderboard';
import { getUserStreak, recordDailyStreak, recordDistinctStats, recordPuzzleStars, refreshUserTTL } from './core/progress';
import { getLegacyAwardForPlayer, getLegacyAwardsFor } from './core/legacy';
import { recordAnalyticsEvent } from './core/analytics';
import { createCommunityPuzzlePost, SCORES_COMMENT_KEY } from './core/post';
import { getDailyStats, getStartedCount, getTotals, recordOpen, recordSolve } from './core/stats';
import { isModeratorCached } from './dev';
import { addFuel, getMissionStatus, getRocketPostKind, ROCKET_KEYS, simulateMissionComplete, type MissionStatus } from './core/rocket';
import { earnGold, getGold, getVoteView, goldArea, oreDeposits, spendGold, type GoldBalance } from './core/missionVote';

const t = initTRPC.context<Context>().create({ transformer });
export const router = t.router;
export const publicProcedure = t.procedure;

const moveSchema = z.object({ block: z.number().int().min(0).max(2), dir: z.enum(['Up', 'Down', 'Left', 'Right']) });

/** A player's first finished run on a puzzle (what the leaderboard and score comment use). */
type PlayerResult = { launches: number; seconds: number; stars: 1 | 2 | 3; revealed: boolean; ranked: boolean };
const RESULT_KEY = (puzzleId: string, user: string) => `result_v2:${puzzleId}:${user.toLowerCase()}`;
const REVEALED_KEY = (puzzleId: string, user: string) => `solution_revealed_v2:${puzzleId}:${user.toLowerCase()}`;
const RESULT_TTL_SECONDS = 60 * 60 * 24 * 30;
const RESULT_CLAIM_KEY = (puzzleId: string, user: string) => `result_claim_v2:${puzzleId}:${user.toLowerCase()}`;

/**
 * Claim the right to record a player's first result. incrBy is atomic, so when the same solve
 * arrives twice at once (a double tap, a network retry) exactly one request records it.
 */
const claimFirstResult = async (puzzleId: string, user: string): Promise<boolean> => {
  const key = RESULT_CLAIM_KEY(puzzleId, user);
  const n = await redis.incrBy(key, 1);
  await redis.expire(key, RESULT_TTL_SECONDS);
  return n === 1;
};

const getResult = async (puzzleId: string, user: string | undefined): Promise<PlayerResult | null> => {
  if (!user) return null;
  const raw = await redis.get(RESULT_KEY(puzzleId, user));
  if (!raw) return null;
  try {
    return JSON.parse(raw) as PlayerResult;
  } catch {
    return null;
  }
};

const formatTime = (sec: number) => (sec < 60 ? `${sec}s` : `${Math.floor(sec / 60)}m ${String(sec % 60).padStart(2, '0')}s`);

async function updateUserStreakFlair(username: string, streak: number): Promise<void> {
  const flairText =
    streak >= 60 ? `💠 ${streak} Day Lattice Master`
    : streak >= 30 ? `👑 ${streak} Day Streak Sovereign`
    : streak >= 14 ? `💎 ${streak} Day Streak`
    : streak >= 7 ? `⚡ ${streak} Day Streak`
    : streak >= 3 ? `🔥 ${streak} Day Streak`
    : '';
  if (!flairText || !context.subredditName) return;
  try {
    await reddit.setUserFlair({ subredditName: context.subredditName, username, text: flairText });
  } catch (err) {
    console.warn(`Failed to update user flair for ${username}:`, err);
  }
}

export const appRouter = t.router({
  daily: t.router({
    /** Splash (feed) view: light summary, no puzzle layout and no timer side effects. */
    summary: publicProcedure.query(async () => {
      const [username, lookup, missionStatus] = await Promise.all([
        reddit.getCurrentUsername(),
        getPuzzleForPost(context.postId),
        getMissionStatus(),
      ]);
      const mission = {
        number: missionStatus.mission,
        phase: missionStatus.phase,
        planetLook: missionStatus.planetLook,
        planetName: missionStatus.planetName,
      };
      if (lookup.kind !== 'puzzle') {
        return { status: lookup.kind, latestPostId: await getLatestDailyPostId(), mission } as const;
      }
      const { puzzle, number } = lookup;
      const [solves, started, result, streak] = await Promise.all([
        getSolveCount(puzzle.id),
        getStartedCount(puzzle.id),
        getResult(puzzle.id, username),
        username ? getUserStreak(username) : null,
      ]);
      return {
        status: 'ok',
        kind: puzzle.kind ?? 'daily',
        author: puzzle.author ?? null,
        title: puzzle.title ?? null,
        number,
        difficulty10: puzzle.difficulty10,
        label: getDailyLevel(puzzle.difficulty10).label,
        par: puzzle.par,
        cubes: puzzle.blocks.length,
        solves,
        started,
        isToday: puzzle.date === utcDate(),
        result,
        streak: streak?.currentStreak ?? 0,
        mission,
      } as const;
    }),
  }),

  puzzle: t.router({
    /** Game view: the puzzle (without its solution). The first open starts the player's clock. */
    open: publicProcedure.mutation(async () => {
      const [username, postLookup] = await Promise.all([reddit.getCurrentUsername(), getPuzzleForPost(context.postId)]);
      let lookup = postLookup;
      if (lookup.kind === 'retired' || (lookup.kind === 'none' && (await getRocketPostKind(context.postId)))) {
        const latestId = await getLatestDailyPostId();
        const latestLookup = latestId ? await getPuzzleForPost(latestId) : null;
        lookup =
          latestLookup?.kind === 'puzzle'
            ? latestLookup
            : { kind: 'puzzle', puzzle: await ensureDailyPuzzle(utcDate()), number: 0 };
      }
      if (lookup.kind !== 'puzzle') {
        return { status: lookup.kind, latestPostId: await getLatestDailyPostId() } as const;
      }
      const { puzzle, number } = lookup;
      const result = await getResult(puzzle.id, username);
      const now = Date.now();
      const run = username && !result ? await markRunStart(puzzle.id, username, now) : { startedAt: now, first: false };
      const startedAt = run.startedAt;
      const [streak, legacy, revealed, isModerator, rocket, rocketStatusPostId] = await Promise.all([
        username ? getUserStreak(username) : null,
        username ? getLegacyAwardForPlayer(username) : { award: null, announce: false },
        username ? redis.get(REVEALED_KEY(puzzle.id, username)) : null,
        isModeratorCached(username),
        getMissionStatus(),
        redis.get(ROCKET_KEYS.STATUS_POST),
        recordOpen(puzzle.id, run.first),
      ]);
      const gold = await getGold(goldArea(rocket), username);
      return {
        status: 'ok',
        username: username ?? null,
        puzzle: toPublicPuzzle(puzzle),
        kind: puzzle.kind ?? 'daily',
        author: puzzle.author ?? null,
        title: puzzle.title ?? null,
        number,
        label: getDailyLevel(puzzle.difficulty10).label,
        isToday: puzzle.kind !== 'community' && puzzle.date === utcDate(),
        startedAt,
        serverNow: now,
        result,
        revealed: Boolean(revealed),
        streak: streak?.currentStreak ?? 0,
        legacyAward: legacy.award,
        announceLegacyAward: legacy.announce,
        isModerator,
        rocket,
        rocketStatusPostId: rocketStatusPostId ?? null,
        gold,
      } as const;
    }),

    /**
     * Finish a run. The server replays the moves to verify the solve and count launches, and measures
     * time from the player's first open. Only the first finished run is ranked.
     */
    complete: publicProcedure
      .input(z.object({ puzzleId: z.string(), moves: z.array(moveSchema).min(1).max(500) }))
      .mutation(async ({ input }) => {
        const puzzle = await getPuzzle(input.puzzleId);
        if (!puzzle) throw new TRPCError({ code: 'NOT_FOUND', message: 'Puzzle not found' });
        const moves: LaunchMove[] = input.moves;
        const replay = replayLaunches(puzzle, moves);
        if (!replay.solved) throw new TRPCError({ code: 'BAD_REQUEST', message: 'Those launches do not solve this puzzle' });

        const launches = replay.launches;
        const stars = calculateStars(launches, puzzle.par);
        const username = await reddit.getCurrentUsername();
        if (!username) {
          const rocketStatus = await getMissionStatus();
          return { launches, par: puzzle.par, stars, seconds: null, isNew: false, ranked: false, rank: null, rankedCount: null, first: null, streak: 0, revealed: false, fuelAdded: false, rocket: rocketStatus, goldAdded: 0, gold: await getGold(goldArea(rocketStatus), undefined) };
        }

        const previous = await getResult(puzzle.id, username);
        const revealed = Boolean(await redis.get(REVEALED_KEY(puzzle.id, username)));
        const seconds = (await elapsedSeconds(puzzle.id, username)) ?? UNTIMED_SECONDS;
        let ranked = previous?.ranked ?? false;
        let streak = (await getUserStreak(username)).currentStreak;
        let fuelAdded = false;
        let rocket: MissionStatus | null = null;
        let goldAdded = 0;
        let gold: GoldBalance | null = null;

        const isNew = !previous && (await claimFirstResult(puzzle.id, username));
        if (isNew) {
          try {
            // recordRankedSolve keeps an existing entry, so a retry after a failure here can't re-rank.
            if (!revealed) await recordRankedSolve(puzzle.id, username, launches, seconds);
            ranked = !revealed;
            const result: PlayerResult = { launches, seconds, stars: revealed ? 1 : stars, revealed, ranked };
            await redis.set(RESULT_KEY(puzzle.id, username), JSON.stringify(result));
            await redis.expire(RESULT_KEY(puzzle.id, username), RESULT_TTL_SECONDS);
          } catch (err) {
            // Nothing is saved for this player yet: release the claim so their next submit can record it.
            await redis.del(RESULT_CLAIM_KEY(puzzle.id, username));
            throw err;
          }
          const isCommunity = puzzle.kind === 'community';
          await countSolve(puzzle.id);
          await recordDistinctStats(username, { targetBlocksCompleted: puzzle.targets.length, blockPushes: launches });
          if (!isCommunity) {
            await recordSolve(puzzle.id, { launches, par: puzzle.par, seconds, ranked, revealed });
          }
          // Streaks and rocket fuel count today's daily only, so replays and community puzzles don't affect them.
          if (!isCommunity && puzzle.date === utcDate()) {
            streak = (await recordDailyStreak(username)).currentStreak;
            await updateUserStreakFlair(username, streak);
            // The same rule fuels the rocket: one first solve of today's daily per player per day.
            const fuel = await addFuel(username);
            fuelAdded = fuel.added;
            rocket = fuel.status;
            // Its ore deposits are refined into area gold for the player.
            const refined = await earnGold(goldArea(fuel.status), username, oreDeposits(puzzle));
            goldAdded = refined.added;
            gold = refined.gold;
          }
        } else if (!previous) {
          // Another request is recording this player's first solve right now: answer as a replay.
          ranked = !revealed;
        }
        if (!revealed) await recordPuzzleStars(username, puzzle.id, stars);
        await refreshUserTTL(username);
        const [entry, rankedCount] = ranked
          ? await Promise.all([getPlayerEntry(puzzle.id, username), getRankedCount(puzzle.id)])
          : [null, null];
        const finalRocket = rocket ?? (await getMissionStatus());
        return {
          launches,
          par: puzzle.par,
          stars: revealed ? 1 : stars,
          seconds: previous ? previous.seconds : seconds,
          isNew,
          ranked,
          rank: entry?.rank ?? null,
          rankedCount,
          /** On a replay: the first finished run, which is the one that counts. */
          first: previous ? { launches: previous.launches, seconds: previous.seconds, stars: previous.stars } : null,
          streak,
          revealed,
          fuelAdded,
          rocket: finalRocket,
          goldAdded,
          gold: gold ?? (await getGold(goldArea(finalRocket), username)),
        };
      }),

    leaderboard: publicProcedure.input(z.object({ puzzleId: z.string() })).query(async ({ input }) => {
      const username = await reddit.getCurrentUsername();
      const [top, you, ranked, solves] = await Promise.all([
        getTopEntries(input.puzzleId, 10),
        username ? getPlayerEntry(input.puzzleId, username) : null,
        getRankedCount(input.puzzleId),
        getSolveCount(input.puzzleId),
      ]);
      const awards = await getLegacyAwardsFor(top.map((e) => e.username));
      return {
        top: top.map((e) => ({ ...e, legacyRank: awards[e.username.toLowerCase()]?.rank ?? null })),
        you,
        ranked,
        solves,
      };
    }),

    /** Reveal the par solution. Revealing before your first solve takes you off the leaderboard. */
    reveal: publicProcedure.input(z.object({ puzzleId: z.string() })).mutation(async ({ input }) => {
      const puzzle = await getPuzzle(input.puzzleId);
      if (!puzzle) throw new TRPCError({ code: 'NOT_FOUND', message: 'Puzzle not found' });
      const username = await reddit.getCurrentUsername();
      let markedRevealed = false;
      if (username && !(await getResult(puzzle.id, username))) {
        await redis.set(REVEALED_KEY(puzzle.id, username), '1');
        await redis.expire(REVEALED_KEY(puzzle.id, username), RESULT_TTL_SECONDS);
        markedRevealed = true;
      }
      return { solution: puzzle.solution, markedRevealed };
    }),

    /** Post the player's verified first result as a comment, in their name. */
    shareScore: publicProcedure
      .input(z.object({ puzzleId: z.string(), note: z.string().max(500).optional() }))
      .mutation(async ({ input }) => {
        const username = await reddit.getCurrentUsername();
        if (!username) return { success: false, reason: 'Log in to Reddit to share your score.' } as const;
        const result = await getResult(input.puzzleId, username);
        if (!result) return { success: false, reason: 'Finish the puzzle first to share your score.' } as const;
        const puzzle = await getPuzzle(input.puzzleId);
        const postId = await redis.get(KEYS.PUZZLE_POST(input.puzzleId));
        if (!puzzle || !postId) return { success: false, reason: 'Could not find the post for this puzzle.' } as const;

        const number = await redis.get(KEYS.POST_NUMBER(postId));
        const streak = (await getUserStreak(username)).currentStreak;
        const rating = result.revealed ? '💡 solved with the solution shown' : '⭐'.repeat(result.stars);
        const heading = puzzle.kind === 'community' ? (puzzle.title ?? 'Community Puzzle') : `Daily Puzzle${number ? ` #${number}` : ''}`;
        const summary =
          `**${heading}** · ${rating}\n\n` +
          `- 🚀 **${result.launches}** launches (par ${puzzle.par})\n` +
          (result.seconds < UNTIMED_SECONDS ? `- ⏱️ ${formatTime(result.seconds)}\n` : '') +
          (puzzle.kind !== 'community' && streak > 0 ? `- 🔥 ${streak}-day streak\n` : '');
        const note = input.note?.trim();
        const body = note ? `${note}\n\n---\n${summary}` : summary;

        // Notes go top-level; plain scores reply to the pinned scores comment to keep the thread tidy.
        const scoresId = await redis.get(SCORES_COMMENT_KEY(postId));
        const target = (note || !scoresId ? postId : scoresId) as `t1_${string}` | `t3_${string}`;
        try {
          const comment = await reddit.submitComment({ id: target, text: body, runAs: 'USER' });
          if (comment.authorName.toLowerCase() !== username.toLowerCase()) {
            await comment.delete();
            return { success: false, reason: 'Reddit did not allow posting on your behalf.' } as const;
          }
          return { success: true, permalink: comment.permalink } as const;
        } catch (err) {
          console.error('Failed to post score comment:', err);
          return { success: false, reason: 'Could not post your score right now.' } as const;
        }
      }),

    /** Validate, solve, and publish a player-created puzzle as a user-owned Reddit post. */
    create: publicProcedure
      .input(
        z.object({
          title: z.string().max(40),
          width: z.literal(9),
          height: z.literal(9),
          walls: z.array(z.object({ x: z.number().int(), y: z.number().int() })).max(81),
          blocks: z.array(z.object({ color: z.enum(['blue', 'yellow', 'green']), x: z.number().int(), y: z.number().int() })).min(1).max(3),
          targets: z.array(z.object({ color: z.enum(['blue', 'yellow', 'green']), x: z.number().int(), y: z.number().int() })).min(1).max(3),
        })
      )
      .mutation(async ({ input }) => {
        const username = await reddit.getCurrentUsername();
        if (!username) return { ok: false as const, reason: 'Log in to Reddit to publish a puzzle.' };
        return createCommunityPuzzlePost(username, input.title, {
          width: input.width,
          height: input.height,
          walls: input.walls,
          blocks: input.blocks,
          targets: input.targets,
        });
      }),
  }),

  rocket: t.router({
    /** The community rocket/mission, for the pinned mission post and the launch post. */
    status: publicProcedure.query(async () => {
      const [username, kind] = await Promise.all([reddit.getCurrentUsername(), getRocketPostKind(context.postId)]);
      const mission = kind?.mission;
      const [status, latestPostId, isModerator] = await Promise.all([
        getMissionStatus(mission),
        getLatestDailyPostId(),
        isModeratorCached(username),
      ]);
      const vote = await getVoteView(status, username);
      return { post: kind?.kind ?? null, status, latestPostId, vote, isModerator, serverNow: Date.now() };
    }),

    /** Moderator-only test action: set current mission progress to 500 and run completion/advance. */
    simulateComplete: publicProcedure.mutation(async () => {
      const username = await reddit.getCurrentUsername();
      if (!(await isModeratorCached(username))) {
        throw new TRPCError({ code: 'FORBIDDEN', message: 'Moderators only' });
      }
      return simulateMissionComplete();
    }),

    /** Spend area gold on a destination for the current mission. */
    vote: publicProcedure
      .input(z.object({ optionId: z.string(), amount: z.number().int().min(1) }))
      .mutation(async ({ input }) => {
        const username = await reddit.getCurrentUsername();
        const status = await getMissionStatus();
        if (!username) {
          return { ok: false as const, reason: 'Log in to Reddit to vote.', vote: await getVoteView(status, undefined) };
        }
        const res = await spendGold(status, username, input.optionId, input.amount);
        return {
          ok: res.ok,
          reason: res.ok ? undefined : res.reason,
          vote: await getVoteView(status, username),
        };
      }),

    /** Validate, solve, and publish a player-created puzzle as a user-owned Reddit post. */
    create: publicProcedure
      .input(
        z.object({
          title: z.string().max(40),
          width: z.literal(9),
          height: z.literal(9),
          walls: z.array(z.object({ x: z.number().int(), y: z.number().int() })).max(81),
          blocks: z.array(z.object({ color: z.enum(['blue', 'yellow', 'green']), x: z.number().int(), y: z.number().int() })).min(1).max(3),
          targets: z.array(z.object({ color: z.enum(['blue', 'yellow', 'green']), x: z.number().int(), y: z.number().int() })).min(1).max(3),
        })
      )
      .mutation(async ({ input }) => {
        const username = await reddit.getCurrentUsername();
        if (!username) return { ok: false as const, reason: 'Log in to Reddit to publish a puzzle.' };
        return createCommunityPuzzlePost(username, input.title, {
          width: input.width,
          height: input.height,
          walls: input.walls,
          blocks: input.blocks,
          targets: input.targets,
        });
      }),
  }),

  /** Moderator-only: how each daily is doing. */
  stats: t.router({
    daily: publicProcedure.input(z.object({ days: z.number().int().min(1).max(60).optional() }).optional()).query(async ({ input }) => {
      const username = await reddit.getCurrentUsername();
      if (!(await isModeratorCached(username))) throw new TRPCError({ code: 'FORBIDDEN', message: 'Moderators only' });
      const [rows, totals] = await Promise.all([getDailyStats(input?.days ?? 14), getTotals()]);
      return { rows, totals };
    }),
  }),

  subreddit: t.router({
    subscribe: publicProcedure.mutation(async () => {
      try {
        await reddit.subscribeToCurrentSubreddit();
      } catch (err) {
        console.warn('subscribeToCurrentSubreddit failed:', err);
      }
      const username = await reddit.getCurrentUsername();
      if (username) {
        await redis.set(`user_subscribed:${username}`, 'true');
        await refreshUserTTL(username);
      }
      return { success: true };
    }),
    isSubscribed: publicProcedure.query(async () => {
      const username = await reddit.getCurrentUsername();
      if (!username) return { subscribed: false };
      return { subscribed: (await redis.get(`user_subscribed:${username}`)) === 'true' };
    }),
  }),

  analytics: t.router({
    trackEvent: publicProcedure
      .input(z.object({ event: z.string().max(64) }))
      .mutation(async ({ input }) => {
        const username = await reddit.getCurrentUsername();
        const event = ANALYTICS_EVENTS.find((e) => e === input.event);
        if (event) await recordAnalyticsEvent(username, event);
        return { success: true };
      }),

    /** Validate, solve, and publish a player-created puzzle as a user-owned Reddit post. */
    create: publicProcedure
      .input(
        z.object({
          title: z.string().max(40),
          width: z.literal(9),
          height: z.literal(9),
          walls: z.array(z.object({ x: z.number().int(), y: z.number().int() })).max(81),
          blocks: z.array(z.object({ color: z.enum(['blue', 'yellow', 'green']), x: z.number().int(), y: z.number().int() })).min(1).max(3),
          targets: z.array(z.object({ color: z.enum(['blue', 'yellow', 'green']), x: z.number().int(), y: z.number().int() })).min(1).max(3),
        })
      )
      .mutation(async ({ input }) => {
        const username = await reddit.getCurrentUsername();
        if (!username) return { ok: false as const, reason: 'Log in to Reddit to publish a puzzle.' };
        return createCommunityPuzzlePost(username, input.title, {
          width: input.width,
          height: input.height,
          walls: input.walls,
          blocks: input.blocks,
          targets: input.targets,
        });
      }),
  }),
});

export type AppRouter = typeof appRouter;
