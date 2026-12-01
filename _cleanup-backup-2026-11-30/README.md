# Block Down

**Block Down** is a pixel-art ice-sliding grid puzzle and dungeon adventure game built for Reddit with **Devvit Web**. Guide a duck explorer through stone-and-gold chambers, push crystal-inlaid blocks onto glowing rune target zones, unlock pixel-art archway doors, and step through from the Daily Puzzle into Story Mode.

---

## Core Gameplay

* **Grid Movement**: Move your duck character one tile at a time across the dungeon floor using the arrow keys (plus `W`/`A`/`S`/`D` in Story Mode) or touch swipes.
* **Ice-Slide Block Physics**: Pushing a crystal block sends it sliding continuously until it collides with a wall, another block, or the board boundary.
* **Portals**: Colored portal pairs teleport sliding blocks across the grid and redirect their momentum.
* **Unlocking the Doorway**: When every block rests on its matching target rune, its crystal gem glows and the pixel-art archway door at the top of the board unlocks. Walk through the open doorway to advance.
* **Controls & Helpers**:
  * **Arrow Keys** (or **Swipe**): Move and push blocks
  * **`U` / Undo**: Step back your last move
  * **`R` / Reset**: Restart the current puzzle

---

## Game Modes

### 1. Daily Puzzle
A fresh daily puzzle posted directly to the subreddit. Solve the puzzle to unlock the top archway door and step straight into Story Mode.

### 2. Story Mode (Sanctuary)
Explore interconnected pixel-art dungeon chambers (`Sanctuary`). Walk through chambers, unlock sealed doors by solving embedded door puzzles, and interact with the Game Table to launch puzzles.

### 3. Puzzle Maker & Community Challenges
Build custom 9x9 levels with walls, crystal blocks, target runes, and portals. Verify your puzzle is solvable and publish it as a Reddit post for the community to play.

### 4. Slide Match & Cosmetics
* **Slide Match**: A fast-paced companion block-sliding mode.
* **Shop & Profile**: Earn **Light Whisps** to unlock board themes, character skins, and slide trails, and track your play streaks and stats.

---

## Tech Stack

* **Frontend**: React 19, Tailwind CSS 4, Vite (Devvit Web iframe)
* **Backend**: Node.js 22 serverless environment, Hono, tRPC v11
* **Storage**: Redis via `@devvit/web/server`
* **Testing**: Vitest

---

## Development Setup

### Prerequisites
* Node.js v22 or higher
* Reddit account with developer access to a test subreddit
* Devvit CLI

### Running Locally
1. Install dependencies:
   ```bash
   npm install
   ```
2. Log in with Devvit:
   ```bash
   npm run login
   ```
3. Start the dev server:
   ```bash
   npm run dev
   ```
4. Open the playtest URL printed in your terminal.

### Checks & Publishing
* Type-check: `npm run type-check`
* Lint: `npm run lint`
* Run tests: `npm run test`
* Deploy to Reddit: `npm run deploy`
* Submit for review: `npm run launch`
