/**
 * Puzzle difficulty levels
 */
export type PuzzleDifficulty = 'tutorial' | 'daily' | 'easy' | 'medium' | 'hard' | 'splash' | 'custom';

export type Position = { x: number; y: number };

export type PuzzleBlock = {
  id: string;
  color: string;
  x: number;
  y: number;
};

export type PuzzleTarget = {
  id: string;
  color: string;
  x: number;
  y: number;
};

export type PortalDirection = 'Up' | 'Down' | 'Left' | 'Right';

export type PuzzlePortal = {
  id: string;
  color: string;
  x: number;
  y: number;
  dir: PortalDirection;
};

/**
 * Individual puzzle structure
 */
export type Puzzle = {
  id: string;
  name: string;
  difficulty: PuzzleDifficulty;
  width: number;
  height: number;
  player: Position;
  walls: Position[];
  blocks: PuzzleBlock[];
  targets: PuzzleTarget[];
  portals?: PuzzlePortal[];
  createdAt: number; // Unix timestamp
  par?: number; // Target push count (saved par)
  playerMoves?: string[]; // Used for splash screen automated playback
  splashMovesCount?: number; // Used to customize the number of moves shown on the splash page
  solutionMoves?: string[]; // Generated solution moves for automated verification/playback
  author?: string;
  theme?: string;
  character?: string;
  postId?: string;
  /** Daily difficulty out of 10 (15x15 generator dailies). */
  difficultyLevel?: number;
};

export type DailyFormatVersion = 'v1_two_tier' | 'v2_six_tier' | 'single_daily';

export type DailyDifficultyTier = 1 | 2 | 3 | 4 | 5 | 6;

export type DailyTierKey =
  | 'very-easy'
  | 'easy'
  | 'medium'
  | 'hard'
  | 'very-hard'
  | 'extreme';

export type DailyTier = DailyTierKey | 'standard';

export type DailyTierInfo = {
  tier: DailyTier;
  tierLevel?: DailyDifficultyTier | undefined;
  puzzleId: string;
  name: string;
  par?: number | undefined;
  blocksCount: number;
  completed: boolean;
};

/**
 * Daily puzzle assignment
 */
export type DailyPuzzle = {
  date: string; // YYYY-MM-DD format
  puzzleId: string;
  difficulty: PuzzleDifficulty;
  assignedAt: number; // Unix timestamp
  easyPuzzleId?: string;
  tierPuzzles?: Record<DailyDifficultyTier, string> | undefined;
  dailyFormat?: DailyFormatVersion | undefined;
};

export type SolverBlock = {
  id: string;
  color: string;
  x: number;
  y: number;
};

export type SolverTarget = {
  id: string;
  color: string;
  x: number;
  y: number;
};

export type PushInteractionStep = {
  blockId: string;
  color: string;
  dir: 'Up' | 'Down' | 'Left' | 'Right';
  from: Position;
  to: Position;
  dist: number;
  stoppedBy: 'block' | 'wall' | 'border';
  stoppedByBlockId?: string | undefined;
  stoppedByColor?: string | undefined;
};

export type GeneratedPuzzle = {
  width: number;
  height: number;
  player: Position;
  walls: Position[];
  blocks: SolverBlock[];
  targets: SolverTarget[];
  portals: PuzzlePortal[];
  solutionMoves: ('Up' | 'Down' | 'Left' | 'Right')[];
  par?: number | undefined;
  averageSlideDistance?: number | undefined;
  pushDistances?: number[] | undefined;
  blockCollisions?: number | undefined;
  blockSwitches?: number | undefined;
  pushSequence?: PushInteractionStep[] | undefined;
};

/**
 * Tutorial page structure for How To guide
 */
export type TutorialPage = {
  id: string;
  order: number;
  title: string;
  subtitle?: string;
  icon?: string;
  description: string;
  puzzle?: {
    width: number;
    height: number;
    player: Position;
    walls: Position[];
    blocks: PuzzleBlock[];
    targets: PuzzleTarget[];
    portals?: PuzzlePortal[];
    solutionMoves?: string[];
  };
};

export type AnalyticsEventName =
  | 'screen_view_daily'
  | 'screen_view_story'
  | 'screen_view_campaign'
  | 'screen_view_slidematch'
  | 'screen_view_weekly'
  | 'screen_view_past_puzzles'
  | 'screen_view_puzzle_maker'
  | 'screen_view_shop'
  | 'screen_view_profile'
  | 'screen_view_howto'
  | 'game_start'
  | 'game_solve_completed'
  | 'game_undo_used'
  | 'game_solution_viewed'
  | 'game_reset_used'
  | 'maker_auto_generate'
  | 'maker_puzzle_playtested'
  | 'maker_puzzle_published'
  | 'shop_theme_purchased'
  | 'shop_trail_purchased'
  | 'theme_equipped'
  | 'streak_freeze_used'
  | 'daily_bonus_claimed';

export type AnalyticsFeatureStat = {
  name: string;
  category: 'screen' | 'gameplay' | 'creator' | 'economy';
  totalCount: number;
  todayCount: number;
};

export type DailyActiveUserPoint = {
  date: string;
  dau: number;
  eventsCount: number;
};

export type AnalyticsDashboardData = {
  totalUniquePlayers: number;
  todayDau: number;
  yesterdayDau: number;
  totalSolves: number;
  topFeatures: AnalyticsFeatureStat[];
  dauHistory: DailyActiveUserPoint[];
  lastUpdated: number;
};
