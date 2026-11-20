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
  shardsReward?: number | undefined;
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
 * Puzzle statistics
 */
export type PuzzleStats = {
  totalAttempts: number;
  totalCompletions: number;
  averageScore: number;
  bestScore: number;
};

/**
 * User puzzle progress
 */
export type UserPuzzleProgress = {
  puzzleId: string;
  attempts: number;
  completed: boolean;
  bestScore: number;
  lastAttemptedAt: number;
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

export type WeeklyChallengePhase = 'active' | 'finalized';

export type WeeklyLeaderboardEntry = {
  rank: number;
  puzzleId: string;
  puzzleName: string;
  author: string;
  difficultyScore: number;
  attempts: number;
  solves: number;
  solveRate: number;
  par: number;
  blocksCount: number;
  portalsCount: number;
  potentialReward: number;
  createdAt?: number;
};

export type WeeklyWinnerAward = {
  weekId: string;
  rank: 1 | 2 | 3;
  puzzleId: string;
  puzzleName: string;
  shardReward: number;
  difficultyScore: number;
  dateAwarded: string;
  claimed?: boolean;
};

export type PlayerWeeklyAwardsSummary = {
  totalAwards: number;
  trophies: {
    firstPlace: number;
    secondPlace: number;
    thirdPlace: number;
  };
  totalShardsEarned: number;
  history: WeeklyWinnerAward[];
};

export type WeeklyPublishStatus = {
  canPublish: boolean;
  publishedPuzzleId?: string;
  resetsAt: number;
  currentWeekId: string;
  nextWeekId: string;
};

export type WeeklyChallengeData = {
  weekId: string;
  nextWeekId: string;
  phase: WeeklyChallengePhase;
  startTime: number;
  endTime: number;
  timeRemainingMs: number;
  leaderboard: WeeklyLeaderboardEntry[];
  totalEntries: number;
  userEntry?: WeeklyLeaderboardEntry | null;
  userNextWeekEntry?: {
    puzzleId: string;
    puzzleName: string;
  } | null;
  hasPublishedThisWeek: boolean;
};

export type SlideMatchDifficulty = 'easy' | 'medium' | 'hard';

export type SlideMatchMove = {
  blockId: string;
  dir: PortalDirection;
};

export type SlideMatchPuzzle = {
  id: string;
  name?: string;
  title?: string;
  description?: string;
  difficulty: SlideMatchDifficulty;
  width: number;
  height: number;
  walls: Position[];
  blocks: PuzzleBlock[];
  targets: PuzzleTarget[];
  portals?: PuzzlePortal[];
  par?: number;
  solutionMoves?: SlideMatchMove[];
  createdAt?: number;
  author?: string;
};

export type SlideMatchProgress = {
  completedIds: string[];
  stars: Record<string, number>;
  bestSlides: Record<string, number>;
};

export type SlideMatchCampaignData = {
  puzzles: SlideMatchPuzzle[];
  completedIds: string[];
  stars: Record<string, number>;
  bestSlides: Record<string, number>;
};

export type SlideMatchEndlessStats = {
  highScore: number;
  highestStage: number;
  totalRuns: number;
  totalPuzzlesSolved: number;
  lastRewardDate?: string;
  dailyRewardAvailable?: boolean;
};

export type SlideMatchEndlessRecordResult = {
  isNewHighScore: boolean;
  isNewHighestStage: boolean;
  shardsEarned: number;
  dailyRewardGranted?: boolean;
  dailyRewardAlreadyClaimed?: boolean;
  stats: SlideMatchEndlessStats;
};

export type SlideMatchGameMode = 'speed-rush' | 'free-play';

export type SlideMatchLeaderboardEntry = {
  rank: number;
  username: string;
  score: number;
  highestStage: number;
  timestamp: number;
};

export type SlideMatchLeaderboardData = {
  entries: SlideMatchLeaderboardEntry[];
  userEntry?: SlideMatchLeaderboardEntry | null;
  totalAttempts: number;
};

export type SurveyOption = {
  id: string;
  text: string;
};

export type SurveyPostData = {
  id: string;
  postId?: string;
  title: string;
  description?: string;
  options: SurveyOption[];
  allowMultiple: boolean;
  createdAt: string;
  author: string;
  totalVoters: number;
};

export type SurveyOptionResult = {
  id: string;
  text: string;
  count: number;
  percentage: number;
};

export type SurveyResultsData = {
  survey: SurveyPostData;
  results: SurveyOptionResult[];
  totalVoters: number;
  userVotedOptionIds?: string[];
  hasVoted: boolean;
};

