/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  createPuzzle,
  getPuzzle,
  getPuzzlesByDifficulty,
  assignDailyPuzzle,
  getCurrentDailyPuzzle,
  getUpcomingPuzzles,
  updatePuzzleStats,
  initializeSamplePuzzles,
  getProperDateFromPuzzleId,
  getNextAvailableDailyDate,
  getEasyPuzzleTierForDate,
  ensureDailyEasyPuzzle,
  getStandardPuzzleTierForDate,
  ensureDailyStandardPuzzle,
  clearPuzzlesByDifficulty,
  updateLeaderboard,
} from './puzzle';
import { Puzzle } from '../../shared/types';
import { redis } from '@devvit/web/server';

// Mock redis module
vi.mock('@devvit/web/server', () => ({
  redis: {
    set: vi.fn(),
    get: vi.fn(),
    del: vi.fn(),
  },
}));

const createTestPuzzle = (id: string, difficulty: any = 'easy'): Puzzle => ({
  id,
  name: `Test Puzzle ${id}`,
  difficulty,
  width: 5,
  height: 5,
  player: { x: 1, y: 1 },
  walls: [{ x: 0, y: 0 }],
  blocks: [{ id: 'b1', color: 'red', x: 2, y: 2 }],
  targets: [{ id: 't1', color: 'red', x: 3, y: 2 }],
  createdAt: Date.now(),
});

describe('Puzzle Database Module', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('createPuzzle', () => {
    it('should create a puzzle, ensure par is populated, and store it in Redis', async () => {
      const puzzle = createTestPuzzle('test-1', 'easy');

      // Mock the get call for the difficulty index (returns null initially)
      (redis.get as any).mockResolvedValueOnce(null);
      // Mock the set calls
      (redis.set as any).mockResolvedValue(undefined);

      await createPuzzle(puzzle);

      // Verify puzzle was stored with par
      expect(redis.set).toHaveBeenCalledWith('puzzle:test-1', JSON.stringify({ ...puzzle, par: 2 }));
      // Verify difficulty index was updated
      expect(redis.set).toHaveBeenCalledWith('puzzles:easy', JSON.stringify(['test-1']));
    });

    it('should calculate par from solution moves if par is not provided', async () => {
      const puzzleWithoutPar = {
        ...createTestPuzzle('test-no-par', 'easy'),
        par: undefined,
        playerMoves: ['Right'],
      };

      (redis.get as any).mockResolvedValueOnce(null);
      (redis.set as any).mockResolvedValue(undefined);

      await createPuzzle(puzzleWithoutPar as any);

      expect(redis.set).toHaveBeenCalledWith(
        'puzzle:test-no-par',
        expect.stringContaining('"par":')
      );
    });
  });

  describe('getPuzzle', () => {
    it('should retrieve a puzzle by ID', async () => {
      const puzzle = createTestPuzzle('test-1', 'medium');

      (redis.get as any).mockResolvedValueOnce(JSON.stringify(puzzle));

      const result = await getPuzzle('test-1');

      expect(redis.get).toHaveBeenCalledWith('puzzle:test-1');
      expect(result).toEqual(puzzle);
    });

    it('should self-heal a legacy puzzle missing par by calculating and persisting it', async () => {
      const legacyPuzzle = {
        ...createTestPuzzle('legacy-1', 'daily'),
        par: undefined,
        playerMoves: ['Right', 'Down'],
      };

      (redis.get as any).mockResolvedValueOnce(JSON.stringify(legacyPuzzle));
      (redis.set as any).mockResolvedValue(undefined);

      const result = await getPuzzle('legacy-1');

      expect(result).not.toBeNull();
      expect(typeof result?.par).toBe('number');
      expect(redis.set).toHaveBeenCalledTimes(1);
      const [key, savedJson] = (redis.set as any).mock.calls[0];
      expect(key).toBe('puzzle:legacy-1');
      expect(JSON.parse(savedJson)).toEqual({ ...legacyPuzzle, par: result?.par });
    });

    it('should return null if puzzle does not exist', async () => {
      (redis.get as any).mockResolvedValueOnce(null);

      const result = await getPuzzle('nonexistent');

      expect(result).toBeNull();
    });
  });

  describe('getPuzzlesByDifficulty', () => {
    it('should retrieve all puzzles of a specific difficulty', async () => {
      const ids = ['tutorial-1', 'tutorial-2'];
      const puzzles: Puzzle[] = [
        createTestPuzzle('tutorial-1', 'tutorial'),
        createTestPuzzle('tutorial-2', 'tutorial'),
      ];

      // Mock the difficulty index retrieval
      (redis.get as any).mockResolvedValueOnce(JSON.stringify(ids));
      // Mock puzzle retrievals
      (redis.get as any).mockResolvedValueOnce(JSON.stringify(puzzles[0]));
      (redis.get as any).mockResolvedValueOnce(JSON.stringify(puzzles[1]));

      const result = await getPuzzlesByDifficulty('tutorial');

      expect(redis.get).toHaveBeenCalledWith('puzzles:tutorial');
      expect(result).toEqual(puzzles);
    });
  });

  describe('assignDailyPuzzle', () => {
    it('should assign a puzzle as the daily puzzle', async () => {
      const puzzle = createTestPuzzle('daily-1', 'medium');

      (redis.get as any).mockResolvedValueOnce(JSON.stringify(puzzle));
      (redis.set as any).mockResolvedValue(undefined);

      const today = new Date().toISOString().split('T')[0];
      const result = await assignDailyPuzzle('daily-1', today);

      expect(result.puzzleId).toBe('daily-1');
      expect(result.date).toBe(today);
      expect(result.difficulty).toBe('medium');
    });
  });

  describe('getCurrentDailyPuzzle', () => {
    it('should retrieve the current daily puzzle with full puzzle data', async () => {
      const today = new Date().toISOString().split('T')[0];
      const dailyData = {
        date: today,
        puzzleId: 'daily-1',
        difficulty: 'medium' as const,
        assignedAt: Date.now(),
      };

      const puzzle = createTestPuzzle('daily-1', 'medium');

      (redis.get as any)
        .mockResolvedValueOnce(JSON.stringify(dailyData))
        .mockResolvedValueOnce(JSON.stringify(puzzle));

      const result = await getCurrentDailyPuzzle();

      expect(result).toEqual({ ...dailyData, puzzle });
    });
  });

  describe('getUpcomingPuzzles', () => {
    it('should retrieve upcoming puzzles from the queue', async () => {
      const ids = ['upcoming-1', 'upcoming-2', 'upcoming-3'];
      const puzzles: Puzzle[] = [
        createTestPuzzle('upcoming-1', 'easy'),
        createTestPuzzle('upcoming-2', 'medium'),
        createTestPuzzle('upcoming-3', 'hard'),
      ];

      (redis.get as any).mockResolvedValueOnce(JSON.stringify(ids));
      (redis.get as any)
        .mockResolvedValueOnce(JSON.stringify(puzzles[0]))
        .mockResolvedValueOnce(JSON.stringify(puzzles[1]))
        .mockResolvedValueOnce(JSON.stringify(puzzles[2]));

      const result = await getUpcomingPuzzles(3);

      expect(redis.get).toHaveBeenCalledWith('upcoming:puzzles');
      expect(result).toEqual(puzzles);
    });
  });

  describe('updatePuzzleStats', () => {
    it('should update puzzle statistics', async () => {
      (redis.get as any).mockResolvedValueOnce(null); // getPuzzleAliases
      (redis.get as any).mockResolvedValueOnce(null); // No existing stats

      await updatePuzzleStats('test-1', {
        attempts: 5,
        completions: 2,
        scores: [50, 60, 70],
      });

      expect(redis.set).toHaveBeenCalled();
      const callArgs = (redis.set as any).mock.calls[0];
      expect(callArgs[0]).toBe('stats:test-1');

      const stats = JSON.parse(callArgs[1]);
      expect(stats.totalAttempts).toBe(5);
      expect(stats.totalCompletions).toBe(2);
      expect(stats.averageScore).toBe(60);
      expect(stats.bestScore).toBe(50);
    });

    it('should write exact single increment stats to all aliases without double counting', async () => {
      (redis.get as any).mockResolvedValue(null); // getPuzzleAliases & no existing stats

      await updatePuzzleStats('daily-2026-09-10', {
        attempts: 1,
        completions: 1,
        scores: [10],
      });

      const setCalls = (redis.set as any).mock.calls;
      const statsCall = setCalls.find((call: any[]) => call[0] === 'stats:daily-2026-09-10');
      expect(statsCall).toBeDefined();

      const writtenStats = JSON.parse(statsCall[1]);
      expect(writtenStats.totalCompletions).toBe(1);
      expect(writtenStats.totalAttempts).toBe(1);
    });
  });

  describe('initializeSamplePuzzles', () => {
    it('should initialize sample puzzles of all difficulties', async () => {
      (redis.get as any).mockResolvedValue(null); // Empty difficulty lists
      (redis.set as any).mockResolvedValue(undefined);

      await initializeSamplePuzzles();

      // Verify set was called for each puzzle
      expect(redis.set).toHaveBeenCalled();

      // Verify difficulty index was created
      const setCalls = (redis.set as any).mock.calls;
      const hasTutorialDifficulty = setCalls.some((call: any[]) =>
        call[0].includes('tutorial')
      );

      expect(hasTutorialDifficulty).toBe(true);
    });
  });

  describe('getProperDateFromPuzzleId', () => {
    it('should extract correct date from daily puzzle ID format', () => {
      expect(getProperDateFromPuzzleId('daily-2026-06-02')).toBe('2026-06-02');
      expect(getProperDateFromPuzzleId('daily-abc')).toBeNull();
      expect(getProperDateFromPuzzleId('easy-2026-06-02')).toBeNull();
    });
  });

  describe('getNextAvailableDailyDate', () => {
    it('should return today if no daily puzzle is assigned or exists', async () => {
      (redis.get as any).mockResolvedValue(null);
      const today = new Date().toISOString().split('T')[0];
      const result = await getNextAvailableDailyDate();
      expect(result).toBe(today);
    });

    it('should scan forward if today is occupied', async () => {
      const today = new Date().toISOString().split('T')[0];
      const tomorrow = new Date();
      tomorrow.setDate(tomorrow.getDate() + 1);
      const tomorrowStr = tomorrow.toISOString().split('T')[0];

      // First check for today is occupied
      (redis.get as any).mockImplementation((key: string) => {
        if (key === `daily:${today}` || key === `puzzle:daily-${today}`) {
          return Promise.resolve('occupied');
        }
        return Promise.resolve(null);
      });

      const result = await getNextAvailableDailyDate();
      expect(result).toBe(tomorrowStr);
    });
  });

  describe('getEasyPuzzleTierForDate & ensureDailyEasyPuzzle calendar progression', () => {
    it('should map calendar days to correct tiers and stages', () => {
      // 2026-10-19 is a Monday -> Tier 0 (Stage 1)
      expect(getEasyPuzzleTierForDate('2026-10-19')).toEqual({ tier: 0, stage: 1 });
      // 2026-10-20 is a Tuesday -> Tier 0 (Stage 1)
      expect(getEasyPuzzleTierForDate('2026-10-20')).toEqual({ tier: 0, stage: 1 });

      // 2026-10-21 is a Wednesday -> Tier 1 (Stage 6)
      expect(getEasyPuzzleTierForDate('2026-10-21')).toEqual({ tier: 1, stage: 6 });
      // 2026-10-22 is a Thursday -> Tier 1 (Stage 6)
      expect(getEasyPuzzleTierForDate('2026-10-22')).toEqual({ tier: 1, stage: 6 });

      // 2026-10-23 is a Friday -> Tier 2 (Stage 11)
      expect(getEasyPuzzleTierForDate('2026-10-23')).toEqual({ tier: 2, stage: 11 });
      // 2026-10-24 is a Saturday -> Tier 2 (Stage 11)
      expect(getEasyPuzzleTierForDate('2026-10-24')).toEqual({ tier: 2, stage: 11 });
      // 2026-10-25 is a Sunday -> Tier 2 (Stage 11)
      expect(getEasyPuzzleTierForDate('2026-10-25')).toEqual({ tier: 2, stage: 11 });
    });

    it('should generate a fresh puzzle with correct tier metadata and persist in Redis', async () => {
      (redis.get as any).mockResolvedValue(null);
      (redis.set as any).mockResolvedValue(undefined);

      // Wednesday: Tier 1
      const puzzle = await ensureDailyEasyPuzzle('2026-10-21', 140);
      expect(puzzle.id).toBe('daily-easy-2026-10-21');
      expect(puzzle.name).toBe('Daily #140 Warm-Up');
      expect(puzzle.author).toBe('Block Down Warm-Up (Tier 1)');
      expect(puzzle.blocks.length).toBe(3); // Tier 1 has 3 blocks
      expect(redis.set).toHaveBeenCalledWith(
        'daily_tier:2026-10-21:easy',
        'daily-easy-2026-10-21'
      );
    });

    it('should respect forcedTier override when specified', async () => {
      (redis.get as any).mockResolvedValue(null);
      (redis.set as any).mockResolvedValue(undefined);

      // Even on Wednesday (default Tier 1), forcedTier = 0 generates Tier 0 (2 blocks)
      const puzzle = await ensureDailyEasyPuzzle('2026-10-21', 140, 0);
      expect(puzzle.author).toBe('Block Down Warm-Up (Tier 0)');
      expect(puzzle.blocks.length).toBe(2);
    });
  });

  describe('getStandardPuzzleTierForDate & ensureDailyStandardPuzzle calendar progression', () => {
    it('should map calendar days to correct tiers and stages (Mon/Tue T4, Wed/Thu T5, Fri/Sat/Sun T6)', () => {
      // 2026-10-19 is a Monday -> Tier 4 (Stage 21: 5 blocks, min 11 pushes)
      expect(getStandardPuzzleTierForDate('2026-10-19')).toEqual({ tier: 4, stage: 21 });
      // 2026-10-20 is a Tuesday -> Tier 4 (Stage 21)
      expect(getStandardPuzzleTierForDate('2026-10-20')).toEqual({ tier: 4, stage: 21 });

      // 2026-10-21 is a Wednesday -> Tier 5 (Stage 26: 5 blocks, min 13 pushes)
      expect(getStandardPuzzleTierForDate('2026-10-21')).toEqual({ tier: 5, stage: 26 });
      // 2026-10-22 is a Thursday -> Tier 5 (Stage 26)
      expect(getStandardPuzzleTierForDate('2026-10-22')).toEqual({ tier: 5, stage: 26 });

      // 2026-10-23 is a Friday -> Tier 6 (Stage 31: 6 blocks, min 16 pushes)
      expect(getStandardPuzzleTierForDate('2026-10-23')).toEqual({ tier: 6, stage: 31 });
      // 2026-10-24 is a Saturday -> Tier 6 (Stage 31)
      expect(getStandardPuzzleTierForDate('2026-10-24')).toEqual({ tier: 6, stage: 31 });
      // 2026-10-25 is a Sunday -> Tier 6 (Stage 31)
      expect(getStandardPuzzleTierForDate('2026-10-25')).toEqual({ tier: 6, stage: 31 });
    });

    it('generates a fresh 15x15 two-block daily at the forced difficulty and persists it', async () => {
      (redis.get as any).mockResolvedValue(null);
      (redis.set as any).mockResolvedValue(undefined);

      const puzzle = await ensureDailyStandardPuzzle('2026-10-19', 140, 4);
      expect(puzzle.id).toBe('daily-2026-10-19');
      expect(puzzle.name).toBe('Daily Puzzle #140 · 4/10');
      expect(puzzle.author).toBe('Block Down (4/10)');
      expect(puzzle.difficultyLevel).toBe(4);
      expect(puzzle.width).toBe(15);
      expect(puzzle.blocks.map((b) => b.color).sort()).toEqual(['blue', 'yellow']);
      expect(puzzle.portals).toEqual([]);
      expect(puzzle.par).toBe(9); // 4/10 -> generator difficulty 8 -> par 9
      expect(puzzle.difficulty).toBe('daily');
      expect(redis.set).toHaveBeenCalledWith('daily_tier:2026-10-19:standard', 'daily-2026-10-19');
    }, 30000);

    it('uses the weekly rhythm when no difficulty is forced (Monday = 4/10)', async () => {
      (redis.get as any).mockResolvedValue(null);
      (redis.set as any).mockResolvedValue(undefined);
      (redis.del as any).mockResolvedValue(1);

      const puzzle = await ensureDailyStandardPuzzle('2026-10-19', 140);
      expect(puzzle.difficultyLevel).toBe(4);
      expect(puzzle.name).toBe('Daily Puzzle #140 · 4/10');
    }, 30000);
  });

  describe('clearPuzzlesByDifficulty', () => {
    it('should delete all easy puzzles, stats, leaderboards, and reset index array', async () => {
      const easyIds = ['easy-1', 'easy-2'];
      (redis.get as any).mockImplementation((key: string) => {
        if (key === 'puzzles:easy') {
          return Promise.resolve(JSON.stringify(easyIds));
        }
        return Promise.resolve(null);
      });
      (redis.del as any).mockResolvedValue(1);
      (redis.set as any).mockResolvedValue(undefined);

      const deletedCount = await clearPuzzlesByDifficulty('easy');
      expect(deletedCount).toBe(2);

      // Verify deletion of puzzle, stats, leaderboard, and solution hash
      expect(redis.del).toHaveBeenCalledWith('puzzle:easy-1');
      expect(redis.del).toHaveBeenCalledWith('stats:easy-1');
      expect(redis.del).toHaveBeenCalledWith('leaderboard:easy-1');
      expect(redis.del).toHaveBeenCalledWith('solution_hash:easy-1');

      expect(redis.del).toHaveBeenCalledWith('puzzle:easy-2');
      expect(redis.del).toHaveBeenCalledWith('stats:easy-2');
      expect(redis.del).toHaveBeenCalledWith('leaderboard:easy-2');
      expect(redis.del).toHaveBeenCalledWith('solution_hash:easy-2');

      // Verify index array was reset to empty
      expect(redis.set).toHaveBeenCalledWith('puzzles:easy', JSON.stringify([]));
    });

    it('should delete daily puzzles, tier mappings, queues, and reset daily index', async () => {
      const dailyIds = ['daily-2026-11-20'];
      (redis.get as any).mockImplementation((key: string) => {
        if (key === 'puzzles:daily') {
          return Promise.resolve(JSON.stringify(dailyIds));
        }
        return Promise.resolve(null);
      });
      (redis.del as any).mockResolvedValue(1);
      (redis.set as any).mockResolvedValue(undefined);

      const deletedCount = await clearPuzzlesByDifficulty('daily');
      expect(deletedCount).toBe(1);

      expect(redis.del).toHaveBeenCalledWith('puzzle:daily-2026-11-20');
      expect(redis.del).toHaveBeenCalledWith('daily:2026-11-20');
      expect(redis.del).toHaveBeenCalledWith('daily_tier:2026-11-20:standard');
      expect(redis.del).toHaveBeenCalledWith('daily_tier:2026-11-20:easy');
      expect(redis.del).toHaveBeenCalledWith('daily_difficulty:2026-11-20');
      expect(redis.del).toHaveBeenCalledWith('daily_tier_chosen:2026-11-20');
      expect(redis.del).toHaveBeenCalledWith('daily_format_version:2026-11-20');

      // Verify queue and past puzzles cleared
      expect(redis.set).toHaveBeenCalledWith('puzzles:daily', JSON.stringify([]));
      expect(redis.set).toHaveBeenCalledWith('upcoming:puzzles', JSON.stringify([]));
      expect(redis.set).toHaveBeenCalledWith('past:puzzles', JSON.stringify([]));
    });
  });
});


describe('updateLeaderboard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('adds a user score on their first attempt', async () => {
    (redis.get as any).mockResolvedValue(null);
    (redis.set as any).mockResolvedValue(undefined);

    await updateLeaderboard('puzzle-1', {
      username: 'Alice',
      score: 10,
      solveTime: 30,
      moveCount: 25,
    });

    expect(redis.set).toHaveBeenCalledTimes(1);
    const [key, value] = (redis.set as any).mock.calls[0];
    expect(key).toBe('leaderboard:puzzle-1');
    const saved = JSON.parse(value);
    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({
      username: 'Alice',
      score: 10,
      solveTime: 30,
      moveCount: 25,
    });
  });

  it('does not overwrite an existing user score even if a replay score is better', async () => {
    const existing = [
      { username: 'Alice', score: 10, solveTime: 30, moveCount: 25, timestamp: 1000 },
    ];
    (redis.get as any).mockResolvedValue(JSON.stringify(existing));

    await updateLeaderboard('puzzle-1', {
      username: 'alice',
      score: 5,
      solveTime: 10,
      moveCount: 12,
    });

    expect(redis.set).not.toHaveBeenCalled();
  });
});

describe('fallback puzzle bank', () => {
  it('every bank puzzle is 15x15, two blocks, and replays at exactly par', async () => {
    const { PUZZLE_BANK } = await import('./puzzleBank');
    const { replaySolution } = await import('../../shared/solutionReplay');
    expect(PUZZLE_BANK).toHaveLength(20);
    for (const { difficulty, puzzle } of PUZZLE_BANK) {
      expect(puzzle.width).toBe(15);
      expect(puzzle.blocks.map((b) => b.color).sort()).toEqual(['blue', 'yellow']);
      expect(puzzle.portals).toEqual([]);
      const result = replaySolution(puzzle, puzzle.solutionMoves);
      expect(result.solved).toBe(true);
      expect(result.pushes).toBe(puzzle.par);
      expect(puzzle.par).toBeGreaterThanOrEqual(difficulty + 1);
    }
  });
});
