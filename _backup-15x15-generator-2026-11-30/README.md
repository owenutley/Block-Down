# Block Down

**Block Down** is a daily ice-sliding block puzzle for Reddit, built with **Devvit Web**. Every day a new puzzle is posted to the subreddit. Steer a pixel-art Sentinel around the board, push crystal blocks onto their matching target runes, and try to finish in as few pushes as possible.

---

## How It Plays

* **Grid movement**: Move one tile at a time with the arrow keys or swipes.
* **Ice-slide pushes**: A pushed block slides until it hits a wall, another block, or the edge of the board.
* **Portals**: Colored portal pairs teleport sliding blocks and redirect their momentum.
* **Par and stars**: Each puzzle has a par push count. Finishing at or under par earns more stars.
* **Undo / Reset**: `U` undoes your last move and `R` restarts the puzzle.

---

## Daily Loop

* A scheduler task (`daily-post`, 00:00 UTC) generates the day's puzzle and posts it as `Daily Puzzle #N · Medium|Hard`, with a pinned scores comment.
* When the new daily is posted, the previous day's leaderboard is finalized and the podium finishers are rewarded.
* Players build **daily streaks**. Streak milestones update their subreddit flair.
* After solving, players can post a score comment (pushes vs. par, time, stars, block order) to the post thread.
* Older daily posts still work and serve the puzzle they were created with, including posts from the earlier two-tier and six-tier formats.

---

## Project Layout

* `src/client` holds the React UI that runs in the Reddit iframe.
  * `splash.html` / `splash.tsx` is the inline feed view. Keep it light.
  * `game.html` / `game.tsx` is the expanded game view (`GameContainer` → `GameBoard`).
* `src/server` holds the Hono + tRPC backend (Redis, Reddit API).
  * `trpc.ts` defines the API used by the client.
  * `core/` contains puzzles, posts, progress/streaks, leaderboards, analytics and score verification.
  * `routes/` contains the menu, scheduler and trigger endpoints registered in `devvit.json`.
* `src/shared` holds code used on both sides: the puzzle simulation, the backtracking puzzle generator, difficulty tiers and types.
* `tools/` and `scripts/` contain dev-only generator diagnostics and batch tests (not shipped).
* `DATABASE_SCHEMA.md` documents the Redis keys.

---

## Tech Stack

* **Frontend**: React 19, Tailwind CSS 4, Vite
* **Backend**: Node.js 22 (Devvit serverless), Hono, tRPC v11
* **Storage**: Redis via `@devvit/web/server`
* **Testing**: Vitest

---

## Development

1. `npm install`
2. `npm run login` to log in to Devvit
3. `npm run dev` to playtest on the dev subreddit (`block_down_dev`)

### Checks & Publishing

* `npm run type-check`
* `npm run lint`
* `npm run test`
* `npm run deploy` runs all checks, then uploads
* `npm run launch` deploys and submits for review
