export type Position = { x: number; y: number };

export type CubeColor = 'blue' | 'yellow' | 'green';
export type LaunchDir = 'Up' | 'Down' | 'Left' | 'Right';
/** One launch: which cube (index into `blocks`) and which way. */
export type LaunchMove = { block: number; dir: LaunchDir };
/** 'void' (space): no border, a launch toward nothing flies off. 'wall': the board edge stops cubes. */
export type EdgeRule = 'void' | 'wall';
/** 'catch': a cell sliding onto its own port stops there (other colors pass over). 'pass': ports don't stop anything. */
export type PortRule = 'catch' | 'pass';

export type PlacedCube = { color: CubeColor; x: number; y: number };

export type PuzzleKind = 'daily' | 'community';

/** A launch-rules puzzle as stored on the server (Redis `puzzle_v2:{id}`). */
export type Puzzle = {
  id: string;
  kind?: PuzzleKind;
  author?: string;
  title?: string;
  rules: 'launch';
  edges: EdgeRule;
  /** Missing on puzzles generated before ports caught cells: treat as 'pass'. */
  ports?: PortRule;
  width: number;
  height: number;
  walls: Position[];
  blocks: PlacedCube[];
  targets: PlacedCube[];
  /** Exact minimum number of launches. */
  par: number;
  /** A par solution. Never sent to the client except through the reveal endpoint. */
  solution: LaunchMove[];
  /** Daily difficulty out of 10. */
  difficulty10: number;
  /** UTC date (YYYY-MM-DD) this daily belongs to. */
  date: string;
  createdAt: number;
};

/** What the client receives: everything except the solution. */
export type PublicPuzzle = Omit<Puzzle, 'solution'>;

export type AnalyticsEventName =
  | 'screen_view_daily'
  | 'screen_view_howto'
  | 'game_start'
  | 'game_solve_completed'
  | 'game_undo_used'
  | 'game_solution_viewed'
  | 'game_reset_used'
  | 'game_lost_in_space';

export const ANALYTICS_EVENTS: readonly AnalyticsEventName[] = [
  'screen_view_daily',
  'screen_view_howto',
  'game_start',
  'game_solve_completed',
  'game_undo_used',
  'game_solution_viewed',
  'game_reset_used',
  'game_lost_in_space',
];

export type AnalyticsFeatureStat = {
  name: string;
  category: 'screen' | 'gameplay';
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
