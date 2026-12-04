# Block Down

**Block Down** is a daily space puzzle for Reddit, built with **Devvit Web**. Every day a new 9×9 puzzle is posted to the subreddit. Tap a fuel cell and a little tug drone latches on, then launch it: with nothing to slow it down in space, it drifts until an asteroid or another cell stops it, or until it slides onto its own port and the port's clamps catch it. There's no border, so a cell launched toward nothing is lost and you restart. Dock every cell in its matching port (cyan cells carry fuel, amber cells carry salvage) in as few launches as possible.

---

## How It Plays

* **Launching**: tap a fuel cell so the tug latches on, then swipe, press an arrow key, or tap a landing marker.
* **Space**: launches stop against asteroids or other cells, or on the cell's own port. Ports only catch their own color; other cells pass over them. A docked cell can be launched back out. Red ✕ markers show launches that drift off.
* **Par and stars**: par is the exact minimum number of launches. 3 stars at par, 2 within two launches.
* **Collisions**: every daily's par solution needs at least one launch that stops against another cell.
* **Undo / Restart / Show solution**: `U` undoes, `R` restarts, Space switches cell. Revealing the solution before solving keeps you off the leaderboard.

---

## Daily Loop

* Puzzles come from `src/shared/launchGenerator.ts`: a reverse breadth-first search from the solved state gives the exact minimum launches from every start position, then starts are scored for quality (few par routes, required cube collisions, both cubes pulling weight, fly-off traps).
* Daily difficulty stays between par 7 and par 11 (6/10 to 10/10) on a weekly curve (`src/shared/dailyDifficulty.ts`): Mon par 7, Tue 8, Wed 9, Thu 9, Fri 10, Sat 11, Sun 10. Every daily has two fuel cells and at least one required cell-on-cell stop.
* The `daily-pipeline` task (hourly) pre-generates the next two days. The `daily-post` task (00:00 UTC) posts `Daily Puzzle #N · x/10 Label` with a pinned scores comment. If nothing is pre-generated it generates live, then falls back to a verified bank (`src/server/core/puzzleBank.ts`).
* **One daily per date**: an atomic lock means scheduler retries, the moderator menu item and app install can never create a second daily for the same day.
* **Leaderboards** are Redis sorted sets ranked by launches, then time. Time is measured on the server from the player's first open of the puzzle. Only a player's first solve is ranked.
* When the new daily posts, the previous days' podiums are awarded and a winners comment is posted (once per date).
* **Solve tracking**: each daily records players, first solves, par solves, reveals, and average launches and time (`src/server/core/stats.ts`). Moderators see 14 days of history in the 📊 panel inside any daily post, or today's numbers from the subreddit menu item "Block Down stats".
* Players build **daily streaks** by solving that day's daily. Streak milestones update their subreddit flair.
* Older daily posts made with the previous push rules show a short "retired" screen linking to today's daily.

---

## Project Layout

* `src/client` holds the React UI that runs in the Reddit iframe.
  * `splash.html` / `splash.tsx` is the inline feed view: a showcase board (not today's puzzle) and today's details.
  * `game.html` / `game.tsx` is the expanded view (`game/GameApp.tsx`).
  * `components/SpaceBoard.tsx` renders the board for both views; `game/useLaunchPlay.ts` runs a play session.
* `src/server` holds the Hono + tRPC backend (Redis, Reddit API).
  * `trpc.ts` defines the API: `daily.summary`, `puzzle.open/complete/leaderboard/reveal/shareScore`.
  * `core/` contains puzzles, posts, the pipeline, leaderboards, progress/streaks, legacy awards and analytics.
  * `routes/` contains the menu, scheduler and trigger endpoints registered in `devvit.json`.
* `src/shared` holds code used on both sides: `launchRules.ts` (the one movement implementation, used by the client, server verification and the solver), the generator, daily difficulty and types.
* `DATABASE_SCHEMA.md` documents the Redis keys.

---

## Tech Stack

* **Frontend**: React 19, Vite (plain CSS; Pixelify Sans bundled in `src/client/assets/fonts`)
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
