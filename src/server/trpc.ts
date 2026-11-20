import { initTRPC } from '@trpc/server';
import { TRPCError } from '@trpc/server';
import { transformer } from '../shared/transformer';
import { Context } from './context';
import { calculatePuzzlePar, getSolutionHeaderTitle } from '../shared/puzzle';
import { context, reddit, redis } from '@devvit/web/server';
import { countDecrement, countGet, countIncrement } from './core/count';
import { isModerator } from './dev';
import {
  getPuzzle,
  getPuzzlesByDifficulty,
  getPuzzleIdsByDifficulty,
  getAllPuzzles,
  getCurrentDailyPuzzle,
  getDailyPuzzle,
  getUpcomingPuzzles,
  getPastPuzzles,
  getPuzzleStats,
  updatePuzzleStats,
  createPuzzle,
  assignDailyPuzzle,
  addUpcomingPuzzle,
  archivePuzzle,
  initializeSamplePuzzles,
  deletePuzzle,
  clearAllPuzzles,
  clearPuzzlesByDifficulty,
  getActivePuzzle,
  setActivePuzzle,
  getLeaderboard,
  updateLeaderboard,
  getNextAvailableDailyDate,
  getPuzzleAliases,
  addCommunityPuzzle,
  getCommunityPuzzles,
  getCommunitySpotlight,
  ensureDailyEasyPuzzle,
  ensureDailyStandardPuzzle,
  assignDailyTierPuzzle,
  getDailyTierPuzzle,
  getAllDailyTiers,
  getProperDateFromPuzzleId,
  DEFAULT_FALLBACK_PUZZLE,
  KEYS,
} from './core/puzzle';
import {
  getCompletedPuzzles,
  markPuzzleCompleted,
  markPuzzleAttempted,
  getUserCurrency,
  setUserCurrency,
  awardCurrencyForPuzzle,
  isCurrentDailyPuzzle,
  hasClaimedDailyStartBonus,
  checkAndAwardDailyStartBonus,
  hasClaimedDailyShareReward,
  checkAndAwardDailyShareReward,
  refreshUserTTL,
  getUserStars,
  recordPuzzleStars,
  getUserStreak,
  recordDailyStreak,
  getUserPodiums,
  getUserDistinctStats,
  recordDistinctStats,
  getUserStreakHistory,
  UserStreakData,
} from './core/progress';
import { createDailyPost, getDailyPuzzleCounter, syncDailyPostsWithPuzzles, createUserPuzzlePost, getPostIdForPuzzle, createSlideMatchPost, createMainGamePost } from './core/post';
import { createSurveyPost, getSurveyForPost, getSurveyResults, submitSurveyVote, listAllSurveys, clearAllSurveys } from './core/survey';
import { getUserThemeStatus, purchaseTheme, setUserActiveTheme, getUserTrailStatus, purchaseTrail, setUserActiveTrail, getUserCharacterStatus, purchaseCharacter, setUserActiveCharacter, checkAndGrantCampaignRewards, grantCampaignReward, checkAndGrantStreakRewards } from './core/shop';
import { THEMES, ALL_SHAPE_IDS, ThemeId, CHARACTERS } from '../shared/themes';
import { TRAILS, TrailId } from '../shared/trails';
import { getAllThemeConfigs, updateThemeConfig, resetThemeConfig } from './core/theme';
import { getTutorialPages, saveTutorialPage, deleteTutorialPage, reorderTutorialPages, clearAllTutorialPages } from './core/howto';
import { generateScoreHash, verifyScoreComment } from './core/scoreVerification';
import { recordCommunitySolve, getCommunityVaultStatus } from './core/communityVault';
import { recordAnalyticsEvent, getAnalyticsDashboardData, resetAnalyticsData } from './core/analytics';
import {
  registerWeeklyChallengeEntry,
  canUserPublishWeeklyPuzzle,
  recordWeeklyPuzzlePlay,
  getWeeklyChallengeData,
  finalizeWeeklyChallenge,
  getUserWeeklyAwards,
  checkPendingWeeklyReward,
  claimPendingWeeklyReward,
  clearAllWeeklyChallenges,
} from './core/weeklyChallenge';
import {
  saveSlideMatchPuzzle,
  getSlideMatchPuzzle,
  getAllSlideMatchPuzzles,
  deleteSlideMatchPuzzle,
  reorderSlideMatchPuzzles,
  clearAllSlideMatchPuzzles,
  getSlideMatchCampaignData,
  recordSlideMatchWin,
  initializeSlideMatchSamples,
  getSlideMatchEndlessStats,
  recordSlideMatchEndlessRun,
  getSlideMatchLeaderboard,
  getNextScheduledSlideMatchStage,
  setNextScheduledSlideMatchStage,
} from './core/slideMatch';
import {
  getUserBookProgress,
  setDevBookPoints,
  awardBookPoints,
  DAILY_PUZZLE_BOOK_POINTS,
  DAILY_STREAK_BOOK_POINTS,
  PUZZLE_CREATED_BOOK_POINTS,
} from './core/bookProgress';
import {
  getUserStoryProgress,
  recordChamberCompletion,
  getStoryChamberPuzzle,
} from './core/story';
import { STORY_CHAPTERS, STORY_TRANSMISSIONS } from '../shared/story';
import { Puzzle, PuzzleDifficulty, SlideMatchPuzzle, DailyTier, DailyFormatVersion, DailyTierInfo } from '../shared/types';
import { getTierMeta, calculatePuzzleTier, isSixTierDaily } from '../shared/difficultyTiers';
import { z } from 'zod';

const shapeEnum = z.enum(ALL_SHAPE_IDS);
const colorEnum = z.enum([
  'red', 'blue', 'yellow', 'purple', 'green', 'orange',
  'indigo', 'cyan', 'white', 'sky', 'teal', 'cobalt',
  'emerald', 'amber', 'crimson', 'pink', 'lime', 'fuchsia', 'rose',
  'stone', 'slate', 'gray'
]);
const dailyTierEnum = z.enum([
  'very-easy',
  'easy',
  'medium',
  'hard',
  'very-hard',
  'extreme',
  'standard',
]);
const blockThemeConfigSchema = z.object({
  shape: shapeEnum,
  color: colorEnum,
});
const themeConfigSchema = z.object({
  'red-heart': blockThemeConfigSchema,
  'blue-diamond': blockThemeConfigSchema,
  'yellow-crescent': blockThemeConfigSchema,
  'purple-circle': blockThemeConfigSchema,
  'green-cross': blockThemeConfigSchema,
  'orange-square': blockThemeConfigSchema,
});

/**
 * Update user subreddit flair with current play streak
 */
async function updateUserStreakFlair(username: string, streak: number): Promise<void> {
  if (!username || username === 'Player' || streak <= 0) return;
  try {
    const subredditName = context.subredditName;
    let flairText = '';
    if (streak >= 60) {
      flairText = `💠 ${streak} Day Lattice Master`;
    } else if (streak >= 30) {
      flairText = `👑 ${streak} Day Streak Sovereign`;
    } else if (streak >= 14) {
      flairText = `💎 ${streak} Day Streak`;
    } else if (streak >= 7) {
      flairText = `⚡ ${streak} Day Streak`;
    } else if (streak >= 3) {
      flairText = `🔥 ${streak} Day Streak`;
    }
    if (!flairText) return;
    await reddit.setUserFlair({
      subredditName,
      username,
      text: flairText,
    });
  } catch (err) {
    console.warn(`Failed to update user flair for ${username}:`, err);
  }
}

/**
 * Initialization of tRPC backend
 * Should be done only once per backend!
 */
const t = initTRPC.context<Context>().create({
  transformer,
});

/**
 * Export reusable router and procedure helpers
 * that can be used throughout the router
 */
export const router = t.router;
export const publicProcedure = t.procedure;

/**
 * Moderator procedure - requires the current user to be a subreddit moderator
 */
export const moderatorProcedure = t.procedure.use(async ({ next }) => {
  const isMod = await isModerator();
  if (!isMod) {
    throw new TRPCError({
      code: 'UNAUTHORIZED',
      message: 'You must be a subreddit moderator to access this endpoint',
    });
  }
  return next();
});
export const devProcedure = moderatorProcedure;

export const appRouter = t.router({
  init: t.router({
    get: publicProcedure.query(async () => {
      const [count, username] = await Promise.all([
        countGet(),
        reddit.getCurrentUsername(),
      ]);

      return {
        count,
        postId: context.postId,
        username,
      };
    }),
  }),
  counter: t.router({
    increment: publicProcedure
      .input(z.number().optional())
      .mutation(async ({ input }) => {
        const { postId } = context;
        return {
          count: await countIncrement(input),
          postId,
          type: 'increment',
        };
      }),
    decrement: publicProcedure
      .input(z.number().optional())
      .mutation(async ({ input }) => {
        const { postId } = context;
        return {
          count: await countDecrement(input),
          postId,
          type: 'decrement',
        };
      }),
    get: publicProcedure.query(async () => {
      return await countGet();
    }),
  }),
  currency: t.router({
    get: publicProcedure.query(async () => {
      const username = await reddit.getCurrentUsername();
      if (!username) return { currency: 0, username: undefined };
      const currency = await getUserCurrency(username);
      return { currency, username };
    }),
    completeTutorial: publicProcedure.mutation(async () => {
      const username = await reddit.getCurrentUsername();
      if (!username) return { awarded: 0, newTotal: 0 };
      const alreadyCompleted = await redis.get(`tutorial:completed:${username}`);
      if (alreadyCompleted) {
        const currency = await getUserCurrency(username);
        return { awarded: 0, newTotal: currency };
      }
      await redis.set(`tutorial:completed:${username}`, 'true');
      const current = await getUserCurrency(username);
      const newTotal = current + 50;
      await setUserCurrency(username, newTotal);
      return { awarded: 50, newTotal };
    }),
  }),
  podiums: t.router({
    get: publicProcedure
      .input(z.object({ username: z.string().optional() }).optional())
      .query(async ({ input }) => {
        const targetUsername = input?.username || (await reddit.getCurrentUsername());
        if (!targetUsername) return { firstPlace: 0, secondPlace: 0, thirdPlace: 0 };
        return await getUserPodiums(targetUsername);
      }),
  }),
  profile: t.router({
    getStats: publicProcedure
      .input(z.object({ username: z.string().optional() }).optional())
      .query(async ({ input }) => {
        const currentLoggedInUser = await reddit.getCurrentUsername();
        const username = input?.username || currentLoggedInUser;
        if (!username || username === 'Player') {
          return {
            username: username || 'Player',
            currentStreak: 0,
            maxStreak: 0,
            freezesUsedIn30Days: 0,
            availableFreezes: 3,
            distinctStats: {
              totalPuzzlesSolved: 0,
              totalTargetBlocksCompleted: 0,
              totalBlockPushes: 0,
              totalPieceMoves: 0,
              totalStarsEarned: 0,
            },
            puzzlesCreated: 0,
            podiums: { firstPlace: 0, secondPlace: 0, thirdPlace: 0 },
            currency: 0,
            streakHistory: [],
            weeklyAwards: {
              totalAwards: 0,
              trophies: { firstPlace: 0, secondPlace: 0, thirdPlace: 0 },
              totalShardsEarned: 0,
              history: [],
            },
            totalDailyPuzzles: 1,
          };
        }

        const [streak, distinctStats, podiums, currency, streakHistory, communityPuzzles, weeklyAwards, totalDailyPuzzles] = await Promise.all([
          getUserStreak(username),
          getUserDistinctStats(username),
          getUserPodiums(username),
          getUserCurrency(username),
          getUserStreakHistory(username, 60),
          getCommunityPuzzles(),
          getUserWeeklyAwards(username),
          getDailyPuzzleCounter(),
        ]);

        const userCreatedCount = communityPuzzles.filter((p) => p.author === username).length;

        return {
          username,
          currentStreak: streak.currentStreak,
          maxStreak: streak.maxStreak,
          freezesUsedIn30Days: streak.freezesUsedIn30Days,
          availableFreezes: streak.availableFreezes,
          distinctStats,
          puzzlesCreated: userCreatedCount,
          podiums,
          currency,
          streakHistory,
          weeklyAwards,
          totalDailyPuzzles: totalDailyPuzzles || 1,
        };
      }),
  }),
  puzzle: t.router({
    /**
     * Get the puzzle and number associated with the current custom post
     */
    getForPost: publicProcedure
      .input(
        z.object({
          dailyNumber: z.number().optional(),
          isPlayMode: z.boolean().optional(),
          tier: dailyTierEnum.optional(),
        }).optional()
      )
      .query(async ({ input }) => {
        const { postId } = context;
        const username = await reddit.getCurrentUsername();
        const isMod = await isModerator();
        const sanitizePuzzleMoves = (p: Puzzle | null): Puzzle | null => {
          if (!p) return null;
          const par = typeof p.par === 'number' && p.par > 0 ? p.par : calculatePuzzlePar(p);
          const previewCount = typeof p.splashMovesCount === 'number' && p.splashMovesCount > 0 ? p.splashMovesCount : 3;
          const movesSource = (p.playerMoves && p.playerMoves.length > 0)
            ? p.playerMoves
            : (p.solutionMoves && p.solutionMoves.length > 0)
              ? p.solutionMoves
              : [];
          const previewMoves = movesSource.length > 0 ? movesSource.slice(0, previewCount) : undefined;
          if (isMod) {
            return {
              ...p,
              par,
              playerMoves: previewMoves,
            };
          }
          return {
            ...p,
            par,
            playerMoves: previewMoves,
            solutionMoves: undefined,
          };
        };

        let selectedTier: DailyTier = 'very-easy';
        if (input?.tier) {
          selectedTier = input.tier;
          if (username) {
            await redis.set(`user_selected_tier:${username}`, selectedTier);
          }
        } else if (username) {
          const storedTier = await redis.get(`user_selected_tier:${username}`);
          const parsedTier = dailyTierEnum.safeParse(storedTier);
          if (parsedTier.success) {
            selectedTier = parsedTier.data;
          } else if (storedTier === 'standard') {
            selectedTier = 'standard';
          }
        }

        const resolveIsSlideMatchPost = async (): Promise<boolean> => {
          if (!postId) return false;
          const isSlideMatchFlag = await redis.get(`slidematch_post:${postId}`);
          if (isSlideMatchFlag === 'true') {
            return true;
          }
          const postObj = await reddit.getPostById(postId).catch(() => null);
          if (postObj) {
            const title = postObj.title?.trim().toLowerCase() || '';
            if (
              title.includes('slide match') ||
              title.includes('speed runner') ||
              title.includes('speed rush') ||
              title.includes('endless runner')
            ) {
              await redis.set(`slidematch_post:${postId}`, 'true');
              return true;
            }
          }
          return false;
        };

        const isSlideMatchPost = await resolveIsSlideMatchPost();

        const resolveIsMainAppPost = async (p: Puzzle | null, nVal: number): Promise<boolean> => {
          if (isSlideMatchPost) {
            return false;
          }

          if (input?.dailyNumber !== undefined) {
            return false;
          }

          if (postId) {
            const rawPostId = postId.replace(/^t3_/, '');
            const activeMainId = await redis.get('active_main_game_post_id');
            if (activeMainId && (postId === activeMainId || rawPostId === activeMainId.replace(/^t3_/, ''))) {
              return true;
            }

            const isMainAppFlag =
              (await redis.get(`main_game_post:${postId}`)) ||
              (await redis.get(`main_game_post:t3_${rawPostId}`)) ||
              (await redis.get(`main_game_post:${rawPostId}`)) ||
              (await redis.get(`main_app_post:${postId}`)) ||
              (await redis.get(`main_app_post:t3_${rawPostId}`)) ||
              (await redis.get(`main_app_post:${rawPostId}`));
            if (isMainAppFlag === 'true') {
              return true;
            }

            const postObj = await reddit.getPostById(postId).catch(() => null);
            if (postObj) {
              const title = postObj.title?.trim().toLowerCase() || '';
              const flair = (postObj as { linkFlair?: { text?: string } })?.linkFlair?.text?.trim().toLowerCase() || '';
              if (
                flair === 'player challenge' ||
                title.includes('daily puzzle') ||
                title.includes('slide match') ||
                title.includes('speed runner') ||
                title.includes('speed rush')
              ) {
                return false;
              }
              const normalized = title.replace(/[\s-_]/g, '');
              if (normalized === 'blockdown' || title === 'block-down' || title === 'block down') {
                // Self-heal: persist the main app post flag so future requests skip reddit API
                await redis.set(`main_app_post:${postId}`, 'true');
                await redis.set(`main_app_post:t3_${rawPostId}`, 'true');
                await redis.set(`main_app_post:${rawPostId}`, 'true');
                return true;
              }
              return false;
            }
          }

          if (p) {
            const isPlayerChallenge =
              p.difficulty === 'custom' ||
              Boolean(p.author && p.author !== 'system' && p.author !== 'admin');
            if (isPlayerChallenge) {
              return false;
            }
          }

          if (nVal > 0 && p?.difficulty === 'daily') {
            return false;
          }

          return false;
        };

        // 1. Direct Post Mapping: Check if the current post is mapped directly to a custom or specific puzzle
        if (postId && input?.dailyNumber === undefined) {
          const rawPostId = postId.replace(/^t3_/, '');
          let directMappedPuzzleId =
            (await redis.get(`post_puzzle:${postId}`)) ||
            (await redis.get(`post_puzzle:t3_${rawPostId}`)) ||
            (await redis.get(`post_puzzle:${rawPostId}`));

          // Self-heal: If direct key missed, search community puzzles for matching postId
          if (!directMappedPuzzleId) {
            const communityPuzzles = await getCommunityPuzzles();
            const matchingPuzzle = communityPuzzles.find((p) => {
              if (!p.postId) return false;
              const pRaw = p.postId.replace(/^t3_/, '');
              return p.postId === postId || pRaw === rawPostId || p.postId === `t3_${rawPostId}`;
            });
            if (matchingPuzzle) {
              directMappedPuzzleId = matchingPuzzle.id;
            }
          }

          // Self-heal via Reddit post metadata: If still not found, check Reddit post title and author
          if (!directMappedPuzzleId) {
            const postObj = await reddit.getPostById(postId).catch(() => null);
            if (postObj) {
              const pTitle = postObj.title?.trim().toLowerCase() || '';
              const pFlair = (postObj as { linkFlair?: { text?: string } })?.linkFlair?.text?.trim().toLowerCase() || '';
              const isPlayerPost =
                pFlair === 'player challenge' ||
                pTitle === 'player made puzzle' ||
                pTitle.includes('player made') ||
                pTitle.includes('custom');

              if (isPlayerPost) {
                const author = postObj.authorName;
                const normalizedAuthor = author ? (author.startsWith('u/') ? author : `u/${author}`) : '';
                const communityPuzzles = await getCommunityPuzzles();
                const authorMatch = communityPuzzles.find((p) =>
                  Boolean(
                    p.author &&
                    normalizedAuthor &&
                    (p.author === normalizedAuthor || p.author.toLowerCase() === normalizedAuthor.toLowerCase())
                  )
                );
                if (authorMatch) {
                  directMappedPuzzleId = authorMatch.id;
                  authorMatch.postId = postId;
                  await createPuzzle(authorMatch);
                }
              }
            }
          }

          if (directMappedPuzzleId) {
            // Self-heal: If directMappedPuzzleId mistakenly points to an easy companion puzzle, resolve the real standard puzzle!
            if (directMappedPuzzleId.startsWith('daily-easy-')) {
              const dateStr = getProperDateFromPuzzleId(directMappedPuzzleId);
              const companionEasyId = directMappedPuzzleId;
              let realStandardId = dateStr
                ? await redis.get(KEYS.DAILY_TIER_PUZZLE(dateStr, 'standard'))
                : null;
              if (!realStandardId && dateStr) {
                const stdCandidate = await getPuzzle(`daily-${dateStr}`);
                if (stdCandidate && !stdCandidate.id.includes('easy')) {
                  realStandardId = stdCandidate.id;
                }
              }
              if (!realStandardId && dateStr) {
                const autoStd = await ensureDailyStandardPuzzle(dateStr);
                realStandardId = autoStd.id;
              }
              if (realStandardId && realStandardId !== companionEasyId) {
                directMappedPuzzleId = realStandardId;
                await redis.set(`post_puzzle:${postId}`, realStandardId);
                await redis.set(`post_puzzle:t3_${rawPostId}`, realStandardId);
                await redis.set(`post_puzzle:${rawPostId}`, realStandardId);
                await redis.set(`post_puzzle_easy:${postId}`, companionEasyId);
              }
            }

            await redis.set(`puzzle_post:${directMappedPuzzleId}`, postId);
            await redis.set(`post_puzzle:${postId}`, directMappedPuzzleId);
            await redis.set(`post_puzzle:t3_${rawPostId}`, directMappedPuzzleId);
            await redis.set(`post_puzzle:${rawPostId}`, directMappedPuzzleId);
            const directPuzzle = await getPuzzle(directMappedPuzzleId);
            if (directPuzzle) {
              const storedNum =
                (await redis.get(`post_number:${postId}`)) ||
                (await redis.get(`post_number:t3_${rawPostId}`)) ||
                (await redis.get(`post_number:${rawPostId}`));
              const numVal = storedNum ? parseInt(storedNum, 10) : 0;
              const dailyNum = await getDailyPuzzleCounter();

              // Check if companion easy puzzle is mapped
              let easyPuzzle: Puzzle | null = null;
              if (directPuzzle.difficulty === 'daily' || numVal > 0) {
                const easyMappedId = await redis.get(`post_puzzle_easy:${postId}`);
                if (easyMappedId) {
                  easyPuzzle = await getPuzzle(easyMappedId);
                }
                if (!easyPuzzle) {
                  const dateStr = getProperDateFromPuzzleId(directPuzzle.id);
                  if (dateStr) {
                    easyPuzzle = await ensureDailyEasyPuzzle(dateStr, numVal);
                    if (easyPuzzle) {
                      await redis.set(`post_puzzle_easy:${postId}`, easyPuzzle.id);
                    }
                  }
                }
              }

              const [prevPostId, nextPostId] = numVal > 0
                ? await Promise.all([
                  redis.get(`number_post:${numVal - 1}`),
                  redis.get(`number_post:${numVal + 1}`),
                ])
                : [null, null];

              const [completedPuzzles, streak]: [string[], UserStreakData] = username
                ? await Promise.all([getCompletedPuzzles(username), getUserStreak(username)])
                : [[], { currentStreak: 0, maxStreak: 0, lastSolvedDate: null, freezesUsedIn30Days: 0, availableFreezes: 3, recentFreezeDates: [] }];

              const targetDateStr = getProperDateFromPuzzleId(directMappedPuzzleId) || new Date().toISOString().split('T')[0] || '';
              const formatFromPost = postId ? await redis.get(`post_format_version:${postId}`) : null;
              const formatFromDate = targetDateStr ? await redis.get(`daily_format_version:${targetDateStr}`) : null;
              const isSingleDaily = formatFromPost === 'single_daily' || formatFromDate === 'single_daily';
              const isSixTier = !isSingleDaily && isSixTierDaily(numVal, formatFromPost || formatFromDate);
              const dailyFormat: DailyFormatVersion = isSingleDaily ? 'single_daily' : (isSixTier ? 'v2_six_tier' : 'v1_two_tier');
              const postDifficulty = (postId ? await redis.get(`post_difficulty:${postId}`) : null)
                || (targetDateStr ? await redis.get(`daily_difficulty:${targetDateStr}`) : null)
                || 'medium';
              const difficulty: 'medium' | 'hard' = postDifficulty === 'hard' ? 'hard' : 'medium';

              const allDailyTiers: DailyTierInfo[] = isSixTier
                ? await getAllDailyTiers(targetDateStr, completedPuzzles)
                : [];

              let activePuzzle = directPuzzle;
              if (isSingleDaily) {
                activePuzzle = directPuzzle;
              } else if (isSixTier) {
                const matchingTier = allDailyTiers.find((t) => t.tier === selectedTier);
                if (matchingTier) {
                  const tierPuz = await getPuzzle(matchingTier.puzzleId);
                  if (tierPuz) activePuzzle = tierPuz;
                }
              } else if ((selectedTier === 'easy' || selectedTier === 'very-easy') && easyPuzzle) {
                activePuzzle = easyPuzzle;
              }

              const [stats, leaderboard, isCurrentDaily, claimedStartBonus, claimedShareReward] = await Promise.all([
                getPuzzleStats(activePuzzle.id),
                getLeaderboard(activePuzzle.id),
                isCurrentDailyPuzzle(activePuzzle.id),
                username ? hasClaimedDailyStartBonus(username) : false,
                username ? hasClaimedDailyShareReward(username) : false,
              ]);
              const topLeader = leaderboard && leaderboard.length > 0 ? leaderboard[0] : null;

              const isMainAppPost = await resolveIsMainAppPost(directPuzzle, numVal);

              return {
                puzzle: sanitizePuzzleMoves(activePuzzle),
                tier: selectedTier,
                difficulty,
                tiers: isSingleDaily ? undefined : (easyPuzzle ? {
                  easy: {
                    tier: 'easy' as const,
                    puzzleId: easyPuzzle.id,
                    name: easyPuzzle.name || 'Warm-Up',
                    par: easyPuzzle.par,
                    blocksCount: easyPuzzle.blocks.length,
                    completed: completedPuzzles.includes(easyPuzzle.id),
                  },
                  standard: {
                    tier: 'standard' as const,
                    puzzleId: directPuzzle.id,
                    name: directPuzzle.name || 'Daily Challenge',
                    par: directPuzzle.par,
                    blocksCount: directPuzzle.blocks.length,
                    completed: completedPuzzles.includes(directPuzzle.id),
                  },
                } : undefined),
                dailyFormat,
                allTiers: isSixTier ? allDailyTiers : undefined,
                easyPuzzle: isSingleDaily ? null : (easyPuzzle ? sanitizePuzzleMoves(easyPuzzle) : null),
                standardPuzzle: sanitizePuzzleMoves(directPuzzle),
                number: numVal,
                fromPost: true,
                isMainAppPost,
                isSlideMatchPost,
                prevPostId: prevPostId || null,
                nextPostId: nextPostId || null,
                maxDailyNumber: dailyNum || 1,
                isCompleted: completedPuzzles.includes(activePuzzle.id),
                totalCompletions: stats?.totalCompletions || 0,
                totalAttempts: Math.max(stats?.totalAttempts || 0, stats?.totalCompletions || 0),
                streak,
                topLeader: topLeader ? {
                  username: topLeader.username,
                  score: topLeader.score,
                  solveTime: topLeader.solveTime,
                  moveCount: topLeader.moveCount,
                } : null,
                isCurrentDaily,
                hasClaimedDailyStartBonus: claimedStartBonus,
                hasClaimedDailyShareReward: claimedShareReward,
              };
            }
          }
        }

        let number: number | null = null;

        if (input?.dailyNumber !== undefined) {
          number = input.dailyNumber;
          if (username) {
            await redis.set(`user_selected_daily:${username}`, number.toString());
          }
        } else if (input?.isPlayMode && username) {
          const storedSelected = await redis.get(`user_selected_daily:${username}`);
          if (storedSelected) {
            number = parseInt(storedSelected, 10);
          }
        }

        // If still no number resolved, check from the postId
        if (number === null && postId) {
          const rawPostId = postId.replace(/^t3_/, '');
          const storedNum =
            (await redis.get(`post_number:${postId}`)) ||
            (await redis.get(`post_number:t3_${rawPostId}`)) ||
            (await redis.get(`post_number:${rawPostId}`));
          if (storedNum) {
            number = parseInt(storedNum, 10);
          } else {
            const postObj = await reddit.getPostById(postId).catch(() => null);
            if (postObj?.title) {
              const match = postObj.title.match(/Daily Puzzle #(\d+)/i);
              if (match && match[1]) {
                number = parseInt(match[1], 10);
                await redis.set(`post_number:${postId}`, String(number));
                await redis.set(`post_number:t3_${rawPostId}`, String(number));
                await redis.set(`post_number:${rawPostId}`, String(number));
              }
            }
          }
        }

        // If it's a fresh load of the splash (no input at all), clear the selection
        if (input === undefined && username) {
          await redis.del(`user_selected_daily:${username}`);
        }

        const dailyNum = await getDailyPuzzleCounter();
        const numVal = number !== null ? number : postId ? 0 : (dailyNum || 1);
        const [prevPostId, nextPostId] = numVal > 0
          ? await Promise.all([
            redis.get(`number_post:${numVal - 1}`),
            redis.get(`number_post:${numVal + 1}`),
          ])
          : [null, null];

        let puzzle: Puzzle | null = null;

        // 2. Check mapped daily post puzzle
        const mappedPostId = numVal > 0 ? await redis.get(`number_post:${numVal}`) : null;
        let mappedPuzzleId: string | null = null;
        if (mappedPostId) {
          const rawMappedId = mappedPostId.replace(/^t3_/, '');
          mappedPuzzleId =
            (await redis.get(`post_puzzle:${mappedPostId}`)) ||
            (await redis.get(`post_puzzle:t3_${rawMappedId}`)) ||
            (await redis.get(`post_puzzle:${rawMappedId}`)) ||
            null;
        } else if (postId) {
          const rawPostId = postId.replace(/^t3_/, '');
          mappedPuzzleId =
            (await redis.get(`post_puzzle:${postId}`)) ||
            (await redis.get(`post_puzzle:t3_${rawPostId}`)) ||
            (await redis.get(`post_puzzle:${rawPostId}`)) ||
            null;
        }

        if (mappedPuzzleId) {
          // Self-heal: If mappedPuzzleId mistakenly points to an easy companion puzzle, resolve the real standard puzzle!
          if (mappedPuzzleId.startsWith('daily-easy-')) {
            const dateStr = getProperDateFromPuzzleId(mappedPuzzleId);
            let realStandardId = dateStr
              ? await redis.get(KEYS.DAILY_TIER_PUZZLE(dateStr, 'standard'))
              : null;
            if (!realStandardId && dateStr) {
              const stdCandidate = await getPuzzle(`daily-${dateStr}`);
              if (stdCandidate && !stdCandidate.id.includes('easy')) {
                realStandardId = stdCandidate.id;
              }
            }
            if (!realStandardId && dateStr) {
              const autoStd = await ensureDailyStandardPuzzle(dateStr);
              realStandardId = autoStd.id;
            }
            if (realStandardId) {
              mappedPuzzleId = realStandardId;
            }
          }
          puzzle = await getPuzzle(mappedPuzzleId);
        }

        // Fallback: auto-generate standard puzzle for daily post number if not yet created
        if (!puzzle && numVal > 0) {
          const dateStr = mappedPostId ? await redis.get(`post_date:${mappedPostId}`) : null;
          const targetDate = dateStr || new Date().toISOString().split('T')[0] || '';
          if (targetDate) {
            puzzle = await ensureDailyStandardPuzzle(targetDate, numVal);
          }
        }

        // Fallback for custom/community post without mapping
        if (!puzzle && postId) {
          const isMainApp = await resolveIsMainAppPost(null, numVal);
          if (!isMainApp) {
            const communityPuzzles = await getCommunityPuzzles();
            if (communityPuzzles.length > 0 && communityPuzzles[0]) {
              puzzle = communityPuzzles[0];
            }
          }
        }

        // Absolute fallback to tutorial-1
        if (!puzzle) {
          puzzle = await getPuzzle('tutorial-1');
        }

        // Guaranteed non-null fallback puzzle
        if (!puzzle) {
          puzzle = DEFAULT_FALLBACK_PUZZLE;
        }

        // Companion easy puzzle resolution
        let easyPuzzle: Puzzle | null = null;
        if (puzzle.difficulty === 'daily' || numVal > 0) {
          if (mappedPostId) {
            const easyId = await redis.get(`post_puzzle_easy:${mappedPostId}`);
            if (easyId) easyPuzzle = await getPuzzle(easyId);
          } else if (postId) {
            const easyId = await redis.get(`post_puzzle_easy:${postId}`);
            if (easyId) easyPuzzle = await getPuzzle(easyId);
          }
          if (!easyPuzzle) {
            const dateStr = getProperDateFromPuzzleId(puzzle.id);
            if (dateStr) {
              easyPuzzle = await ensureDailyEasyPuzzle(dateStr, numVal);
            }
          }
        }

        const [completedPuzzles, streak]: [string[], UserStreakData] = username
          ? await Promise.all([
            getCompletedPuzzles(username),
            getUserStreak(username),
          ])
          : [[], { currentStreak: 0, maxStreak: 0, lastSolvedDate: null, freezesUsedIn30Days: 0, availableFreezes: 3, recentFreezeDates: [] }];

        const targetDateStr = (puzzle ? getProperDateFromPuzzleId(puzzle.id) : null) || new Date().toISOString().split('T')[0] || '';
        const formatFromPost = postId ? await redis.get(`post_format_version:${postId}`) : null;
        const formatFromDate = targetDateStr ? await redis.get(`daily_format_version:${targetDateStr}`) : null;
        const isSingleDaily = formatFromPost === 'single_daily' || formatFromDate === 'single_daily';
        const isSixTier = !isSingleDaily && isSixTierDaily(numVal, formatFromPost || formatFromDate);
        const dailyFormat: DailyFormatVersion = isSingleDaily ? 'single_daily' : (isSixTier ? 'v2_six_tier' : 'v1_two_tier');
        const postDifficulty = (postId ? await redis.get(`post_difficulty:${postId}`) : null)
          || (targetDateStr ? await redis.get(`daily_difficulty:${targetDateStr}`) : null)
          || 'medium';
        const difficulty: 'medium' | 'hard' = postDifficulty === 'hard' ? 'hard' : 'medium';

        const allDailyTiers: DailyTierInfo[] = isSixTier
          ? await getAllDailyTiers(targetDateStr, completedPuzzles)
          : [];

        let activePuzzle = puzzle;
        if (isSingleDaily) {
          activePuzzle = puzzle;
        } else if (isSixTier && selectedTier !== 'easy' && selectedTier !== 'standard') {
          const matchingTier = allDailyTiers.find((t) => t.tier === selectedTier);
          if (matchingTier) {
            const tierPuz = await getPuzzle(matchingTier.puzzleId);
            if (tierPuz) activePuzzle = tierPuz;
          }
        } else if (selectedTier === 'easy' && easyPuzzle) {
          activePuzzle = easyPuzzle;
        }

        const [stats, leaderboard, isCurrentDaily, claimedStartBonus, claimedShareReward] = await Promise.all([
          getPuzzleStats(activePuzzle.id),
          getLeaderboard(activePuzzle.id),
          isCurrentDailyPuzzle(activePuzzle.id),
          username ? hasClaimedDailyStartBonus(username) : false,
          username ? hasClaimedDailyShareReward(username) : false,
        ]);
        const topLeader = leaderboard && leaderboard.length > 0 ? leaderboard[0] : null;

        const isMainAppPost = await resolveIsMainAppPost(puzzle, numVal);
        const surveyId = postId ? await redis.get(`survey_post:${postId}`) : null;
        const isSurveyPost = Boolean(surveyId);

        return {
          puzzle: sanitizePuzzleMoves(activePuzzle),
          tier: selectedTier,
          difficulty,
          tiers: isSingleDaily ? undefined : (easyPuzzle ? {
            easy: {
              tier: 'easy' as const,
              puzzleId: easyPuzzle.id,
              name: easyPuzzle.name || 'Warm-Up',
              par: easyPuzzle.par,
              blocksCount: easyPuzzle.blocks.length,
              completed: completedPuzzles.includes(easyPuzzle.id),
            },
            standard: {
              tier: 'standard' as const,
              puzzleId: puzzle.id,
              name: puzzle.name || 'Daily Challenge',
              par: puzzle.par,
              blocksCount: puzzle.blocks.length,
              completed: completedPuzzles.includes(puzzle.id),
            },
          } : undefined),
          dailyFormat,
          allTiers: isSixTier ? allDailyTiers : undefined,
          easyPuzzle: isSingleDaily ? null : (easyPuzzle ? sanitizePuzzleMoves(easyPuzzle) : null),
          standardPuzzle: sanitizePuzzleMoves(puzzle),
          number: numVal,
          fromPost: !!postId,
          isMainAppPost,
          isMainGameScreen: isMainAppPost,
          isSlideMatchPost,
          isSurveyPost,
          surveyId: surveyId || undefined,
          prevPostId: prevPostId || null,
          nextPostId: nextPostId || null,
          maxDailyNumber: dailyNum || 1,
          isCompleted: completedPuzzles.includes(activePuzzle.id),
          totalCompletions: stats?.totalCompletions || 0,
          totalAttempts: Math.max(stats?.totalAttempts || 0, stats?.totalCompletions || 0),
          streak,
          topLeader: topLeader ? {
            username: topLeader.username,
            score: topLeader.score,
            solveTime: topLeader.solveTime,
            moveCount: topLeader.moveCount,
          } : null,
          isCurrentDaily,
          hasClaimedDailyStartBonus: claimedStartBonus,
          hasClaimedDailyShareReward: claimedShareReward,
        };
      }),

    /**
     * Get a puzzle by ID
     */
    getById: publicProcedure
      .input(z.string())
      .query(async ({ input }) => {
        return await getPuzzle(input);
      }),

    /**
     * Get active puzzle for splash or tutorial
     */
    getActive: publicProcedure
      .input(z.enum(['splash', 'tutorial']))
      .query(async ({ input }) => {
        return await getActivePuzzle(input);
      }),

    /**
     * Get all puzzles by difficulty level
     */
    getByDifficulty: publicProcedure
      .input(z.enum(['tutorial', 'daily', 'easy', 'medium', 'hard', 'splash']))
      .query(async ({ input }) => {
        return await getPuzzlesByDifficulty(input as PuzzleDifficulty);
      }),

    /**
     * Get all puzzles across all difficulties
     */
    getAll: publicProcedure.query(async () => {
      return await getAllPuzzles();
    }),

    /**
     * Get today's daily puzzle
     */
    getCurrentDaily: publicProcedure.query(async () => {
      return await getCurrentDailyPuzzle();
    }),

    /**
     * Get daily puzzle for a specific date
     */
    getDaily: publicProcedure
      .input(z.string().regex(/^\d{4}-\d{2}-\d{2}$/))
      .query(async ({ input }) => {
        return await getDailyPuzzle(input);
      }),

    /**
     * Get upcoming puzzles (Moderator only)
     */
    getUpcoming: moderatorProcedure
      .input(z.number().min(1).max(50).optional())
      .query(async ({ input }) => {
        return await getUpcomingPuzzles(input || 10);
      }),

    /**
     * Get past puzzles
     */
    getPast: publicProcedure
      .input(z.number().min(1).max(100).optional())
      .query(async ({ input }) => {
        return await getPastPuzzles(input || 30);
      }),


    /**
     * Get statistics for a puzzle
     */
    getStats: publicProcedure
      .input(z.string())
      .query(async ({ input }) => {
        return await getPuzzleStats(input);
      }),

    /**
     * Get leaderboard for a puzzle
     */
    getLeaderboard: publicProcedure
      .input(z.string())
      .query(async ({ input }) => {
        return await getLeaderboard(input);
      }),

    /**
     * Create a new puzzle (Moderator only)
     */
    create: moderatorProcedure
      .input(
        z.object({
          id: z.string(),
          name: z.string(),
          difficulty: z.enum(['tutorial', 'daily', 'easy', 'medium', 'hard']),
          width: z.number(),
          height: z.number(),
          player: z.object({ x: z.number(), y: z.number() }),
          walls: z.array(z.object({ x: z.number(), y: z.number() })),
          blocks: z.array(z.object({ id: z.string(), color: z.string(), x: z.number(), y: z.number() })),
          targets: z.array(z.object({ id: z.string(), color: z.string(), x: z.number(), y: z.number() })),
          portals: z.array(z.object({ id: z.string(), color: z.string(), x: z.number(), y: z.number(), dir: z.enum(['Up', 'Down', 'Left', 'Right']) })).optional(),
          playerMoves: z.array(z.string()).optional(),
          par: z.number().min(1).optional(),
          splashMovesCount: z.number().min(0).optional(),
        })
      )
      .mutation(async ({ input }) => {
        const puzzle: Puzzle = {
          ...input,
          createdAt: Date.now(),
        };
        await createPuzzle(puzzle);
        return puzzle;
      }),

    /**
     * Assign a puzzle as the daily puzzle (Moderator only)
     */
    assignDaily: moderatorProcedure
      .input(
        z.object({
          puzzleId: z.string(),
          date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
        })
      )
      .mutation(async ({ input }) => {
        return await assignDailyPuzzle(input.puzzleId, input.date);
      }),

    /**
     * Set user's active tier selection ('very-easy' | 'easy' | 'medium' | 'hard' | 'very-hard' | 'extreme' | 'standard')
     */
    setSelectedTier: publicProcedure
      .input(z.object({ tier: dailyTierEnum }))
      .mutation(async ({ input }) => {
        const username = await reddit.getCurrentUsername();
        if (username) {
          await redis.set(`user_selected_tier:${username}`, input.tier);
        }
        return { success: true, tier: input.tier };
      }),

    /**
     * Assign a puzzle to a specific daily tier (Moderator only)
     */
    assignDailyTier: moderatorProcedure
      .input(
        z.object({
          puzzleId: z.string(),
          tier: dailyTierEnum,
          date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
        })
      )
      .mutation(async ({ input }) => {
        return await assignDailyTierPuzzle(input.puzzleId, input.tier, input.date);
      }),

    /**
     * Get daily puzzle for a specific date and tier
     */
    getDailyTier: publicProcedure
      .input(
        z.object({
          date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
          tier: dailyTierEnum,
        })
      )
      .query(async ({ input }) => {
        return await getDailyTierPuzzle(input.date, input.tier);
      }),

    /**
     * Get past daily puzzles
     */
    getPastDailyPuzzles: publicProcedure.query(async () => {
      const allDaily = await getPuzzlesByDifficulty('daily');
      const today = new Date().toISOString().split('T')[0] || '';

      return allDaily
        .filter(p => {
          if (p.id.includes('easy')) return false;
          // ID format is expected to be daily-YYYY-MM-DD
          const parts = p.id.split('daily-');
          if (parts.length < 2) return false;
          const dateStr = parts[1] || '';
          if (!dateStr || !today) return false;
          // Keep only puzzles before today
          return dateStr < today;
        })
        .sort((a, b) => b.id.localeCompare(a.id)); // Newest past puzzles first
    }),

    /**
     * Get featured Community Puzzle of the Week for Spotlight
     */
    getCommunitySpotlight: publicProcedure.query(async () => {
      return await getCommunitySpotlight();
    }),

    /**
     * Add a puzzle to the upcoming queue (Moderator only)
     */
    addUpcoming: moderatorProcedure
      .input(z.string())
      .mutation(async ({ input }) => {
        await addUpcomingPuzzle(input);
        return { success: true };
      }),

    /**
     * Archive a puzzle to past puzzles (Moderator only)
     */
    archive: moderatorProcedure
      .input(z.string())
      .mutation(async ({ input }) => {
        await archivePuzzle(input);
        return { success: true };
      }),

    /**
     * Update puzzle statistics
     */
    updateStats: publicProcedure
      .input(
        z.object({
          puzzleId: z.string(),
          attempts: z.number().optional(),
          completions: z.number().optional(),
          scores: z.array(z.number()).optional(),
        })
      )
      .mutation(async ({ input }) => {
        await updatePuzzleStats(input.puzzleId, {
          attempts: input.attempts,
          completions: input.completions,
          scores: input.scores,
        });
        return { success: true };
      }),

    /**
     * Record a unique attempt on a puzzle
     */
    recordAttempt: publicProcedure
      .input(z.object({ puzzleId: z.string() }))
      .mutation(async ({ input }) => {
        const username = await reddit.getCurrentUsername();
        let shouldIncrement = true;
        let startBonus = 0;
        if (username) {
          shouldIncrement = await markPuzzleAttempted(username, input.puzzleId);
          const bonusRes = await checkAndAwardDailyStartBonus(username, input.puzzleId);
          if (bonusRes.awarded) {
            startBonus = bonusRes.amount;
          }
        }
        if (shouldIncrement) {
          await updatePuzzleStats(input.puzzleId, {
            attempts: 1,
          });
        }
        await recordWeeklyPuzzlePlay(input.puzzleId, false, 0, 0, username || undefined);
        return { success: true, recorded: shouldIncrement, startBonus };
      }),

    /**
     * Record a unique completion and score on a puzzle
     */
    recordCompletion: publicProcedure
      .input(
        z.object({
          puzzleId: z.string(),
          score: z.number(),
          solveTime: z.number().optional(),
          moveCount: z.number().optional(),
          stars: z.number().min(1).max(3).optional(),
        })
      )
      .mutation(async ({ input }) => {
        const { postId } = context;
        const rawUsername = await reddit.getCurrentUsername();
        const effectiveUser = rawUsername || 'Player';

        const aliases = await getPuzzleAliases(input.puzzleId);
        if (postId && !aliases.includes(postId)) {
          aliases.push(postId);
        }

        const isCustomPuzzle = input.puzzleId.startsWith('custom-');
        const result = await markPuzzleCompleted(effectiveUser, input.puzzleId, aliases);
        const isNewCompletion = result.isNew;

        await recordWeeklyPuzzlePlay(
          input.puzzleId,
          true,
          input.score,
          input.solveTime || 10000,
          rawUsername || 'Player'
        );

        let rewardedAmount = 0;
        let starReward = 0;
        let stars = input.stars || 1;
        let streakResult: {
          currentStreak: number;
          maxStreak: number;
          isNewDay: boolean;
          streakBonus: number;
          isMilestone: boolean;
          milestoneText?: string | undefined;
        } = {
          currentStreak: 0,
          maxStreak: 0,
          isNewDay: false,
          streakBonus: 0,
          isMilestone: false,
        };
        let streakRewards: Awaited<ReturnType<typeof checkAndGrantStreakRewards>> = [];

        if (rawUsername && !isCustomPuzzle) {
          const isDaily = (await isCurrentDailyPuzzle(input.puzzleId)) || input.puzzleId.startsWith('daily-');
          const puzzleObj = await getPuzzle(input.puzzleId);

          if (isNewCompletion) {
            let tierReward: number | undefined;
            if (isDaily && puzzleObj) {
              const tierMeta = getTierMeta(calculatePuzzleTier(puzzleObj));
              tierReward = tierMeta.shardsReward;
            }
            rewardedAmount = await awardCurrencyForPuzzle(rawUsername, input.puzzleId, tierReward);
          }

          // Award Lichtenberg book points for daily puzzle completion (+20 points)
          if (isDaily) {
            await awardBookPoints(rawUsername, DAILY_PUZZLE_BOOK_POINTS, `daily-puzzle:${input.puzzleId}`);
          }

          if (input.stars) {
            const starRec = await recordPuzzleStars(rawUsername, input.puzzleId, input.stars);
            starReward = starRec.starReward;
            stars = starRec.currentStars;
          }

          streakResult = await recordDailyStreak(rawUsername);
          if (streakResult.isNewDay) {
            await awardBookPoints(
              rawUsername,
              DAILY_STREAK_BOOK_POINTS,
              `daily-streak:${new Date().toISOString().slice(0, 10)}`
            );
          }

          const targetCount = puzzleObj?.targets?.length || 0;

          await recordDistinctStats(rawUsername, {
            targetBlocksCompleted: targetCount,
            blockPushes: input.score,
            pieceMoves: input.moveCount || 0,
          });

          if (streakResult.currentStreak > 0) {
            await updateUserStreakFlair(rawUsername, streakResult.currentStreak);
            streakRewards = await checkAndGrantStreakRewards(rawUsername, streakResult.currentStreak);
          }
        }

        // Update puzzle leaderboard across all puzzle key aliases
        for (const keyId of aliases) {
          await updateLeaderboard(keyId, {
            username: effectiveUser,
            score: input.score,
            solveTime: input.solveTime || 0,
            moveCount: input.moveCount || 0,
          });
        }

        // Update puzzle stats across all puzzle key aliases (only +1 completion for NEW completions)
        await updatePuzzleStats(input.puzzleId, {
          completions: isNewCompletion ? 1 : 0,
          scores: [input.score],
          times: input.solveTime ? [input.solveTime] : undefined,
          moves: input.moveCount ? [input.moveCount] : undefined,
        });

        // Contribute solve to weekly Subreddit Co-Op Community Vault
        if (isNewCompletion) {
          void recordCommunitySolve();
        }

        return {
          success: true,
          newCompletion: isNewCompletion,
          rewardedAmount: rewardedAmount + starReward + streakResult.streakBonus,
          baseReward: rewardedAmount,
          starReward,
          stars,
          streak: streakResult,
          unlockedStreakRewards: streakRewards,
          username: effectiveUser,
        };
      }),

    /**
     * Submit an authentic, verified score comment directly to the Reddit post thread
     */
    postScoreComment: publicProcedure
      .input(
        z.object({
          title: z.string(),
          puzzleId: z.string().optional(),
          puzzleNumber: z.number().optional(),
          difficulty: z.string().optional(),
          dailyTier: z.string().optional(),
          pushes: z.number(),
          par: z.number(),
          moves: z.number(),
          solveTime: z.number(),
          stars: z.number(),
          streak: z.number().optional(),
          blockOrderEmojis: z.string().optional(),
          userComment: z.string().max(500).optional(),
        })
      )
      .mutation(async ({ input }) => {
        const username = await reddit.getCurrentUsername();
        if (!username || username === 'Player') {
          return {
            success: false,
            reason: 'You must be logged into a Reddit account to share your score.',
          };
        }

        const formatTime = (sec: number) => {
          if (sec < 60) return `${sec}s`;
          const m = Math.floor(sec / 60);
          const s = sec % 60;
          return `${m}m ${s < 10 ? '0' : ''}${s}s`;
        };

        const verificationCode = generateScoreHash({
          puzzleId: input.puzzleId || 'p',
          username: username || 'anon',
          pushes: input.pushes,
          moves: input.moves,
          solveTime: input.solveTime,
          stars: input.stars,
          blockOrderEmojis: input.blockOrderEmojis,
        });

        const ratingText = input.stars === 3 ? '⭐⭐⭐ (Par Master)' : input.stars === 2 ? '⭐⭐ (Great Job)' : '⭐ (Completed)';
        const streakLine = input.streak && input.streak > 0 ? `- 🔥 **Streak**: ${input.streak} Days\n` : '';
        const blockOrderLine = input.blockOrderEmojis && input.blockOrderEmojis.trim()
          ? `- 🧩 **Block Order**: >! ${input.blockOrderEmojis.trim()} !<\n`
          : '';

        const headerTitle = getSolutionHeaderTitle({
          title: input.title,
          puzzleId: input.puzzleId,
          difficulty: input.difficulty,
          dailyTier: input.dailyTier,
        });

        const scoreSummary = `### **${headerTitle}**\n\n` +
          `**${input.title}**\n` +
          `- ⭐ **Rating**: ${ratingText}\n` +
          `- 🚀 **Pushes**: **${input.pushes}** / ${input.par} Par\n` +
          `- 👣 **Moves**: ${input.moves} steps\n` +
          `- ⏱️ **Solve Time**: ${formatTime(input.solveTime)}\n` +
          blockOrderLine +
          streakLine +
          `\n\`HASH • ${verificationCode}\``;

        const hasCustomComment = typeof input.userComment === 'string' && input.userComment.trim().length > 0;
        const commentBody = hasCustomComment
          ? `${input.userComment?.trim()}\n\n---\n${scoreSummary}`
          : scoreSummary;

        if (input.puzzleId) {
          const puzzle = await getPuzzle(input.puzzleId);
          if (
            puzzle &&
            (puzzle.difficulty === 'easy' ||
              puzzle.difficulty === 'medium' ||
              puzzle.difficulty === 'hard' ||
              puzzle.difficulty === 'tutorial')
          ) {
            return {
              success: false,
              reason: 'Campaign levels do not have Reddit comment threads to share scores to.',
            };
          }
        }

        const targetPostId = await getPostIdForPuzzle(input.puzzleId, input.puzzleNumber);
        if (!targetPostId) {
          return {
            success: false,
            reason: 'Could not find a Reddit post thread to share this puzzle score to.',
          };
        }

        let replyTargetId: string;

        if (hasCustomComment) {
          // Custom user commentary is allowed as a top-level post comment (Reddit Game Scoring rule)
          replyTargetId = targetPostId.startsWith('t3_') ? targetPostId : `t3_${targetPostId}`;
        } else {
          // Generic scoring comments MUST strictly reply to the stickied scores comment
          const scoresCommentId = await redis.get(`post_scores_comment:${targetPostId}`);

          if (scoresCommentId) {
            replyTargetId = scoresCommentId.startsWith('t1_') ? scoresCommentId : `t1_${scoresCommentId}`;
          } else {
            // No stickied scores comment found — create and distinguish one first
            try {
              const postTargetId = (targetPostId.startsWith('t3_') ? targetPostId : `t3_${targetPostId}`) as `t3_${string}`;
              const newScoresComment = await reddit.submitComment({
                id: postTargetId,
                text: `🏆 **--SCORES & DISCUSSION--**\n\nShare your level completion scores, step orders, and feedback in reply to this comment!`,
              });
              if (newScoresComment) {
                await newScoresComment.distinguish(true);
                await redis.set(`post_scores_comment:${targetPostId}`, newScoresComment.id);
                replyTargetId = newScoresComment.id.startsWith('t1_') ? newScoresComment.id : `t1_${newScoresComment.id}`;
              } else {
                return {
                  success: false,
                  reason: 'Could not establish stickied score thread on post.',
                };
              }
            } catch (fallbackErr) {
              console.error('Failed to create stickied scores comment:', fallbackErr);
              return {
                success: false,
                reason: 'Could not create stickied score comment thread on this post.',
              };
            }
          }
        }

        try {
          const comment = await reddit.submitComment({
            id: replyTargetId as `t1_${string}` | `t3_${string}`,
            text: commentBody,
            runAs: 'USER',
          });

          // Normalize usernames for comparison (strip leading u/ and trim)
          const cleanUser = (u: string) => u.replace(/^u\//i, '').trim().toLowerCase();
          const commentAuthor = comment?.authorName || '';

          if (cleanUser(commentAuthor) !== cleanUser(username)) {
            console.warn(`Comment submitted by ${commentAuthor} instead of player ${username}. Deleting app fallback comment.`);
            try {
              await comment.delete();
            } catch (delErr) {
              console.error('Failed to delete app fallback comment:', delErr);
            }
            return {
              success: false,
              reason: 'Permission to post on your behalf was denied or not granted on Reddit.',
            };
          }

          const shareReward = await checkAndAwardDailyShareReward(username);

          return {
            success: true,
            commentId: comment.id,
            permalink: comment.permalink,
            shardsAwarded: shareReward.amount,
          };
        } catch (err: unknown) {
          const errMsg = err instanceof Error ? err.message : String(err);
          console.error('Failed to submit score comment as USER:', err);
          return {
            success: false,
            reason: `Score posting error: ${errMsg}`,
          };
        }
      }),

    /**
     * Verify a solution score hash code (Developer / Moderator only)
     */
    verifyHash: moderatorProcedure
      .input(
        z.object({
          commentText: z.string().optional(),
          puzzleId: z.string().optional(),
          username: z.string().optional(),
          pushes: z.number().optional(),
          moves: z.number().optional(),
          solveTime: z.number().optional(),
          stars: z.number().optional(),
          blockOrderEmojis: z.string().optional(),
          providedCode: z.string().optional(),
        })
      )
      .query(async ({ input }) => {
        const text = input.commentText || '';
        const currentLoggedInUser = (await reddit.getCurrentUsername()) || '';

        let puzzleIdsToTest: string[] = [];
        if (input.puzzleId && input.puzzleId.trim()) {
          puzzleIdsToTest.push(input.puzzleId.trim());
        } else {
          const todayDateStr = new Date().toISOString().split('T')[0];
          const allDbPuzzles = await getAllPuzzles();
          const dbPuzzleIds = allDbPuzzles.map((p) => p.id);
          puzzleIdsToTest = Array.from(new Set(['p', `daily-${todayDateStr}`, todayDateStr || '', ...dbPuzzleIds]));
        }

        const verification = verifyScoreComment({
          text,
          commentAuthor: input.username || currentLoggedInUser,
          puzzleIdCandidates: puzzleIdsToTest,
        });

        const matchedPuzzleId = verification.matchedPuzzleId || puzzleIdsToTest[0] || 'p';
        const matchedUsername = verification.matchedUsername || input.username || currentLoggedInUser || 'anon';
        const providedCode = verification.claimedCode || input.providedCode || '';

        let isRecordedInDb = false;
        if (matchedPuzzleId && matchedUsername) {
          try {
            const completedPuzzles = await getCompletedPuzzles(matchedUsername);
            isRecordedInDb = completedPuzzles.includes(matchedPuzzleId);
          } catch (err) {
            console.warn('Failed to check DB completion record:', err);
          }
        }

        const payload = `${matchedPuzzleId}:${matchedUsername}:${verification.parsed.pushes}:${verification.parsed.moves}:${verification.parsed.solveTime}:${verification.parsed.stars}:${verification.parsed.blockOrderEmojis}`;

        return {
          isValid: verification.isLegit,
          expectedCode: verification.expectedCode || generateScoreHash({
            puzzleId: matchedPuzzleId,
            username: matchedUsername,
            pushes: verification.parsed.pushes,
            moves: verification.parsed.moves,
            solveTime: verification.parsed.solveTime,
            stars: verification.parsed.stars,
            blockOrderEmojis: verification.parsed.blockOrderEmojis,
          }),
          providedCode,
          matchedPuzzleId,
          matchedUsername,
          isRecordedInDb,
          payload,
          parsed: {
            username: matchedUsername,
            pushes: verification.parsed.pushes,
            moves: verification.parsed.moves,
            solveTime: verification.parsed.solveTime,
            stars: verification.parsed.stars,
            blockOrderEmojis: verification.parsed.blockOrderEmojis,
          },
        };
      }),

    /**
     * Initialize sample puzzles (Moderator only)
     */
    initializeSamples: moderatorProcedure.mutation(async () => {
      await initializeSamplePuzzles();
      return { success: true };
    }),
    /**
     * Delete a puzzle (Moderator only)
     */
    delete: moderatorProcedure
      .input(z.string())
      .mutation(async ({ input }) => {
        await deletePuzzle(input);
        return { success: true };
      }),

    /**
     * Clear all puzzles (Moderator only)
     */
    clearAll: moderatorProcedure.mutation(async () => {
      await clearAllPuzzles();
      return { success: true };
    }),

    /**
     * Get the daily puzzle counter (which number today's puzzle is)
     */
    getDailyNumber: publicProcedure.query(async () => {
      return await getDailyPuzzleCounter();
    }),

    /**
     * Publish a custom user puzzle to Reddit as an individual post
     */
    publishCustomPuzzle: publicProcedure
      .input(
        z.object({
          name: z.string(),
          startPos: z.object({ x: z.number(), y: z.number() }),
          walls: z.array(z.object({ x: z.number(), y: z.number() })),
          blocks: z.array(
            z.object({
              id: z.string(),
              color: z.string(),
              x: z.number(),
              y: z.number(),
            })
          ),
          targets: z.array(
            z.object({
              id: z.string(),
              color: z.string(),
              x: z.number(),
              y: z.number(),
            })
          ),
          portals: z.array(
            z.object({
              id: z.string(),
              color: z.string(),
              x: z.number(),
              y: z.number(),
              dir: z.enum(['Up', 'Down', 'Left', 'Right']),
            })
          ),
          solutionMoves: z.array(z.string()),
          par: z.number(),
          theme: z.string().optional(),
          character: z.string().optional(),
        })
      )
      .mutation(async ({ input }) => {
        const puzzleId = `custom-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;

        const username = await reddit.getCurrentUsername();
        const authorName = username ? (username.startsWith('u/') ? username : `u/${username}`) : 'u/Player';

        // Enforce 1 puzzle post per weekly cycle limit
        const canPublishStatus = await canUserPublishWeeklyPuzzle(authorName);
        if (!canPublishStatus.canPublish) {
          throw new TRPCError({
            code: 'FORBIDDEN',
            message: 'You can only post one puzzle each week. You have already submitted an entry for next week\'s competition!',
          });
        }

        const challengeTitle = 'Player Made Puzzle';

        const puzzleData: Puzzle = {
          id: puzzleId,
          name: challengeTitle,
          difficulty: 'custom',
          width: 9,
          height: 9,
          player: input.startPos,
          walls: input.walls,
          blocks: input.blocks.map((b) => ({
            id: b.id,
            color: b.color,
            x: b.x,
            y: b.y,
          })),
          targets: input.targets.map((t) => ({
            id: t.id,
            color: t.color,
            x: t.x,
            y: t.y,
          })),
          portals: input.portals.map((p) => ({
            id: p.id,
            color: p.color,
            x: p.x,
            y: p.y,
            dir: p.dir,
          })),
          playerMoves: input.solutionMoves,
          par: input.par,
          createdAt: Date.now(),
          author: authorName,
          theme: input.theme,
          character: input.character,
        };

        await createPuzzle(puzzleData);
        await addCommunityPuzzle(puzzleId);
        await registerWeeklyChallengeEntry(authorName, puzzleId, puzzleData);

        if (username) {
          await awardBookPoints(username, PUZZLE_CREATED_BOOK_POINTS, `puzzle-published:${puzzleId}`);
          const todayStr = new Date().toISOString().slice(0, 10);
          const createLockKey = `user_book_lock:puzzle-published-today:${todayStr}:${username}`;
          await redis.set(createLockKey, 'true');
          await redis.expire(createLockKey, 24 * 60 * 60);
        }

        const post = await createUserPuzzlePost(puzzleId, challengeTitle);

        if (post?.id) {
          const rawId = post.id.replace(/^t3_/, '');
          puzzleData.postId = post.id;
          await createPuzzle(puzzleData);
          await redis.set(`puzzle_post:${puzzleId}`, post.id);
          await redis.set(`post_puzzle:${post.id}`, puzzleId);
          await redis.set(`post_puzzle:t3_${rawId}`, puzzleId);
          await redis.set(`post_puzzle:${rawId}`, puzzleId);
        }

        await recordAnalyticsEvent(username, 'maker_puzzle_published');

        return {
          success: true,
          puzzleId,
          postId: post?.id,
          postUrl: post?.url,
        };
      }),

    /**
     * Get community player-made puzzles sorted with newest up top and oldest down below
     */
    getCommunityPuzzles: publicProcedure.query(async () => {
      const username = await reddit.getCurrentUsername();
      const rawPuzzles = await getCommunityPuzzles();
      const completedPuzzles = username ? await getCompletedPuzzles(username) : [];

      const puzzlesWithStats = await Promise.all(
        rawPuzzles.map(async (puzzle) => {
          if (!puzzle.postId) {
            const mappedPostId = await redis.get(`puzzle_post:${puzzle.id}`);
            if (mappedPostId) {
              puzzle.postId = mappedPostId;
            }
          }
          const stats = await getPuzzleStats(puzzle.id);
          return {
            puzzle,
            isCompleted: completedPuzzles.includes(puzzle.id),
            totalCompletions: stats?.totalCompletions || 0,
          };
        })
      );

      return puzzlesWithStats;
    }),

  }),
  campaign: t.router({
    /**
     * Get the full campaign list (up to 60 levels) and user progress
     */
    get: publicProcedure.query(async () => {
      // Fetch up to 20 IDs of each difficulty
      const [easyIds, mediumIds, hardIds] = await Promise.all([
        getPuzzleIdsByDifficulty('easy'),
        getPuzzleIdsByDifficulty('medium'),
        getPuzzleIdsByDifficulty('hard'),
      ]);

      const combinedIds = [
        ...easyIds.slice(0, 20),
        ...mediumIds.slice(0, 20),
        ...hardIds.slice(0, 20)
      ];

      // Fetch the full puzzles to get their creation timestamps
      const puzzles = await Promise.all(
        combinedIds.map((id) => getPuzzle(id))
      );

      // Filter out nulls and sort by createdAt ascending (oldest first)
      const sortedPuzzles = puzzles
        .filter((p): p is Puzzle => p !== null)
        .sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));

      const campaignPuzzles: { id: string; difficulty: 'easy' | 'medium' | 'hard' }[] = [];
      for (const p of sortedPuzzles) {
        if (p.difficulty === 'easy' || p.difficulty === 'medium' || p.difficulty === 'hard') {
          campaignPuzzles.push({
            id: p.id,
            difficulty: p.difficulty,
          });
        }
      }

      const username = await reddit.getCurrentUsername();
      const [completed, stars, streak]: [
        string[],
        Record<string, number>,
        { currentStreak: number; maxStreak: number; lastSolvedDate: string | null }
      ] = username
          ? await Promise.all([
            getCompletedPuzzles(username),
            getUserStars(username),
            getUserStreak(username),
          ])
          : [[], {}, { currentStreak: 0, maxStreak: 0, lastSolvedDate: null }];

      if (username) {
        await checkAndGrantCampaignRewards(username, completed, campaignPuzzles);
      }

      return {
        puzzles: campaignPuzzles,
        completedIds: completed,
        stars,
        streak,
      };
    }),

    /**
     * Mark a puzzle as completed for the current user
     */
    markCompleted: publicProcedure
      .input(z.string())
      .mutation(async ({ input }) => {
        const username = await reddit.getCurrentUsername();
        if (!username) {
          throw new TRPCError({
            code: 'UNAUTHORIZED',
            message: 'Must be logged in to save progress'
          });
        }
        const result = await markPuzzleCompleted(username, input);
        let rewardedAmount = 0;
        if (result.isNew) {
          rewardedAmount = await awardCurrencyForPuzzle(username, input);
        }

        // Fetch full campaign list to evaluate tier reward unlocks
        const [easyIds, mediumIds, hardIds] = await Promise.all([
          getPuzzleIdsByDifficulty('easy'),
          getPuzzleIdsByDifficulty('medium'),
          getPuzzleIdsByDifficulty('hard'),
        ]);
        const combinedIds = [...easyIds.slice(0, 20), ...mediumIds.slice(0, 20), ...hardIds.slice(0, 20)];
        const puzzles = await Promise.all(combinedIds.map((id) => getPuzzle(id)));
        const campaignPuzzles = puzzles
          .filter((p): p is Puzzle => p !== null)
          .filter((p) => p.difficulty === 'easy' || p.difficulty === 'medium' || p.difficulty === 'hard')
          .map((p) => ({ id: p.id, difficulty: p.difficulty as 'easy' | 'medium' | 'hard' }));

        const unlockedRewards = await checkAndGrantCampaignRewards(username, result.completed, campaignPuzzles);

        return {
          completed: result.completed,
          isNew: result.isNew,
          rewardedAmount,
          unlockedRewards,
        };
      }),
  }),
  progress: t.router({
    /**
     * Get the current user's daily streak
     */
    getStreak: publicProcedure.query(async () => {
      const username = await reddit.getCurrentUsername();
      if (!username) return { currentStreak: 0, maxStreak: 0, lastSolvedDate: null };
      return await getUserStreak(username);
    }),
    /**
     * Get the user's star ratings across all puzzles
     */
    getStars: publicProcedure.query(async () => {
      const username = await reddit.getCurrentUsername();
      if (!username) return {};
      return await getUserStars(username);
    }),
    /**
     * Check if user has claimed today's daily share score reward
     */
    hasClaimedShareReward: publicProcedure.query(async () => {
      const username = await reddit.getCurrentUsername();
      if (!username) return false;
      return await hasClaimedDailyShareReward(username);
    }),
  }),
  subreddit: t.router({
    subscribe: publicProcedure.mutation(async () => {
      try {
        await reddit.subscribeToCurrentSubreddit();
      } catch (err) {
        console.warn('subscribeToCurrentSubreddit notice (safe fallback for dev/test environment):', err);
      }
      const username = await reddit.getCurrentUsername();
      if (username) {
        await redis.set(`user_subscribed:${username}`, 'true');
        await grantCampaignReward(username, 'theme', 'retro');
        await grantCampaignReward(username, 'character', 'retro');
        await refreshUserTTL(username);
      }
      return { success: true };
    }),
    unsubscribe: publicProcedure.mutation(async () => {
      try {
        await reddit.unsubscribeFromCurrentSubreddit();
      } catch (err) {
        console.warn('unsubscribeFromCurrentSubreddit notice (safe fallback for dev/test environment):', err);
      }
      const username = await reddit.getCurrentUsername();
      if (username) {
        await redis.set(`user_subscribed:${username}`, 'false');
        await refreshUserTTL(username);
      }
      return { success: true };
    }),
    isSubscribed: publicProcedure.query(async () => {
      const username = await reddit.getCurrentUsername();
      if (!username) return { subscribed: false };
      const val = await redis.get(`user_subscribed:${username}`);
      await refreshUserTTL(username);
      return { subscribed: val === 'true' };
    }),
  }),
  story: t.router({
    /**
     * Get player's current story progress
     */
    getProgress: publicProcedure.query(async () => {
      const username = await reddit.getCurrentUsername();
      return await getUserStoryProgress(username || '');
    }),

    /**
     * Get a specific story chamber puzzle (topology sanitized for door exit/entry)
     */
    getChamber: publicProcedure
      .input(
        z.object({
          chapter: z.number().min(1).max(4),
          chamber: z.number().min(1).max(10),
        })
      )
      .query(async ({ input }) => {
        const puzzle = await getStoryChamberPuzzle(input.chapter, input.chamber);
        if (!puzzle) {
          throw new TRPCError({
            code: 'NOT_FOUND',
            message: `Chamber ${input.chapter}-${input.chamber} could not be loaded`,
          });
        }

        const chapterConfig = STORY_CHAPTERS.find((c) => c.chapterNumber === input.chapter);

        // Check if there is intro or milestone dialogue
        let dialogueKey: string | undefined = undefined;
        if (input.chamber === 1) dialogueKey = `ch${input.chapter}_intro`;
        if (input.chapter === 1 && input.chamber === 5) dialogueKey = 'ch1_mid';
        if (input.chamber === 10) dialogueKey = `ch${input.chapter}_boss`;

        const dialogue = dialogueKey ? STORY_TRANSMISSIONS[dialogueKey] : undefined;

        return {
          puzzle,
          chapter: chapterConfig,
          dialogue,
        };
      }),

    /**
     * Record chamber completion, advance chapter/chamber, and unlock milestone rewards
     */
    completeChamber: publicProcedure
      .input(
        z.object({
          chapter: z.number().min(1).max(4),
          chamber: z.number().min(1).max(10),
          stars: z.number().min(1).max(3),
        })
      )
      .mutation(async ({ input }) => {
        const username = await reddit.getCurrentUsername();
        return await recordChamberCompletion(
          username || '',
          input.chapter,
          input.chamber,
          input.stars
        );
      }),
  }),
  dev: t.router({
    /**
     * Check if current user is a subreddit moderator
     */
    checkAuth: publicProcedure.query(async () => {
      const isMod = await isModerator();
      const username = await reddit.getCurrentUsername();
      const { postId } = context;
      return { isModerator: isMod, username, currentPostId: postId || null };
    }),

    /**
     * Get the mapped puzzle and number for a given date (Dev only)
     */
    getPostMappingByDate: devProcedure
      .input(z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }))
      .query(async ({ input }) => {
        const postId = await redis.get(`date_post:${input.date}`);
        if (!postId) {
          return { postId: null, puzzleId: null, number: null };
        }
        const [puzzleId, storedNum] = await Promise.all([
          redis.get(`post_puzzle:${postId}`),
          redis.get(`post_number:${postId}`),
        ]);
        return {
          postId,
          puzzleId: puzzleId || null,
          number: storedNum ? parseInt(storedNum, 10) : null,
        };
      }),

    /**
     * Set the mapped puzzle and number for a given date (Dev only)
     */
    setPostMappingByDate: devProcedure
      .input(
        z.object({
          date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
          puzzleId: z.string().min(1),
          number: z.number().optional(),
        })
      )
      .mutation(async ({ input }) => {
        const postId = await redis.get(`date_post:${input.date}`);
        if (!postId) {
          throw new TRPCError({
            code: 'NOT_FOUND',
            message: `No post found associated with the date ${input.date}`,
          });
        }
        await redis.set(`post_puzzle:${postId}`, input.puzzleId);
        await redis.set(`puzzle_post:${input.puzzleId}`, postId);
        if (input.number !== undefined) {
          const oldNum = await redis.get(`post_number:${postId}`);
          if (oldNum) {
            await redis.del(`number_post:${oldNum}`);
          }
          await redis.set(`post_number:${postId}`, input.number.toString());
          await redis.set(`number_post:${input.number}`, postId);
        }
        return { success: true, postId };
      }),

    /**
     * Create or publish the daily post for a chosen puzzle (Dev only)
     */
    createDailyPost: devProcedure
      .input(
        z.object({
          puzzleId: z.string().min(1),
          date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
        })
      )
      .mutation(async ({ input }) => {
        return await createDailyPost(input.puzzleId, input.date);
      }),

    /**
     * Create a new puzzle (Dev only)
     */
    createPuzzle: devProcedure
      .input(
        z.object({
          id: z.string().min(1),
          name: z.string().min(1),
          difficulty: z.enum(['tutorial', 'daily', 'easy', 'medium', 'hard', 'splash']),
          width: z.number(),
          height: z.number(),
          player: z.object({ x: z.number(), y: z.number() }),
          walls: z.array(z.object({ x: z.number(), y: z.number() })),
          blocks: z.array(z.object({ id: z.string(), color: z.string(), x: z.number(), y: z.number() })),
          targets: z.array(z.object({ id: z.string(), color: z.string(), x: z.number(), y: z.number() })),
          portals: z.array(z.object({ id: z.string(), color: z.string(), x: z.number(), y: z.number(), dir: z.enum(['Up', 'Down', 'Left', 'Right']) })).optional(),
          playerMoves: z.array(z.string()).optional(),
          par: z.number().min(1).optional(),
          splashMovesCount: z.number().min(0).optional(),
          oldId: z.string().optional(),
        })
      )
      .mutation(async ({ input }) => {
        const { oldId, ...puzzleData } = input;

        if (oldId && oldId !== input.id) {
          await deletePuzzle(oldId);

          if (oldId.startsWith('daily-')) {
            const oldDate = oldId.replace('daily-', '');
            await redis.del(`daily:${oldDate}`);

            // Clear current:daily if it pointed to the old ID
            const currentDailyData = await redis.get('current:daily');
            if (currentDailyData) {
              const currentDaily = JSON.parse(currentDailyData);
              if (currentDaily.puzzleId === oldId) {
                await redis.del('current:daily');
              }
            }
          }
        }

        const puzzle: Puzzle = {
          ...puzzleData,
          createdAt: Date.now(),
        };
        await createPuzzle(puzzle);
        return puzzle;
      }),

    /**
     * Update splash moves count for a puzzle (Dev only)
     */
    updateSplashMovesCount: devProcedure
      .input(
        z.object({
          puzzleId: z.string().min(1),
          splashMovesCount: z.number().min(0),
        })
      )
      .mutation(async ({ input }) => {
        const puzzle = await getPuzzle(input.puzzleId);
        if (!puzzle) {
          throw new TRPCError({
            code: 'NOT_FOUND',
            message: `Puzzle not found: ${input.puzzleId}`,
          });
        }
        const updatedPuzzle: Puzzle = {
          ...puzzle,
          splashMovesCount: input.splashMovesCount,
        };
        await createPuzzle(updatedPuzzle);
        return updatedPuzzle;
      }),

    /**
     * Set active puzzle (Dev only)
     */
    setActive: devProcedure
      .input(
        z.object({
          type: z.enum(['splash', 'tutorial']),
          puzzleId: z.string(),
        })
      )
      .mutation(async ({ input }) => {
        await setActivePuzzle(input.type, input.puzzleId);
        return { success: true };
      }),

    /**
     * Assign a puzzle as the daily puzzle (Dev only)
     */
    assignDaily: devProcedure
      .input(
        z.object({
          puzzleId: z.string().min(1),
          date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
        })
      )
      .mutation(async ({ input }) => {
        return await assignDailyPuzzle(input.puzzleId, input.date);
      }),

    /**
     * Ensure or generate easy warm-up companion puzzle for a daily date (Dev only)
     */
    ensureDailyEasy: devProcedure
      .input(z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }))
      .mutation(async ({ input }) => {
        return await ensureDailyEasyPuzzle(input.date);
      }),

    /**
     * Ensure or generate standard daily puzzle for a date (Dev only)
     */
    ensureDailyStandard: devProcedure
      .input(z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }))
      .mutation(async ({ input }) => {
        return await ensureDailyStandardPuzzle(input.date);
      }),

    /**
     * Add a puzzle to the upcoming queue (Dev only)
     */
    addUpcoming: devProcedure
      .input(z.string().min(1))
      .mutation(async ({ input }) => {
        await addUpcomingPuzzle(input);
        return { success: true };
      }),

    /**
     * Delete a puzzle (Dev only)
     */
    deletePuzzle: devProcedure
      .input(z.string().min(1))
      .mutation(async ({ input }) => {
        await deletePuzzle(input);
        return { success: true };
      }),

    /**
     * Get all puzzles (Dev view)
     */
    getAllPuzzles: devProcedure.query(async () => {
      return await getAllPuzzles();
    }),

    /**
     * Get upcoming puzzles (Dev view)
     */
    getUpcoming: devProcedure
      .input(z.number().min(1).max(50).optional())
      .query(async ({ input }) => {
        return await getUpcomingPuzzles(input || 10);
      }),

    /**
     * Adjust current user's currency (Dev only)
     */
    adjustCurrency: devProcedure
      .input(z.object({ amount: z.number() }))
      .mutation(async ({ input }) => {
        const username = await reddit.getCurrentUsername();
        if (!username) {
          throw new TRPCError({
            code: 'UNAUTHORIZED',
            message: 'You must be logged in',
          });
        }
        const current = await getUserCurrency(username);
        const updated = Math.max(0, current + input.amount);
        await setUserCurrency(username, updated);
        return { success: true, currency: updated };
      }),

    /**
     * Get the next available daily date (Dev only)
     */
    getNextAvailableDailyDate: devProcedure.query(async () => {
      return await getNextAvailableDailyDate();
    }),

    /**
     * Set the daily puzzle counter (Dev only)
     */
    setDailyNumber: devProcedure
      .input(z.object({ number: z.number().min(0) }))
      .mutation(async ({ input }) => {
        await redis.set('daily-puzzle-counter', input.number.toString());
        return { success: true };
      }),

    /**
     * Sync daily posts with their proper puzzles (Dev only)
     */
    syncDailyPosts: devProcedure.mutation(async () => {
      return await syncDailyPostsWithPuzzles();
    }),

    /**
     * Toggle cosmetic theme, character, or trail unlocked state for current user (Dev only)
     */
    toggleCosmetic: devProcedure
      .input(
        z.object({
          type: z.enum(['theme', 'character', 'trail']),
          id: z.string().min(1),
          unlocked: z.boolean(),
        })
      )
      .mutation(async ({ input }) => {
        const username = await reddit.getCurrentUsername();
        if (!username) {
          throw new TRPCError({ code: 'UNAUTHORIZED', message: 'Not logged in' });
        }

        if (input.type === 'theme') {
          const { purchasedThemes } = await getUserThemeStatus(username);
          let updated = [...purchasedThemes];
          if (input.unlocked) {
            if (!updated.includes(input.id)) updated.push(input.id);
          } else {
            updated = updated.filter((t) => t !== input.id);
            if (updated.length === 0) updated.push('neon');
            const active = await redis.get(`user_active_theme:${username}`);
            if (active === input.id) {
              await redis.set(`user_active_theme:${username}`, 'neon');
            }
          }
          await redis.set(`user_purchased_themes:${username}`, JSON.stringify(updated));
        } else if (input.type === 'character') {
          const { purchasedCharacters } = await getUserCharacterStatus(username);
          let updated = [...purchasedCharacters];
          if (input.unlocked) {
            if (!updated.includes(input.id)) updated.push(input.id);
          } else {
            updated = updated.filter((c) => c !== input.id);
            if (updated.length === 0) updated.push('neon');
            const active = await redis.get(`user_active_char:${username}`);
            if (active === input.id) {
              await redis.set(`user_active_char:${username}`, 'neon');
            }
          }
          await redis.set(`user_purchased_chars:${username}`, JSON.stringify(updated));
        } else {
          const { purchasedTrails } = await getUserTrailStatus(username);
          const trail = TRAILS.find((t) => t.id === input.id);
          if (trail) {
            const trailId = trail.id;
            let updated = [...purchasedTrails];
            if (input.unlocked) {
              if (!updated.includes(trailId)) updated.push(trailId);
            } else {
              updated = updated.filter((t) => t !== trailId);
              if (updated.length === 0) updated.push('none');
              const active = await redis.get(`user_active_trail:${username}`);
              if (active === trailId) {
                await redis.set(`user_active_trail:${username}`, 'none');
              }
            }
            await redis.set(`user_purchased_trails:${username}`, JSON.stringify(updated));
          }
        }
        await refreshUserTTL(username);
        return { success: true };
      }),

    /**
     * Toggle permanent campaign tier earned state for testing (Dev only)
     */
    toggleTierEarned: devProcedure
      .input(
        z.object({
          tier: z.enum(['easy', 'medium', 'hard']),
          earned: z.boolean(),
        })
      )
      .mutation(async ({ input }) => {
        const username = await reddit.getCurrentUsername();
        if (!username) {
          throw new TRPCError({ code: 'UNAUTHORIZED', message: 'Not logged in' });
        }
        const key = `user_earned_tier:${input.tier}:${username}`;
        if (input.earned) {
          await redis.set(key, 'true');
        } else {
          await redis.del(key);
        }
        await refreshUserTTL(username);
        return { success: true };
      }),

    /**
     * Get campaign tier earned status (Dev only)
     */
    getTierEarnedStatus: devProcedure.query(async () => {
      const username = await reddit.getCurrentUsername();
      if (!username) return { easy: false, medium: false, hard: false };

      const [easy, medium, hard] = await Promise.all([
        redis.get(`user_earned_tier:easy:${username}`),
        redis.get(`user_earned_tier:medium:${username}`),
        redis.get(`user_earned_tier:hard:${username}`),
      ]);

      return {
        easy: easy === 'true',
        medium: medium === 'true',
        hard: hard === 'true',
      };
    }),

    /**
     * Toggle subreddit subscription status for testing (Dev only)
     */
    toggleSubscribed: devProcedure
      .input(z.object({ subscribed: z.boolean() }))
      .mutation(async ({ input }) => {
        const username = await reddit.getCurrentUsername();
        if (!username) {
          throw new TRPCError({ code: 'UNAUTHORIZED', message: 'Not logged in' });
        }
        if (input.subscribed) {
          await redis.set(`user_subscribed:${username}`, 'true');
          await grantCampaignReward(username, 'theme', 'retro');
          await grantCampaignReward(username, 'character', 'retro');
        } else {
          await redis.set(`user_subscribed:${username}`, 'false');
        }
        await refreshUserTTL(username);
        return { success: true, subscribed: input.subscribed };
      }),

    /**
     * Get subreddit subscription status for testing (Dev only)
     */
    getSubscribedStatus: devProcedure.query(async () => {
      const username = await reddit.getCurrentUsername();
      if (!username) return { subscribed: false };
      const val = await redis.get(`user_subscribed:${username}`);
      return { subscribed: val === 'true' };
    }),

    /**
     * Create a Slide Match post on Reddit with an optional featured stage (Dev / Moderator only)
     */
    createSlideMatchPost: devProcedure
      .input(z.object({ stageId: z.string().optional() }).optional())
      .mutation(async ({ input }) => {
        const post = await createSlideMatchPost(input?.stageId);
        return {
          id: post?.id,
          postId: post?.id,
          success: Boolean(post?.id),
        };
      }),

    /**
     * Post the Main Game Screen (15x15 Open World Void) directly to Reddit (Dev / Moderator only)
     */
    postMainGameScreen: devProcedure
      .input(z.object({ title: z.string().optional() }).optional())
      .mutation(async ({ input }) => {
        const post = await createMainGamePost(input?.title);
        return {
          id: post?.id,
          postId: post?.id,
          url: post?.url ?? null,
          success: Boolean(post?.id),
        };
      }),

    /**
     * Get the active Main Game Screen post ID and Reddit URL (Dev / Moderator only)
     */
    getMainGamePostStatus: devProcedure.query(async () => {
      const activePostId = await redis.get('active_main_game_post_id');
      let postUrl: string | null = null;
      if (activePostId) {
        try {
          const isT3 = (id: string): id is `t3_${string}` => id.startsWith('t3_');
          const t3Id: `t3_${string}` = isT3(activePostId) ? activePostId : `t3_${activePostId}`;
          const postObj = await reddit.getPostById(t3Id).catch(() => null);
          postUrl = postObj?.url ?? null;
        } catch {
          // ignore
        }
      }
      return {
        activePostId: activePostId || null,
        postUrl,
      };
    }),

    /**
     * Read any Redis key directly (Dev / Moderator only)
     */
    redisGet: devProcedure
      .input(z.object({ key: z.string().min(1) }))
      .query(async ({ input }) => {
        const val = await redis.get(input.key);
        return { key: input.key, value: val ?? null };
      }),

    /**
     * Set any Redis key directly (Dev / Moderator only)
     */
    redisSet: devProcedure
      .input(z.object({ key: z.string().min(1), value: z.string() }))
      .mutation(async ({ input }) => {
        await redis.set(input.key, input.value);
        return { success: true, key: input.key };
      }),

    /**
     * Delete any Redis key directly (Dev / Moderator only)
     */
    redisDel: devProcedure
      .input(z.object({ key: z.string().min(1) }))
      .mutation(async ({ input }) => {
        await redis.del(input.key);
        return { success: true, key: input.key };
      }),

    /**
     * Dump all community puzzles currently in the database (Dev / Moderator only)
     */
    dumpCommunityPuzzles: devProcedure.query(async () => {
      const puzzles = await getCommunityPuzzles();
      return { count: puzzles.length, puzzles };
    }),

    /**
     * Remove a community puzzle or clear all community puzzles (Dev / Moderator only)
     */
    removeCommunityPuzzle: devProcedure
      .input(z.object({ puzzleId: z.string().optional(), clearAll: z.boolean().optional() }))
      .mutation(async ({ input }) => {
        if (input.clearAll) {
          await redis.del('community_puzzles');
          return { success: true, message: 'Cleared all community puzzles' };
        }
        if (input.puzzleId) {
          const puzzles = await getCommunityPuzzles();
          const filtered = puzzles.filter((p) => p.id !== input.puzzleId);
          await redis.set('community_puzzles', JSON.stringify(filtered));
          await redis.del(`puzzle:${input.puzzleId}`);
          return { success: true, message: `Removed puzzle ${input.puzzleId}` };
        }
        return { success: false, message: 'No action specified' };
      }),

    /**
     * Erase all puzzles for a specific difficulty/tab (Dev / Moderator only)
     */
    clearDifficultyPuzzles: devProcedure
      .input(z.object({ difficulty: z.enum(['easy', 'medium', 'hard', 'daily', 'tutorial', 'splash', 'custom']) }))
      .mutation(async ({ input }) => {
        const deletedCount = await clearPuzzlesByDifficulty(input.difficulty);
        return { success: true, count: deletedCount, difficulty: input.difficulty };
      }),

    /**
     * Erase all Slide Match stages (optionally by difficulty) (Dev / Moderator only)
     */
    clearSlideMatchPuzzles: devProcedure
      .input(z.object({ difficulty: z.enum(['easy', 'medium', 'hard']).optional() }).optional())
      .mutation(async ({ input }) => {
        const deletedCount = await clearAllSlideMatchPuzzles(input?.difficulty);
        return { success: true, count: deletedCount };
      }),

    /**
     * Erase all surveys and associated votes/mappings (Dev / Moderator only)
     */
    clearSurveys: devProcedure.mutation(async () => {
      const deletedCount = await clearAllSurveys();
      return { success: true, count: deletedCount };
    }),

    /**
     * Erase all tutorial / how-to pages (Dev / Moderator only)
     */
    clearTutorialPages: devProcedure.mutation(async () => {
      const deletedCount = await clearAllTutorialPages();
      return { success: true, count: deletedCount };
    }),

    /**
     * Erase all weekly challenge contests, archives, and pool data (Dev / Moderator only)
     */
    clearWeeklyChallenges: devProcedure.mutation(async () => {
      const deletedCount = await clearAllWeeklyChallenges();
      return { success: true, count: deletedCount };
    }),

    /**
     * Get the global Subreddit Co-Op Community Vault progress
     */
    getVaultStatus: publicProcedure.query(async () => {
      return await getCommunityVaultStatus();
    }),
  }),
  shop: t.router({
    getStatus: publicProcedure.query(async (): Promise<{
      activeTheme: ThemeId;
      purchasedThemes: ThemeId[];
      activeTrail: TrailId;
      purchasedTrails: TrailId[];
      activeCharacter: string;
      purchasedCharacters: string[];
    }> => {
      const username = await reddit.getCurrentUsername();
      if (!username) {
        return {
          activeTheme: 'neon',
          purchasedThemes: ['neon'],
          activeTrail: 'none',
          purchasedTrails: ['none'],
          activeCharacter: 'neon',
          purchasedCharacters: ['neon'],
        };
      }
      const [themes, trails, chars] = await Promise.all([
        getUserThemeStatus(username),
        getUserTrailStatus(username),
        getUserCharacterStatus(username),
      ]);

      const streakData = await getUserStreak(username);
      if (streakData.currentStreak > 0) {
        await checkAndGrantStreakRewards(username, streakData.currentStreak);
      }

      return {
        ...themes,
        ...trails,
        ...chars,
      };
    }),
    purchase: publicProcedure
      .input(z.object({ themeId: z.string() }))
      .mutation(async ({ input }) => {
        const username = await reddit.getCurrentUsername();
        if (!username) {
          throw new TRPCError({
            code: 'UNAUTHORIZED',
            message: 'You must be logged in',
          });
        }
        const res = await purchaseTheme(username, input.themeId);
        if (!res.success) {
          throw new TRPCError({
            code: 'BAD_REQUEST',
            message: res.error || 'Failed to purchase theme',
          });
        }
        await recordAnalyticsEvent(username, 'shop_theme_purchased');
        return res;
      }),
    setActive: publicProcedure
      .input(z.object({ themeId: z.string() }))
      .mutation(async ({ input }) => {
        const username = await reddit.getCurrentUsername();
        if (!username) {
          throw new TRPCError({
            code: 'UNAUTHORIZED',
            message: 'You must be logged in',
          });
        }
        const res = await setUserActiveTheme(username, input.themeId);
        if (!res.success) {
          throw new TRPCError({
            code: 'BAD_REQUEST',
            message: res.error || 'Failed to set active theme',
          });
        }
        return res;
      }),
    purchaseTrail: publicProcedure
      .input(z.object({ trailId: z.enum(['none', 'pulse', 'ghost', 'sparkle', 'fire', 'cyber']) }))
      .mutation(async ({ input }) => {
        const username = await reddit.getCurrentUsername();
        if (!username) {
          throw new TRPCError({
            code: 'UNAUTHORIZED',
            message: 'You must be logged in',
          });
        }
        const res = await purchaseTrail(username, input.trailId);
        if (!res.success) {
          throw new TRPCError({
            code: 'BAD_REQUEST',
            message: res.error || 'Failed to purchase trail',
          });
        }
        await recordAnalyticsEvent(username, 'shop_trail_purchased');
        return res;
      }),
    setActiveTrail: publicProcedure
      .input(z.object({ trailId: z.enum(['none', 'pulse', 'ghost', 'sparkle', 'fire', 'cyber']) }))
      .mutation(async ({ input }) => {
        const username = await reddit.getCurrentUsername();
        if (!username) {
          throw new TRPCError({
            code: 'UNAUTHORIZED',
            message: 'You must be logged in',
          });
        }
        const res = await setUserActiveTrail(username, input.trailId);
        if (!res.success) {
          throw new TRPCError({
            code: 'BAD_REQUEST',
            message: res.error || 'Failed to set active trail',
          });
        }
        return res;
      }),
    purchaseCharacter: publicProcedure
      .input(z.object({ characterId: z.string() }))
      .mutation(async ({ input }) => {
        const username = await reddit.getCurrentUsername();
        if (!username) {
          throw new TRPCError({
            code: 'UNAUTHORIZED',
            message: 'You must be logged in',
          });
        }
        const res = await purchaseCharacter(username, input.characterId);
        if (!res.success) {
          throw new TRPCError({
            code: 'BAD_REQUEST',
            message: res.error || 'Failed to purchase character',
          });
        }
        return res;
      }),
    setActiveCharacter: publicProcedure
      .input(z.object({ characterId: z.string() }))
      .mutation(async ({ input }) => {
        const username = await reddit.getCurrentUsername();
        if (!username) {
          throw new TRPCError({
            code: 'UNAUTHORIZED',
            message: 'You must be logged in',
          });
        }
        const res = await setUserActiveCharacter(username, input.characterId);
        if (!res.success) {
          throw new TRPCError({
            code: 'BAD_REQUEST',
            message: res.error || 'Failed to set active character',
          });
        }
        return res;
      }),
  }),
  theme: t.router({
    getAllThemes: publicProcedure.query(async () => {
      return THEMES;
    }),
    getAllCharacters: publicProcedure.query(async () => {
      return CHARACTERS;
    }),
    getAllConfigs: publicProcedure.query(async () => {
      return await getAllThemeConfigs();
    }),
    updateConfig: moderatorProcedure
      .input(
        z.object({
          themeId: z.string(),
          config: themeConfigSchema,
        })
      )
      .mutation(async ({ input }) => {
        await updateThemeConfig(input.themeId, input.config);
        return { success: true };
      }),
    resetConfig: moderatorProcedure
      .input(z.object({ themeId: z.string() }))
      .mutation(async ({ input }) => {
        await resetThemeConfig(input.themeId);
        return { success: true };
      }),
  }),
  howto: t.router({
    getAll: publicProcedure.query(async () => {
      return await getTutorialPages();
    }),
    save: devProcedure
      .input(
        z.object({
          id: z.string(),
          order: z.number(),
          title: z.string(),
          subtitle: z.string().optional(),
          icon: z.string().optional(),
          description: z.string(),
          puzzle: z.object({
            width: z.number(),
            height: z.number(),
            player: z.object({ x: z.number(), y: z.number() }),
            walls: z.array(z.object({ x: z.number(), y: z.number() })),
            blocks: z.array(z.object({ id: z.string(), color: z.string(), x: z.number(), y: z.number() })),
            targets: z.array(z.object({ id: z.string(), color: z.string(), x: z.number(), y: z.number() })),
            portals: z.array(z.object({ id: z.string(), color: z.string(), x: z.number(), y: z.number(), dir: z.enum(['Up', 'Down', 'Left', 'Right']) })).optional(),
            solutionMoves: z.array(z.string()).optional(),
          }).optional(),
        })
      )
      .mutation(async ({ input }) => {
        return await saveTutorialPage(input);
      }),
    delete: devProcedure
      .input(z.object({ id: z.string() }))
      .mutation(async ({ input }) => {
        return await deleteTutorialPage(input.id);
      }),
    reorder: devProcedure
      .input(z.object({ pageIds: z.array(z.string()) }))
      .mutation(async ({ input }) => {
        return await reorderTutorialPages(input.pageIds);
      }),
  }),
  analytics: t.router({
    trackEvent: publicProcedure
      .input(
        z.object({
          event: z.enum([
            'screen_view_daily',
            'screen_view_story',
            'screen_view_campaign',
            'screen_view_slidematch',
            'screen_view_weekly',
            'screen_view_past_puzzles',
            'screen_view_puzzle_maker',
            'screen_view_shop',
            'screen_view_profile',
            'screen_view_howto',
            'game_start',
            'game_solve_completed',
            'game_undo_used',
            'game_reset_used',
            'maker_auto_generate',
            'maker_puzzle_playtested',
            'maker_puzzle_published',
            'shop_theme_purchased',
            'shop_trail_purchased',
            'theme_equipped',
            'streak_freeze_used',
            'daily_bonus_claimed',
          ]),
        })
      )
      .mutation(async ({ input }) => {
        const username = await reddit.getCurrentUsername();
        await recordAnalyticsEvent(username, input.event);
        return { success: true };
      }),

    getDashboardStats: moderatorProcedure.query(async () => {
      return await getAnalyticsDashboardData();
    }),

    resetStats: devProcedure.mutation(async () => {
      await resetAnalyticsData();
      return { success: true };
    }),
  }),
  weekly: t.router({
    /**
     * Get active weekly challenge information and ranked leaderboard
     */
    getCurrentChallenge: publicProcedure.query(async () => {
      const username = await reddit.getCurrentUsername();
      return await getWeeklyChallengeData(username || undefined);
    }),

    /**
     * Check if the current user can post a puzzle this week
     */
    canPublishWeekly: publicProcedure.query(async () => {
      const username = await reddit.getCurrentUsername();
      const authorName = username ? (username.startsWith('u/') ? username : `u/${username}`) : 'u/Player';
      return await canUserPublishWeeklyPuzzle(authorName);
    }),

    /**
     * Check if user has an uncollected weekly prize reward
     */
    checkPendingReward: publicProcedure.query(async () => {
      const username = await reddit.getCurrentUsername();
      if (!username || username === 'Player') return null;
      return await checkPendingWeeklyReward(username);
    }),

    /**
     * Claim pending weekly prize shards
     */
    claimReward: publicProcedure.mutation(async () => {
      const username = await reddit.getCurrentUsername();
      if (!username || username === 'Player') {
        throw new TRPCError({
          code: 'UNAUTHORIZED',
          message: 'Must be logged in to claim weekly reward',
        });
      }
      return await claimPendingWeeklyReward(username);
    }),

    /**
     * Get user's lifetime trophies and awards history
     */
    getUserAwards: publicProcedure
      .input(z.object({ username: z.string().optional() }).optional())
      .query(async ({ input }) => {
        const current = await reddit.getCurrentUsername();
        const target = input?.username || current;
        if (!target || target === 'Player') {
          return {
            totalAwards: 0,
            trophies: { firstPlace: 0, secondPlace: 0, thirdPlace: 0 },
            totalShardsEarned: 0,
            history: [],
          };
        }
        return await getUserWeeklyAwards(target);
      }),

    /**
     * Force finalize weekly challenge (Dev / Moderator only)
     */
    adminFinalize: devProcedure.mutation(async () => {
      return await finalizeWeeklyChallenge();
    }),
  }),
  slideMatch: t.router({
    /**
     * Get Slide Match campaign stage catalog and user progress
     */
    getCampaign: publicProcedure.query(async () => {
      const username = await reddit.getCurrentUsername();
      return await getSlideMatchCampaignData(username || '');
    }),

    /**
     * Get user endless runner stats
     */
    getEndlessStats: publicProcedure.query(async () => {
      const username = await reddit.getCurrentUsername();
      return await getSlideMatchEndlessStats(username || '');
    }),

    /**
     * Get all-time persistent Speed Rush leaderboard
     */
    getLeaderboard: publicProcedure.query(async () => {
      const username = await reddit.getCurrentUsername();
      return await getSlideMatchLeaderboard(username || '');
    }),

    /**
     * Record completed endless runner session and grant shards
     */
    recordEndlessRun: publicProcedure
      .input(
        z.object({
          score: z.number().min(0),
          stagesCleared: z.number().min(0),
        })
      )
      .mutation(async ({ input }) => {
        const username = await reddit.getCurrentUsername();
        return await recordSlideMatchEndlessRun(
          username || '',
          input.score,
          input.stagesCleared
        );
      }),

    /**
     * Get a specific Slide Match puzzle by ID
     */
    getById: publicProcedure
      .input(z.string())
      .query(async ({ input }) => {
        return await getSlideMatchPuzzle(input);
      }),

    /**
     * Get the Slide Match stage featured on this specific Reddit post (if any)
     */
    getPostStage: publicProcedure
      .input(z.object({ postId: z.string().optional() }).optional())
      .query(async ({ input }) => {
        const pId = input?.postId || context.postId;
        if (!pId) return null;
        const stageId = await redis.get(`post_slidematch_stage:${pId}`);
        if (!stageId) return null;
        return await getSlideMatchPuzzle(stageId);
      }),

    /**
     * Record a win in Slide Match (awards stars, no currency shards)
     */
    recordWin: publicProcedure
      .input(
        z.object({
          puzzleId: z.string(),
          slideCount: z.number().min(1),
        })
      )
      .mutation(async ({ input }) => {
        const username = await reddit.getCurrentUsername();
        return await recordSlideMatchWin(username || '', input.puzzleId, input.slideCount);
      }),

    /**
     * Get all Slide Match puzzles across all difficulties (Dev / Mod)
     */
    getAll: devProcedure.query(async () => {
      return await getAllSlideMatchPuzzles();
    }),

    /**
     * Save a Slide Match stage (Dev / Mod)
     */
    saveStage: devProcedure
      .input(
        z.object({
          id: z.string(),
          name: z.string(),
          difficulty: z.enum(['easy', 'medium', 'hard']),
          width: z.number(),
          height: z.number(),
          walls: z.array(z.object({ x: z.number(), y: z.number() })),
          blocks: z.array(
            z.object({
              id: z.string(),
              color: z.string(),
              x: z.number(),
              y: z.number(),
            })
          ),
          targets: z.array(
            z.object({
              id: z.string(),
              color: z.string(),
              x: z.number(),
              y: z.number(),
            })
          ),
          portals: z
            .array(
              z.object({
                id: z.string(),
                color: z.string(),
                x: z.number(),
                y: z.number(),
                dir: z.enum(['Up', 'Down', 'Left', 'Right']),
              })
            )
            .optional(),
          par: z.number().min(1).optional(),
          solutionMoves: z
            .array(
              z.object({
                blockId: z.string(),
                dir: z.enum(['Up', 'Down', 'Left', 'Right']),
              })
            )
            .optional(),
          createdAt: z.number().optional(),
          author: z.string().optional(),
        })
      )
      .mutation(async ({ input }) => {
        const puzzle: SlideMatchPuzzle = {
          ...input,
          createdAt: input.createdAt || Date.now(),
        };
        return await saveSlideMatchPuzzle(puzzle);
      }),

    /**
     * Delete a Slide Match stage (Dev / Mod)
     */
    deleteStage: devProcedure
      .input(z.object({ id: z.string() }))
      .mutation(async ({ input }) => {
        const success = await deleteSlideMatchPuzzle(input.id);
        return { success };
      }),

    /**
     * Reorder stages within a difficulty tier (Dev / Mod)
     */
    reorderStages: devProcedure
      .input(
        z.object({
          difficulty: z.enum(['easy', 'medium', 'hard']),
          orderedIds: z.array(z.string()),
        })
      )
      .mutation(async ({ input }) => {
        await reorderSlideMatchPuzzles(input.difficulty, input.orderedIds);
        return { success: true };
      }),

    /**
     * Reinitialize sample Slide Match stages (Dev / Mod)
     */
    initSamples: devProcedure.mutation(async () => {
      await initializeSlideMatchSamples();
      return { success: true };
    }),

    /**
     * Get the currently queued stage for the next automated weekly post (Dev / Mod)
     */
    getScheduledWeeklyStage: devProcedure.query(async () => {
      const stageId = await getNextScheduledSlideMatchStage();
      const stage = stageId ? await getSlideMatchPuzzle(stageId) : null;
      return { stageId, stage };
    }),

    /**
     * Set or clear the queued stage for the next automated weekly post (Dev / Mod)
     */
    setScheduledWeeklyStage: devProcedure
      .input(z.object({ stageId: z.string().nullable() }))
      .mutation(async ({ input }) => {
        await setNextScheduledSlideMatchStage(input.stageId);
        return { success: true, stageId: input.stageId };
      }),
  }),

  /**
   * Survey & Poll Posts Management (Dev / Mod & Players)
   */
  survey: router({
    /**
     * Create a new survey post on Reddit and initialize its state in Redis (Dev / Mod only)
     */
    createPost: devProcedure
      .input(
        z.object({
          title: z.string().min(1),
          description: z.string().optional(),
          options: z
            .array(
              z.object({
                id: z.string().optional(),
                text: z.string().min(1),
              })
            )
            .min(2)
            .max(8),
          allowMultiple: z.boolean(),
        })
      )
      .mutation(async ({ input }) => {
        return await createSurveyPost(input);
      }),

    /**
     * Get survey data, user voting status, and results for the current post
     */
    getForPost: publicProcedure
      .input(z.object({ postId: z.string().optional() }).optional())
      .query(async ({ input }) => {
        return await getSurveyForPost(input?.postId);
      }),

    /**
     * Get full vote counts and percentage breakdown for a survey (Dev / Mod only)
     */
    getResults: devProcedure
      .input(z.object({ surveyId: z.string() }))
      .query(async ({ input }) => {
        return await getSurveyResults(input.surveyId);
      }),

    /**
     * Submit a vote for a survey (Strictly 1 vote per Reddit account)
     */
    submitVote: publicProcedure
      .input(
        z.object({
          surveyId: z.string(),
          optionIds: z.array(z.string()).min(1),
        })
      )
      .mutation(async ({ input }) => {
        return await submitSurveyVote(input.surveyId, input.optionIds);
      }),

    /**
     * List all historical surveys for the Dev Panel dashboard (Dev / Mod only)
     */
    list: devProcedure.query(async () => {
      return await listAllSurveys();
    }),
  }),
  book: t.router({
    /**
     * Get the player's Lichtenberg Book progression state
     */
    getProgress: publicProcedure.query(async () => {
      const username = await reddit.getCurrentUsername();
      return await getUserBookProgress(username || '');
    }),

    /**
     * Developer/Moderator helper: set user book points
     */
    devSetPoints: devProcedure
      .input(z.object({ points: z.number().min(0) }))
      .mutation(async ({ input }) => {
        const username = await reddit.getCurrentUsername();
        return await setDevBookPoints(username || '', input.points);
      }),
  }),
});

export type AppRouter = typeof appRouter;
