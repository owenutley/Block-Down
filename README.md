# Block Down

**Block Down** is a daily space puzzle for Reddit, built with **Devvit Web**. Every day a new 9×9 puzzle is posted to the subreddit. Tap a block and a little tug drone latches on, then launch it: with nothing to slow it down in space, it drifts until an asteroid or another block stops it, or until it slides onto its own port and the port's clamps catch it. There's no border, so a block launched toward nothing is lost and you restart. Dock every block in its matching port in as few launches as possible.

Cyan blocks are **fuel cells** and amber blocks are **unrefined ore deposits**. Every solve feeds a **community mission**: fuel cells fill a shared rocket, and ore is refined into gold that players spend to vote on where the rocket goes next.

---

## How It Plays

* **Launching**: tap a block so the tug latches on, then swipe, press an arrow key, or tap a landing marker.
* **Space**: launches stop against asteroids or other blocks, or on the block's own port. Ports only catch their own color; other blocks pass over them. A docked block can be launched back out. Red ✕ markers show launches that drift off.
* **Par and stars**: par is the exact minimum number of launches. 3 stars at par, 2 within two launches.
* **Collisions**: every daily's par solution needs at least one launch that stops against another block.
* **Undo / Restart / Show solution**: `U` undoes, `R` restarts, Space switches block. Revealing the solution before solving keeps you off the leaderboard.
* **Win card**: stars with a line explaining them against par, rank ("#3 of 41 today"), streak, the rocket's fuel gauge, gold refined, an optional note when sharing your score, and a countdown to the next daily. Replays show your first solve, which is the one that counts.

---

## Community Mission

One rule drives it all: a signed-in player's **first solve of today's daily** counts once per day. Replays, older dailies and signed-out players add nothing. The first-solve claim is atomic, so a double-submit can't count twice.

### The rocket (fuel)

* Each counted solve delivers **one fuel cell** to the current mission's tank. Mission 1 needs **500** (`FIRST_MISSION_GOAL` in `src/server/core/rocket.ts`).
* A pinned **mission post** shows the rocket standing on its asteroid with the tank filling. It's created and pinned automatically on app install and upgrade, or from the moderator menu item **"Post the rocket status"**.
* When the tank fills, fuel stops counting and the mission post counts down to the next **18:00 UTC** launch (`LAUNCH_HOUR_UTC`, kept in step with the `rocket-launch` cron in `devvit.json`).
* At launch time a **launch post** goes up and takes the mission post's pin. It plays the flight once when scrolled into view: ignition on the asteroid, liftoff, cruise, and touchdown on the destination planet. The hourly job retries a failed launch, and the launch can never post twice.
* The next mission is set by hand (`rocket:mission` and `rocket:goal:{n}` in Redis).

### Gold and the destination vote

* Each ore deposit docked in a counted solve refines into **1 gold** that the player keeps (`GOLD_PER_ORE` in `src/server/core/missionVote.ts`).
* Gold belongs to the current **area**. Players spend it on the mission post's **Vote** tab: pick a destination, choose an amount with − / + / All, and confirm with a button that spells out the spend ("Spend 5 gold on the Green Planet"). Spending is final, and spends are checked atomically so gold can't be overspent.
* Voting closes at launch time. The destination with the most gold wins (ties go to the one listed first) and becomes the launch's destination, with the arrival planet in its colors.
* Once the rocket launches, new gold belongs to the next area, and any unspent gold from the old area becomes obsolete.
* Each mission's choices are set in code in `MISSION_VOTES` (`src/server/core/missionVote.ts`). Mission 1: the **Green Planet** (full of green life) or the **Red Planet** (full of red rock).

---

## Daily Loop

* Puzzles come from `src/shared/launchGenerator.ts`: a reverse breadth-first search from the solved state gives the exact minimum launches from every start position, then starts are scored for quality (few par routes, required block collisions, both blocks pulling weight, fly-off traps).
* Daily difficulty stays between par 7 and par 11 (6/10 to 10/10) on a weekly curve (`src/shared/dailyDifficulty.ts`): Mon par 7, Tue 8, Wed 9, Thu 9, Fri 10, Sat 11, Sun 10. Every daily has two blocks (one fuel cell, one ore deposit) and at least one required block-on-block stop.
* The `daily-pipeline` task (hourly) pre-generates the next two days and retries a failed rocket launch. The `daily-post` task (00:00 UTC) posts `Daily Puzzle #N · x/10 Label` with a pinned scores comment. If nothing is pre-generated it generates live, then falls back to a verified bank (`src/server/core/puzzleBank.ts`).
* **One daily per date**: an atomic lock means scheduler retries, the moderator menu item and app install can never create a second daily for the same day. The post is linked to its puzzle right after it's created, so a failed approve or follow-up step can't lead to a duplicate.
* **Leaderboards** are Redis sorted sets ranked by launches, then time. Time is measured on the server from the player's first open of the puzzle. Only a player's first solve is ranked.
* When the new daily posts, the previous days' podiums are awarded and a winners comment is posted (once per date).
* **Solve tracking**: each daily records players, first solves, par solves, reveals, and average launches and time (`src/server/core/stats.ts`). Moderators see 14 days of history in the stats panel inside any daily post, or today's numbers from the subreddit menu item "Block Down stats".
* Players build **daily streaks** by solving that day's daily. Streak milestones update their subreddit flair.
* **Play buttons open the game directly.** From the mission and launch posts, and from older daily posts made with the previous push rules, *Play* opens today's daily in the game view.

---

## Look and Sound

* **Pixel art throughout**, all drawn in code with no image files: the tug drone, the rocket, its asteroid, the vote planets and the UI icons are SVG pixel grids (the art is readable as text in each component). Headings use Pixelify Sans.
* **Splash**: the feed view plays a real 4-launch showcase puzzle (`src/shared/demoPuzzle.ts`, not today's daily, so nobody studies the board before their timer starts). It pauses when scrolled away and holds still for reduced-motion players.
* **Sound**: a working space dock, synthesized live with Web Audio (`src/client/utils/audio.ts`): a magnetic clamp when the tug latches on, thruster ignition on launch, a hull impact when a block stops, four docking clamps and a rising power-up when a port catches a block, a servo rewind on undo, and a "systems online" chime on a solve. The mute setting is saved per device.

---

## Project Layout

* `src/client` holds the React UI that runs in the Reddit iframe.
  * `splash.html` / `splash.tsx` is the inline view of each daily post: the showcase board and today's details.
  * `game.html` / `game.tsx` is the expanded game view (`game/GameApp.tsx`, `game/FuelPanel.tsx` for the win card's mission panel).
  * `rocket.html` / `rocket.tsx` is the mission post (Mission and Vote tabs) and the launch post (`components/LaunchScene.tsx`).
  * `components/` holds the board (`SpaceBoard.tsx`, shared by the splash, how-to and game) and the pixel-art sprites and icons. `game/useLaunchPlay.ts` runs a play session.
* `src/server` holds the Hono + tRPC backend (Redis, Reddit API).
  * `trpc.ts` defines the API: `daily.summary`, `puzzle.open/complete/leaderboard/reveal/shareScore`, `rocket.status/vote`, `stats.daily`, `subreddit.subscribe/isSubscribed` and `analytics.trackEvent`.
  * `core/` contains puzzles, posts, the pipeline, leaderboards, progress/streaks, the rocket (`rocket.ts`), area gold and the vote (`missionVote.ts`), legacy awards and analytics.
  * `routes/` contains the menu, scheduler and trigger endpoints registered in `devvit.json`.
* `src/shared` holds code used on both sides: `launchRules.ts` (the one movement implementation, used by the client, server verification and the solver), the generator, the showcase puzzle, daily difficulty and types.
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

Uploading a new version creates and pins the mission post on every subreddit the app is installed on. To see a launch without waiting for a full tank, set `rocket:goal:1` in Redis to a small number on the dev subreddit.

### Checks & Publishing

* `npm run type-check`
* `npm run lint`
* `npm run test`
* `npm run deploy` runs all checks, then uploads
* `npm run launch` deploys and submits for review
