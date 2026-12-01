import { initTRPC } from '@trpc/server';
import { transformer } from '../shared/transformer';
import { Context } from './context';
import { TRPCError } from '@trpc/server';
import { calculatePuzzlePar, calculateStars, getSolutionHeaderTitle } from '../shared/puzzle';
import { replaySolution } from '../shared/solutionReplay';
import { context, reddit, redis } from '@devvit/web/server';
import { isModerator } from './dev';
import {
  getPuzzle,
  getPuzzlesByDifficulty,
  getPuzzleIdsByDifficulty,
  getPuzzleStats,
  updatePuzzleStats,
  createPuzzle,
  getActivePuzzle,
  getLeaderboard,
  updateLeaderboard,
  getPuzzleAliases,
  getCommunityPuzzles,
  ensureDailyEasyPuzzle,
  ensureDailyStandardPuzzle,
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
  recordDistinctStats,
  UserStreakData,
} from './core/progress';
import { getDailyPuzzleCounter, getPostIdForPuzzle } from './core/post';
import { getTutorialPages } from './core/howto';
import { generateScoreHash } from './core/scoreVerification';
import { recordAnalyticsEvent } from './core/analytics';
import { Puzzle, PuzzleDifficulty, DailyTier, DailyFormatVersion, DailyTierInfo } from '../shared/types';
import { getTierMeta, calculatePuzzleTier, isSixTierDaily } from '../shared/difficultyTiers';
import { z } from 'zod';

const moveDirEnum = z.enum(['Up', 'Down', 'Left', 'Right']);
const dailyTierEnum = z.enum([
  'very-easy',
  'easy',
  'medium',
  'hard',
  'very-hard',
  'extreme',
  'standard',
]);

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

export const appRouter = t.router({
  init: t.router({
    get: publicProcedure.query(async () => {
      const username = await reddit.getCurrentUsername();

      return {
        postId: context.postId,
        subredditName: context.subredditName,
        username,
      };
    }),
  }),
  currency: t.router({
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

        const resolveIsMainAppPost = async (p: Puzzle | null, nVal: number): Promise<boolean> => {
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
     * Reveal the stored solution. Revealing before solving marks the attempt so it
     * earns no rewards or leaderboard placement.
     */
    getSolution: publicProcedure
      .input(z.object({ puzzleId: z.string() }))
      .mutation(async ({ input }) => {
        const puzzle = await getPuzzle(input.puzzleId);
        if (!puzzle) {
          throw new TRPCError({ code: 'NOT_FOUND', message: 'Puzzle not found' });
        }
        const moves = puzzle.solutionMoves && puzzle.solutionMoves.length > 0 ? puzzle.solutionMoves : [];
        const username = await reddit.getCurrentUsername();
        let markedRevealed = false;
        if (username && moves.length > 0) {
          const completed = await getCompletedPuzzles(username);
          if (!completed.includes(input.puzzleId)) {
            await redis.set(`solution_revealed:${input.puzzleId}:${username}`, '1');
            await redis.expire(`solution_revealed:${input.puzzleId}:${username}`, 60 * 60 * 24 * 30);
            markedRevealed = true;
          }
        }
        const par = typeof puzzle.par === 'number' && puzzle.par > 0 ? puzzle.par : calculatePuzzlePar(puzzle);
        return { moves, par, markedRevealed };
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
        return { success: true, recorded: shouldIncrement, startBonus };
      }),

    /**
     * Record a unique completion and score on a puzzle
     */
    recordCompletion: publicProcedure
      .input(
        z.object({
          puzzleId: z.string(),
          // The player's move list; the server replays it to verify the solve and count pushes.
          moves: z.array(moveDirEnum).min(1).max(5000),
          solveTime: z.number().optional(),
        })
      )
      .mutation(async ({ input }) => {
        const { postId } = context;
        const rawUsername = await reddit.getCurrentUsername();
        const effectiveUser = rawUsername || 'Player';

        const puzzleForVerify = await getPuzzle(input.puzzleId);
        if (!puzzleForVerify) {
          throw new TRPCError({ code: 'NOT_FOUND', message: 'Puzzle not found' });
        }
        const verified = replaySolution(puzzleForVerify, input.moves);
        if (!verified.solved) {
          throw new TRPCError({ code: 'BAD_REQUEST', message: 'Submitted moves do not solve this puzzle' });
        }
        const verifiedPar =
          typeof puzzleForVerify.par === 'number' && puzzleForVerify.par > 0
            ? puzzleForVerify.par
            : calculatePuzzlePar(puzzleForVerify);
        const score = verified.pushes;
        const moveCount = verified.movesUsed;
        const verifiedStars = calculateStars(score, verifiedPar);
        // Each tile step takes at least ~120ms in the client; don't accept faster times.
        const solveTime = Math.max(Math.round(input.solveTime ?? 0), Math.ceil(moveCount * 0.1), 1);
        const solutionRevealed = rawUsername
          ? Boolean(await redis.get(`solution_revealed:${input.puzzleId}:${rawUsername}`))
          : false;

        const aliases = await getPuzzleAliases(input.puzzleId);
        if (postId && !aliases.includes(postId)) {
          aliases.push(postId);
        }

        const isCustomPuzzle = input.puzzleId.startsWith('custom-');
        const result = await markPuzzleCompleted(effectiveUser, input.puzzleId, aliases);
        const isNewCompletion = result.isNew;

        let rewardedAmount = 0;
        let starReward = 0;
        let stars: number = verifiedStars;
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
        const streakRewards: Array<{ type: string; id: string; name: string }> = [];

        if (rawUsername && !isCustomPuzzle && !solutionRevealed) {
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

          const starRec = await recordPuzzleStars(rawUsername, input.puzzleId, verifiedStars);
          starReward = starRec.starReward;
          stars = starRec.currentStars;

          streakResult = await recordDailyStreak(rawUsername);

          const targetCount = puzzleObj?.targets?.length || 0;

          await recordDistinctStats(rawUsername, {
            targetBlocksCompleted: targetCount,
            blockPushes: score,
            pieceMoves: moveCount,
          });

          if (streakResult.currentStreak > 0) {
            await updateUserStreakFlair(rawUsername, streakResult.currentStreak);
          }
        }

        // Revealed-solution solves still count toward the streak, but earn no rewards or ranking.
        if (rawUsername && solutionRevealed) {
          streakResult = await recordDailyStreak(rawUsername);
        }

        // Only signed-in players who solved without revealing the solution are ranked.
        if (rawUsername && !solutionRevealed) {
          for (const keyId of aliases) {
            await updateLeaderboard(keyId, {
              username: rawUsername,
              score,
              solveTime,
              moveCount,
            });
          }
        }

        if (rawUsername) {
          const verifiedKey = `verified_score:${input.puzzleId}:${rawUsername}`;
          const prev = await redis.get(verifiedKey);
          const prevScore = prev ? (JSON.parse(prev) as { pushes: number }).pushes : Infinity;
          if (score <= prevScore) {
            await redis.set(
              verifiedKey,
              JSON.stringify({ pushes: score, moves: moveCount, solveTime, stars: verifiedStars, par: verifiedPar, solutionRevealed })
            );
            await redis.expire(verifiedKey, 60 * 60 * 24 * 30);
          }
        }

        // Update puzzle stats across all puzzle key aliases (only +1 completion for NEW completions)
        await updatePuzzleStats(input.puzzleId, {
          completions: isNewCompletion ? 1 : 0,
          scores: [score],
          times: [solveTime],
          moves: [moveCount],
        });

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
          pushes: score,
          moveCount,
          par: verifiedPar,
          solutionRevealed,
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
          // Score numbers sent by the client are ignored; the verified record is used instead.
          pushes: z.number().optional(),
          par: z.number().optional(),
          moves: z.number().optional(),
          solveTime: z.number().optional(),
          stars: z.number().optional(),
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

        if (!input.puzzleId) {
          return { success: false, reason: 'Missing puzzle to share a score for.' };
        }
        const verifiedRaw = await redis.get(`verified_score:${input.puzzleId}:${username}`);
        if (!verifiedRaw) {
          return { success: false, reason: 'Finish the puzzle first to share a verified score.' };
        }
        const verifiedScore = JSON.parse(verifiedRaw) as {
          pushes: number;
          moves: number;
          solveTime: number;
          stars: number;
          par: number;
          solutionRevealed?: boolean;
        };
        const pushes = verifiedScore.pushes;
        const movesTaken = verifiedScore.moves;
        const solveTimeSec = verifiedScore.solveTime;
        const starsEarned = verifiedScore.solutionRevealed ? 1 : verifiedScore.stars;
        const parValue = verifiedScore.par;

        const formatTime = (sec: number) => {
          if (sec < 60) return `${sec}s`;
          const m = Math.floor(sec / 60);
          const s = sec % 60;
          return `${m}m ${s < 10 ? '0' : ''}${s}s`;
        };

        const verificationCode = generateScoreHash({
          puzzleId: input.puzzleId || 'p',
          username: username || 'anon',
          pushes,
          moves: movesTaken,
          solveTime: solveTimeSec,
          stars: starsEarned,
          blockOrderEmojis: input.blockOrderEmojis,
        });

        const ratingText = verifiedScore.solutionRevealed
          ? '💡 (Solved with the solution shown)'
          : starsEarned === 3 ? '⭐⭐⭐ (Par Master)' : starsEarned === 2 ? '⭐⭐ (Great Job)' : '⭐ (Completed)';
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
          `- 🚀 **Pushes**: **${pushes}** / ${parValue} Par\n` +
          `- 👣 **Moves**: ${movesTaken} steps\n` +
          `- ⏱️ **Solve Time**: ${formatTime(solveTimeSec)}\n` +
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

      return {
        puzzles: campaignPuzzles,
        completedIds: completed,
        stars,
        streak,
      };
    }),
  }),
  progress: t.router({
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
  }),
  howto: t.router({
    getAll: publicProcedure.query(async () => {
      return await getTutorialPages();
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
            'game_solution_viewed',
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
  }),
});

export type AppRouter = typeof appRouter;
