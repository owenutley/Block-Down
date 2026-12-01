# Block Down — Legacy Redis Database Schema

This document records how data was stored in Redis across the application (including legacy Dev Panel, puzzle, post-mapping, user progression, shop, analytics, and mini-game systems) to prevent key-naming conflicts when building or migrating features.

---

## 1. Puzzles & Daily Scheduling (`src/server/core/puzzle.ts`, `src/server/core/post.ts`)

| Key Pattern | Value Format | Notes |
| :--- | :--- | :--- |
| `puzzle:{id}` | JSON (`Puzzle`) | Individual puzzle definition |
| `puzzles:{difficulty}` | JSON (`string[]`) | Array of puzzle IDs (`tutorial`, `daily`, `easy`, `medium`, `hard`, `splash`) |
| `puzzles:community` | JSON (`string[]`) | Community-created puzzle IDs |
| `community_puzzles` | JSON (`Puzzle[]`) | Legacy community puzzles array (from early Dev Panel dump/remove) |
| `daily:{YYYY-MM-DD}` | JSON (`DailyPuzzle`) | Assigned main daily puzzle for date |
| `daily_tier:{YYYY-MM-DD}:{tier}` | JSON / string | Assigned puzzle for a daily tier (`easy`, `standard`, `very-easy`, `extreme`, etc.) |
| `daily_format_version:{YYYY-MM-DD}` | string | `'v1_two_tier' \| 'v2_six_tier' \| 'single_daily'` |
| `daily_difficulty:{YYYY-MM-DD}` | string | Difficulty string for that date |
| `daily_tier_chosen:{YYYY-MM-DD}` | string | Chosen tier for that date |
| `current:daily` | JSON (`DailyPuzzle`) | Today's active daily puzzle |
| `upcoming:puzzles` | JSON (`string[]`) | Queue of upcoming puzzle IDs |
| `past:puzzles` | JSON (`string[]`) | Archived puzzle IDs |
| `active:{type}` | string (`puzzleId`) | Active puzzle for `'splash'` or `'tutorial'` |
| `stats:{puzzleId}` | JSON | Per-puzzle solve/attempt stats |
| `leaderboard:{puzzleId}` | JSON (`LeaderboardEntry[]`) | Per-puzzle leaderboard entries |
| `daily-puzzle-counter` | string (integer) | Sequential daily puzzle counter |
| `podium_finalized:{YYYY-MM-DD}` | `'true'` | Whether daily podium was finalized |
| `post_share_image_url_v2` | string (URL) | Cached Reddit media URL for share image |

### Post ↔ Puzzle Mappings (`src/server/core/post.ts`)
| Key Pattern | Value Format | Notes |
| :--- | :--- | :--- |
| `date_post:{YYYY-MM-DD}` | string (`postId`, e.g. `t3_...`) | Maps date to Reddit post ID |
| `post_puzzle:{postId}` | string (`puzzleId`) | Maps Reddit post ID (with or without `t3_`) to puzzle ID |
| `post_puzzle_easy:{postId}` | string (`puzzleId`) | Maps post ID to easy warm-up puzzle ID |
| `post_puzzle_tier:{postId}:{tierKey}` | string (`puzzleId`) | Maps post ID + tier key to puzzle ID |
| `puzzle_post:{puzzleId}` | string (`postId`) | Reverse map from puzzle ID to post ID |
| `post_number:{postId}` | string (integer) | Daily number for a post |
| `number_post:{number}` | string (`postId`) | Reverse map from daily number to post ID |
| `post_format_version:{postId}` | string | Daily format version for post |
| `post_difficulty:{postId}` | string | Difficulty string for post |
| `post_tier:{postId}` | string | Tier string for post |
| `post_scores_comment:{postId}` | string (`commentId`) | Pinned scores comment ID on daily post |
| `active_main_game_post_id` | string (`postId`) | Active Main Game (Open World / Story Mode) Reddit post ID |

---

## 2. User Progress, Economy & Cosmetics (`src/server/core/progress.ts`, `src/server/core/shop.ts`, `src/server/core/story.ts`)

| Key Pattern | Value Format | Notes |
| :--- | :--- | :--- |
| `user_progress:{username}` | JSON (`string[]`) | Completed puzzle IDs |
| `user_attempts:{username}` | JSON (`string[]`) | Attempted puzzle IDs |
| `user_currency:{username}` | string (integer) | **Retired.** Old Light Whisps balance; converted to a legacy award and deleted (see `core/legacy.ts`) |
| `legacy_awards` | hash (lowercase username → JSON `{ whisps, rank, convertedAt }`) | Permanent legacy badge for players who held Light Whisps |
| `legacy_awards_announced` | hash (lowercase username → `1`) | Player has seen the "Whisps retired" notice |
| `legacy_migration:v1:done` | string (timestamp) | One-time conversion sweep has run (`onAppUpgrade`) |
| `user_stars:{username}` | string / JSON | Total stars earned |
| `user_streak:{username}` | JSON | Daily play streak object |
| `user_podiums:{username}` | JSON | Podium finish counts |
| `user_freezes:{username}` | JSON | Streak freeze tracking |
| `user_distinct_stats:{username}` | JSON | Distinct solve/move stats |
| `user_solve_dates:{username}` | JSON (`string[]`) | Dates solved (`YYYY-MM-DD`) |
| `daily_start_bonus:{username}:{YYYY-MM-DD}` | `'true'` | Daily start bonus claimed flag |
| `daily_share_reward:{username}:{YYYY-MM-DD}` | `'true'` | Daily score-share reward claimed flag |
| `user_subscribed:{username}` | `'true' \| 'false'` | Subreddit subscription status |
| `user_active_theme:{username}` | string (`ThemeId`) | Equipped board theme |
| `user_purchased_themes:{username}` | JSON (`ThemeId[]`) | Unlocked board themes |
| `user_active_char:{username}` | string | Equipped character skin |
| `user_purchased_chars:{username}` | JSON (`string[]`) | Unlocked character skins |
| `user_active_trail:{username}` | string (`TrailId`) | Equipped slide trail |
| `user_purchased_trails:{username}` | JSON (`TrailId[]`) | Unlocked slide trails |
| `user_earned_tier:{tier}:{username}` | `'true'` | Campaign tier earned (`easy`, `medium`, `hard`) |
| `user_earned_streak_{milestone}:{username}` | `'true'` | Streak milestone reward claimed |
| `user_story_progress:{username}` | JSON | Story mode chamber completion (`ch{chapter}_{chamber}`) |

---

## 3. Themes, Tutorials & Community Vault (`src/server/core/theme.ts`, `src/server/core/howto.ts`, `src/server/core/communityVault.ts`, `src/server/core/count.ts`)

| Key Pattern | Value Format | Notes |
| :--- | :--- | :--- |
| `custom_theme_config:{themeId}` | JSON (`ThemeConfig`) | Custom theme overrides from Dev Panel |
| `custom_themes_list` | JSON (`ThemeId[]`) | List of customized theme IDs |
| `tutorial:pages` | JSON (`TutorialPage[]`) | Ordered How-To / Tutorial pages |
| `community_vault:{weekYear}:solves` | string (integer, 30d TTL) | Co-op weekly community solve counter |
| `count` | string (integer) | Simple global counter |

---

## 4. Weekly Challenges (`src/server/core/weeklyChallenge.ts`)

| Key Pattern | Value Format | Notes |
| :--- | :--- | :--- |
| `weekly:{weekId}:puzzles` | JSON (`string[]`) | Submitted puzzle IDs for week |
| `weekly:{weekId}:author:{usernameLower}` | string (`puzzleId`) | Author's submission for week |
| `weekly:{weekId}:user:{usernameLower}` | JSON | User entry for next/current week |
| `weekly:{weekId}:stats:{puzzleId}` | JSON | Per-submission solve/attempt stats |
| `weekly:{weekId}:archive` | JSON | Archived weekly contest results |
| `user:awards:{usernameLower}` | JSON | User's weekly creator trophies |
| `weekly:rewards:pending:{usernameLower}` | JSON | Unclaimed weekly contest rewards |

---

## 5. Slide Match (`src/server/core/slideMatch.ts`)

| Key Pattern | Value Format | Notes |
| :--- | :--- | :--- |
| `slidematch:puzzle:{id}` | JSON (`SlideMatchPuzzle`) | Individual Slide Match stage |
| `slidematch:puzzles:{difficulty}` | JSON (`string[]`) | Stage IDs by difficulty (`easy`, `medium`, `hard`) |
| `slidematch:progress:{username}` | JSON | Completed Slide Match stages |
| `slidematch:stars:{username}` | JSON | Stars per stage |
| `slidematch:best_slides:{username}` | JSON | Best slide counts per stage |
| `slidematch:endless:{username}` | JSON (`SlideMatchEndlessStats`) | Endless Speed Rush personal stats |
| `slidematch:endless_last_reward_date:{username}` | string (`YYYY-MM-DD`) | Last daily reward date for Endless |
| `slidematch:leaderboard:speed_rush_all_time` | JSON (`SlideMatchLeaderboardEntry[]`) | All-time Speed Rush leaderboard |
| `slidematch:total_record_attempts` | string (integer) | Total Endless runs recorded |
| `slidematch:next_scheduled_stage` | string (`stageId`) | Scheduled stage ID for weekly post |
| `slidematch:initialized:v1` | `'true'` | Default stages seeded flag |

---

## 6. Surveys & Lichtenberg Book (`src/server/core/survey.ts`, `src/server/core/bookProgress.ts`)

| Key Pattern | Value Format | Notes |
| :--- | :--- | :--- |
| `survey:{id}` | JSON (`SurveyPostData`) | Survey metadata & options |
| `survey_post:{postId}` | string (`surveyId`) | Maps Reddit post ID to survey ID |
| `survey_votes:{id}` | JSON | Aggregated vote counts per option |
| `survey_user_vote:{id}:{username}` | JSON | User's vote record |
| `surveys:all_list` | JSON (`string[]`) | List of all survey IDs |
| `user_book_points:{username}` | string (integer) | Lichtenberg Book points total |
| `book_activity_lock:{activity}:{username}` | `'true'` (90d TTL) | Deduplication lock for book point awards |

---

## 7. Analytics (`src/server/core/analytics.ts`)

| Key Pattern | Value Format | Notes |
| :--- | :--- | :--- |
| `analytics:users:all` | JSON (`string[]`) | All unique usernames tracked |
| `analytics:dau:{YYYY-MM-DD}` | JSON (`string[]`) | Daily active usernames |
| `analytics:events:total` | JSON (`Record<string, number>`) | Cumulative event counts |
| `analytics:events:daily:{YYYY-MM-DD}` | JSON (`Record<string, number>`) | Daily event counts |
| `analytics:dates:list` | JSON (`string[]`) | Tracked dates index |


## Daily puzzle pipeline (`src/server/core/dailyPipeline.ts`)

| Key | Type | Purpose |
| --- | --- | --- |
| `daily_pipeline:ready:{YYYY-MM-DD}` | string (JSON `GeneratedPuzzle`) | Verified puzzle pre-generated for that date; consumed by the daily post (7-day TTL) |
| `daily_pipeline:progress:{YYYY-MM-DD}` | string (JSON `{ difficulty10, seedCursor, closest, attempts }`) | Generator progress between scheduler slices (7-day TTL) |
