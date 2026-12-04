# Block Down Redis Schema

All data lives in the app's Devvit Redis. Keys below are what the launch-rules game reads and writes.
Data from the old push-rules game (see "Legacy keys") is left in place and only read to detect retired posts and for the one-time Light Whisps migration.

## Puzzles and posts

| Key | Type | Value |
|---|---|---|
| `puzzle_v2:{puzzleId}` | string (JSON) | `Puzzle` (`src/shared/types.ts`): board, cubes, beacons, par, solution, `difficulty10`, `date`. Daily ids are `daily-YYYY-MM-DD`. |
| `post_puzzle_v2:{postId}` | string | Puzzle id shown in that post. |
| `puzzle_post_v2:{puzzleId}` | string | Post id for that puzzle (used for score comments). |
| `date_post:{date}` | string | Post id of that date's daily. Shared with the old game. |
| `post_number:{postId}` / `number_post:{n}` | string | Daily number ↔ post id. Shared with the old game. |
| `daily-puzzle-counter` | string (int) | Last daily number. Incremented atomically with `incrBy`. |
| `daily_lock:{date}` | string (int) | Once-per-date posting lock. The caller whose `incrBy` returns 1 posts. 48h TTL. Cleared if posting fails or the daily post is deleted. |
| `post_scores_comment:{postId}` | string | Id of the pinned scores comment. |
| `podium_finalized:{date}` | string (int) | Set once a date's podium has been awarded (via `incrBy`, so it runs once). |
| `daily_pipeline:ready:{date}` | string (JSON) | Pre-generated puzzle waiting for that date. 7-day TTL. |
| `daily_pipeline:attempt:{date}` | string (int) | Pipeline attempt counter (seeds each attempt differently). 7-day TTL. |
| `post_share_image_url_v6` | string | Cached Reddit CDN URL of the share image. |

## Leaderboards and runs

| Key | Type | Value |
|---|---|---|
| `lb:{puzzleId}` | sorted set | Member = username, score = `launches * 100000 + seconds`. Lower is better. One entry per player (first ranked solve). |
| `solves:{puzzleId}` | string (int) | Count of first solves, ranked or not. |
| `run_start:{puzzleId}:{user}` | string (ms) | When the player first opened the puzzle in the game view. Solve time is measured from here. 14-day TTL. |
| `result_v2:{puzzleId}:{user}` | string (JSON) | The player's first finished run: `launches`, `seconds`, `stars`, `revealed`, `ranked`. 30-day TTL. |
| `solution_revealed_v2:{puzzleId}:{user}` | string | Set when a player reveals the solution before solving. 30-day TTL. |
| `result_claim_v2:{puzzleId}:{user}` | string (int) | First-solve claim. The request whose `incrBy` returns 1 records the first solve, so a double-submit counts once. Released if saving fails. 30-day TTL. |

## Daily stats (no goal yet)

| Key | Type | Value |
|---|---|---|
| `daily_stats:{puzzleId}` | hash | `views` (every game open), `players` (signed-in first opens), `solved` (first solves), `ranked`, `atPar`, `revealed`, `launchesTotal`, `secondsTotal`, `timed`. Updated with `hIncrBy`. |
| `stats:total` | hash | Lifetime `solved` and `atPar`. |
| `mod_check:{subreddit}:{user}` | string | Cached moderator check (`'1'`/`'0'`), 1h TTL. |

Moderators see these in the 📊 panel inside any daily post, or as a one-line summary from the subreddit menu item "Block Down stats".

## Players

| Key | Type | Value |
|---|---|---|
| `user_progress:{user}` | string (JSON) | Completed puzzle ids. |
| `user_attempts:{user}` | string (JSON) | Attempted puzzle ids. |
| `user_stars:{user}` | string (JSON) | Best stars per puzzle id. |
| `user_streak:{user}` | string (JSON) | `currentStreak`, `maxStreak`, `lastSolvedDate`. Only today's daily counts. |
| `user_freezes:{user}` | string (JSON) | Streak freezes used. |
| `user_solve_dates:{user}` | string (JSON) | Dates with a daily solve. |
| `user_distinct_stats:{user}` | string (JSON) | Lifetime totals. |
| `user_podiums:{user}` | string (JSON) | Podium counts. |
| `user_subscribed:{user}` | string | `'true'` once they join from the game. |

Player keys get a 30-day TTL, refreshed on activity.

## Community rocket

`{m}` is the mission number. A player's first solve of today's daily adds one fuel cell (see `src/server/core/rocket.ts`).

| Key | Type | Value |
|---|---|---|
| `rocket:mission` | string (int) | Current mission. Missing means 1. Set by hand to start the next mission. |
| `rocket:goal:{m}` | string (int) | Fuel cells the mission needs. Missing means `FIRST_MISSION_GOAL`. |
| `rocket:fuel:{m}` | string (int) | Fuel cells delivered. Raised with `incrBy`; an add that would pass the goal is taken back, so it never overfills. |
| `rocket:crew:{m}` | sorted set | Member = username, score = fuel cells they delivered. |
| `rocket:started:{m}` | string | Date (UTC) of the first fuel cell. |
| `rocket:full_at:{m}` | string (ms) | When the last fuel cell arrived. The launch is at the first `LAUNCH_HOUR_UTC` after it. |
| `rocket:destination:{m}` / `rocket:planet_look:{m}` | string | The vote winner's destination and planet look (`green`/`red`), written at launch. |
| `rocket:launch_post:{m}` | string | Post id of the launch post. Its presence means the mission has launched. |
| `rocket:launch_lock:{m}` | string (int) | Once-only launch lock (`incrBy` returns 1). Cleared if the launch post fails, so the hourly job can retry. |
| `rocket:status_post` / `rocket:status_lock` | string | The pinned mission post's id, and its once-only creation lock. |
| `rocket_post:{postId}` | string | What a rocket post is: `status` or `launch:{m}`. |

Deleting a mission or launch post clears its keys (`forgetRocketPost`), so it can be posted again.

## Area gold and the destination vote

`{area}` is the area gold belongs to: the mission's number until it launches, then the next one. Each ore deposit in a player's first solve of today's daily refines into 1 gold (see `src/server/core/missionVote.ts`). Gold from older areas stays in Redis but is no longer used.

| Key | Type | Value |
|---|---|---|
| `gold:{area}:earned` | sorted set | Member = lowercase username, score = gold refined in the area. |
| `gold:{area}:spent` | sorted set | Member = lowercase username, score = gold spent on the vote. Raised first and checked against `earned`, so concurrent spends can't overdraw. |
| `vote:{m}:totals` | sorted set | Member = option id, score = gold spent on it. Highest wins at launch; ties go to the option listed first. |
| `vote:{m}:by:{user}` | hash | Option id → gold this player spent on it. |

## Legacy awards (Light Whisps retirement)

| Key | Type | Value |
|---|---|---|
| `legacy_awards` | hash | lowercase username → `LegacyAward` JSON. |
| `legacy_awards_announced` | hash | lowercase username → `'1'` once the player has seen the banner. |
| `legacy_migration:v1:done` | string | Timestamp of the one-time migration. |

## Analytics

`analytics:*` keys (unique players, daily active users, event counts), unchanged. See `src/server/core/analytics.ts`.

## Legacy keys (old push-rules game, read-only)

`puzzle:{id}`, `post_puzzle:{postId}` (its presence marks a post as retired), `leaderboard:{id}`, `puzzles:daily` (read by the Whisps migration), `user_currency:{user}` (converted to legacy awards), and the old tier/format keys (`daily:*`, `daily_tier:*`, `post_format_version:*`, …). Nothing writes these any more; they can be deleted once you no longer need old leaderboards.
