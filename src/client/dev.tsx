import React, { useEffect, useState, useMemo, useRef } from 'react';
import { trpc } from './trpc';
import { showToast } from '@devvit/web/client';
import { Puzzle, PuzzleDifficulty, PortalDirection } from '../shared/types';
import { cn } from './utils';
import { playWinMelody } from './utils/audio';
import { dirToVector, getNextPosWithPortalsDetails, simulateSolutionPushes, calculateParPushes, convertPuzzleToLevelConfig, colorToBlockType, getProperDateFromPuzzleId } from './utils/puzzle';
import { solvePuzzle, generateBacktrackingLevel, TIERS } from './utils/puzzleSolver';
import { THEMES, CHARACTERS } from '../shared/themes';
import { TRAILS, TrailId } from '../shared/trails';

import { TutorialPage, AnalyticsDashboardData, WeeklyChallengeData } from '../shared/types';
import { SlideMatchDevPanel } from './components/SlideMatchDevPanel';
import { SurveyDevPanel } from './components/SurveyDevPanel';
import { ShardIcon } from './components/ShardIcon';
import { LichtenbergDevPanel } from './components/LichtenbergBook/LichtenbergDevPanel';

type DevTab = 'daily' | 'easy' | 'medium' | 'hard' | 'slidematch' | 'surveys' | 'howto' | 'currency' | 'lichtenberg' | 'posts' | 'devs' | 'skins' | 'verifier' | 'analytics' | 'weekly';

const MONTH_NAMES: Record<string, string> = {
  '01': 'January',
  '02': 'February',
  '03': 'March',
  '04': 'April',
  '05': 'May',
  '06': 'June',
  '07': 'July',
  '08': 'August',
  '09': 'September',
  '10': 'October',
  '11': 'November',
  '12': 'December',
};

const normalizeColor = (raw?: string): string => {
  if (!raw) return 'red';
  const lower = raw.toLowerCase();
  if (lower.includes('red') || lower.includes('heart')) return 'red';
  if (lower.includes('blue') || lower.includes('diamond') || lower.includes('cyan')) return 'blue';
  if (lower.includes('yellow') || lower.includes('crescent')) return 'yellow';
  if (lower.includes('purple') || lower.includes('circle')) return 'purple';
  if (lower.includes('green') || lower.includes('cross')) return 'green';
  if (lower.includes('orange') || lower.includes('square')) return 'orange';
  if (lower.includes('gray') || lower.includes('grey') || lower.includes('neutral')) return 'gray';
  return 'red';
};

const getBlockColorClass = (colorName?: string) => {
  const c = normalizeColor(colorName);
  if (c === 'red') return 'bg-red-500 text-white';
  if (c === 'blue') return 'bg-blue-500 text-white';
  if (c === 'yellow') return 'bg-yellow-400 text-black';
  if (c === 'purple') return 'bg-purple-500 text-white';
  if (c === 'green') return 'bg-green-500 text-white';
  if (c === 'orange') return 'bg-orange-500 text-white';
  return 'bg-gray-400 text-black';
};

const getTargetColorClass = (colorName?: string) => {
  const c = normalizeColor(colorName);
  if (c === 'red') return 'border-2 border-dashed border-red-500 bg-red-500/20';
  if (c === 'blue') return 'border-2 border-dashed border-blue-500 bg-blue-500/20';
  if (c === 'yellow') return 'border-2 border-dashed border-yellow-400 bg-yellow-400/20';
  if (c === 'purple') return 'border-2 border-dashed border-purple-500 bg-purple-500/20';
  if (c === 'green') return 'border-2 border-dashed border-green-500 bg-green-500/20';
  if (c === 'orange') return 'border-2 border-dashed border-orange-500 bg-orange-500/20';
  return 'border-2 border-dashed border-white bg-white/20';
};

const TIER_META = [
  { label: 'T0', desc: '2b · 3p', name: 'Intro', activeColor: 'bg-emerald-600 text-white shadow-[0_0_8px_rgba(16,185,129,0.4)]' },
  { label: 'T1', desc: '3b · 5p', name: 'Easy', activeColor: 'bg-teal-600 text-white shadow-[0_0_8px_rgba(20,184,166,0.4)]' },
  { label: 'T2', desc: '3b · 7p', name: 'Moderate', activeColor: 'bg-blue-600 text-white shadow-[0_0_8px_rgba(37,99,235,0.4)]' },
  { label: 'T3', desc: '4b · 9p', name: 'Medium', activeColor: 'bg-amber-600 text-white shadow-[0_0_8px_rgba(217,119,6,0.4)]' },
  { label: 'T4', desc: '5b · 11p', name: 'Hard', activeColor: 'bg-orange-600 text-white shadow-[0_0_8px_rgba(234,88,12,0.4)]' },
  { label: 'T5', desc: '5b · 13p', name: 'Expert', activeColor: 'bg-purple-600 text-white shadow-[0_0_8px_rgba(147,51,234,0.4)]' },
  { label: 'T6', desc: '6b · 16p', name: 'Master', activeColor: 'bg-rose-600 text-white shadow-[0_0_8px_rgba(244,63,94,0.4)]' },
];

const PuzzlePreview = ({ puzzle }: { puzzle: Puzzle }) => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const rawPuzzle = puzzle as any;
  const pWidth = puzzle.width || rawPuzzle.gridSize || 9;
  const pHeight = puzzle.height || rawPuzzle.gridSize || 9;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const wallSet = new Set((puzzle.walls || []).map((w: any) => `${w.x ?? w.pos?.x ?? 0},${w.y ?? w.pos?.y ?? 0}`));
  const targetMap = new Map(
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (puzzle.targets || rawPuzzle.destinations || []).map((t: any) => [`${t.x ?? t.pos?.x ?? 0},${t.y ?? t.pos?.y ?? 0}`, t])
  );
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const blockMap = new Map((puzzle.blocks || []).map((b: any) => [`${b.x ?? b.pos?.x ?? 0},${b.y ?? b.pos?.y ?? 0}`, b]));
  const player = puzzle.player || rawPuzzle.startPos || { x: 0, y: 0 };

  const maxDim = Math.max(pWidth, pHeight);
  const containerSize = 90; // total target size in px
  const cellSize = Math.max(6, Math.floor((containerSize - maxDim * 0.5) / maxDim));

  const playerSize = Math.max(3, Math.floor(cellSize * 0.6));
  const blockSize = Math.max(3, Math.floor(cellSize * 0.6));

  const getCellStyles = (x: number, y: number) => {
    const key = `${x},${y}`;
    if (wallSet.has(key)) return 'bg-gray-700';
    return 'bg-gray-900/60';
  };

  const renderCellContent = (x: number, y: number) => {
    const key = `${x},${y}`;
    const block = blockMap.get(key);
    const target = targetMap.get(key);
    const isPlayer = player.x === x && player.y === y;

    return (
      <div className="relative w-full h-full flex items-center justify-center">
        {target && (
          <div
            className={`absolute inset-0 rounded-xs ${getTargetColorClass(target.color || target.type)}`}
          />
        )}
        {isPlayer && (
          <div
            className="relative z-10 rounded-full bg-white shadow-[0_0_2px_rgba(255,255,255,0.8)]"
            style={{ width: `${playerSize}px`, height: `${playerSize}px` }}
          />
        )}
        {!isPlayer && block && (
          <div
            className={`relative z-10 rounded-xs ${getBlockColorClass(block.color || block.type).split(' ')[0]}`}
            style={{ width: `${blockSize}px`, height: `${blockSize}px` }}
          />
        )}
      </div>
    );
  };

  return (
    <div
      className="grid bg-black/60 p-1 rounded-lg border border-gray-700 shrink-0"
      style={{
        gridTemplateColumns: `repeat(${pWidth}, 1fr)`,
        gap: '1px',
        width: `${cellSize * pWidth + (pWidth - 1) + 10}px`,
        height: `${cellSize * pHeight + (pHeight - 1) + 10}px`,
      }}
    >
      {Array.from({ length: pWidth * pHeight }).map((_, i) => {
        const x = i % pWidth;
        const y = Math.floor(i / pWidth);
        return (
          <div
            key={i}
            className={`flex items-center justify-center rounded-sm ${getCellStyles(x, y)}`}
            style={{ width: `${cellSize}px`, height: `${cellSize}px` }}
          >
            {renderCellContent(x, y)}
          </div>
        );
      })}
    </div>
  );
};

const PuzzleDetailCard = ({
  puzzle,
  onEdit,
  onDelete,
  onClone,
  confirmDeleteId,
  setConfirmDeleteId,
}: {
  puzzle: Puzzle;
  onEdit: () => void;
  onDelete: () => void;
  onClone: (puzzle: Puzzle, target: PuzzleDifficulty) => void;
  confirmDeleteId: string | null;
  setConfirmDeleteId: (id: string | null) => void;
}) => {
  const [stats, setStats] = useState<{ totalAttempts: number; totalCompletions: number } | null>(null);
  const [loadingStats, setLoadingStats] = useState(true);

  useEffect(() => {
    let isMounted = true;
    if (!puzzle.id) return;

    trpc.puzzle
      .getStats.query(puzzle.id)
      .then((res) => {
        if (!isMounted) return;
        if (res) {
          setStats({
            totalAttempts: res.totalAttempts || 0,
            totalCompletions: res.totalCompletions || 0,
          });
        } else {
          setStats({ totalAttempts: 0, totalCompletions: 0 });
        }
      })
      .catch((err) => {
        if (!isMounted) return;
        console.error('Failed to load puzzle stats in Dev Panel:', err);
        setStats({ totalAttempts: 0, totalCompletions: 0 });
      })
      .finally(() => {
        if (isMounted) {
          setLoadingStats(false);
        }
      });

    return () => {
      isMounted = false;
    };
  }, [puzzle.id]);

  const difficulties: PuzzleDifficulty[] = ['daily', 'easy', 'medium', 'hard'];

  return (
    <div className="flex flex-col gap-4 text-left">
      <div className="flex items-center justify-between gap-4 border-b border-gray-700/60 pb-3">
        <h4 className="font-extrabold text-white text-base truncate" title={puzzle.name}>
          {puzzle.name}
        </h4>
        <span className="bg-gray-900 border border-gray-700 text-gray-400 text-[10px] px-2 py-0.5 rounded font-mono uppercase">
          {puzzle.difficulty}
        </span>
      </div>

      <div className="flex flex-col sm:flex-row gap-4 items-center bg-black/35 p-3 rounded-xl border border-gray-700/50">
        <PuzzlePreview puzzle={puzzle} />
        <div className="flex-1 text-[11px] text-gray-400 space-y-1 w-full font-mono">
          <div className="truncate">
            <span className="text-gray-500">ID:</span> {puzzle.id}
          </div>
          <div>
            <span className="text-gray-500">Grid:</span> {puzzle.width}x{puzzle.height}
          </div>
          <div>
            <span className="text-gray-500">Blocks:</span> {puzzle.blocks.length}
          </div>
          <div>
            <span className="text-gray-500">Targets:</span> {puzzle.targets.length}
          </div>
          {puzzle.playerMoves && (
            <div>
              <span className="text-gray-500">Moves:</span> {puzzle.playerMoves.length}
            </div>
          )}
          <div>
            <span className="text-gray-500">Par:</span>{' '}
            <span className={puzzle.par ? 'text-green-400 font-bold' : 'text-yellow-400'}>
              {puzzle.par ?? calculateParPushes(convertPuzzleToLevelConfig(puzzle))}
            </span>{' '}
            <span className="text-[9px] text-gray-500">{puzzle.par ? '(Saved)' : '(Dynamic)'}</span>
          </div>
        </div>
      </div>

      <div className="bg-gray-900/80 border border-gray-700/80 rounded-xl p-3 text-xs space-y-2">
        <div className="flex justify-between items-center text-gray-300 font-bold border-b border-gray-800 pb-1.5">
          <span>Player Statistics</span>
          <span className="text-[10px] text-gray-500 font-mono">Distinct Users</span>
        </div>
        {loadingStats ? (
          <div className="text-gray-500 text-[11px] font-mono animate-pulse py-1">Loading statistics...</div>
        ) : (
          <div className="grid grid-cols-2 gap-2 text-[11px]">
            <div className="bg-black/40 p-2 rounded border border-gray-800">
              <div className="text-gray-400 text-[10px]">Distinct Started</div>
              <div className="text-blue-400 font-bold text-sm font-mono mt-0.5">
                {stats?.totalAttempts ?? 0}
              </div>
            </div>
            <div className="bg-black/40 p-2 rounded border border-gray-800">
              <div className="text-gray-400 text-[10px]">Distinct Completed</div>
              <div className="text-green-400 font-bold text-sm font-mono mt-0.5">
                {stats?.totalCompletions ?? 0}
              </div>
            </div>
            {(stats?.totalAttempts ?? 0) > 0 && (
              <div className="col-span-2 bg-black/40 px-2 py-1.5 rounded border border-gray-800 flex justify-between items-center font-mono text-[10px]">
                <span className="text-gray-400">Completion Rate</span>
                <span className="text-amber-300 font-bold">
                  {Math.round(((stats?.totalCompletions ?? 0) / (stats?.totalAttempts || 1)) * 100)}%
                </span>
              </div>
            )}
          </div>
        )}
      </div>

      <div className="flex flex-col gap-2 mt-1">
        <div className="grid grid-cols-2 gap-2">
          <button
            onClick={onEdit}
            className="w-full bg-gray-800 hover:bg-gray-700 text-white text-xs font-bold py-2 rounded transition-colors border border-gray-700 text-center cursor-pointer"
          >
            Edit
          </button>

          <div className="relative w-full">
            <select
              onChange={(e) => {
                if (e.target.value) {
                  onClone(puzzle, e.target.value as PuzzleDifficulty);
                  e.target.value = '';
                }
              }}
              className="w-full bg-gray-800 hover:bg-gray-700 text-white text-xs font-bold py-2 pl-2 pr-6 rounded transition-colors border border-gray-700 appearance-none text-center cursor-pointer font-sans"
              defaultValue=""
            >
              <option value="" disabled hidden>
                Clone to
              </option>
              {difficulties.map((d) => (
                <option key={d} value={d} className="bg-gray-900 text-white text-left capitalize">
                  {d}
                </option>
              ))}
            </select>
            <div className="pointer-events-none absolute inset-y-0 right-2 flex items-center text-gray-400 text-[10px]">
              ▼
            </div>
          </div>
        </div>

        {confirmDeleteId === puzzle.id ? (
          <div className="flex gap-2 bg-red-950/20 border border-red-900/40 rounded-xl p-2 items-center justify-between">
            <span className="text-red-400 font-bold text-[11px]">Confirm delete?</span>
            <div className="flex gap-1.5 shrink-0">
              <button
                onClick={onDelete}
                className="bg-red-600 hover:bg-red-500 text-white text-xs font-bold px-3 py-1 rounded transition-colors text-center cursor-pointer"
              >
                Yes
              </button>
              <button
                onClick={() => setConfirmDeleteId(null)}
                className="bg-gray-700 hover:bg-gray-600 text-white text-xs font-bold px-3 py-1 rounded transition-colors text-center cursor-pointer"
              >
                No
              </button>
            </div>
          </div>
        ) : (
          <button
            onClick={() => setConfirmDeleteId(puzzle.id)}
            className="w-full bg-red-900/25 hover:bg-red-900/45 text-red-400 text-xs font-bold py-2 rounded transition-colors border border-red-900/35 text-center cursor-pointer"
          >
            Delete
          </button>
        )}
      </div>
    </div>
  );
};

const DailyPuzzlesCalendar = ({
  puzzles,
  allPuzzles = [],
  selectedPuzzleId,
  setSelectedPuzzleId,
  handleEdit,
  handleDeletePuzzle,
  handleClone,
  confirmDeleteId,
  setConfirmDeleteId,
  onEnsureEasyPuzzle,
}: {
  puzzles: Puzzle[];
  allPuzzles?: Puzzle[];
  selectedPuzzleId: string | null;
  setSelectedPuzzleId: (id: string | null) => void;
  handleEdit: (puzzle: Puzzle) => void;
  handleDeletePuzzle: (id: string) => void;
  handleClone: (puzzle: Puzzle, target: PuzzleDifficulty) => void;
  confirmDeleteId: string | null;
  setConfirmDeleteId: (id: string | null) => void;
  onEnsureEasyPuzzle?: (date: string) => Promise<void>;
}) => {
  const combinedPuzzles = useMemo(() => {
    const list = [...puzzles];
    allPuzzles.forEach((p) => {
      if (!list.some((item) => item.id === p.id)) {
        list.push(p);
      }
    });
    return list;
  }, [puzzles, allPuzzles]);

  const { standardMap, easyMap } = useMemo(() => {
    const sMap: Record<string, Puzzle> = {};
    const eMap: Record<string, Puzzle> = {};

    combinedPuzzles.forEach((puzzle) => {
      if (puzzle.id.startsWith('daily-easy-')) {
        const dateStr = puzzle.id.replace('daily-easy-', '');
        if (dateStr.match(/^\d{4}-\d{2}-\d{2}$/)) {
          eMap[dateStr] = puzzle;
        }
      } else if (puzzle.id.startsWith('daily-')) {
        const dateStr = puzzle.id.replace('daily-', '');
        if (dateStr.match(/^\d{4}-\d{2}-\d{2}$/)) {
          sMap[dateStr] = puzzle;
        }
      } else if (puzzle.difficulty === 'daily' && puzzle.id.match(/^\d{4}-\d{2}-\d{2}$/)) {
        sMap[puzzle.id] = puzzle;
      }
    });

    return { standardMap: sMap, easyMap: eMap };
  }, [combinedPuzzles]);

  const now = useMemo(() => new Date(), []);
  const [selectedYear, setSelectedYear] = useState<number>(now.getFullYear());
  const [selectedMonth, setSelectedMonth] = useState<number>(now.getMonth()); // 0 - 11

  // Extract all available years from puzzles + current year for dropdown selection
  const availableYears = useMemo(() => {
    const yearsSet = new Set<number>();
    yearsSet.add(now.getFullYear());
    Object.keys(standardMap).concat(Object.keys(easyMap)).forEach((dateStr) => {
      const y = parseInt(dateStr.split('-')[0] || '', 10);
      if (!isNaN(y)) yearsSet.add(y);
    });
    for (let y = now.getFullYear() - 2; y <= now.getFullYear() + 2; y++) {
      yearsSet.add(y);
    }
    return Array.from(yearsSet).sort((a, b) => a - b);
  }, [standardMap, easyMap, now]);

  const handlePrevMonth = () => {
    if (selectedMonth === 0) {
      setSelectedMonth(11);
      setSelectedYear((y) => y - 1);
    } else {
      setSelectedMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (selectedMonth === 11) {
      setSelectedMonth(0);
      setSelectedYear((y) => y + 1);
    } else {
      setSelectedMonth((m) => m + 1);
    }
  };

  // Calendar calculations for selectedYear & selectedMonth
  const daysInMonth = new Date(selectedYear, selectedMonth + 1, 0).getDate();
  const firstDayOfWeek = new Date(selectedYear, selectedMonth, 1).getDay(); // 0 = Sun

  const monthStr = String(selectedMonth + 1).padStart(2, '0');

  // Count puzzles configured in this month
  const configuredDaysCount = useMemo(() => {
    let mainCount = 0;
    let easyCount = 0;
    for (let day = 1; day <= daysInMonth; day++) {
      const dStr = `${selectedYear}-${monthStr}-${String(day).padStart(2, '0')}`;
      if (standardMap[dStr]) mainCount++;
      if (easyMap[dStr]) easyCount++;
    }
    return { mainCount, easyCount };
  }, [standardMap, easyMap, selectedYear, monthStr, daysInMonth]);

  const weekDays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  const selectedPuzzle = combinedPuzzles.find((p) => p.id === selectedPuzzleId);
  const selectedDateStr = selectedPuzzle ? getProperDateFromPuzzleId(selectedPuzzle.id) : null;
  const companionStandard = selectedDateStr ? standardMap[selectedDateStr] : null;
  const companionEasy = selectedDateStr ? easyMap[selectedDateStr] : null;

  return (
    <div className="bg-gray-900/90 border border-gray-700/80 rounded-2xl p-4 sm:p-5 shadow-xl font-sans space-y-4">
      {/* Month & Year Navigation Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-gray-700/80">
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={handlePrevMonth}
            className="px-2.5 py-1.5 rounded-xl bg-gray-800 hover:bg-gray-700 text-gray-300 hover:text-white border border-gray-700/70 transition-all cursor-pointer text-xs font-mono font-bold flex items-center gap-1"
            title="Previous Month"
          >
            <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
            </svg>
            <span>Prev</span>
          </button>

          <div className="flex items-center gap-2">
            <select
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(parseInt(e.target.value, 10))}
              className="bg-gray-800 text-cyan-300 font-bold text-xs sm:text-sm px-2.5 py-1.5 rounded-xl border border-gray-700 focus:outline-none focus:border-blue-500 cursor-pointer font-mono"
            >
              {Object.entries(MONTH_NAMES).map(([mKey, mVal]) => (
                <option key={mKey} value={parseInt(mKey, 10) - 1}>
                  {mVal}
                </option>
              ))}
            </select>

            <select
              value={selectedYear}
              onChange={(e) => setSelectedYear(parseInt(e.target.value, 10))}
              className="bg-gray-800 text-cyan-300 font-bold text-xs sm:text-sm px-2.5 py-1.5 rounded-xl border border-gray-700 focus:outline-none focus:border-blue-500 cursor-pointer font-mono"
            >
              {availableYears.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={handleNextMonth}
            className="px-2.5 py-1.5 rounded-xl bg-gray-800 hover:bg-gray-700 text-gray-300 hover:text-white border border-gray-700/70 transition-all cursor-pointer text-xs font-mono font-bold flex items-center gap-1"
            title="Next Month"
          >
            <span>Next</span>
            <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
            </svg>
          </button>
        </div>

        {/* Month Stats Summary Badge */}
        <div className="flex items-center gap-2">
          <span className="bg-gray-800 border border-gray-700 text-xs font-mono font-bold px-3 py-1.5 rounded-xl text-gray-300 flex items-center gap-2">
            <span>Main: <span className="text-emerald-400 font-extrabold">{configuredDaysCount.mainCount}</span>/{daysInMonth}</span>
            <span className="text-gray-600">|</span>
            <span>Warm-Up: <span className="text-cyan-400 font-extrabold">{configuredDaysCount.easyCount}</span>/{daysInMonth}</span>
          </span>
          <button
            type="button"
            onClick={() => {
              setSelectedYear(now.getFullYear());
              setSelectedMonth(now.getMonth());
            }}
            className="text-[11px] font-mono font-bold px-2.5 py-1.5 rounded-xl bg-blue-950/70 text-blue-300 border border-blue-800/60 hover:bg-blue-900/80 cursor-pointer transition-all"
          >
            Today
          </button>
        </div>
      </div>

      {/* Calendar Legend */}
      <div className="flex items-center justify-between text-[11px] font-mono px-1 text-gray-400 flex-wrap gap-2">
        <div className="flex items-center gap-3">
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 shadow-[0_0_6px_rgba(16,185,129,0.8)] inline-block"></span>
            <span className="text-emerald-300 font-semibold">Main Daily</span>
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-cyan-400 shadow-[0_0_6px_rgba(34,211,238,0.8)] inline-block"></span>
            <span className="text-cyan-300 font-semibold">Easy Warm-Up</span>
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-red-500/80 inline-block"></span>
            <span className="text-red-400/80 font-semibold">None</span>
          </span>
        </div>
        <span className="text-gray-500 hidden sm:inline">Click a day to select puzzle tier</span>
      </div>

      {/* Weekday Labels Header */}
      <div className="grid grid-cols-7 gap-1 sm:gap-1.5 text-center font-mono font-bold text-xs text-gray-400 pb-1">
        {weekDays.map((day) => (
          <div key={day} className="py-1">
            {day}
          </div>
        ))}
      </div>

      {/* Days Grid */}
      <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
        {/* Leading empty cells for month offset */}
        {Array.from({ length: firstDayOfWeek }).map((_, idx) => (
          <div key={`empty-${idx}`} className="h-12 sm:h-14 bg-gray-950/30 rounded-xl border border-gray-800/40 opacity-30" />
        ))}

        {/* Day cells for daysInMonth */}
        {Array.from({ length: daysInMonth }).map((_, idx) => {
          const dayNum = idx + 1;
          const dateStr = `${selectedYear}-${monthStr}-${String(dayNum).padStart(2, '0')}`;
          const standardPuzzle = standardMap[dateStr];
          const easyPuzzle = easyMap[dateStr];
          const hasStandard = !!standardPuzzle;
          const hasEasy = !!easyPuzzle;
          const hasAny = hasStandard || hasEasy;
          const isSelected =
            (standardPuzzle && selectedPuzzleId === standardPuzzle.id) ||
            (easyPuzzle && selectedPuzzleId === easyPuzzle.id);

          const isToday =
            selectedYear === now.getFullYear() &&
            selectedMonth === now.getMonth() &&
            dayNum === now.getDate();

          return (
            <button
              key={dateStr}
              type="button"
              onClick={() => {
                if (hasStandard && hasEasy) {
                  if (selectedPuzzleId === standardPuzzle.id) {
                    setSelectedPuzzleId(easyPuzzle.id);
                  } else if (selectedPuzzleId === easyPuzzle.id) {
                    setSelectedPuzzleId(null);
                  } else {
                    setSelectedPuzzleId(standardPuzzle.id);
                  }
                } else if (hasStandard) {
                  setSelectedPuzzleId(selectedPuzzleId === standardPuzzle.id ? null : standardPuzzle.id);
                } else if (hasEasy) {
                  setSelectedPuzzleId(selectedPuzzleId === easyPuzzle.id ? null : easyPuzzle.id);
                }
              }}
              className={cn(
                'h-12 sm:h-14 rounded-xl border flex flex-col items-center justify-between p-1.5 transition-all relative select-none',
                hasAny
                  ? 'bg-gray-800/80 hover:bg-gray-800 border-gray-700/80 cursor-pointer shadow-sm'
                  : 'bg-red-950/30 border-red-900/30 text-red-400/50 cursor-default opacity-75',
                isSelected && 'ring-2 ring-blue-400 border-blue-400 bg-blue-950/90 text-white font-black shadow-[0_0_15px_rgba(59,130,246,0.6)] scale-105 z-10',
                isToday && !isSelected && 'ring-1 ring-amber-400/70'
              )}
            >
              {/* Day Number */}
              <div className="flex justify-between items-center w-full">
                <span
                  className={cn(
                    'text-xs font-mono font-bold',
                    isSelected ? 'text-white' : hasStandard ? 'text-emerald-300' : hasEasy ? 'text-cyan-300' : 'text-red-400/70'
                  )}
                >
                  {dayNum}
                </span>
                {isToday && (
                  <span className="text-[7px] sm:text-[8px] font-mono uppercase tracking-wider font-extrabold px-1 rounded bg-amber-500/20 text-amber-300 border border-amber-500/40">
                    Today
                  </span>
                )}
              </div>

              {/* Status Badges */}
              <div className="w-full flex justify-end items-center gap-1">
                {hasStandard && (
                  <span
                    className={cn(
                      'w-2 h-2 rounded-full bg-emerald-400 shadow-[0_0_5px_rgba(52,211,153,1)] transition-transform',
                      selectedPuzzleId === standardPuzzle.id && 'ring-2 ring-white scale-125'
                    )}
                    title="Main Daily"
                  />
                )}
                {hasEasy && (
                  <span
                    className={cn(
                      'w-2 h-2 rounded-full bg-cyan-400 shadow-[0_0_5px_rgba(34,211,238,1)] transition-transform',
                      selectedPuzzleId === easyPuzzle.id && 'ring-2 ring-white scale-125'
                    )}
                    title="Easy Warm-Up"
                  />
                )}
                {!hasAny && (
                  <span className="w-1.5 h-1.5 rounded-full bg-red-600/50" />
                )}
              </div>
            </button>
          );
        })}
      </div>

      {/* Selected Puzzle Mobile Details */}
      {selectedPuzzle && (
        <div className="block lg:hidden mt-4 p-4 bg-gray-900 border border-blue-500/40 rounded-xl shadow-lg">
          {companionStandard && companionEasy && (
            <div className="flex items-center gap-2 mb-3 bg-gray-950/80 p-1.5 rounded-xl border border-gray-800 font-mono text-xs">
              <button
                type="button"
                onClick={() => setSelectedPuzzleId(companionStandard.id)}
                className={cn(
                  'flex-1 py-1.5 px-2.5 rounded-lg font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 border',
                  selectedPuzzleId === companionStandard.id
                    ? 'bg-emerald-600/30 text-emerald-300 border-emerald-500 shadow-sm'
                    : 'bg-transparent text-gray-400 border-transparent hover:text-white'
                )}
              >
                <span className="w-2 h-2 rounded-full bg-emerald-400" />
                <span>Main Daily</span>
              </button>
              <button
                type="button"
                onClick={() => setSelectedPuzzleId(companionEasy.id)}
                className={cn(
                  'flex-1 py-1.5 px-2.5 rounded-lg font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 border',
                  selectedPuzzleId === companionEasy.id
                    ? 'bg-cyan-600/30 text-cyan-300 border-cyan-500 shadow-sm'
                    : 'bg-transparent text-gray-400 border-transparent hover:text-white'
                )}
              >
                <span className="w-2 h-2 rounded-full bg-cyan-400" />
                <span>Easy Warm-Up</span>
              </button>
            </div>
          )}
          {companionStandard && !companionEasy && selectedDateStr && onEnsureEasyPuzzle && (
            <div className="flex items-center justify-between mb-3 bg-cyan-950/40 border border-cyan-800/50 p-2.5 rounded-xl text-xs font-mono">
              <span className="text-cyan-300">No Warm-Up for this date</span>
              <button
                type="button"
                onClick={() => void onEnsureEasyPuzzle(selectedDateStr)}
                className="px-2.5 py-1 bg-cyan-600 hover:bg-cyan-500 text-white font-bold rounded-lg transition-all cursor-pointer"
              >
                Generate Warm-Up
              </button>
            </div>
          )}
          <PuzzleDetailCard
            puzzle={selectedPuzzle}
            onEdit={() => handleEdit(selectedPuzzle)}
            onDelete={() => handleDeletePuzzle(selectedPuzzle.id)}
            onClone={(p, d) => void handleClone(p, d)}
            confirmDeleteId={confirmDeleteId}
            setConfirmDeleteId={setConfirmDeleteId}
          />
        </div>
      )}
    </div>
  );
};

const CurrencyManagerPanel = ({
  username,
  moderatorShards,
  shardAmount,
  setShardAmount,
  adjustingShards,
  onAdjustShards,
  onRefreshCurrency,
}: {
  username: string | null;
  moderatorShards: number;
  shardAmount: number;
  setShardAmount: (amount: number) => void;
  adjustingShards: boolean;
  onAdjustShards: (amount: number, isAddition: boolean) => Promise<void>;
  onRefreshCurrency: () => Promise<void>;
}) => {
  const handleQuickAdd = (amount: number) => {
    void onAdjustShards(amount, true);
  };

  const handleQuickRemove = (amount: number) => {
    void onAdjustShards(amount, false);
  };

  const handleResetToZero = () => {
    if (moderatorShards > 0) {
      void onAdjustShards(moderatorShards, false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start w-full text-left font-sans">
      {/* Current Balance Card */}
      <div className="lg:col-span-5 space-y-6">
        <div className="bg-gray-800/90 rounded-2xl p-6 border border-cyan-500/30 shadow-[0_0_20px_rgba(6,182,212,0.15)] relative overflow-hidden">
          <div className="flex justify-between items-start mb-4">
            <div>
              <span className="text-xs uppercase tracking-wider text-cyan-400 font-bold font-mono">
                Developer Account
              </span>
              <h3 className="text-2xl font-black text-white mt-0.5">u/{username || 'Developer'}</h3>
            </div>
            <button
              onClick={() => void onRefreshCurrency()}
              className="p-2 bg-gray-900 hover:bg-gray-700 text-gray-300 rounded-lg border border-gray-700 text-xs transition-colors cursor-pointer"
              title="Refresh Balance"
            >
              🔄
            </button>
          </div>

          <div className="bg-black/50 border border-cyan-500/20 rounded-xl p-5 mb-4">
            <div className="text-xs text-gray-400 uppercase tracking-wide font-mono font-semibold mb-1">
              Current Light Whisps Balance
            </div>
            <div className="flex items-center gap-2 mt-1">
              <span className="text-4xl font-black text-cyan-300 font-mono tracking-tight">
                {moderatorShards.toLocaleString()}
              </span>
              <span className="text-cyan-400 font-bold text-sm flex items-center gap-1">
                <span>Light Whisps</span>
                <ShardIcon className="w-4 h-4 text-cyan-400" />
              </span>
            </div>
          </div>

          <p className="text-xs text-gray-400 leading-relaxed">
            Light Whisps are used in-game to unlock themes, trail effects, and cosmetic shop items. As an authorized developer, you can grant or deduct light whisps instantly for testing.
          </p>
        </div>

        {/* Quick Presets Card */}
        <div className="bg-gray-800 rounded-2xl p-6 border border-gray-700 shadow-xl">
          <h4 className="text-lg font-bold text-white mb-2">⚡ Quick Action Presets</h4>
          <p className="text-xs text-gray-400 mb-4">One-click light whisp balance adjustments:</p>

          <div className="space-y-3">
            <div>
              <span className="text-[11px] font-semibold text-green-400 block mb-1.5">Add Light Whisps</span>
              <div className="grid grid-cols-4 gap-2">
                {[100, 500, 1000, 5000].map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => handleQuickAdd(amt)}
                    disabled={adjustingShards}
                    className="bg-green-950/60 hover:bg-green-900 border border-green-700/50 text-green-300 font-mono font-bold py-2 rounded-xl text-xs transition-all cursor-pointer active:scale-95 disabled:opacity-50"
                  >
                    +{amt >= 1000 ? `${amt / 1000}k` : amt}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="text-[11px] font-semibold text-red-400 block mb-1.5">Deduct Light Whisps</span>
              <div className="grid grid-cols-3 gap-2">
                {[100, 500, 1000].map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => handleQuickRemove(amt)}
                    disabled={adjustingShards}
                    className="bg-red-950/60 hover:bg-red-900 border border-red-700/50 text-red-300 font-mono font-bold py-2 rounded-xl text-xs transition-all cursor-pointer active:scale-95 disabled:opacity-50"
                  >
                    -{amt >= 1000 ? `${amt / 1000}k` : amt}
                  </button>
                ))}
              </div>
            </div>

            <div className="pt-2 border-t border-gray-700/60">
              <button
                type="button"
                onClick={handleResetToZero}
                disabled={adjustingShards || moderatorShards === 0}
                className="w-full bg-gray-900 hover:bg-gray-700 border border-gray-700 text-gray-400 font-mono font-bold py-2 rounded-xl text-xs transition-all cursor-pointer disabled:opacity-40"
              >
                Reset Balance to 0
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Custom Adjustment Form Card */}
      <div className="lg:col-span-7 bg-gray-800 rounded-2xl p-6 border border-gray-700 shadow-xl w-full">
        <h3 className="text-xl font-black text-white mb-2">Custom Currency Adjustment</h3>
        <p className="text-xs text-gray-400 mb-6">
          Specify an exact amount of Light Whisps to deposit into or withdraw from your developer account.
        </p>

        <div className="bg-gray-900/70 border border-gray-700/80 rounded-xl p-5 space-y-5">
          <div>
            <label className="block text-xs font-bold text-gray-300 mb-2 uppercase tracking-wide font-mono">
              Light Whisp Amount
            </label>
            <div className="relative">
              <input
                type="number"
                min="1"
                value={shardAmount === 0 ? '' : shardAmount}
                onChange={(e) => setShardAmount(Math.max(0, Number(e.target.value)))}
                placeholder="Enter amount (e.g. 2500)"
                className="w-full bg-gray-950 border border-gray-700 rounded-xl px-4 py-3 text-white text-base font-mono focus:outline-none focus:border-cyan-500 transition-colors"
              />
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-gray-500 font-mono">
                WHISPS
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <button
              type="button"
              onClick={() => void onAdjustShards(shardAmount, true)}
              disabled={adjustingShards || shardAmount <= 0}
              className="bg-green-600 hover:bg-green-500 disabled:bg-gray-700 disabled:cursor-not-allowed text-white font-bold py-3 rounded-xl transition-all shadow-[0_0_12px_rgba(22,163,74,0.3)] active:scale-95 text-sm cursor-pointer"
            >
              {adjustingShards ? 'Processing...' : '➕ Give Light Whisps'}
            </button>
            <button
              type="button"
              onClick={() => void onAdjustShards(shardAmount, false)}
              disabled={adjustingShards || shardAmount <= 0}
              className="bg-red-600 hover:bg-red-500 disabled:bg-gray-700 disabled:cursor-not-allowed text-white font-bold py-3 rounded-xl transition-all shadow-[0_0_12px_rgba(220,38,38,0.3)] active:scale-95 text-sm cursor-pointer"
            >
              {adjustingShards ? 'Processing...' : '➖ Remove Light Whisps'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

const PostMappingPanel = ({
  allPuzzles,
  selectedDailyPostPuzzleId,
  setSelectedDailyPostPuzzleId,
  creatingDailyPost,
  handleCreateDailyPost,
  targetMappingDate,
  setTargetMappingDate,
  loadPostMapping,
  loadingMapping,
  mappingPostId,
  mappedPuzzleId,
  mappedNumber,
  selectedNewPuzzleId,
  setSelectedNewPuzzleId,
  newDailyNumber,
  setNewDailyNumber,
  savingMapping,
  handleSavePostMapping,
  syncingPosts,
  handleSyncPosts,
  mainGamePostStatus,
  postingMainGame,
  handlePostMainGameScreen,
}: {
  allPuzzles: Puzzle[];
  selectedDailyPostPuzzleId: string;
  setSelectedDailyPostPuzzleId: (v: string) => void;
  creatingDailyPost: boolean;
  handleCreateDailyPost: () => Promise<void>;
  targetMappingDate: string;
  setTargetMappingDate: (v: string) => void;
  loadPostMapping: (date: string) => Promise<void>;
  loadingMapping: boolean;
  mappingPostId: string | null;
  mappedPuzzleId: string | null;
  mappedNumber: number | null;
  selectedNewPuzzleId: string;
  setSelectedNewPuzzleId: (v: string) => void;
  newDailyNumber: number | undefined;
  setNewDailyNumber: (v: number | undefined) => void;
  savingMapping: boolean;
  handleSavePostMapping: () => Promise<void>;
  syncingPosts: boolean;
  handleSyncPosts: () => Promise<void>;
  mainGamePostStatus?: { activePostId: string | null; postUrl: string | null };
  postingMainGame?: boolean;
  handlePostMainGameScreen?: () => Promise<void>;
}) => {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start w-full text-left font-sans">
      {/* Daily Post Publisher */}
      <div className="lg:col-span-5 space-y-6">
        {/* Main Game Screen (Open World) Action Card */}
        <div className="bg-gray-800 rounded-2xl p-6 border border-cyan-500/30 shadow-xl space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-lg font-bold text-white flex items-center gap-2">
              <span>🌌</span>
              <span>Main Game Screen</span>
            </h4>
            {mainGamePostStatus?.activePostId ? (
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-cyan-500/20 text-cyan-300 border border-cyan-400/30">
                ACTIVE
              </span>
            ) : (
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-zinc-700/50 text-zinc-400 border border-white/10">
                NOT POSTED
              </span>
            )}
          </div>
          <p className="text-xs text-gray-400 leading-relaxed">
            Publish the 15x15 Open World Void splash post to the subreddit. Players explore the pitch-black void with the floating white &amp; grey whisp.
          </p>

          {mainGamePostStatus?.activePostId && (
            <div className="bg-black/50 border border-white/10 rounded-xl p-3 text-xs font-mono space-y-1">
              <div className="text-gray-400">
                Post ID: <span className="text-cyan-300">{mainGamePostStatus.activePostId}</span>
              </div>
              {mainGamePostStatus.postUrl && (
                <div>
                  <a
                    href={mainGamePostStatus.postUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="text-cyan-400 underline hover:text-cyan-300 text-[11px]"
                  >
                    View Post on Reddit &rarr;
                  </a>
                </div>
              )}
            </div>
          )}

          {handlePostMainGameScreen && (
            <button
              type="button"
              onClick={handlePostMainGameScreen}
              disabled={postingMainGame}
              className="w-full bg-gradient-to-r from-cyan-600 to-indigo-600 hover:from-cyan-500 hover:to-indigo-500 disabled:bg-gray-700 disabled:cursor-not-allowed text-white font-bold py-2.5 rounded-xl text-sm transition-all shadow-[0_0_15px_rgba(6,182,212,0.3)] active:scale-95 cursor-pointer flex items-center justify-center gap-2"
            >
              <span>{postingMainGame ? 'Publishing...' : '🚀 Post Main Game Screen'}</span>
            </button>
          )}
        </div>

        <div className="bg-gray-800 rounded-2xl p-6 border border-gray-700 shadow-xl">
          <h3 className="text-xl font-black text-white mb-2">Publish Daily Post</h3>
          <p className="text-xs text-gray-400 mb-4 leading-relaxed">
            Select any puzzle from your database and instantly publish it as a new daily post on Reddit.
          </p>

          <div className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-gray-300 mb-1.5">Select Puzzle to Post</label>
              <select
                value={selectedDailyPostPuzzleId}
                onChange={(e) => setSelectedDailyPostPuzzleId(e.target.value)}
                className="w-full bg-gray-950 border border-gray-700 rounded-xl px-3 py-2.5 text-white text-sm focus:outline-none focus:border-blue-500 transition-colors"
              >
                <option value="">Choose a puzzle</option>
                {allPuzzles.map((puzzle) => (
                  <option key={puzzle.id} value={puzzle.id}>
                    {puzzle.name} ({puzzle.id})
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={handleCreateDailyPost}
              disabled={creatingDailyPost || !selectedDailyPostPuzzleId}
              className="w-full bg-green-600 hover:bg-green-500 disabled:bg-gray-700 disabled:cursor-not-allowed text-white font-bold py-3 rounded-xl transition-all shadow-[0_0_12px_rgba(22,163,74,0.3)] active:scale-95 text-sm cursor-pointer"
            >
              {creatingDailyPost ? 'Publishing...' : '🚀 Create & Publish Post'}
            </button>
          </div>
        </div>

        {/* Sync Posts Action Card */}
        <div className="bg-gray-800 rounded-2xl p-6 border border-gray-700 shadow-xl">
          <h4 className="text-lg font-bold text-white mb-2">🔄 Sync Daily Posts</h4>
          <p className="text-xs text-gray-400 mb-4 leading-relaxed">
            Run automatic synchronization to update date mappings and puzzle assignments for active daily posts.
          </p>
          <button
            type="button"
            onClick={handleSyncPosts}
            disabled={syncingPosts}
            className="w-full bg-blue-600 hover:bg-blue-500 disabled:bg-gray-700 text-white font-bold py-2.5 rounded-xl text-sm transition-all shadow-[0_0_12px_rgba(37,99,235,0.3)] cursor-pointer"
          >
            {syncingPosts ? 'Syncing...' : 'Sync Posts Now'}
          </button>
        </div>
      </div>

      {/* Date-to-Post Mapping Manager */}
      <div className="lg:col-span-7 bg-gray-800 rounded-2xl p-6 border border-gray-700 shadow-xl w-full">
        <h3 className="text-xl font-black text-white mb-2">Modify Date-to-Post Mapping</h3>
        <p className="text-xs text-gray-400 mb-6">
          Look up a specific post date and reassign which puzzle or daily issue number is mapped to it.
        </p>

        <div className="bg-gray-900/70 border border-gray-700/80 rounded-xl p-5 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-gray-300 mb-1">Target Date</label>
            <div className="flex gap-2">
              <input
                type="date"
                value={targetMappingDate}
                onChange={(e) => setTargetMappingDate(e.target.value)}
                className="flex-1 bg-gray-950 border border-gray-700 rounded-xl px-3 py-2 text-white text-sm focus:outline-none focus:border-blue-500 transition-colors"
              />
              <button
                type="button"
                onClick={() => void loadPostMapping(targetMappingDate)}
                disabled={loadingMapping || !targetMappingDate}
                className="bg-blue-600 hover:bg-blue-500 disabled:bg-gray-700 disabled:cursor-not-allowed text-white text-xs font-bold px-4 py-2 rounded-xl transition-colors cursor-pointer"
              >
                {loadingMapping ? 'Loading...' : 'Load Date'}
              </button>
            </div>
          </div>

          {mappingPostId !== null && (
            <div className="bg-black/40 border border-gray-700 rounded-xl p-3 text-xs text-gray-300 space-y-1 font-mono">
              <div>
                <span className="text-gray-500 font-sans">Reddit Post ID:</span> {mappingPostId || 'None'}
              </div>
              <div>
                <span className="text-gray-500 font-sans">Currently Mapped:</span> {mappedPuzzleId || 'None'}
              </div>
              <div>
                <span className="text-gray-500 font-sans">Daily Issue Number:</span>{' '}
                {mappedNumber !== null ? `#${mappedNumber}` : 'None'}
              </div>
            </div>
          )}

          {mappingPostId === null && !loadingMapping && (
            <div className="bg-red-950/30 border border-red-900/40 rounded-xl p-3 text-xs text-red-300">
              No Reddit post exists for date <span className="font-mono">{targetMappingDate}</span>.
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-gray-300 mb-1">Select New Puzzle</label>
            <select
              value={selectedNewPuzzleId}
              onChange={(e) => setSelectedNewPuzzleId(e.target.value)}
              disabled={!mappingPostId}
              className="w-full bg-gray-950 border border-gray-700 rounded-xl px-3 py-2 text-white text-sm focus:outline-none focus:border-blue-500 transition-colors disabled:opacity-50"
            >
              <option value="">Choose a puzzle</option>
              {allPuzzles.map((puzzle) => (
                <option key={puzzle.id} value={puzzle.id}>
                  {puzzle.name} ({puzzle.id})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-300 mb-1">Daily Puzzle Number</label>
            <input
              type="number"
              value={newDailyNumber === undefined ? '' : newDailyNumber}
              onChange={(e) => setNewDailyNumber(e.target.value !== '' ? Number(e.target.value) : undefined)}
              disabled={!mappingPostId}
              placeholder="e.g. 1"
              className="w-full bg-gray-950 border border-gray-700 rounded-xl px-3 py-2 text-white text-sm focus:outline-none focus:border-blue-500 transition-colors disabled:opacity-50 font-mono"
            />
          </div>

          <button
            type="button"
            onClick={handleSavePostMapping}
            disabled={savingMapping || !targetMappingDate || !selectedNewPuzzleId || !mappingPostId}
            className="w-full bg-blue-600 hover:bg-blue-500 disabled:bg-gray-700 disabled:cursor-not-allowed text-white font-bold py-3 rounded-xl transition-all shadow-[0_0_12px_rgba(37,99,235,0.3)] text-sm cursor-pointer"
          >
            {savingMapping ? 'Saving...' : 'Update Post Mapping'}
          </button>
        </div>
      </div>
    </div>
  );
};

const SkinsManagerPanel = ({
  userThemes,
  userCharacters,
  userTrails,
  earnedTiers,
  onToggleTheme,
  onToggleCharacter,
  onToggleTrail,
  onToggleTier,
  onRefresh,
}: {
  userThemes: string[];
  userCharacters: string[];
  userTrails: TrailId[];
  earnedTiers: { easy: boolean; medium: boolean; hard: boolean };
  onToggleTheme: (themeId: string, currentUnlocked: boolean) => Promise<void>;
  onToggleCharacter: (charId: string, currentUnlocked: boolean) => Promise<void>;
  onToggleTrail: (trailId: string, currentUnlocked: boolean) => Promise<void>;
  onToggleTier: (tier: 'easy' | 'medium' | 'hard', currentEarned: boolean) => Promise<void>;
  onRefresh: () => Promise<void>;
}) => {
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [isSubscribed, setIsSubscribed] = useState(false);
  const [loadingSubscribed, setLoadingSubscribed] = useState(false);

  useEffect(() => {
    trpc.dev.getSubscribedStatus.query()
      .then((res) => setIsSubscribed(res.subscribed))
      .catch((e) => console.error(e));
  }, []);

  const handleToggleSubscribed = async () => {
    setLoadingSubscribed(true);
    try {
      const nextState = !isSubscribed;
      await trpc.dev.toggleSubscribed.mutate({ subscribed: nextState });
      setIsSubscribed(nextState);
      await onRefresh();
      showToast({ text: `Subreddit Subscription set to ${nextState ? 'SUBSCRIBED' : 'UNSUBSCRIBED'}`, appearance: 'success' });
    } catch (e) {
      console.error(e);
      showToast({ text: 'Failed to toggle subscription state', appearance: 'neutral' });
    } finally {
      setLoadingSubscribed(false);
    }
  };

  const handleThemeClick = async (themeId: string, currentUnlocked: boolean) => {
    setLoadingId(`theme-${themeId}`);
    try {
      await onToggleTheme(themeId, currentUnlocked);
      await onRefresh();
    } finally {
      setLoadingId(null);
    }
  };

  const handleCharClick = async (charId: string, currentUnlocked: boolean) => {
    setLoadingId(`char-${charId}`);
    try {
      await onToggleCharacter(charId, currentUnlocked);
      await onRefresh();
    } finally {
      setLoadingId(null);
    }
  };

  const handleTrailClick = async (trailId: string, currentUnlocked: boolean) => {
    setLoadingId(`trail-${trailId}`);
    try {
      await onToggleTrail(trailId, currentUnlocked);
      await onRefresh();
    } finally {
      setLoadingId(null);
    }
  };

  const handleTierClick = async (tier: 'easy' | 'medium' | 'hard', currentEarned: boolean) => {
    setLoadingId(`tier-${tier}`);
    try {
      await onToggleTier(tier, currentEarned);
      await onRefresh();
    } finally {
      setLoadingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Subreddit Subscription Status */}
      <div className="bg-gray-800 rounded-2xl p-6 border border-purple-500/40 shadow-xl text-left">
        <div className="flex justify-between items-center flex-wrap gap-3">
          <div>
            <h3 className="text-xl font-bold text-white mb-1">Subreddit Subscription Status</h3>
            <p className="text-xs text-gray-400">
              Toggle subscription state to test Retro Arcade theme/character unlocking, win screen button, and shop prompts.
            </p>
          </div>
          <button
            type="button"
            onClick={handleToggleSubscribed}
            disabled={loadingSubscribed}
            className={`px-4 py-2 rounded-xl font-bold text-xs transition-all cursor-pointer border ${isSubscribed
                ? 'bg-purple-600/30 text-purple-300 border-purple-500 hover:bg-purple-600/50 shadow-[0_0_12px_rgba(168,85,247,0.3)]'
                : 'bg-gray-700 text-gray-300 border-gray-600 hover:bg-gray-600'
              }`}
          >
            {loadingSubscribed ? '...' : isSubscribed ? 'Subscribed ON' : 'Unsubscribed OFF'}
          </button>
        </div>
      </div>
      {/* Campaign Tier Earned Status */}
      <div className="bg-gray-800 rounded-2xl p-6 border border-gray-700 shadow-xl text-left">
        <div className="flex justify-between items-center mb-2">
          <h3 className="text-xl font-bold text-white">Campaign Tier Earned Status</h3>
          <button
            type="button"
            onClick={() => void onRefresh()}
            className="text-xs px-3 py-1 bg-gray-700 hover:bg-gray-600 text-gray-200 rounded-lg cursor-pointer font-mono"
          >
            Refresh Status
          </button>
        </div>
        <p className="text-xs text-gray-400 mb-4">
          Toggle permanent campaign completion tier rewards on or off to test earning themes/characters.
        </p>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {(['easy', 'medium', 'hard'] as const).map((tier) => {
            const isEarned = earnedTiers[tier];
            const isLoading = loadingId === `tier-${tier}`;
            return (
              <div
                key={tier}
                className="flex items-center justify-between p-4 bg-gray-900/80 border border-gray-700 rounded-xl"
              >
                <div>
                  <div className="text-xs font-mono font-bold uppercase text-cyan-400">{tier} Campaign</div>
                  <div className="text-sm font-extrabold text-white">
                    {isEarned ? 'Earned' : 'Not Earned'}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => void handleTierClick(tier, isEarned)}
                  disabled={isLoading}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${isEarned
                    ? 'bg-green-900/60 text-green-300 border border-green-500 hover:bg-green-800/60'
                    : 'bg-gray-700 text-gray-300 hover:bg-gray-600'
                    }`}
                >
                  {isLoading ? '...' : isEarned ? 'Revoke Tier' : 'Grant Tier'}
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Themes Manager */}
      <div className="bg-gray-800 rounded-2xl p-6 border border-gray-700 shadow-xl text-left">
        <h3 className="text-xl font-bold text-white mb-2">Themes Unlocked Status</h3>
        <p className="text-xs text-gray-400 mb-4">
          Click any theme toggle to lock or unlock it instantly for testing.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {THEMES.map((theme) => {
            const isUnlocked = userThemes.includes(theme.id);
            const isLoading = loadingId === `theme-${theme.id}`;

            return (
              <div
                key={theme.id}
                className="flex items-center justify-between p-3.5 bg-gray-900/80 border border-gray-700 rounded-xl"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-extrabold text-white">{theme.name}</span>
                    {theme.earnRequirement && (
                      <span className="text-[9px] font-mono bg-amber-500/20 text-amber-300 px-1.5 py-0.5 rounded border border-amber-500/30">
                        {theme.earnRequirement}
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-gray-400 font-mono">ID: {theme.id}</div>
                </div>

                <button
                  type="button"
                  onClick={() => void handleThemeClick(theme.id, isUnlocked)}
                  disabled={isLoading}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${isUnlocked
                    ? 'bg-green-600 text-white hover:bg-green-500'
                    : 'bg-gray-700 text-gray-400 hover:bg-gray-600 hover:text-white'
                    }`}
                >
                  {isLoading ? '...' : isUnlocked ? 'Unlocked ON' : 'Locked OFF'}
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Characters Manager */}
      <div className="bg-gray-800 rounded-2xl p-6 border border-gray-700 shadow-xl text-left">
        <h3 className="text-xl font-bold text-white mb-2">Characters Unlocked Status</h3>
        <p className="text-xs text-gray-400 mb-4">
          Click any character toggle to lock or unlock it instantly for testing.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {CHARACTERS.map((char) => {
            const isUnlocked = userCharacters.includes(char.id);
            const isLoading = loadingId === `char-${char.id}`;

            return (
              <div
                key={char.id}
                className="flex items-center justify-between p-3.5 bg-gray-900/80 border border-gray-700 rounded-xl"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-extrabold text-white">{char.name}</span>
                    {char.earnRequirement && (
                      <span className="text-[9px] font-mono bg-amber-500/20 text-amber-300 px-1.5 py-0.5 rounded border border-amber-500/30">
                        {char.earnRequirement}
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-gray-400 font-mono">ID: {char.id}</div>
                </div>

                <button
                  type="button"
                  onClick={() => void handleCharClick(char.id, isUnlocked)}
                  disabled={isLoading}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${isUnlocked
                    ? 'bg-blue-600 text-white hover:bg-blue-500'
                    : 'bg-gray-700 text-gray-400 hover:bg-gray-600 hover:text-white'
                    }`}
                >
                  {isLoading ? '...' : isUnlocked ? 'Unlocked ON' : 'Locked OFF'}
                </button>
              </div>
            );
          })}
        </div>
      </div>
      {/* Trails Manager */}
      <div className="bg-gray-800 rounded-2xl p-6 border border-gray-700 shadow-xl text-left">
        <h3 className="text-xl font-bold text-white mb-2">Trails Unlocked Status</h3>
        <p className="text-xs text-gray-400 mb-4">
          Click any trail toggle to lock or unlock it instantly for testing.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {TRAILS.map((trail) => {
            const isUnlocked = userTrails.includes(trail.id);
            const isLoading = loadingId === `trail-${trail.id}`;

            return (
              <div
                key={trail.id}
                className="flex items-center justify-between p-3.5 bg-gray-900/80 border border-gray-700 rounded-xl"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-extrabold text-white">{trail.name}</span>
                    {trail.earnRequirement && (
                      <span className="text-[9px] font-mono bg-amber-500/20 text-amber-300 px-1.5 py-0.5 rounded border border-amber-500/30">
                        {trail.earnRequirement}
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-gray-400 font-mono">ID: {trail.id}</div>
                </div>

                <button
                  type="button"
                  onClick={() => void handleTrailClick(trail.id, isUnlocked)}
                  disabled={isLoading}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${isUnlocked
                    ? 'bg-amber-600 text-white hover:bg-amber-500'
                    : 'bg-gray-700 text-gray-400 hover:bg-gray-600 hover:text-white'
                    }`}
                >
                  {isLoading ? '...' : isUnlocked ? 'Unlocked ON' : 'Locked OFF'}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

const HashVerifierPanel = ({ allPuzzles }: { allPuzzles: Puzzle[] }) => {
  const [commentText, setCommentText] = useState<string>('');
  const [puzzleId, setPuzzleId] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{
    isValid: boolean;
    expectedCode: string;
    providedCode: string;
    matchedPuzzleId?: string;
    isRecordedInDb: boolean;
    payload: string;
    parsed?: {
      username: string;
      pushes: number;
      moves: number;
      solveTime: number;
      stars: number;
      blockOrderEmojis: string;
    };
  } | null>(null);

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentText.trim()) {
      showToast({ text: 'Please paste the solution comment response to verify', appearance: 'neutral' });
      return;
    }

    try {
      setLoading(true);
      const res = await trpc.puzzle.verifyHash.query({
        commentText: commentText.trim(),
        puzzleId: puzzleId.trim() || undefined,
      });
      setResult(res);
      if (res.isValid) {
        showToast({ text: 'TRUE - Valid Solution Hash!', appearance: 'success' });
      } else {
        showToast({ text: 'FALSE - Invalid / Fake Hash!', appearance: 'neutral' });
      }
    } catch (err) {
      console.error('Failed to verify hash:', err);
      showToast({ text: 'Verification check failed', appearance: 'neutral' });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-gray-800 rounded-2xl p-6 border border-gray-700 max-w-4xl mx-auto shadow-2xl text-left font-sans space-y-6">
      <div className="flex items-center gap-3 border-b border-gray-700 pb-4">
        <span className="text-3xl">🔒</span>
        <div>
          <h2 className="text-2xl font-bold text-white">Score Hash Verifier</h2>
          <p className="text-gray-400 text-xs font-mono">
            Paste the raw Reddit score comment text into the text box below to test authenticity.
          </p>
        </div>
      </div>

      <form onSubmit={handleVerify} className="space-y-4">
        <div>
          <label className="block text-xs font-bold uppercase tracking-wider text-gray-300 mb-1">
            Puzzle ID / Daily Date (Optional override)
          </label>
          <div className="flex gap-2">
            <input
              type="text"
              value={puzzleId}
              onChange={(e) => setPuzzleId(e.target.value)}
              placeholder="Auto-detect or enter puzzle ID e.g. daily-2026-09-12"
              className="flex-1 bg-gray-900 border border-gray-700 rounded-xl px-3 py-2 text-white text-xs font-mono focus:outline-none focus:border-blue-500"
            />
            <select
              onChange={(e) => setPuzzleId(e.target.value)}
              className="bg-gray-900 border border-gray-700 rounded-xl px-2 py-2 text-xs text-gray-300"
            >
              <option value="">Auto-detect / Select puzzle...</option>
              {allPuzzles.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.id})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold uppercase tracking-wider text-gray-300 mb-1">
            Paste Comment Response Text <span className="text-red-400">*</span>
          </label>
          <textarea
            value={commentText}
            onChange={(e) => setCommentText(e.target.value)}
            rows={8}
            placeholder={`Paste full comment response here...\n\nExample:\n### **Hard Block Down Solution**\n[u/Fit-Worldliness-1588]\n⭐ Rating: ⭐⭐⭐ (Par Master)\n🚀 Pushes: 7 / 7 Par\n👣 Moves: 39 steps\n⏱️ Solve Time: 12s\n🧩 Block Order: 🟥 🟦 🟥 🟦 🟥 🟦 🟥\nHASH • BD-6EBB-E2C9`}
            className="w-full bg-gray-900 border border-gray-700 rounded-xl p-3 text-white text-sm font-mono focus:outline-none focus:border-blue-500 leading-relaxed resize-y"
            required
          />
        </div>

        <button
          type="submit"
          disabled={loading || !commentText.trim()}
          className="w-full bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white font-extrabold py-3.5 rounded-xl transition-all shadow-[0_0_15px_rgba(37,99,235,0.3)] cursor-pointer text-base uppercase tracking-wider"
        >
          {loading ? 'Verifying...' : '🔍 Verify Comment Hash'}
        </button>
      </form>

      {result && (
        <div className="space-y-4 pt-2">
          {/* Big TRUE / FALSE Status Card */}
          <div
            className={cn(
              'p-6 rounded-2xl border flex flex-col items-center justify-center text-center shadow-2xl transition-all',
              result.isValid
                ? 'bg-emerald-950/80 border-emerald-500/80 text-emerald-200 shadow-[0_0_30px_rgba(16,185,129,0.3)]'
                : 'bg-red-950/80 border-red-500/80 text-red-200 shadow-[0_0_30px_rgba(239,68,68,0.3)]'
            )}
          >
            <div className="text-5xl font-black font-mono tracking-widest uppercase mb-1">
              {result.isValid ? 'TRUE' : 'FALSE'}
            </div>
            <div className="text-sm font-bold tracking-wide">
              {result.isValid ? '✅ VALID AUTHENTIC SOLUTION' : '❌ INVALID OR FAKE HASH'}
            </div>
          </div>

          {/* Details breakdown */}
          <div className="bg-gray-900/90 rounded-2xl p-4 border border-gray-700/80 space-y-3 font-mono text-xs">
            <h4 className="font-bold text-gray-300 text-sm border-b border-gray-800 pb-2">
              Parsed Details & Debug Output
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="bg-black/40 p-2.5 rounded-xl border border-gray-800">
                <span className="text-gray-400 block text-[11px]">Extracted Hash Code:</span>
                <strong className="text-white text-sm font-bold">{result.providedCode || 'None'}</strong>
              </div>

              <div className="bg-black/40 p-2.5 rounded-xl border border-gray-800">
                <span className="text-gray-400 block text-[11px]">Expected Computed Hash:</span>
                <strong className="text-cyan-300 text-sm font-bold">{result.expectedCode}</strong>
              </div>

              {result.parsed && (
                <>
                  <div className="bg-black/40 p-2.5 rounded-xl border border-gray-800">
                    <span className="text-gray-400 block text-[11px]">Parsed Username:</span>
                    <strong className="text-amber-300">{result.parsed.username || 'Not found'}</strong>
                  </div>

                  <div className="bg-black/40 p-2.5 rounded-xl border border-gray-800">
                    <span className="text-gray-400 block text-[11px]">Parsed Metrics:</span>
                    <div className="text-zinc-300">
                      Pushes: {result.parsed.pushes} | Moves: {result.parsed.moves} | Time: {result.parsed.solveTime}s | Stars: {result.parsed.stars}⭐
                    </div>
                  </div>

                  {result.parsed.blockOrderEmojis && (
                    <div className="sm:col-span-2 bg-black/40 p-2.5 rounded-xl border border-gray-800">
                      <span className="text-gray-400 block text-[11px]">Parsed Block Order:</span>
                      <span className="text-zinc-200">{result.parsed.blockOrderEmojis}</span>
                    </div>
                  )}
                </>
              )}

              <div className="sm:col-span-2 bg-black/40 p-2.5 rounded-xl border border-gray-800">
                <span className="text-gray-400 block text-[11px]">Matched Puzzle ID:</span>
                <span className="text-blue-300 font-bold">{result.matchedPuzzleId || 'p'}</span>
              </div>

              <div className="sm:col-span-2 bg-black/40 p-2.5 rounded-xl border border-gray-800">
                <span className="text-gray-400 block text-[11px]">Database Verification:</span>
                <span className={result.isRecordedInDb ? 'text-emerald-400 font-bold' : 'text-amber-400'}>
                  {result.isRecordedInDb
                    ? '✓ Solution completion record found in DB for this user'
                    : '⚠️ No DB completion record found for user on this puzzle'}
                </span>
              </div>

              <div className="sm:col-span-2 bg-black/40 p-2.5 rounded-xl border border-gray-800 break-all">
                <span className="text-gray-400 block text-[11px]">Computed Hashing Payload:</span>
                <code className="text-zinc-400 text-[11px]">{result.payload}</code>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const HowToManagerPanel = () => {
  const [pages, setPages] = useState<TutorialPage[]>([]);
  const [loading, setLoading] = useState(true);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [showEraseAllConfirm, setShowEraseAllConfirm] = useState(false);
  const [erasingAll, setErasingAll] = useState(false);

  // Form states
  const [editingId, setEditingId] = useState<string | null>(null);
  const [pageIdInput, setPageIdInput] = useState('');
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [icon, setIcon] = useState('🎯');
  const [description, setDescription] = useState('');
  const [hasPuzzle, setHasPuzzle] = useState(false);

  // Puzzle visual builder states
  const [width, setWidth] = useState(5);
  const [height, setHeight] = useState(5);
  const [player, setPlayer] = useState<{ x: number; y: number }>({ x: 1, y: 1 });
  const [walls, setWalls] = useState<{ x: number; y: number }[]>([]);
  const [blocks, setBlocks] = useState<{ id: string; color: string; x: number; y: number }[]>([]);
  const [targets, setTargets] = useState<{ id: string; color: string; x: number; y: number }[]>([]);
  const [portals, setPortals] = useState<{ id: string; color: string; x: number; y: number; dir: 'Up' | 'Down' | 'Left' | 'Right' }[]>([]);
  const [solutionMoves, setSolutionMoves] = useState<string[]>([]);
  const [selectedTool, setSelectedTool] = useState<'wall' | 'player' | 'block' | 'target' | 'portal' | 'eraser'>('wall');
  const [selectedColor, setSelectedColor] = useState('blue');
  const [_selectedPortalDir, _setSelectedPortalDir] = useState<'Up' | 'Down' | 'Left' | 'Right'>('Up');

  // Playtest solution recorder states
  const [isPlaytesting, setIsPlaytesting] = useState(false);
  const [ptPlayer, setPtPlayer] = useState<{ x: number; y: number }>({ x: 1, y: 1 });
  const [ptBlocks, setPtBlocks] = useState<{ id: string; color: string; x: number; y: number }[]>([]);
  const [ptMoves, setPtMoves] = useState<string[]>([]);
  const [ptSolved, setPtSolved] = useState(false);

  const fetchPages = async () => {
    setLoading(true);
    try {
      const res = await trpc.howto.getAll.query();
      setPages(res || []);
    } catch (e) {
      console.error('Failed to load tutorial pages:', e);
      showToast({ text: 'Failed to load tutorial pages', appearance: 'neutral' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchPages();
  }, []);

  const handleEraseAllPages = async () => {
    setErasingAll(true);
    try {
      const res = await trpc.dev.clearTutorialPages.mutate();
      setPages([]);
      resetForm();
      setShowEraseAllConfirm(false);
      showToast({ text: `Successfully erased all tutorial pages (${res.count} removed)`, appearance: 'success' });
    } catch (e) {
      console.error('Failed to erase all tutorial pages:', e);
      const msg = e instanceof Error ? e.message : 'Failed to erase tutorial pages';
      showToast({ text: msg, appearance: 'neutral' });
    } finally {
      setErasingAll(false);
    }
  };

  const resetForm = () => {
    setEditingId(null);
    setPageIdInput(`tut-${Date.now()}`);
    setTitle('');
    setSubtitle('');
    setIcon('🎯');
    setDescription('');
    setHasPuzzle(false);
    setWidth(5);
    setHeight(5);
    setPlayer({ x: 1, y: 1 });
    setWalls([]);
    setBlocks([]);
    setTargets([]);
    setPortals([]);
    setSolutionMoves([]);
    setIsPlaytesting(false);
  };

  const handleEdit = (page: TutorialPage) => {
    setEditingId(page.id);
    setPageIdInput(page.id);
    setTitle(page.title);
    setSubtitle(page.subtitle || '');
    setIcon(page.icon || '🎯');
    setDescription(page.description);
    if (page.puzzle) {
      setHasPuzzle(true);
      setWidth(page.puzzle.width);
      setHeight(page.puzzle.height);
      setPlayer(page.puzzle.player);
      setWalls(page.puzzle.walls);
      setBlocks(page.puzzle.blocks);
      setTargets(page.puzzle.targets);
      setPortals((page.puzzle.portals || []).map((pt) => ({ ...pt, dir: pt.dir as PortalDirection })));
      setSolutionMoves(page.puzzle.solutionMoves || []);
    } else {
      setHasPuzzle(false);
    }
    setIsPlaytesting(false);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !description.trim()) {
      showToast({ text: 'Title and description are required', appearance: 'neutral' });
      return;
    }

    const payload: TutorialPage = {
      id: editingId || pageIdInput || `tut-${Date.now()}`,
      order: pages.length,
      title: title.trim(),
      subtitle: subtitle.trim() || '',
      icon: icon.trim() || '🎯',
      description: description.trim(),
      ...(hasPuzzle ? {
        puzzle: {
          width,
          height,
          player,
          walls,
          blocks,
          targets,
          portals: (portals || []).map((p, idx) => ({
            id: p.id || `p-${p.x}-${p.y}-${idx}`,
            color: p.color || 'blue',
            x: Number(p.x),
            y: Number(p.y),
            dir: (['Up', 'Down', 'Left', 'Right'].includes(p.dir) ? p.dir : 'Up') as 'Up' | 'Down' | 'Left' | 'Right',
          })),
          solutionMoves,
        }
      } : {}),
    };

    try {
      const updated = await trpc.howto.save.mutate(payload);
      setPages(updated);
      showToast({ text: 'Tutorial page saved successfully!', appearance: 'success' });
      resetForm();
    } catch (err) {
      console.error(err);
      showToast({ text: 'Failed to save tutorial page', appearance: 'neutral' });
    }
  };

  const handleDelete = async (id: string) => {
    try {
      const updated = await trpc.howto.delete.mutate({ id });
      setPages(updated);
      setConfirmDeleteId(null);
      if (editingId === id) resetForm();
      showToast({ text: 'Tutorial page deleted', appearance: 'success' });
    } catch (err) {
      console.error(err);
      showToast({ text: 'Failed to delete tutorial page', appearance: 'neutral' });
    }
  };

  const handleMovePage = async (index: number, direction: 'up' | 'down') => {
    const newPages = [...pages];
    const targetIdx = direction === 'up' ? index - 1 : index + 1;
    if (targetIdx < 0 || targetIdx >= newPages.length) return;

    const temp = newPages[index]!;
    newPages[index] = newPages[targetIdx]!;
    newPages[targetIdx] = temp;

    const pageIds = newPages.map((p) => p.id);
    try {
      const updated = await trpc.howto.reorder.mutate({ pageIds });
      setPages(updated);
      showToast({ text: 'Tutorial order updated', appearance: 'success' });
    } catch (err) {
      console.error(err);
    }
  };

  const handleCellClick = (x: number, y: number) => {
    if (selectedTool === 'player') {
      setPlayer({ x, y });
    } else if (selectedTool === 'wall') {
      setWalls((prev) =>
        prev.some((w) => w.x === x && w.y === y)
          ? prev.filter((w) => !(w.x === x && w.y === y))
          : [...prev, { x, y }]
      );
    } else if (selectedTool === 'block') {
      const existingIdx = blocks.findIndex((b) => b.x === x && b.y === y);
      if (existingIdx !== -1) {
        if (blocks[existingIdx]?.color === selectedColor) {
          setBlocks(blocks.filter((_, idx) => idx !== existingIdx));
        } else {
          const updated = [...blocks];
          const item = updated[existingIdx];
          if (item) item.color = selectedColor;
          setBlocks(updated);
        }
      } else {
        setBlocks([...blocks, { id: `b_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`, color: selectedColor, x, y }]);
        setWalls(walls.filter((w) => w.x !== x || w.y !== y));
      }
    } else if (selectedTool === 'target') {
      if (selectedColor === 'gray' || selectedColor === 'grey') return;
      const existingIdx = targets.findIndex((t) => t.x === x && t.y === y);
      if (existingIdx !== -1) {
        if (targets[existingIdx]?.color === selectedColor) {
          setTargets(targets.filter((_, idx) => idx !== existingIdx));
        } else {
          const updated = [...targets];
          const item = updated[existingIdx];
          if (item) item.color = selectedColor;
          setTargets(updated);
        }
      } else {
        setTargets([...targets, { id: `t_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`, color: selectedColor, x, y }]);
        setWalls(walls.filter((w) => w.x !== x || w.y !== y));
      }
    } else if (selectedTool === 'portal') {
      if (selectedColor === 'gray' || selectedColor === 'grey') return;
      const existingIdx = portals.findIndex((p) => p.x === x && p.y === y);
      const directions: ('Up' | 'Down' | 'Left' | 'Right')[] = ['Up', 'Right', 'Down', 'Left'];
      if (existingIdx !== -1) {
        const item = portals[existingIdx];
        if (item) {
          const currentDirIdx = directions.indexOf(item.dir);
          const nextDir = directions[(currentDirIdx + 1) % directions.length];
          if (nextDir === 'Up') {
            setPortals(portals.filter((_, idx) => idx !== existingIdx));
          } else {
            const updated = [...portals];
            const targetItem = updated[existingIdx];
            if (targetItem && nextDir) targetItem.dir = nextDir;
            setPortals(updated);
          }
        }
      } else {
        setPortals([...portals, { id: `p_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`, color: selectedColor, x, y, dir: 'Up' }]);
        setWalls(walls.filter((w) => w.x !== x || w.y !== y));
      }
    } else if (selectedTool === 'eraser') {
      setWalls((prev) => prev.filter((w) => !(w.x === x && w.y === y)));
      setBlocks((prev) => prev.filter((b) => !(b.x === x && b.y === y)));
      setTargets((prev) => prev.filter((t) => !(t.x === x && t.y === y)));
      setPortals((prev) => prev.filter((p) => !(p.x === x && p.y === y)));
    }
  };

  const startPlaytest = () => {
    setIsPlaytesting(true);
    setPtPlayer({ ...player });
    setPtBlocks(blocks.map((b) => ({ ...b })));
    setPtMoves([]);
    setPtSolved(false);
  };

  const executeMove = (dir: 'Up' | 'Down' | 'Left' | 'Right') => {
    if (ptSolved) return;

    const dirVector = dirToVector(dir);
    const wallSet = new Set(walls.map((w) => `${w.x},${w.y}`));

    let newPlayer = { ...ptPlayer };
    const newBlocks = ptBlocks.map((b) => ({ ...b }));
    let moved = false;

    // 1. Check if character is standing on a portal and moving into it
    const portalOnCurrentCell = portals.find(
      (p) => p.x === ptPlayer.x && p.y === ptPlayer.y
    );

    if (portalOnCurrentCell) {
      const portalVec = dirToVector(portalOnCurrentCell.dir);
      if (portalVec.x === -dirVector.x && portalVec.y === -dirVector.y) {
        const exitPortal = portals.find(
          (p) => p.color.toLowerCase() === portalOnCurrentCell.color.toLowerCase() && p.id !== portalOnCurrentCell.id
        );

        if (exitPortal) {
          const exitPos = { x: exitPortal.x, y: exitPortal.y };
          const isExitWallOrBound =
            exitPos.x < 0 || exitPos.x >= width ||
            exitPos.y < 0 || exitPos.y >= height ||
            wallSet.has(`${exitPos.x},${exitPos.y}`);

          if (!isExitWallOrBound) {
            const blockIdxAtExit = newBlocks.findIndex((b) => b.x === exitPos.x && b.y === exitPos.y);

            if (blockIdxAtExit !== -1) {
              const block = newBlocks[blockIdxAtExit];
              if (block) {
                const exitDir = dirToVector(exitPortal.dir);
                const trajectory = getNextPosWithPortalsDetails(
                  { x: block.x, y: block.y },
                  exitDir,
                  width,
                  wallSet,
                  newBlocks.map((b) => ({ x: b.x, y: b.y })),
                  portals
                );
                const blockNewPos = trajectory.finalPos;

                if (blockNewPos.x !== block.x || blockNewPos.y !== block.y) {
                  newBlocks[blockIdxAtExit] = { ...block, x: blockNewPos.x, y: blockNewPos.y };
                  newPlayer = exitPos;
                  moved = true;
                } else {
                  return; // Block at exit portal could not move
                }
              }
            } else {
              newPlayer = exitPos;
              moved = true;
            }
          }
        }
      }
    }

    // 2. Normal step if portal teleport didn't happen
    if (!moved) {
      const nextX = ptPlayer.x + dirVector.x;
      const nextY = ptPlayer.y + dirVector.y;

      if (nextX < 0 || nextX >= width || nextY < 0 || nextY >= height) return;
      if (wallSet.has(`${nextX},${nextY}`)) return;

      const blockIdx = newBlocks.findIndex((b) => b.x === nextX && b.y === nextY);
      if (blockIdx !== -1) {
        const block = newBlocks[blockIdx];
        if (block) {
          const trajectory = getNextPosWithPortalsDetails(
            { x: block.x, y: block.y },
            dirVector,
            width,
            wallSet,
            newBlocks.map((b) => ({ x: b.x, y: b.y })),
            portals
          );
          const blockNewPos = trajectory.finalPos;
          if (blockNewPos.x !== block.x || blockNewPos.y !== block.y) {
            newBlocks[blockIdx] = { ...block, x: blockNewPos.x, y: blockNewPos.y };
            newPlayer = { x: nextX, y: nextY };
            moved = true;
          }
        }
      } else {
        newPlayer = { x: nextX, y: nextY };
        moved = true;
      }
    }

    if (moved) {
      setPtPlayer(newPlayer);
      setPtBlocks(newBlocks);
      const updatedMoves = [...ptMoves, dir];
      setPtMoves(updatedMoves);

      if (targets.length > 0) {
        const win = targets.every((t) => newBlocks.some((b) => b.x === t.x && b.y === t.y && b.color === t.color));
        if (win) setPtSolved(true);
      }
    }
  };

  useEffect(() => {
    if (!isPlaytesting) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (['ArrowUp', 'w', 'W'].includes(e.key)) {
        e.preventDefault();
        executeMove('Up');
      } else if (['ArrowDown', 's', 'S'].includes(e.key)) {
        e.preventDefault();
        executeMove('Down');
      } else if (['ArrowLeft', 'a', 'A'].includes(e.key)) {
        e.preventDefault();
        executeMove('Left');
      } else if (['ArrowRight', 'd', 'D'].includes(e.key)) {
        e.preventDefault();
        executeMove('Right');
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isPlaytesting, ptPlayer, ptBlocks, ptSolved, width, height, walls, targets]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start w-full text-left font-sans">
      <div className="lg:col-span-6 bg-gray-800 rounded-2xl p-6 border border-gray-700 shadow-xl space-y-5">
        <div className="flex justify-between items-center border-b border-gray-700 pb-3">
          <h3 className="text-xl font-black text-white">
            {editingId ? 'Edit Tutorial Page' : 'Create Tutorial Page'}
          </h3>
          {editingId && (
            <button
              onClick={resetForm}
              className="text-xs bg-gray-700 hover:bg-gray-600 text-gray-300 px-3 py-1 rounded-lg transition-colors cursor-pointer"
            >
              Cancel Edit
            </button>
          )}
        </div>

        <form onSubmit={handleSave} className="space-y-4 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-gray-400 font-bold mb-1">Header Title *</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. How to Play: The Basics"
                className="w-full bg-gray-900 border border-gray-700 rounded-xl px-3 py-2 text-white font-sans text-xs focus:border-cyan-500 focus:outline-none"
                required
              />
            </div>
            <div>
              <label className="block text-gray-400 font-bold mb-1">Subtitle / Category</label>
              <input
                type="text"
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
                placeholder="e.g. Core Objective"
                className="w-full bg-gray-900 border border-gray-700 rounded-xl px-3 py-2 text-white font-sans text-xs focus:border-cyan-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-gray-400 font-bold mb-1">Page ID / Slug</label>
            <input
              type="text"
              value={pageIdInput}
              onChange={(e) => setPageIdInput(e.target.value)}
              disabled={!!editingId}
              placeholder="tut-basics"
              className="w-full bg-gray-900 border border-gray-700 rounded-xl px-3 py-2 text-white font-mono text-xs focus:border-cyan-500 focus:outline-none disabled:opacity-50"
            />
          </div>

          <div>
            <label className="block text-gray-400 font-bold mb-1">Main Description Text *</label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Explain the tutorial concept clearly to players..."
              className="w-full bg-gray-900 border border-gray-700 rounded-xl px-3 py-2 text-white font-sans text-xs focus:border-cyan-500 focus:outline-none leading-relaxed"
              required
            />
          </div>

          <div className="bg-gray-900/60 p-3 rounded-xl border border-gray-700 flex items-center justify-between">
            <div>
              <span className="font-bold text-white block">Include Interactive Puzzle</span>
              <span className="text-[10px] text-gray-400">Embeds playable mini-board & demo solution</span>
            </div>
            <button
              type="button"
              onClick={() => setHasPuzzle(!hasPuzzle)}
              className={`w-12 h-6 rounded-full transition-all relative cursor-pointer ${hasPuzzle ? 'bg-cyan-500' : 'bg-gray-700'}`}
            >
              <div className={`w-4 h-4 rounded-full bg-white absolute top-1 transition-all ${hasPuzzle ? 'left-7' : 'left-1'}`} />
            </button>
          </div>

          {hasPuzzle && (
            <div className="bg-gray-900/90 border border-gray-700 rounded-xl p-4 space-y-4">
              <div className="flex items-center justify-between border-b border-gray-800 pb-2">
                <span className="font-bold text-cyan-300">Visual Puzzle Layout Builder</span>
                <div className="flex gap-2 items-center">
                  <span className="text-gray-400 font-mono">Size:</span>
                  <input
                    type="number"
                    min="4"
                    max="8"
                    value={width}
                    onChange={(e) => {
                      const v = Math.min(8, Math.max(4, Number(e.target.value)));
                      setWidth(v);
                      setHeight(v);
                    }}
                    className="w-12 bg-gray-800 border border-gray-700 rounded text-center text-white py-0.5"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex gap-1.5 flex-wrap">
                  {(['wall', 'player', 'block', 'target', 'portal', 'eraser'] as const).map((tool) => (
                    <button
                      key={tool}
                      type="button"
                      onClick={() => {
                        setSelectedTool(tool);
                        if ((tool === 'target' || tool === 'portal') && (selectedColor === 'gray' || selectedColor === 'grey')) {
                          setSelectedColor('blue');
                        }
                      }}
                      className={`px-2.5 py-1 rounded font-bold uppercase tracking-wider text-[10px] cursor-pointer ${selectedTool === tool ? 'bg-cyan-500 text-black shadow' : 'bg-gray-800 text-gray-300 hover:bg-gray-700'
                        }`}
                    >
                      {tool}
                    </button>
                  ))}
                </div>

                {(selectedTool === 'block' || selectedTool === 'target' || selectedTool === 'portal') && (
                  <div className="flex gap-1.5 items-center flex-wrap pt-1">
                    <span className="text-gray-400 font-mono text-[10px]">Color:</span>
                    {(selectedTool === 'target' || selectedTool === 'portal'
                      ? ['blue', 'red', 'yellow', 'purple', 'green', 'orange']
                      : ['blue', 'red', 'yellow', 'purple', 'green', 'orange', 'gray']
                    ).map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setSelectedColor(c)}
                        className={`w-5 h-5 rounded-full border cursor-pointer ${selectedColor === c ? 'border-white scale-110 shadow' : 'border-transparent'}`}
                        style={{ backgroundColor: c === 'gray' ? '#9ca3af' : c }}
                      />
                    ))}

                    {selectedTool === 'portal' && (
                      <span className="text-[10px] text-cyan-300 font-mono ml-2">
                        💡 Click cell to place. Click again to rotate (▲ → ▶ → ▼ → ◀ → Delete)
                      </span>
                    )}
                  </div>
                )}
              </div>

              {isPlaytesting && (
                <div className="bg-amber-950/60 border border-amber-500/50 rounded-lg p-2 text-center text-amber-300 font-bold text-xs">
                  🎮 Live Playtest Mode: Use D-Pad or Arrow Keys to move!
                </div>
              )}

              <div
                className={`grid gap-1 bg-black/60 p-2 border rounded-lg max-w-[280px] mx-auto select-none transition-all ${isPlaytesting ? 'border-amber-500 shadow-[0_0_15px_rgba(245,158,11,0.3)]' : 'border-gray-800'
                  }`}
                style={{ gridTemplateColumns: `repeat(${width}, 1fr)` }}
              >
                {Array.from({ length: width * height }).map((_, i) => {
                  const x = i % width;
                  const y = Math.floor(i / width);

                  const curPl = isPlaytesting ? ptPlayer : player;
                  const curBlks = isPlaytesting ? ptBlocks : blocks;

                  const isWall = walls.some((w) => w.x === x && w.y === y);
                  const isPl = curPl.x === x && curPl.y === y;
                  const blk = curBlks.find((b) => b.x === x && b.y === y);
                  const tgt = targets.find((t) => t.x === x && t.y === y);
                  const ptl = portals.find((p) => p.x === x && p.y === y);

                  let cellBg = 'bg-gray-900/80 hover:bg-gray-800';
                  if (isWall) cellBg = 'bg-gray-700';

                  return (
                    <div
                      key={i}
                      onClick={() => !isPlaytesting && handleCellClick(x, y)}
                      className={`aspect-square flex items-center justify-center rounded cursor-pointer transition-colors relative ${cellBg}`}
                    >
                      {ptl && (
                        (() => {
                          const arrow = ptl.dir === 'Up' ? '▲' : ptl.dir === 'Down' ? '▼' : ptl.dir === 'Left' ? '◀' : '▶';
                          let edgePos = 'bottom-0 inset-x-0 h-2 border-t';
                          if (ptl.dir === 'Down') edgePos = 'top-0 inset-x-0 h-2 border-b';
                          else if (ptl.dir === 'Left') edgePos = 'right-0 inset-y-0 w-2 border-l';
                          else if (ptl.dir === 'Right') edgePos = 'left-0 inset-y-0 w-2 border-r';

                          return (
                            <div
                              className={`absolute ${edgePos} flex items-center justify-center text-[6px] font-black text-white border-white/80 ${getBlockColorClass(
                                ptl.color
                              )} z-0`}
                            >
                              {arrow}
                            </div>
                          );
                        })()
                      )}
                      {isPl && <div className="relative z-10 w-3.5 h-3.5 rounded-full bg-white shadow-[0_0_6px_#fff]" />}
                      {!isPl && blk && <div className="relative z-10 w-3.5 h-3.5 rounded shadow" style={{ backgroundColor: blk.color === 'gray' ? '#9ca3af' : blk.color }} />}
                      {!isPl && !blk && tgt && <div className="relative z-10 w-3 h-3 rounded border border-dashed" style={{ borderColor: tgt.color === 'gray' ? '#9ca3af' : tgt.color }} />}
                    </div>
                  );
                })}
              </div>

              <div className="bg-gray-800/80 p-3 rounded-lg border border-gray-700 space-y-2">
                <div className="flex justify-between items-center">
                  <span className="font-bold text-white">Solution Moves ({solutionMoves.length})</span>
                  <button
                    type="button"
                    onClick={startPlaytest}
                    className="bg-blue-600 hover:bg-blue-500 text-white font-bold text-[10px] px-2.5 py-1 rounded cursor-pointer"
                  >
                    {isPlaytesting ? 'Restart Playtest' : '▶ Playtest & Record Solution'}
                  </button>
                </div>

                {isPlaytesting && (
                  <div className="space-y-2 pt-2 border-t border-gray-700">
                    <div className="flex justify-center gap-1">
                      {(['Up', 'Left', 'Down', 'Right'] as const).map((d) => (
                        <button
                          key={d}
                          type="button"
                          onClick={() => executeMove(d)}
                          className="bg-gray-700 hover:bg-gray-600 text-white font-bold px-2 py-1 rounded text-xs cursor-pointer"
                        >
                          {d === 'Up' ? '▲' : d === 'Down' ? '▼' : d === 'Left' ? '◀' : '▶'}
                        </button>
                      ))}
                    </div>
                    {ptSolved && (
                      <div className="text-center text-emerald-400 font-bold text-[11px] animate-bounce">
                        ✓ Solved! Recorded {ptMoves.length} moves.
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setSolutionMoves(ptMoves);
                        setIsPlaytesting(false);
                        showToast({ text: `Recorded ${ptMoves.length} solution moves`, appearance: 'success' });
                      }}
                      className="w-full bg-green-600 hover:bg-green-500 text-white font-bold py-1 rounded text-xs cursor-pointer"
                    >
                      Save Recorded Moves ({ptMoves.length})
                    </button>
                  </div>
                )}

                {solutionMoves.length > 0 && !isPlaytesting && (
                  <div className="text-[10px] font-mono text-cyan-300 truncate">
                    Moves: {solutionMoves.join(', ')}
                  </div>
                )}
              </div>
            </div>
          )}

          <button
            type="submit"
            className="w-full theme-btn py-3 rounded-xl font-bold text-sm text-white shadow-lg cursor-pointer hover:scale-102 active:scale-98 transition-all"
          >
            {editingId ? 'Update Tutorial Page' : 'Save New Tutorial Page'}
          </button>
        </form>
      </div>

      <div className="lg:col-span-6 space-y-4">
        <div className="bg-gray-800 rounded-2xl p-6 border border-gray-700 shadow-xl space-y-4">
          <div className="flex justify-between items-center">
            <div>
              <h3 className="text-xl font-black text-white">Tutorial Pages ({pages.length})</h3>
              <p className="text-xs text-gray-400">Order of slides shown in How to Play guide</p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowEraseAllConfirm(true)}
                disabled={erasingAll}
                className="px-3 py-1.5 rounded-xl text-xs font-bold bg-red-600 hover:bg-red-500 text-white shadow-md flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-50"
                title="Erase all tutorial pages from the database"
              >
                <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                </svg>
                <span>Erase All</span>
              </button>
              <button
                onClick={resetForm}
                className="bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs px-3 py-1.5 rounded-xl transition-all cursor-pointer shadow"
              >
                + New Page
              </button>
            </div>
          </div>

          {showEraseAllConfirm && (
            <div className="p-4 bg-red-950/80 border border-red-500/60 rounded-xl flex flex-col gap-3">
              <div className="flex items-start gap-2.5 text-red-200 text-xs font-medium">
                <svg className="w-5 h-5 text-red-400 shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                </svg>
                <div>
                  <p className="font-bold text-red-300">Permanently erase all tutorial pages?</p>
                  <p className="text-red-300/80 mt-0.5">
                    This will delete all tutorial pages from Redis. This action cannot be undone.
                  </p>
                </div>
              </div>
              <div className="flex gap-2 justify-end">
                <button
                  type="button"
                  onClick={() => setShowEraseAllConfirm(false)}
                  disabled={erasingAll}
                  className="px-3 py-1.5 rounded-lg text-xs font-bold bg-gray-700 hover:bg-gray-600 text-gray-200 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => void handleEraseAllPages()}
                  disabled={erasingAll}
                  className="px-3 py-1.5 rounded-lg text-xs font-bold bg-red-600 hover:bg-red-500 text-white flex items-center gap-1.5 shadow-md shadow-red-950/50 transition-colors cursor-pointer disabled:opacity-50"
                >
                  {erasingAll ? 'Erasing...' : 'Confirm Erase All'}
                </button>
              </div>
            </div>
          )}

          {loading ? (
            <div className="text-center text-gray-400 py-12 animate-pulse font-mono text-sm">
              Loading tutorial slides...
            </div>
          ) : pages.length === 0 ? (
            <div className="text-center text-gray-400 py-12 border-2 border-dashed border-gray-700 rounded-xl text-xs font-sans">
              No tutorial pages found. Create one!
            </div>
          ) : (
            <div className="space-y-3 max-h-[500px] overflow-y-auto pr-2 styled-scrollbar">
              {pages.map((page, idx) => (
                <div
                  key={page.id}
                  className="bg-gray-900/80 border border-gray-700/80 p-4 rounded-xl space-y-2 hover:border-gray-600 transition-colors"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0 pr-2">
                      <div className="min-w-0">
                        <h4 className="font-extrabold text-white text-sm truncate">{page.title}</h4>
                        {page.subtitle && (
                          <span className="text-[10px] text-cyan-400 font-mono font-bold block uppercase">{page.subtitle}</span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        onClick={() => handleMovePage(idx, 'up')}
                        disabled={idx === 0}
                        className="w-7 h-7 bg-gray-800 hover:bg-gray-700 disabled:opacity-30 text-white rounded font-bold text-xs cursor-pointer"
                      >
                        ▲
                      </button>
                      <button
                        onClick={() => handleMovePage(idx, 'down')}
                        disabled={idx === pages.length - 1}
                        className="w-7 h-7 bg-gray-800 hover:bg-gray-700 disabled:opacity-30 text-white rounded font-bold text-xs cursor-pointer"
                      >
                        ▼
                      </button>
                    </div>
                  </div>

                  <p className="text-xs text-gray-400 line-clamp-2 leading-relaxed font-sans">
                    {page.description}
                  </p>

                  <div className="flex items-center justify-between pt-2 border-t border-gray-800/80 text-xs">
                    <span className="text-[10px] font-mono text-gray-500">
                      {page.puzzle ? `🧩 Mini-puzzle (${page.puzzle.width}x${page.puzzle.height})` : '📝 Text-only slide'}
                    </span>

                    <div className="flex gap-2">
                      <button
                        onClick={() => handleEdit(page)}
                        className="bg-gray-800 hover:bg-gray-700 text-white text-xs font-bold px-3 py-1 rounded cursor-pointer border border-gray-700"
                      >
                        Edit
                      </button>

                      {confirmDeleteId === page.id ? (
                        <button
                          onClick={() => handleDelete(page.id)}
                          className="bg-red-600 text-white text-xs font-bold px-3 py-1 rounded cursor-pointer"
                        >
                          Confirm
                        </button>
                      ) : (
                        <button
                          onClick={() => setConfirmDeleteId(page.id)}
                          className="bg-red-950/40 text-red-400 hover:bg-red-900/60 border border-red-900/40 text-xs font-bold px-3 py-1 rounded cursor-pointer"
                        >
                          Delete
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

const AnalyticsDashboardPanel = () => {
  const [data, setData] = useState<AnalyticsDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [categoryFilter, setCategoryFilter] = useState<'all' | 'screen' | 'gameplay' | 'creator' | 'economy'>('all');
  const [resetting, setResetting] = useState(false);

  const fetchStats = async () => {
    try {
      setLoading(true);
      const res = await trpc.analytics.getDashboardStats.query();
      setData(res);
    } catch (err) {
      console.error(err);
      showToast({ text: 'Failed to fetch analytics', appearance: 'neutral' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchStats();
  }, []);

  const handleReset = async () => {
    if (!window.confirm('⚠️ Are you sure you want to reset all analytics data and DAU records? This cannot be undone.')) {
      return;
    }
    try {
      setResetting(true);
      await trpc.analytics.resetStats.mutate();
      showToast({ text: 'Analytics reset successfully', appearance: 'success' });
      await fetchStats();
    } catch (err) {
      console.error(err);
      showToast({ text: 'Failed to reset analytics', appearance: 'neutral' });
    } finally {
      setResetting(false);
    }
  };

  const formatEventName = (name: string): string => {
    const map: Record<string, string> = {
      screen_view_daily: '📅 Daily Challenge Screen',
      screen_view_campaign: '🗺️ Campaign Screen',
      screen_view_past_puzzles: '🏛️ Past Puzzles Archive',
      screen_view_puzzle_maker: '🎨 Puzzle Maker Screen',
      screen_view_shop: '🛍️ Cosmetics Shop Screen',
      screen_view_profile: '👤 Profile & Stats Screen',
      screen_view_howto: '📘 How-To Tutorial Screen',
      game_start: '▶️ Puzzle Started / Attempted',
      game_solve_completed: '🏆 Puzzle Solved (Victory)',
      game_undo_used: '↩️ Move Undo Button Used',
      game_reset_used: '🔄 Level Reset Button Used',
      maker_auto_generate: '⚡ Auto-Generate Level Template',
      maker_puzzle_playtested: '🧪 Maker Level Playtested',
      maker_puzzle_published: '🚀 Custom Puzzle Published to Reddit',
      shop_theme_purchased: '🎨 Theme Skin Purchased',
      shop_trail_purchased: '✨ Particle Trail Purchased',
      theme_equipped: '👔 Cosmetic Theme / Trail Equipped',
      streak_freeze_used: '❄️ Streak Freeze Consumed',
      daily_bonus_claimed: '🎁 Daily Start Bonus Claimed',
    };
    return map[name] || name.replace(/_/g, ' ');
  };

  const filteredFeatures = useMemo(() => {
    if (!data) return [];
    if (categoryFilter === 'all') return data.topFeatures;
    return data.topFeatures.filter((f) => f.category === categoryFilter);
  }, [data, categoryFilter]);

  const maxFeatureCount = useMemo(() => {
    if (!data || data.topFeatures.length === 0) return 1;
    return Math.max(...data.topFeatures.map((f) => f.totalCount), 1);
  }, [data]);

  return (
    <div className="bg-gray-800 rounded-2xl p-6 sm:p-8 border border-gray-700 shadow-2xl text-left font-sans space-y-8 animate-fadeIn">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 pb-6 border-b border-gray-700">
        <div>
          <h2 className="text-2xl font-black bg-gradient-to-r from-indigo-400 to-cyan-300 bg-clip-text text-transparent">
            📊 In-App Analytics & Telemetry
          </h2>
          <p className="text-xs text-gray-400 font-mono mt-0.5">
            Real-time Devvit Redis player metrics • Privacy-compliant internal tracking
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={() => void fetchStats()}
            disabled={loading}
            className="px-4 py-2 bg-indigo-600/30 hover:bg-indigo-600/50 border border-indigo-500 text-indigo-200 text-xs font-bold rounded-xl transition-all active:scale-95 cursor-pointer flex items-center gap-2"
          >
            {loading ? '⏳ Refreshing...' : '🔄 Refresh Metrics'}
          </button>
          <button
            onClick={() => void handleReset()}
            disabled={resetting}
            className="px-3 py-2 bg-rose-950/40 hover:bg-rose-900/60 border border-rose-600/50 text-rose-300 text-xs font-bold rounded-xl transition-all active:scale-95 cursor-pointer"
          >
            {resetting ? 'Resetting...' : '🗑️ Reset Data'}
          </button>
        </div>
      </div>

      {loading && !data ? (
        <div className="py-20 text-center text-gray-400 font-mono animate-pulse">Loading telemetry data...</div>
      ) : !data ? (
        <div className="py-12 text-center text-gray-400 font-mono">No analytics data recorded yet.</div>
      ) : (
        <>
          {/* Key Metric KPI Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {/* Total Players */}
            <div className="p-5 rounded-2xl bg-gradient-to-br from-indigo-950/60 to-slate-900 border border-indigo-500/30 shadow-lg">
              <div className="text-xs text-indigo-300 font-mono uppercase font-bold tracking-wider mb-1">
                👥 Total Unique Players
              </div>
              <div className="text-3xl font-black text-white">
                {data.totalUniquePlayers.toLocaleString()}
              </div>
              <div className="text-[10px] text-gray-400 font-mono mt-1">All-time unique accounts</div>
            </div>

            {/* Today's DAU */}
            <div className="p-5 rounded-2xl bg-gradient-to-br from-cyan-950/60 to-slate-900 border border-cyan-500/30 shadow-lg">
              <div className="text-xs text-cyan-300 font-mono uppercase font-bold tracking-wider mb-1">
                ⚡ Today's Active Users (DAU)
              </div>
              <div className="text-3xl font-black text-cyan-200">
                {data.todayDau.toLocaleString()}
              </div>
              <div className="text-[10px] text-gray-400 font-mono mt-1">
                Yesterday: <span className="text-gray-300 font-bold">{data.yesterdayDau}</span>
              </div>
            </div>

            {/* Total Solves */}
            <div className="p-5 rounded-2xl bg-gradient-to-br from-emerald-950/60 to-slate-900 border border-emerald-500/30 shadow-lg">
              <div className="text-xs text-emerald-300 font-mono uppercase font-bold tracking-wider mb-1">
                🏆 Total Levels Solved
              </div>
              <div className="text-3xl font-black text-emerald-300">
                {data.totalSolves.toLocaleString()}
              </div>
              <div className="text-[10px] text-gray-400 font-mono mt-1">Across all game modes</div>
            </div>

            {/* Total Events Tracked */}
            <div className="p-5 rounded-2xl bg-gradient-to-br from-purple-950/60 to-slate-900 border border-purple-500/30 shadow-lg">
              <div className="text-xs text-purple-300 font-mono uppercase font-bold tracking-wider mb-1">
                🎯 Tracked Feature Types
              </div>
              <div className="text-3xl font-black text-purple-200">
                {data.topFeatures.length}
              </div>
              <div className="text-[10px] text-gray-400 font-mono mt-1">
                Last updated: {new Date(data.lastUpdated).toLocaleTimeString()}
              </div>
            </div>
          </div>

          {/* Top Features Leaderboard */}
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
              <div>
                <h3 className="text-lg font-bold text-white flex items-center gap-2">
                  <span>🔥 Most Used Game Functions & Screens</span>
                </h3>
                <p className="text-xs text-gray-400 font-mono">Ranked by all-time usage volume</p>
              </div>

              {/* Category Filters */}
              <div className="flex gap-1.5 bg-gray-900/80 p-1 rounded-xl border border-gray-700/60 overflow-x-auto max-w-full">
                {(['all', 'screen', 'gameplay', 'creator', 'economy'] as const).map((cat) => (
                  <button
                    key={cat}
                    onClick={() => setCategoryFilter(cat)}
                    className={cn(
                      'px-3 py-1 rounded-lg text-xs font-bold capitalize transition-all cursor-pointer whitespace-nowrap',
                      categoryFilter === cat
                        ? 'bg-indigo-600 text-white shadow'
                        : 'text-gray-400 hover:text-gray-200 hover:bg-gray-800'
                    )}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            {filteredFeatures.length === 0 ? (
              <div className="p-8 border border-dashed border-gray-700 rounded-2xl text-center text-gray-400 text-xs font-mono">
                No events recorded for this category yet.
              </div>
            ) : (
              <div className="space-y-2.5">
                {filteredFeatures.map((feat, idx) => {
                  const pct = Math.round((feat.totalCount / maxFeatureCount) * 100);

                  return (
                    <div
                      key={feat.name}
                      className="p-3.5 bg-gray-900/90 border border-gray-700/60 rounded-xl relative overflow-hidden transition-all hover:border-gray-600"
                    >
                      {/* Background Bar */}
                      <div
                        className="absolute inset-0 bg-indigo-500/10 pointer-events-none transition-all duration-500"
                        style={{ width: `${pct}%` }}
                      />

                      <div className="relative z-10 flex items-center justify-between gap-4">
                        <div className="flex items-center gap-3 min-w-0">
                          <span
                            className={cn(
                              'w-6 h-6 rounded-full flex items-center justify-center text-xs font-mono font-black shrink-0',
                              idx === 0
                                ? 'bg-amber-400 text-black shadow-[0_0_8px_rgba(251,191,36,0.6)]'
                                : idx === 1
                                ? 'bg-slate-300 text-black'
                                : idx === 2
                                ? 'bg-amber-700 text-white'
                                : 'bg-gray-800 text-gray-400'
                            )}
                          >
                            {idx + 1}
                          </span>

                          <div className="min-w-0">
                            <div className="text-xs sm:text-sm font-bold text-white truncate">
                              {formatEventName(feat.name)}
                            </div>
                            <div className="flex items-center gap-2 mt-0.5">
                              <span
                                className={cn(
                                  'text-[9px] uppercase font-mono font-bold px-2 py-0.5 rounded-full border',
                                  feat.category === 'screen'
                                    ? 'bg-blue-950/60 text-blue-300 border-blue-800/40'
                                    : feat.category === 'gameplay'
                                    ? 'bg-emerald-950/60 text-emerald-300 border-emerald-800/40'
                                    : feat.category === 'creator'
                                    ? 'bg-purple-950/60 text-purple-300 border-purple-800/40'
                                    : 'bg-amber-950/60 text-amber-300 border-amber-800/40'
                                )}
                              >
                                {feat.category}
                              </span>
                              <span className="text-[10px] text-gray-500 font-mono truncate">{feat.name}</span>
                            </div>
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <div className="text-sm font-black font-mono text-white">
                            {feat.totalCount.toLocaleString()}{' '}
                            <span className="text-[10px] text-gray-400 font-normal">uses</span>
                          </div>
                          <div className="text-[10px] text-cyan-400 font-mono font-semibold">
                            +{feat.todayCount} today
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* 14-Day Activity & DAU History */}
          <div className="space-y-3 pt-4 border-t border-gray-700">
            <h3 className="text-lg font-bold text-white flex items-center gap-2">
              <span>📅 14-Day DAU & Engagement History</span>
            </h3>

            {data.dauHistory.length === 0 ? (
              <div className="p-6 text-center text-gray-400 font-mono text-xs border border-dashed border-gray-700 rounded-xl">
                No historical dates recorded yet.
              </div>
            ) : (
              <div className="overflow-x-auto border border-gray-700/80 rounded-xl bg-gray-900/60">
                <table className="w-full text-left text-xs font-mono">
                  <thead className="bg-gray-800/80 text-gray-300 uppercase tracking-wider text-[10px] border-b border-gray-700">
                    <tr>
                      <th className="py-3 px-4">Date</th>
                      <th className="py-3 px-4">Active Players (DAU)</th>
                      <th className="py-3 px-4">Total Actions</th>
                      <th className="py-3 px-4">Activity Share</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-800">
                    {data.dauHistory.map((day) => {
                      const maxEvents = Math.max(...data.dauHistory.map((d) => d.eventsCount), 1);
                      const barPct = Math.round((day.eventsCount / maxEvents) * 100);

                      return (
                        <tr key={day.date} className="hover:bg-gray-800/40 transition-colors">
                          <td className="py-2.5 px-4 font-bold text-gray-200">{day.date}</td>
                          <td className="py-2.5 px-4 text-cyan-300 font-bold">{day.dau} users</td>
                          <td className="py-2.5 px-4 text-white font-bold">{day.eventsCount} actions</td>
                          <td className="py-2.5 px-4">
                            <div className="w-32 bg-gray-800 h-2 rounded-full overflow-hidden">
                              <div
                                className="bg-gradient-to-r from-indigo-500 to-cyan-400 h-full rounded-full"
                                style={{ width: `${barPct}%` }}
                              />
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};

const WeeklyChallengeAdminPanel = () => {
  const [data, setData] = useState<WeeklyChallengeData | null>(null);
  const [loading, setLoading] = useState(true);
  const [finalizing, setFinalizing] = useState(false);
  const [showEraseAllConfirm, setShowEraseAllConfirm] = useState(false);
  const [erasingAll, setErasingAll] = useState(false);

  const fetchContest = async () => {
    try {
      setLoading(true);
      const res = await trpc.weekly.getCurrentChallenge.query();
      setData(res);
    } catch (err) {
      console.error('Failed to load weekly contest:', err);
      showToast({ text: 'Failed to load weekly challenge data', appearance: 'neutral' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchContest();
  }, []);

  const handleForceFinalize = async () => {
    try {
      setFinalizing(true);
      const res = await trpc.weekly.adminFinalize.mutate();
      showToast({
        text: `🎉 Week ${res.weekId} Finalized! ${res.winners.length} winners awarded.`,
        appearance: 'success',
      });
      await fetchContest();
    } catch (err) {
      console.error('Failed to force finalize weekly challenge:', err);
      showToast({ text: 'Failed to finalize week', appearance: 'neutral' });
    } finally {
      setFinalizing(false);
    }
  };

  const handleSimulatePlay = async (puzzleId: string, solved: boolean) => {
    try {
      if (solved) {
        await trpc.puzzle.recordCompletion.mutate({
          puzzleId,
          score: 4,
          solveTime: 12000,
          moveCount: 8,
          stars: 3,
        });
      } else {
        await trpc.puzzle.recordAttempt.mutate({ puzzleId });
      }
      showToast({
        text: solved ? 'Recorded simulated solve!' : 'Recorded simulated attempt!',
        appearance: 'success',
      });
      await fetchContest();
    } catch (err) {
      console.error('Failed to simulate play:', err);
      showToast({ text: 'Failed to simulate play', appearance: 'neutral' });
    }
  };

  const handleEraseWeeklyChallenges = async () => {
    setErasingAll(true);
    try {
      const res = await trpc.dev.clearWeeklyChallenges.mutate();
      setShowEraseAllConfirm(false);
      showToast({ text: `Successfully erased weekly challenge data (${res.count} items cleared)`, appearance: 'success' });
      await fetchContest();
    } catch (err) {
      console.error('Failed to erase weekly challenge data:', err);
      const msg = err instanceof Error ? err.message : 'Failed to erase weekly challenge data';
      showToast({ text: msg, appearance: 'neutral' });
    } finally {
      setErasingAll(false);
    }
  };

  return (
    <div className="bg-gray-800/90 rounded-2xl p-6 border border-gray-700 shadow-xl space-y-6 text-left font-sans">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-gray-700 pb-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full text-xs font-mono font-bold uppercase bg-amber-950/80 border border-amber-500/40 text-amber-300">
              {data?.phase === 'active' ? '⚔️ Active Solving Battle (7 Days)' : '🏆 Finalized'}
            </span>
            <span className="text-xs text-gray-400 font-mono">{data?.weekId}</span>
          </div>
          <h2 className="text-xl font-black text-white mt-1">Weekly Challenge Administration</h2>
          <p className="text-xs text-gray-400 mt-0.5">
            Inspect live submissions, test dynamic difficulty scoring, and force-finalize weekly rollovers.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowEraseAllConfirm(true)}
            disabled={erasingAll}
            className="px-3 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white font-bold text-xs uppercase flex items-center gap-1.5 shadow-md transition-all cursor-pointer disabled:opacity-50"
            title="Erase all weekly challenge contests and pools from the database"
          >
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
            </svg>
            <span>Erase All</span>
          </button>
          <button
            onClick={() => void fetchContest()}
            disabled={loading}
            className="px-4 py-2 rounded-xl bg-gray-700 hover:bg-gray-600 text-gray-200 font-bold text-xs uppercase transition-all cursor-pointer disabled:opacity-50"
          >
            {loading ? 'Refreshing...' : '🔄 Refresh'}
          </button>
          <button
            onClick={() => void handleForceFinalize()}
            disabled={finalizing}
            className="px-4 py-2 rounded-xl bg-gradient-to-r from-amber-600 to-yellow-600 hover:from-amber-500 hover:to-yellow-500 active:scale-95 text-slate-950 font-black text-xs uppercase tracking-wider transition-all shadow cursor-pointer disabled:opacity-50"
          >
            {finalizing ? 'Finalizing...' : '⚡ Force Finalize Week'}
          </button>
        </div>
      </div>

      {showEraseAllConfirm && (
        <div className="p-4 bg-red-950/80 border border-red-500/60 rounded-xl flex flex-col gap-3">
          <div className="flex items-start gap-2.5 text-red-200 text-xs font-medium">
            <svg className="w-5 h-5 text-red-400 shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            </svg>
            <div>
              <p className="font-bold text-red-300">Permanently erase all weekly challenge data?</p>
              <p className="text-red-300/80 mt-0.5">
                This will delete all weekly contest pools, archives, and contest player stats from Redis. This action cannot be undone.
              </p>
            </div>
          </div>
          <div className="flex gap-2 justify-end">
            <button
              type="button"
              onClick={() => setShowEraseAllConfirm(false)}
              disabled={erasingAll}
              className="px-3 py-1.5 rounded-lg text-xs font-bold bg-gray-700 hover:bg-gray-600 text-gray-200 transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void handleEraseWeeklyChallenges()}
              disabled={erasingAll}
              className="px-3 py-1.5 rounded-lg text-xs font-bold bg-red-600 hover:bg-red-500 text-white flex items-center gap-1.5 shadow-md shadow-red-950/50 transition-colors cursor-pointer disabled:opacity-50"
            >
              {erasingAll ? 'Erasing...' : 'Confirm Erase All'}
            </button>
          </div>
        </div>
      )}

      {loading ? (
        <div className="py-12 text-center text-gray-400 font-mono animate-pulse">
          Loading active weekly challenge entries...
        </div>
      ) : !data || data.leaderboard.length === 0 ? (
        <div className="p-8 text-center border-2 border-dashed border-gray-700 rounded-2xl text-gray-400 space-y-2">
          <div className="text-3xl">🧩</div>
          <div className="text-sm font-bold text-white">No qualifying puzzles in current cycle</div>
          <p className="text-xs max-w-sm mx-auto">
            Publish custom puzzles in the Puzzle Maker during the first 3 days to populate contest entries.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs font-mono">
            <thead>
              <tr className="border-b border-gray-700 text-gray-400 uppercase text-[10px]">
                <th className="py-2.5 px-3">Rank</th>
                <th className="py-2.5 px-3">Puzzle Name & ID</th>
                <th className="py-2.5 px-3">Creator</th>
                <th className="py-2.5 px-3">Difficulty Score</th>
                <th className="py-2.5 px-3">Solve Rate (Solves / Attempts)</th>
                <th className="py-2.5 px-3">Par</th>
                <th className="py-2.5 px-3">Reward Projection</th>
                <th className="py-2.5 px-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-800">
              {data.leaderboard.map((entry) => (
                <tr key={entry.puzzleId} className="hover:bg-gray-800/60 transition-colors">
                  <td className="py-3 px-3 font-bold text-white">#{entry.rank}</td>
                  <td className="py-3 px-3 font-medium text-gray-200">
                    <div>{entry.puzzleName}</div>
                    <div className="text-[10px] text-gray-500">{entry.puzzleId}</div>
                  </td>
                  <td className="py-3 px-3 text-cyan-300 font-bold">u/{entry.author}</td>
                  <td className="py-3 px-3 font-black text-amber-400 text-sm">
                    {entry.difficultyScore.toFixed(1)}{' '}
                    <span className="text-[10px] text-gray-500 font-normal">/ 100</span>
                  </td>
                  <td className="py-3 px-3">
                    <span className="font-bold text-white">{entry.solveRate}%</span>{' '}
                    <span className="text-gray-500">({entry.solves}/{entry.attempts})</span>
                  </td>
                  <td className="py-3 px-3 text-gray-300">{entry.par} pushes</td>
                  <td className="py-3 px-3">
                    {entry.potentialReward > 0 ? (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-cyan-950/80 border border-cyan-500/40 text-cyan-300 flex items-center gap-1 w-fit">
                        <ShardIcon className="w-3 h-3 text-cyan-400" />
                        <span>{entry.potentialReward} Light Whisps</span>
                      </span>
                    ) : (
                      <span className="text-gray-500">-</span>
                    )}
                  </td>
                  <td className="py-3 px-3 text-right space-x-1.5">
                    <button
                      onClick={() => void handleSimulatePlay(entry.puzzleId, true)}
                      className="px-2 py-1 rounded bg-emerald-900/60 hover:bg-emerald-800 text-emerald-200 text-[10px] font-bold uppercase transition-all cursor-pointer"
                      title="Simulate successful solve (lowers difficulty)"
                    >
                      + Solve
                    </button>
                    <button
                      onClick={() => void handleSimulatePlay(entry.puzzleId, false)}
                      className="px-2 py-1 rounded bg-rose-900/60 hover:bg-rose-800 text-rose-200 text-[10px] font-bold uppercase transition-all cursor-pointer"
                      title="Simulate failed attempt (raises difficulty)"
                    >
                      + Fail
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

export function DevPanel(_props?: {
  themeConfigs?: Record<string, unknown>;
  onSaveThemeConfigs?: () => Promise<void> | void;
  themes?: unknown[];
}) {
  useEffect(() => {
    document.documentElement.classList.add('dev-mode');
    document.body.classList.add('dev-mode');
    return () => {
      document.documentElement.classList.remove('dev-mode');
      document.body.classList.remove('dev-mode');
    };
  }, []);

  const [activeTab, setActiveTab] = useState<DevTab>('easy');
  const [isDeveloper, setIsDeveloper] = useState(false);
  const [username, setUsername] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);


  // States for puzzle list
  const [puzzles, setPuzzles] = useState<Puzzle[]>([]);
  const [allPuzzles, setAllPuzzles] = useState<Puzzle[]>([]);
  const [selectedDailyPostPuzzleId, setSelectedDailyPostPuzzleId] = useState('');
  const [creatingDailyPost, setCreatingDailyPost] = useState(false);
  const [mainGamePostStatus, setMainGamePostStatus] = useState<{ activePostId: string | null; postUrl: string | null }>({ activePostId: null, postUrl: null });
  const [postingMainGame, setPostingMainGame] = useState(false);
  const [loadingPuzzles, setLoadingPuzzles] = useState(false);
  const [selectedPuzzleId, setSelectedPuzzleId] = useState<string | null>(null);
  const [showEraseAllConfirm, setShowEraseAllConfirm] = useState(false);
  const [erasingAll, setErasingAll] = useState(false);

  // Form states
  const [puzzleName, setPuzzleName] = useState('');
  const [puzzleJson, setPuzzleJson] = useState('');
  const [dailyDate, setDailyDate] = useState(new Date().toISOString().split('T')[0]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [resetCounterValue, setResetCounterValue] = useState<number | undefined>(undefined);
  const editorContainerRef = useRef<HTMLDivElement>(null);

  // Visual Editor states
  const [editMode, setEditMode] = useState<'visual' | 'json'>('visual');
  const [gridWidth, setGridWidth] = useState(9);
  const [gridHeight, setGridHeight] = useState(9);
  const [editorPlayer, setEditorPlayer] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [editorWalls, setEditorWalls] = useState<{ x: number; y: number }[]>([]);
  const [editorBlocks, setEditorBlocks] = useState<{ id: string; color: string; x: number; y: number }[]>([]);
  const [editorTargets, setEditorTargets] = useState<{ id: string; color: string; x: number; y: number }[]>([]);
  const [editorPortals, setEditorPortals] = useState<
    { id: string; color: string; x: number; y: number; dir: 'Up' | 'Down' | 'Left' | 'Right' }[]
  >([]);
  const [editorMoves, setEditorMoves] = useState<string[]>([]);
  const [editorPar, setEditorPar] = useState<number | undefined>(undefined);
  const [selectedTool, setSelectedTool] = useState<'wall' | 'player' | 'block' | 'target' | 'portal' | 'eraser'>(
    'wall'
  );
  const [selectedColor, setSelectedColor] = useState<string>('red');

  // Multi-Complexity Generator states (Tiers 0-6 + Custom)
  const [selectedTier, setSelectedTier] = useState<number | 'custom'>(1);
  const [genBlocks, setGenBlocks] = useState<number>(3);
  const [genMinPushes, setGenMinPushes] = useState<number>(6);
  const [isGenCustomOpen, setIsGenCustomOpen] = useState<boolean>(false);

  // Playtest states
  const [playtestActive, setPlaytestActive] = useState(false);
  const [playtestPlayer, setPlaytestPlayer] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [playtestBlocks, setPlaytestBlocks] = useState<{ id: string; color: string; x: number; y: number }[]>([]);
  const [playtestMoves, setPlaytestMoves] = useState<string[]>([]);
  const [playtestSolved, setPlaytestSolved] = useState(false);
  const [solutionPlaybackMoves, setSolutionPlaybackMoves] = useState<('Up' | 'Down' | 'Left' | 'Right')[] | null>(null);
  const [playbackIndex, setPlaybackIndex] = useState<number>(0);

  // Reactive playtest win detection
  useEffect(() => {
    if (!playtestActive || playtestSolved || editorTargets.length === 0) return;
    const won = editorTargets.every((dest) =>
      playtestBlocks.some((b) => b.x === dest.x && b.y === dest.y && normalizeColor(b.color) === normalizeColor(dest.color))
    );
    if (won) {
      setPlaytestSolved(true);
      playWinMelody();
    }
  }, [playtestBlocks, editorTargets, playtestActive, playtestSolved]);

  const [targetMappingDate, setTargetMappingDate] = useState<string>(
    new Date().toISOString().split('T')[0] || ''
  );
  const [mappingPostId, setMappingPostId] = useState<string | null>(null);
  const [mappedPuzzleId, setMappedPuzzleId] = useState<string | null>(null);
  const [mappedNumber, setMappedNumber] = useState<number | null>(null);
  const [selectedNewPuzzleId, setSelectedNewPuzzleId] = useState('');
  const [newDailyNumber, setNewDailyNumber] = useState<number | undefined>(undefined);
  const [loadingMapping, setLoadingMapping] = useState(false);
  const [savingMapping, setSavingMapping] = useState(false);
  const [syncingPosts, setSyncingPosts] = useState(false);

  // Shard Adjustment states
  const [moderatorShards, setModeratorShards] = useState<number>(0);
  const [shardAmount, setShardAmount] = useState<number>(0);
  const [adjustingShards, setAdjustingShards] = useState(false);

  // Cosmetics Management States
  const [devUserThemes, setDevUserThemes] = useState<string[]>(['neon']);
  const [devUserCharacters, setDevUserCharacters] = useState<string[]>(['neon']);
  const [devUserTrails, setDevUserTrails] = useState<TrailId[]>(['none']);
  const [devEarnedTiers, setDevEarnedTiers] = useState<{ easy: boolean; medium: boolean; hard: boolean }>({
    easy: false,
    medium: false,
    hard: false,
  });

  const fetchCosmeticStatus = async () => {
    try {
      const [shopStatus, tierStatus] = await Promise.all([
        trpc.shop.getStatus.query(),
        trpc.dev.getTierEarnedStatus.query(),
      ]);
      setDevUserThemes(shopStatus.purchasedThemes);
      setDevUserCharacters(shopStatus.purchasedCharacters);
      setDevUserTrails(shopStatus.purchasedTrails);
      setDevEarnedTiers(tierStatus);
    } catch (err) {
      console.error('Failed to fetch cosmetic status:', err);
    }
  };

  useEffect(() => {
    if (activeTab === 'skins' && isDeveloper) {
      void fetchCosmeticStatus();
    }
  }, [activeTab, isDeveloper]);

  const handleToggleDevTheme = async (themeId: string, currentUnlocked: boolean) => {
    try {
      await trpc.dev.toggleCosmetic.mutate({
        type: 'theme',
        id: themeId,
        unlocked: !currentUnlocked,
      });
      showToast({
        text: `${themeId} theme ${!currentUnlocked ? 'UNLOCKED' : 'LOCKED'}`,
        appearance: 'success',
      });
    } catch (err) {
      showToast({ text: 'Failed to toggle theme', appearance: 'neutral' });
    }
  };

  const handleToggleDevCharacter = async (charId: string, currentUnlocked: boolean) => {
    try {
      await trpc.dev.toggleCosmetic.mutate({
        type: 'character',
        id: charId,
        unlocked: !currentUnlocked,
      });
      showToast({
        text: `${charId} character ${!currentUnlocked ? 'UNLOCKED' : 'LOCKED'}`,
        appearance: 'success',
      });
    } catch (err) {
      showToast({ text: 'Failed to toggle character', appearance: 'neutral' });
    }
  };

  const handleToggleDevTrail = async (trailId: string, currentUnlocked: boolean) => {
    try {
      await trpc.dev.toggleCosmetic.mutate({
        type: 'trail',
        id: trailId,
        unlocked: !currentUnlocked,
      });
      showToast({
        text: `${trailId} trail ${!currentUnlocked ? 'UNLOCKED' : 'LOCKED'}`,
        appearance: 'success',
      });
    } catch (err) {
      showToast({ text: 'Failed to toggle trail', appearance: 'neutral' });
    }
  };

  const handleToggleDevTier = async (tier: 'easy' | 'medium' | 'hard', currentEarned: boolean) => {
    try {
      await trpc.dev.toggleTierEarned.mutate({
        tier,
        earned: !currentEarned,
      });
      showToast({
        text: `${tier} campaign tier status ${!currentEarned ? 'GRANTED' : 'REVOKED'}`,
        appearance: 'success',
      });
    } catch (err) {
      showToast({ text: 'Failed to toggle tier status', appearance: 'neutral' });
    }
  };

  const fetchCurrencyBalance = async () => {
    try {
      const res = await trpc.currency.get.query();
      setModeratorShards(res.currency);
    } catch (err) {
      console.error('Failed to fetch currency balance:', err);
    }
  };

  // Check developer status on mount
  useEffect(() => {
    const checkAuth = async () => {
      try {
        const result = await trpc.dev.checkAuth.query();
        setIsDeveloper(result.isModerator);
        setUsername(result.username || null);
        if (result.isModerator) {
          const currencyRes = await trpc.currency.get.query();
          setModeratorShards(currencyRes.currency);
        }
      } catch (error) {
        console.error('Auth check failed:', error);
        setIsDeveloper(false);
      } finally {
        setLoading(false);
      }
    };

    void checkAuth();
  }, []);

  const loadPostMapping = async (dateToLoad: string) => {
    if (!dateToLoad) return;
    setLoadingMapping(true);
    try {
      const res = await trpc.dev.getPostMappingByDate.query({ date: dateToLoad });
      setMappingPostId(res.postId);
      setMappedPuzzleId(res.puzzleId);
      setMappedNumber(res.number);
      setSelectedNewPuzzleId(res.puzzleId || '');
      setNewDailyNumber(res.number || undefined);
    } catch (err) {
      console.error(err);
      showToast({ text: 'Failed to load mapping for date', appearance: 'neutral' });
    } finally {
      setLoadingMapping(false);
    }
  };

  useEffect(() => {
    if (isDeveloper) {
      const todayStr = new Date().toISOString().split('T')[0];
      if (todayStr) {
        void loadPostMapping(todayStr);
      }
      void fetchMainGameStatus();
    }
  }, [isDeveloper]);

  const handleSavePostMapping = async () => {
    if (!targetMappingDate || !selectedNewPuzzleId) {
      showToast({ text: 'Date and Selected Puzzle are required', appearance: 'neutral' });
      return;
    }
    setSavingMapping(true);
    try {
      await trpc.dev.setPostMappingByDate.mutate({
        date: targetMappingDate,
        puzzleId: selectedNewPuzzleId,
        number: newDailyNumber !== undefined ? Number(newDailyNumber) : undefined,
      });
      showToast({ text: 'Post mapping updated successfully!', appearance: 'success' });
      void loadPostMapping(targetMappingDate);
    } catch (err) {
      console.error(err);
      showToast({ text: 'Failed to save post mapping', appearance: 'neutral' });
    } finally {
      setSavingMapping(false);
    }
  };

  const handleSyncPosts = async () => {
    setSyncingPosts(true);
    try {
      const res = await trpc.dev.syncDailyPosts.mutate();
      showToast({ text: `Successfully synced ${res.syncedCount} daily posts!`, appearance: 'success' });
      if (targetMappingDate) {
        void loadPostMapping(targetMappingDate);
      }
    } catch (err) {
      console.error(err);
      showToast({ text: 'Failed to sync daily posts', appearance: 'neutral' });
    } finally {
      setSyncingPosts(false);
    }
  };

  const fetchMainGameStatus = async () => {
    try {
      const res = await trpc.dev.getMainGamePostStatus.query();
      setMainGamePostStatus(res);
    } catch (err) {
      console.warn('Failed to fetch main game post status:', err);
    }
  };

  const handlePostMainGameScreen = async () => {
    setPostingMainGame(true);
    try {
      const res = await trpc.dev.postMainGameScreen.mutate({});
      if (res.success && res.id) {
        setMainGamePostStatus({ activePostId: res.id, postUrl: res.url });
        showToast({ text: 'Main Game Screen post published!', appearance: 'success' });
      } else {
        showToast({ text: 'Post creation failed', appearance: 'neutral' });
      }
    } catch (err) {
      console.error('Failed to post main game screen:', err);
      showToast({ text: 'Failed to post main game screen', appearance: 'neutral' });
    } finally {
      setPostingMainGame(false);
    }
  };

  // Fetch puzzles when puzzle difficulty tab changes
  useEffect(() => {
    setShowEraseAllConfirm(false);
    if (isDeveloper) {
      if (activeTab === 'daily' || activeTab === 'easy' || activeTab === 'medium' || activeTab === 'hard') {
        void loadPuzzles();
        void loadAllPuzzles();
        resetForm();
        setSelectedPuzzleId(null);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab, isDeveloper]);

  const loadAllPuzzles = async () => {
    try {
      const data = await trpc.dev.getAllPuzzles.query();
      setAllPuzzles(data);
    } catch (error) {
      console.error('Failed to load all puzzles for daily post selection', error);
      showToast({ text: 'Failed to load puzzle list', appearance: 'neutral' });
    }
  };

  const handleCreateDailyPost = async () => {
    if (!selectedDailyPostPuzzleId) {
      showToast({ text: 'Select a puzzle to publish', appearance: 'neutral' });
      return;
    }

    setCreatingDailyPost(true);
    try {
      let dateParam: string | undefined = undefined;
      if (selectedDailyPostPuzzleId.startsWith('daily-')) {
        const datePart = selectedDailyPostPuzzleId.replace('daily-', '');
        if (datePart.match(/^\d{4}-\d{2}-\d{2}$/)) {
          dateParam = datePart;
        }
      }

      await trpc.dev.createDailyPost.mutate({
        puzzleId: selectedDailyPostPuzzleId,
        date: dateParam,
      });
      showToast({ text: 'Daily post created successfully!', appearance: 'success' });
    } catch (error) {
      console.error(error);
      showToast({ text: 'Failed to create daily post', appearance: 'neutral' });
    } finally {
      setCreatingDailyPost(false);
    }
  };

  // Visual state -> JSON String synchronization (one-way while in visual mode)
  useEffect(() => {
    if (editMode === 'visual') {
      const obj = {
        width: gridWidth,
        height: gridHeight,
        player: editorPlayer,
        walls: editorWalls,
        blocks: editorBlocks,
        targets: editorTargets,
        portals: editorPortals,
        playerMoves: editorMoves,
        ...(editorPar !== undefined && editorPar > 0 ? { par: editorPar } : {}),
      };
      setPuzzleJson(JSON.stringify(obj, null, 2));
    }
  }, [gridWidth, gridHeight, editorPlayer, editorWalls, editorBlocks, editorTargets, editorPortals, editorMoves, editorPar, editMode]);

  // Apply parsed JSON into visual state safely
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const applyParsedJsonToVisualState = (parsed: any) => {
    if (!parsed || typeof parsed !== 'object') return;
    if (typeof parsed.width === 'number') setGridWidth(parsed.width);
    if (typeof parsed.height === 'number') setGridHeight(parsed.height);
    if (parsed.player) {
      const rawP = parsed.player;
      setEditorPlayer({ x: rawP.x ?? 0, y: rawP.y ?? 0 });
    }
    if (Array.isArray(parsed.walls)) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      setEditorWalls(parsed.walls.map((w: any) => ({ x: w.x ?? w.pos?.x ?? 0, y: w.y ?? w.pos?.y ?? 0 })));
    }
    if (Array.isArray(parsed.blocks)) {
      setEditorBlocks(
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        parsed.blocks.map((b: any, idx: number) => ({
          id: b.id || `b_${idx}_${Date.now()}`,
          color: normalizeColor(b.color || b.type),
          x: b.x !== undefined ? b.x : b.pos?.x ?? 0,
          y: b.y !== undefined ? b.y : b.pos?.y ?? 0,
        }))
      );
    }
    if (Array.isArray(parsed.targets)) {
      setEditorTargets(
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        parsed.targets.map((t: any, idx: number) => ({
          id: t.id || `t_${idx}_${Date.now()}`,
          color: normalizeColor(t.color || t.type),
          x: t.x !== undefined ? t.x : t.pos?.x ?? 0,
          y: t.y !== undefined ? t.y : t.pos?.y ?? 0,
        }))
      );
    }
    if (Array.isArray(parsed.portals)) {
      setEditorPortals(
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        parsed.portals.map((p: any, idx: number) => ({
          id: p.id || `p_${idx}_${Date.now()}`,
          color: normalizeColor(p.color || p.type),
          x: p.x !== undefined ? p.x : p.pos?.x ?? 0,
          y: p.y !== undefined ? p.y : p.pos?.y ?? 0,
          dir: (p.dir as PortalDirection) || 'Up',
        }))
      );
    }
    if (Array.isArray(parsed.playerMoves)) {
      setEditorMoves(parsed.playerMoves);
    } else {
      setEditorMoves([]);
    }
    if (typeof parsed.par === 'number' && parsed.par > 0) {
      setEditorPar(parsed.par);
    } else {
      setEditorPar(undefined);
    }
  };

  const handleSwitchToVisual = () => {
    try {
      if (puzzleJson.trim()) {
        const parsed = JSON.parse(puzzleJson);
        applyParsedJsonToVisualState(parsed);
      }
      setEditMode('visual');
    } catch (e) {
      showToast({ text: '⚠️ Invalid JSON format, please fix before switching to Visual Creator', appearance: 'neutral' });
    }
  };

  const handleSwitchToJson = () => {
    const obj = {
      width: gridWidth,
      height: gridHeight,
      player: editorPlayer,
      walls: editorWalls,
      blocks: editorBlocks,
      targets: editorTargets,
      portals: editorPortals,
      playerMoves: editorMoves,
      ...(editorPar !== undefined && editorPar > 0 ? { par: editorPar } : {}),
    };
    setPuzzleJson(JSON.stringify(obj, null, 2));
    setEditMode('json');
  };

  const handleAdjustShards = async (amount: number, isAddition: boolean) => {
    if (amount <= 0) {
      showToast({ text: 'Please enter a valid positive number', appearance: 'neutral' });
      return;
    }
    setAdjustingShards(true);
    try {
      const amountToAdjust = isAddition ? amount : -amount;
      const res = await trpc.dev.adjustCurrency.mutate({ amount: amountToAdjust });
      if (res.success) {
        setModeratorShards(res.currency);
        setShardAmount(0);
        showToast({
          text: `Successfully ${isAddition ? 'added' : 'removed'} ${amount} shards!`,
          appearance: 'success',
        });
      }
    } catch (err) {
      console.error(err);
      showToast({ text: 'Failed to adjust shards balance', appearance: 'neutral' });
    } finally {
      setAdjustingShards(false);
    }
  };

  const loadPuzzles = async () => {
    if (activeTab !== 'daily' && activeTab !== 'easy' && activeTab !== 'medium' && activeTab !== 'hard') return;
    setLoadingPuzzles(true);
    try {
      const data = await trpc.puzzle.getByDifficulty.query(activeTab);
      setPuzzles(data);
    } catch (error) {
      showToast({ text: 'Failed to load puzzles', appearance: 'neutral' });
    } finally {
      setLoadingPuzzles(false);
    }
  };

  const resetForm = () => {
    setPuzzleName('');
    setPuzzleJson('');
    setEditingId(null);
    setGridWidth(9);
    setGridHeight(9);
    setEditorPlayer({ x: 0, y: 0 });
    setEditorWalls([]);
    setEditorBlocks([]);
    setEditorTargets([]);
    setEditorPortals([]);
    setEditorMoves([]);
    setEditorPar(undefined);
    setResetCounterValue(undefined);
    setPlaytestActive(false);
    setPlaytestSolved(false);
    setSolutionPlaybackMoves(null);
    setPlaybackIndex(0);
  };

  const loadPuzzleIntoEditor = (puzzle: Puzzle) => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const rawPuzzle = puzzle as any;
    setEditingId(puzzle.id);
    setPuzzleName(puzzle.name);

    const width = puzzle.width || rawPuzzle.gridSize || 9;
    const height = puzzle.height || rawPuzzle.gridSize || 9;
    setGridWidth(width);
    setGridHeight(height);

    const rawPlayer = puzzle.player || rawPuzzle.startPos || { x: 0, y: 0 };
    setEditorPlayer({ x: rawPlayer.x ?? 0, y: rawPlayer.y ?? 0 });

    const rawWalls = Array.isArray(puzzle.walls) ? puzzle.walls : [];
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    setEditorWalls(rawWalls.map((w: any) => ({ x: w.x ?? w.pos?.x ?? 0, y: w.y ?? w.pos?.y ?? 0 })));

    const rawBlocks = Array.isArray(puzzle.blocks) ? puzzle.blocks : [];
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const normalizedBlocks = rawBlocks.map((b: any, idx: number) => ({
      id: b.id || `b_${idx}_${Date.now()}`,
      color: normalizeColor(b.color || b.type),
      x: b.x !== undefined ? b.x : b.pos?.x ?? 0,
      y: b.y !== undefined ? b.y : b.pos?.y ?? 0,
    }));
    setEditorBlocks(normalizedBlocks);

    const rawTargets = Array.isArray(puzzle.targets)
      ? puzzle.targets
      : Array.isArray(rawPuzzle.destinations)
      ? rawPuzzle.destinations
      : [];
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const normalizedTargets = rawTargets.map((t: any, idx: number) => ({
      id: t.id || `t_${idx}_${Date.now()}`,
      color: normalizeColor(t.color || t.type),
      x: t.x !== undefined ? t.x : t.pos?.x ?? 0,
      y: t.y !== undefined ? t.y : t.pos?.y ?? 0,
    }));
    setEditorTargets(normalizedTargets);

    const rawPortals = Array.isArray(puzzle.portals) ? puzzle.portals : [];
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const normalizedPortals = rawPortals.map((p: any, idx: number) => ({
      id: p.id || `p_${idx}_${Date.now()}`,
      color: normalizeColor(p.color || p.type),
      x: p.x !== undefined ? p.x : p.pos?.x ?? 0,
      y: p.y !== undefined ? p.y : p.pos?.y ?? 0,
      dir: (p.dir as PortalDirection) || 'Up',
    }));
    setEditorPortals(normalizedPortals);

    const moves = Array.isArray(puzzle.playerMoves)
      ? puzzle.playerMoves
      : Array.isArray(rawPuzzle.solutionMoves)
      ? rawPuzzle.solutionMoves
      : Array.isArray(rawPuzzle.moves)
      ? rawPuzzle.moves
      : [];
    setEditorMoves(moves);

    const parVal = typeof puzzle.par === 'number' && puzzle.par > 0 ? puzzle.par : undefined;
    setEditorPar(parVal);

    // Stop any active playtest or solution playback
    setPlaytestActive(false);
    setPlaytestSolved(false);
    setSolutionPlaybackMoves(null);
    setPlaybackIndex(0);

    // Clean JSON for textarea
    const cleanJsonObj = {
      width,
      height,
      player: { x: rawPlayer.x ?? 0, y: rawPlayer.y ?? 0 },
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      walls: rawWalls.map((w: any) => ({ x: w.x ?? w.pos?.x ?? 0, y: w.y ?? w.pos?.y ?? 0 })),
      blocks: normalizedBlocks,
      targets: normalizedTargets,
      portals: normalizedPortals,
      playerMoves: moves,
      ...(parVal !== undefined && parVal > 0 ? { par: parVal } : {}),
    };
    setPuzzleJson(JSON.stringify(cleanJsonObj, null, 2));

    if (puzzle.difficulty === 'daily') {
      const dateStr = puzzle.id.replace('daily-', '');
      if (dateStr && dateStr.match(/^\d{4}-\d{2}-\d{2}$/)) {
        setDailyDate(dateStr);
      }
    }

    // Scroll to the editor section so user sees it right away
    if (editorContainerRef.current) {
      editorContainerRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleEdit = (puzzle: Puzzle) => {
    loadPuzzleIntoEditor(puzzle);
  };

  const handleClone = async (puzzle: Puzzle, targetDifficulty: PuzzleDifficulty) => {
    try {
      let newId = `${targetDifficulty}-${Date.now()}`;
      if (targetDifficulty === 'daily') {
        const todayStr = new Date().toISOString().split('T')[0];
        newId = `daily-${todayStr}`;
      }

      const clonedPuzzle: Puzzle = {
        ...puzzle,
        id: newId,
        difficulty: targetDifficulty,
        name: `${puzzle.name} (Copy)`,
        createdAt: Date.now(),
        par: puzzle.par && puzzle.par > 0 ? puzzle.par : calculateParPushes(convertPuzzleToLevelConfig(puzzle)),
      };

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await trpc.dev.createPuzzle.mutate(clonedPuzzle as any);

      if (targetDifficulty === 'daily') {
        const todayStr = new Date().toISOString().split('T')[0];
        if (todayStr) {
          await trpc.dev.assignDaily.mutate({
            puzzleId: clonedPuzzle.id,
            date: todayStr,
          });
        }
      }

      showToast({ text: `Cloned puzzle to ${targetDifficulty}!`, appearance: 'success' });

      if (activeTab === targetDifficulty) {
        await loadPuzzles();
      }
    } catch (error) {
      console.error(error);
      showToast({ text: 'Failed to clone puzzle', appearance: 'neutral' });
    }
  };

  const handleDeletePuzzle = async (id: string) => {
    try {
      await trpc.dev.deletePuzzle.mutate(id);
      showToast({ text: 'Puzzle deleted', appearance: 'success' });
      setConfirmDeleteId(null);
      if (selectedPuzzleId === id) setSelectedPuzzleId(null);
      await loadPuzzles();
    } catch (error) {
      showToast({ text: 'Failed to delete puzzle', appearance: 'neutral' });
    }
  };

  const handleEraseAllDifficultyPuzzles = async () => {
    if (activeTab !== 'daily' && activeTab !== 'easy' && activeTab !== 'medium' && activeTab !== 'hard') return;
    setErasingAll(true);
    try {
      const res = await trpc.dev.clearDifficultyPuzzles.mutate({ difficulty: activeTab });
      setPuzzles([]);
      setSelectedPuzzleId(null);
      setShowEraseAllConfirm(false);
      showToast({ text: `Successfully erased all ${activeTab} puzzles (${res.count} removed)`, appearance: 'success' });
      await loadAllPuzzles();
    } catch (error) {
      console.error(`Failed to erase all ${activeTab} puzzles:`, error);
      const msg = error instanceof Error ? error.message : `Failed to erase ${activeTab} puzzles`;
      showToast({ text: msg, appearance: 'neutral' });
    } finally {
      setErasingAll(false);
    }
  };

  const handleEnsureEasyPuzzle = async (date: string) => {
    try {
      showToast({ text: 'Generating Easy Warm-Up puzzle...', appearance: 'neutral' });
      await trpc.dev.ensureDailyEasy.mutate({ date });
      showToast({ text: 'Warm-Up puzzle created and linked!', appearance: 'success' });
      await loadPuzzles();
      await loadAllPuzzles();
    } catch (err) {
      console.error(err);
      showToast({ text: 'Failed to create Warm-Up puzzle', appearance: 'neutral' });
    }
  };

  const handleCellClick = (x: number, y: number) => {
    if (selectedTool === 'wall') {
      const exists = editorWalls.some((w) => w.x === x && w.y === y);
      if (exists) {
        setEditorWalls(editorWalls.filter((w) => w.x !== x || w.y !== y));
      } else {
        setEditorWalls([...editorWalls, { x, y }]);
        setEditorBlocks(editorBlocks.filter((b) => b.x !== x || b.y !== y));
        setEditorTargets(editorTargets.filter((t) => t.x !== x || t.y !== y));
        setEditorPortals(editorPortals.filter((p) => p.x !== x || p.y !== y));
      }
    } else if (selectedTool === 'player') {
      setEditorPlayer({ x, y });
      setEditorWalls(editorWalls.filter((w) => w.x !== x || w.y !== y));
    } else if (selectedTool === 'block') {
      const existingIdx = editorBlocks.findIndex((b) => b.x === x && b.y === y);
      if (existingIdx !== -1) {
        if (normalizeColor(editorBlocks[existingIdx]?.color) === selectedColor) {
          setEditorBlocks(editorBlocks.filter((_, idx) => idx !== existingIdx));
        } else {
          const updated = [...editorBlocks];
          const item = updated[existingIdx];
          if (item) item.color = selectedColor;
          setEditorBlocks(updated);
        }
      } else {
        setEditorBlocks([...editorBlocks, { id: `b_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`, color: selectedColor, x, y }]);
        setEditorWalls(editorWalls.filter((w) => w.x !== x || w.y !== y));
      }
    } else if (selectedTool === 'target') {
      if (selectedColor === 'gray' || selectedColor === 'grey') return;
      const existingIdx = editorTargets.findIndex((t) => t.x === x && t.y === y);
      if (existingIdx !== -1) {
        if (normalizeColor(editorTargets[existingIdx]?.color) === selectedColor) {
          setEditorTargets(editorTargets.filter((_, idx) => idx !== existingIdx));
        } else {
          const updated = [...editorTargets];
          const item = updated[existingIdx];
          if (item) item.color = selectedColor;
          setEditorTargets(updated);
        }
      } else {
        setEditorTargets([...editorTargets, { id: `t_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`, color: selectedColor, x, y }]);
        setEditorWalls(editorWalls.filter((w) => w.x !== x || w.y !== y));
      }
    } else if (selectedTool === 'portal') {
      if (selectedColor === 'gray' || selectedColor === 'grey') return;
      const existingIdx = editorPortals.findIndex((p) => p.x === x && p.y === y);
      const directions: ('Up' | 'Down' | 'Left' | 'Right')[] = ['Up', 'Right', 'Down', 'Left'];
      if (existingIdx !== -1) {
        const item = editorPortals[existingIdx];
        if (item) {
          const currentDirIdx = directions.indexOf(item.dir);
          const nextDir = directions[(currentDirIdx + 1) % directions.length];
          if (nextDir === 'Up') {
            setEditorPortals(editorPortals.filter((_, idx) => idx !== existingIdx));
          } else {
            const updated = [...editorPortals];
            const targetItem = updated[existingIdx];
            if (targetItem && nextDir) targetItem.dir = nextDir;
            setEditorPortals(updated);
          }
        }
      } else {
        setEditorPortals([...editorPortals, { id: `p_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`, color: selectedColor, x, y, dir: 'Up' }]);
        setEditorWalls(editorWalls.filter((w) => w.x !== x || w.y !== y));
      }
    } else if (selectedTool === 'eraser') {
      setEditorWalls(editorWalls.filter((w) => w.x !== x || w.y !== y));
      setEditorBlocks(editorBlocks.filter((b) => b.x !== x || b.y !== y));
      setEditorTargets(editorTargets.filter((t) => t.x !== x || t.y !== y));
      setEditorPortals(editorPortals.filter((p) => p.x !== x || p.y !== y));
    }
  };

  const startPlaytest = () => {
    setPlaytestPlayer({ ...editorPlayer });
    setPlaytestBlocks(editorBlocks.map((b) => ({ ...b })));
    setPlaytestMoves([]);
    setPlaytestSolved(false);
    setPlaytestActive(true);
  };

  const executePlaytestMove = (dir: 'Up' | 'Down' | 'Left' | 'Right') => {
    if (playtestSolved) return;

    const dirVector = dirToVector(dir);
    const gridSize = Math.max(gridWidth, gridHeight);
    const wallSet = new Set(editorWalls.map((w) => `${w.x},${w.y}`));

    let newPlayer = { ...playtestPlayer };
    const newBlocks = playtestBlocks.map((b) => ({ ...b }));
    let moved = false;

    // 1. Check if character is standing on a portal and moving into it
    const portalOnCurrentCell = editorPortals.find(
      (p) => p.x === playtestPlayer.x && p.y === playtestPlayer.y
    );

    if (portalOnCurrentCell) {
      const portalVec = dirToVector(portalOnCurrentCell.dir);
      if (portalVec.x === -dirVector.x && portalVec.y === -dirVector.y) {
        const exitPortal = editorPortals.find(
          (p) => p.color.toLowerCase() === portalOnCurrentCell.color.toLowerCase() && p.id !== portalOnCurrentCell.id
        );

        if (exitPortal) {
          const exitPos = { x: exitPortal.x, y: exitPortal.y };
          const isExitWallOrBound =
            exitPos.x < 0 || exitPos.x >= gridWidth ||
            exitPos.y < 0 || exitPos.y >= gridHeight ||
            wallSet.has(`${exitPos.x},${exitPos.y}`);

          if (!isExitWallOrBound) {
            const blockIdxAtExit = newBlocks.findIndex((b) => b.x === exitPos.x && b.y === exitPos.y);

            if (blockIdxAtExit !== -1) {
              const block = newBlocks[blockIdxAtExit];
              if (block) {
                const exitDir = dirToVector(exitPortal.dir);
                const trajectory = getNextPosWithPortalsDetails(
                  { x: block.x, y: block.y },
                  exitDir,
                  gridSize,
                  wallSet,
                  newBlocks.map((b) => ({ x: b.x, y: b.y })),
                  editorPortals
                );
                const blockNewPos = trajectory.finalPos;

                if (blockNewPos.x !== block.x || blockNewPos.y !== block.y) {
                  newBlocks[blockIdxAtExit] = { ...block, x: blockNewPos.x, y: blockNewPos.y };
                  newPlayer = exitPos;
                  moved = true;
                } else {
                  return; // Block at exit portal could not move
                }
              }
            } else {
              newPlayer = exitPos;
              moved = true;
            }
          }
        }
      }
    }

    // 2. Normal step if portal teleport didn't happen
    if (!moved) {
      const nextX = playtestPlayer.x + dirVector.x;
      const nextY = playtestPlayer.y + dirVector.y;

      if (nextX < 0 || nextX >= gridWidth || nextY < 0 || nextY >= gridHeight) return;
      if (wallSet.has(`${nextX},${nextY}`)) return;

      const blockIdx = newBlocks.findIndex((b) => b.x === nextX && b.y === nextY);
      if (blockIdx !== -1) {
        const block = newBlocks[blockIdx];
        if (!block) return;

        const trajectory = getNextPosWithPortalsDetails(
          { x: block.x, y: block.y },
          dirVector,
          gridSize,
          wallSet,
          newBlocks.map((b) => ({ x: b.x, y: b.y })),
          editorPortals
        );
        const blockNewPos = trajectory.finalPos;

        if (blockNewPos.x === block.x && blockNewPos.y === block.y) {
          return; // Block could not move
        }

        newBlocks[blockIdx] = { ...block, x: blockNewPos.x, y: blockNewPos.y };
        newPlayer = { x: nextX, y: nextY };
        moved = true;
      } else {
        newPlayer = { x: nextX, y: nextY };
        moved = true;
      }
    }

    if (moved) {
      setPlaytestBlocks(newBlocks);
      setPlaytestPlayer(newPlayer);
      setPlaytestMoves([...playtestMoves, dir]);
    }
  };

  useEffect(() => {
    if (!playtestActive || playtestSolved) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        document.activeElement?.tagName === 'INPUT' ||
        document.activeElement?.tagName === 'TEXTAREA'
      ) {
        return;
      }

      switch (e.key) {
        case 'ArrowUp':
        case 'w':
        case 'W':
          e.preventDefault();
          executePlaytestMove('Up');
          break;
        case 'ArrowDown':
        case 's':
        case 'S':
          e.preventDefault();
          executePlaytestMove('Down');
          break;
        case 'ArrowLeft':
        case 'a':
        case 'A':
          e.preventDefault();
          executePlaytestMove('Left');
          break;
        case 'ArrowRight':
        case 'd':
        case 'D':
          e.preventDefault();
          executePlaytestMove('Right');
          break;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [playtestActive, playtestSolved, executePlaytestMove]);

  const handleGeneratePuzzle = () => {
    let stage = 6;
    if (typeof selectedTier === 'number') {
      stage = 1 + selectedTier * 5;
    } else if (selectedTier === 'custom') {
      if (genBlocks <= 2) stage = 1;
      else if (genBlocks === 3) stage = genMinPushes >= 7 ? 11 : 6;
      else if (genBlocks === 4) stage = 16;
      else if (genBlocks === 5) stage = genMinPushes >= 13 ? 26 : 21;
      else stage = 31;
    }

    try {
      const generated = generateBacktrackingLevel(stage, gridWidth || 9);

      setGridWidth(generated.width);
      setGridHeight(generated.height);
      setEditorPlayer(generated.player);
      setEditorWalls(generated.walls);
      setEditorBlocks(generated.blocks);
      setEditorTargets(generated.targets);
      setEditorPortals(generated.portals || []);
      setEditorMoves(generated.solutionMoves);
      setSolutionPlaybackMoves(null);
      setPlaytestActive(false);
      setPlaytestSolved(false);

      let calcPar = generated.par;
      if (typeof calcPar !== 'number' || calcPar <= 0) {
        calcPar = simulateSolutionPushes({
          gridSize: generated.width,
          startPos: generated.player,
          walls: generated.walls,
          blocks: generated.blocks.map((b) => ({ id: b.id, type: colorToBlockType(b.color), pos: { x: b.x, y: b.y } })),
          destinations: generated.targets.map((t) => ({ id: t.id, type: colorToBlockType(t.color), pos: { x: t.x, y: t.y } })),
          portals: generated.portals || [],
          moves: generated.solutionMoves,
        });
      }
      setEditorPar(calcPar);

      const cleanJson = {
        width: generated.width,
        height: generated.height,
        player: generated.player,
        walls: generated.walls,
        blocks: generated.blocks,
        targets: generated.targets,
        portals: generated.portals || [],
        playerMoves: generated.solutionMoves,
        par: calcPar,
      };
      setPuzzleJson(JSON.stringify(cleanJson, null, 2));

      const tierLabel = typeof selectedTier === 'number' ? `Tier ${selectedTier} (${TIER_META[selectedTier]?.name || 'Standard'})` : 'Custom';
      setPuzzleName(`Generated ${tierLabel} ${Date.now().toString().slice(-4)}`);

      showToast({
        text: `⚡ ${tierLabel} Puzzle generated! (Par: ${calcPar}, ${generated.blocks.length} blocks, ${generated.solutionMoves.length} moves stored)`,
        appearance: 'success',
      });
    } catch (err) {
      console.error('Failed to generate backtracking level:', err);
      showToast({
        text: 'Failed to generate level. Please try again.',
        appearance: 'neutral',
      });
    }
  };

  const handlePlaySolution = () => {
    // If playback is currently active, clicking stops it
    if (solutionPlaybackMoves) {
      setSolutionPlaybackMoves(null);
      showToast({ text: 'Solution playback stopped', appearance: 'neutral' });
      return;
    }

    let movesToPlay: ('Up' | 'Down' | 'Left' | 'Right')[] | null = null;
    let pushCount = editorPar || 0;

    // 1. If we already have stored/intended solution moves (from the generator), play them directly!
    if (editorMoves && editorMoves.length > 0) {
      movesToPlay = editorMoves as ('Up' | 'Down' | 'Left' | 'Right')[];
    } else {
      // 2. Otherwise run the solver for manually authored layouts
      const solution = solvePuzzle({
        width: gridWidth,
        height: gridHeight,
        player: editorPlayer,
        walls: editorWalls,
        blocks: editorBlocks,
        targets: editorTargets,
        portals: editorPortals,
      });

      if (solution && solution.solved) {
        movesToPlay = solution.moves;
        pushCount = solution.pushCount;
        setEditorMoves(solution.moves);
        setEditorPar(solution.pushCount);
      }
    }

    if (!movesToPlay || movesToPlay.length === 0) {
      showToast({
        text: 'No solution found for current board layout!',
        appearance: 'neutral',
      });
      return;
    }

    setPlaytestPlayer({ ...editorPlayer });
    setPlaytestBlocks(editorBlocks.map((b) => ({ ...b })));
    setPlaytestMoves([]);
    setPlaytestSolved(false);
    setPlaytestActive(true);

    setPlaybackIndex(0);
    setSolutionPlaybackMoves(movesToPlay);

    showToast({
      text: `Playing intended solution (${movesToPlay.length} moves, Par: ${pushCount})...`,
      appearance: 'success',
    });
  };

  // Automated solution playback handler
  useEffect(() => {
    if (!solutionPlaybackMoves || !playtestActive || playtestSolved) {
      if (solutionPlaybackMoves && playtestSolved) {
        setSolutionPlaybackMoves(null);
      }
      return;
    }

    if (playbackIndex >= solutionPlaybackMoves.length) {
      setSolutionPlaybackMoves(null);
      return;
    }

    const timer = setTimeout(() => {
      const nextMove = solutionPlaybackMoves[playbackIndex];
      if (nextMove) {
        executePlaytestMove(nextMove);
      }
      setPlaybackIndex((prev) => prev + 1);
    }, 450);

    return () => clearTimeout(timer);
  }, [solutionPlaybackMoves, playbackIndex, playtestActive, playtestSolved, executePlaytestMove]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!puzzleName.trim() || (editMode === 'json' && !puzzleJson.trim())) {
      showToast({ text: 'Puzzle Name and Content are required', appearance: 'neutral' });
      return;
    }

    try {
      const parsedContent =
        editMode === 'visual'
          ? {
              width: gridWidth,
              height: gridHeight,
              player: editorPlayer,
              walls: editorWalls,
              blocks: editorBlocks,
              targets: editorTargets,
              portals: editorPortals,
              playerMoves: editorMoves,
              ...(editorPar !== undefined && editorPar > 0 ? { par: editorPar } : {}),
            }
          : JSON.parse(puzzleJson);
      let finalId = editingId;
      if (!finalId) {
        if (activeTab === 'daily') {
          finalId = `daily-${dailyDate}`;
        } else {
          finalId = `${activeTab}-${Date.now()}`;
        }
      }

      // if (activeTab === 'daily' && resetCounterValue !== undefined) {
      //   await trpc.dev.setDailyPuzzleCounter.mutate({ number: Number(resetCounterValue) });
      // }

      const computedPar =
        editorPar !== undefined && editorPar > 0
          ? editorPar
          : calculateParPushes(
              convertPuzzleToLevelConfig({
                ...parsedContent,
                playerMoves: parsedContent.playerMoves || editorMoves,
              })
            );

      const puzzle: Puzzle = {
        ...parsedContent,
        id: finalId,
        name: puzzleName,
        difficulty: activeTab === 'daily' || activeTab === 'easy' || activeTab === 'medium' || activeTab === 'hard' ? activeTab : 'easy',
        createdAt: Date.now(),
        ...(parsedContent.playerMoves || (editorMoves && editorMoves.length > 0)
          ? { playerMoves: parsedContent.playerMoves || editorMoves }
          : {}),
        par: computedPar,
      };

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await trpc.dev.createPuzzle.mutate(puzzle as any);

      if (activeTab === 'daily' && !editingId) {
        await trpc.dev.assignDaily.mutate({
          puzzleId: puzzle.id,
          date: dailyDate,
        });
      }

      showToast({
        text: editingId ? 'Puzzle updated!' : 'Puzzle created successfully!',
        appearance: 'success',
      });

      resetForm();
      await loadPuzzles();
      await loadAllPuzzles();
    } catch (error) {
      console.error(error);
      showToast({ text: 'Invalid JSON format or save error', appearance: 'neutral' });
    }
  };

  if (loading) {
    return <div className="text-gray-400 p-8 text-center animate-pulse font-mono">Verifying Developer Access...</div>;
  }

  if (!isDeveloper) {
    return (
      <div className="bg-gray-800 rounded-2xl p-8 border border-red-500/40 max-w-md mx-auto my-12 text-center text-white font-sans">
        <h2 className="text-2xl font-bold mb-2 text-red-400">Access Restricted</h2>
        <p className="text-gray-400 text-sm mb-4">
          Your Reddit account <span className="font-mono text-white">u/{username || 'Unknown'}</span> is not an authorized moderator for this subreddit.
        </p>
      </div>
    );
  }

  const puzzleDifficulties: ('daily' | 'easy' | 'medium' | 'hard')[] = ['daily', 'easy', 'medium', 'hard'];

  return (
    <div className="min-h-screen bg-gray-900 text-white p-4 sm:p-8">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="mb-8 pt-12 text-left">
          <div className="flex justify-between items-start flex-wrap gap-4">
            <div>
              <h1 className="text-4xl font-black mb-1 bg-gradient-to-r from-blue-400 via-cyan-300 to-indigo-400 bg-clip-text text-transparent">
                Developer Space
              </h1>
              <p className="text-gray-400 text-sm font-mono">
                System Management & Board Architect • <span className="text-cyan-400 font-bold">u/{username}</span>
              </p>
            </div>
            <div className="bg-gray-800 border border-gray-700/80 rounded-xl px-4 py-2 text-xs font-mono flex items-center gap-2">
              <span className="text-gray-400">Moderator Light Whisps:</span>
              <span className="text-cyan-300 font-extrabold text-sm flex items-center gap-1.5">
                <span>{moderatorShards.toLocaleString()}</span>
                <ShardIcon className="w-3.5 h-3.5 text-cyan-300" />
              </span>
            </div>
          </div>
        </div>

        {/* Top Navigation Tabs */}
        <div className="flex gap-2 mb-8 border-b border-gray-700/80 overflow-x-auto pb-2 scrollbar-none">
          {puzzleDifficulties.map((diff) => (
            <button
              key={diff}
              onClick={() => setActiveTab(diff)}
              className={cn(
                'px-5 py-2.5 rounded-xl font-bold text-sm transition-all capitalize whitespace-nowrap cursor-pointer flex items-center gap-2 border',
                activeTab === diff
                  ? 'bg-blue-600/30 text-blue-300 border-blue-500 shadow-[0_0_12px_rgba(59,130,246,0.3)]'
                  : 'bg-gray-800/60 text-gray-400 border-gray-700/60 hover:text-gray-200 hover:bg-gray-800'
              )}
            >
              {diff === 'daily' && (
                <svg className="w-4 h-4 text-cyan-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                </svg>
              )}
              {diff === 'easy' && (
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.8)] inline-block" />
              )}
              {diff === 'medium' && (
                <span className="w-2.5 h-2.5 rounded-full bg-amber-400 shadow-[0_0_6px_rgba(251,191,36,0.8)] inline-block" />
              )}
              {diff === 'hard' && (
                <span className="w-2.5 h-2.5 rounded-full bg-rose-500 shadow-[0_0_6px_rgba(244,63,94,0.8)] inline-block" />
              )}
              <span>{diff} Puzzles</span>
            </button>
          ))}

          <button
            onClick={() => setActiveTab('slidematch')}
            className={cn(
              'px-5 py-2.5 rounded-xl font-bold text-sm transition-all whitespace-nowrap cursor-pointer flex items-center gap-2 border',
              activeTab === 'slidematch'
                ? 'bg-cyan-600/30 text-cyan-300 border-cyan-500 shadow-[0_0_12px_rgba(6,182,212,0.3)]'
                : 'bg-gray-800/60 text-gray-400 border-gray-700/60 hover:text-gray-200 hover:bg-gray-800'
            )}
          >
            <svg className="w-4 h-4 text-cyan-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
              <rect x="3" y="3" width="18" height="18" rx="2" strokeLinecap="round" strokeLinejoin="round" />
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 3v18M15 3v18M3 9h18M3 15h18" />
            </svg>
            <span>Slide Match</span>
          </button>

          <button
            onClick={() => setActiveTab('surveys')}
            className={cn(
              'px-5 py-2.5 rounded-xl font-bold text-sm transition-all whitespace-nowrap cursor-pointer flex items-center gap-2 border',
              activeTab === 'surveys'
                ? 'bg-cyan-600/30 text-cyan-300 border-cyan-500 shadow-[0_0_12px_rgba(6,182,212,0.3)]'
                : 'bg-gray-800/60 text-gray-400 border-gray-700/60 hover:text-gray-200 hover:bg-gray-800'
            )}
          >
            <svg className="w-4 h-4 text-cyan-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
            </svg>
            <span>Surveys</span>
          </button>

          <button
            onClick={() => setActiveTab('howto')}
            className={cn(
              'px-5 py-2.5 rounded-xl font-bold text-sm transition-all whitespace-nowrap cursor-pointer flex items-center gap-2 border',
              activeTab === 'howto'
                ? 'bg-amber-600/30 text-amber-300 border-amber-500 shadow-[0_0_12px_rgba(245,158,11,0.3)]'
                : 'bg-gray-800/60 text-gray-400 border-gray-700/60 hover:text-gray-200 hover:bg-gray-800'
            )}
          >
            <svg className="w-4 h-4 text-amber-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
            </svg>
            <span>How To</span>
          </button>

          <button
            onClick={() => setActiveTab('currency')}
            className={cn(
              'px-5 py-2.5 rounded-xl font-bold text-sm transition-all whitespace-nowrap cursor-pointer flex items-center gap-2 border',
              activeTab === 'currency'
                ? 'bg-cyan-600/30 text-cyan-300 border-cyan-500 shadow-[0_0_12px_rgba(6,182,212,0.3)]'
                : 'bg-gray-800/60 text-gray-400 border-gray-700/60 hover:text-gray-200 hover:bg-gray-800'
            )}
          >
            <ShardIcon className="w-4 h-4 text-cyan-300" />
            <span>Currency</span>
          </button>

          <button
            onClick={() => setActiveTab('lichtenberg')}
            className={cn(
              'px-5 py-2.5 rounded-xl font-bold text-sm transition-all whitespace-nowrap cursor-pointer flex items-center gap-2 border',
              activeTab === 'lichtenberg'
                ? 'bg-amber-600/30 text-amber-300 border-amber-500 shadow-[0_0_12px_rgba(245,158,11,0.3)]'
                : 'bg-gray-800/60 text-gray-400 border-gray-700/60 hover:text-gray-200 hover:bg-gray-800'
            )}
          >
            <svg className="w-4 h-4 text-amber-400" viewBox="0 0 24 24" fill="none" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" />
            </svg>
            <span>Lichtenberg Codex</span>
          </button>

          <button
            onClick={() => setActiveTab('posts')}
            className={cn(
              'px-5 py-2.5 rounded-xl font-bold text-sm transition-all whitespace-nowrap cursor-pointer flex items-center gap-2 border',
              activeTab === 'posts'
                ? 'bg-purple-600/30 text-purple-300 border-purple-500 shadow-[0_0_12px_rgba(168,85,247,0.3)]'
                : 'bg-gray-800/60 text-gray-400 border-gray-700/60 hover:text-gray-200 hover:bg-gray-800'
            )}
          >
            📌 Post Mapping
          </button>


          <button
            onClick={() => setActiveTab('skins')}
            className={cn(
              'px-5 py-2.5 rounded-xl font-bold text-sm transition-all whitespace-nowrap cursor-pointer flex items-center gap-2 border',
              activeTab === 'skins'
                ? 'bg-emerald-600/30 text-emerald-300 border-emerald-500 shadow-[0_0_12px_rgba(16,185,129,0.3)]'
                : 'bg-gray-800/60 text-gray-400 border-gray-700/60 hover:text-gray-200 hover:bg-gray-800'
            )}
          >
            Skins & Earned Rewards
          </button>

          <button
            onClick={() => setActiveTab('verifier')}
            className={cn(
              'px-5 py-2.5 rounded-xl font-bold text-sm transition-all whitespace-nowrap cursor-pointer flex items-center gap-2 border',
              activeTab === 'verifier'
                ? 'bg-rose-600/30 text-rose-300 border-rose-500 shadow-[0_0_12px_rgba(244,63,94,0.3)]'
                : 'bg-gray-800/60 text-gray-400 border-gray-700/60 hover:text-gray-200 hover:bg-gray-800'
            )}
          >
            🔒 Hash Verifier
          </button>

          <button
            onClick={() => setActiveTab('analytics')}
            className={cn(
              'px-5 py-2.5 rounded-xl font-bold text-sm transition-all whitespace-nowrap cursor-pointer flex items-center gap-2 border',
              activeTab === 'analytics'
                ? 'bg-indigo-600/30 text-indigo-300 border-indigo-500 shadow-[0_0_12px_rgba(99,102,241,0.3)]'
                : 'bg-gray-800/60 text-gray-400 border-gray-700/60 hover:text-gray-200 hover:bg-gray-800'
            )}
          >
            📊 Analytics & Telemetry
          </button>

          <button
            onClick={() => setActiveTab('weekly')}
            className={cn(
              'px-5 py-2.5 rounded-xl font-bold text-sm transition-all whitespace-nowrap cursor-pointer flex items-center gap-2 border',
              activeTab === 'weekly'
                ? 'bg-amber-600/30 text-amber-300 border-amber-500 shadow-[0_0_12px_rgba(245,158,11,0.3)]'
                : 'bg-gray-800/60 text-gray-400 border-gray-700/60 hover:text-gray-200 hover:bg-gray-800'
            )}
          >
            👑 Weekly Challenge
          </button>
        </div>

        {/* Tab Contents */}
        {activeTab === 'surveys' ? (
          <SurveyDevPanel />
        ) : activeTab === 'slidematch' ? (
          <SlideMatchDevPanel />
        ) : activeTab === 'weekly' ? (
          <WeeklyChallengeAdminPanel />
        ) : activeTab === 'howto' ? (
          <HowToManagerPanel />
        ) : activeTab === 'currency' ? (
          <CurrencyManagerPanel
            username={username}
            moderatorShards={moderatorShards}
            shardAmount={shardAmount}
            setShardAmount={setShardAmount}
            adjustingShards={adjustingShards}
            onAdjustShards={handleAdjustShards}
            onRefreshCurrency={fetchCurrencyBalance}
          />
        ) : activeTab === 'lichtenberg' ? (
          <LichtenbergDevPanel />
        ) : activeTab === 'posts' ? (
          <PostMappingPanel
            allPuzzles={allPuzzles}
            selectedDailyPostPuzzleId={selectedDailyPostPuzzleId}
            setSelectedDailyPostPuzzleId={setSelectedDailyPostPuzzleId}
            creatingDailyPost={creatingDailyPost}
            handleCreateDailyPost={handleCreateDailyPost}
            targetMappingDate={targetMappingDate}
            setTargetMappingDate={setTargetMappingDate}
            loadPostMapping={loadPostMapping}
            loadingMapping={loadingMapping}
            mappingPostId={mappingPostId}
            mappedPuzzleId={mappedPuzzleId}
            mappedNumber={mappedNumber}
            selectedNewPuzzleId={selectedNewPuzzleId}
            setSelectedNewPuzzleId={setSelectedNewPuzzleId}
            newDailyNumber={newDailyNumber}
            setNewDailyNumber={setNewDailyNumber}
            savingMapping={savingMapping}
            handleSavePostMapping={handleSavePostMapping}
            syncingPosts={syncingPosts}
            handleSyncPosts={handleSyncPosts}
            mainGamePostStatus={mainGamePostStatus}
            postingMainGame={postingMainGame}
            handlePostMainGameScreen={handlePostMainGameScreen}
          />
        ) : activeTab === 'skins' ? (
          <SkinsManagerPanel
            userThemes={devUserThemes}
            userCharacters={devUserCharacters}
            userTrails={devUserTrails}
            earnedTiers={devEarnedTiers}
            onToggleTheme={handleToggleDevTheme}
            onToggleCharacter={handleToggleDevCharacter}
            onToggleTrail={handleToggleDevTrail}
            onToggleTier={handleToggleDevTier}
            onRefresh={fetchCosmeticStatus}
          />
        ) : activeTab === 'verifier' ? (
          <HashVerifierPanel allPuzzles={allPuzzles} />
        ) : activeTab === 'analytics' ? (
          <AnalyticsDashboardPanel />
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            {/* Left Column: Create / Edit Form */}
            <div ref={editorContainerRef} className="lg:col-span-1">
              <div className="bg-gray-800 rounded-2xl p-6 sticky top-6 border border-gray-700 shadow-xl text-left font-sans">
                {playtestActive ? (
                  <div className="space-y-4">
                    <div className="flex justify-between items-center">
                      <h2 className="text-xl font-bold text-yellow-400 animate-pulse">Playtesting</h2>
                      <span className="bg-blue-900 text-blue-200 px-3 py-1 rounded text-sm font-bold font-mono">
                        Moves: {playtestMoves.length}
                      </span>
                    </div>

                    <div
                      className="grid gap-1 bg-gray-950 p-2 border border-gray-800 rounded-lg overflow-auto max-w-full touch-none select-none styled-scrollbar mx-auto"
                      style={{
                        gridTemplateColumns: `repeat(${gridWidth}, 1fr)`,
                        aspectRatio: `${gridWidth} / ${gridHeight}`,
                        width: '100%',
                      }}
                    >
                      {Array.from({ length: gridWidth * gridHeight }).map((_, i) => {
                        const x = i % gridWidth;
                        const y = Math.floor(i / gridWidth);
                        const isWall = editorWalls.some((w) => w.x === x && w.y === y);
                        const isPlayer = playtestPlayer.x === x && playtestPlayer.y === y;
                        const block = playtestBlocks.find((b) => b.x === x && b.y === y);
                        const target = editorTargets.find((t) => t.x === x && t.y === y);
                        const portal = editorPortals.find((p) => p.x === x && p.y === y);

                        let cellBg = 'bg-gray-900/60';
                        if (isWall) {
                          cellBg = 'bg-gray-700';
                        }

                        return (
                          <div
                            key={i}
                            className={`relative aspect-square flex items-center justify-center rounded-sm ${cellBg}`}
                          >
                            {portal && (
                              (() => {
                                const arrow =
                                  portal.dir === 'Up' ? '▲' : portal.dir === 'Down' ? '▼' : portal.dir === 'Left' ? '◀' : '▶';
                                let edgePos = 'bottom-0 inset-x-0 h-2 border-t';
                                if (portal.dir === 'Down') edgePos = 'top-0 inset-x-0 h-2 border-b';
                                else if (portal.dir === 'Left') edgePos = 'right-0 inset-y-0 w-2 border-l';
                                else if (portal.dir === 'Right') edgePos = 'left-0 inset-y-0 w-2 border-r';

                                return (
                                  <div
                                    className={`absolute ${edgePos} flex items-center justify-center text-[6px] font-black text-white border-white/80 ${getBlockColorClass(
                                      portal.color
                                    )} z-0`}
                                  >
                                    {arrow}
                                  </div>
                                );
                              })()
                            )}
                            {target && (
                              <div
                                className={`absolute inset-0.5 rounded-sm ${getTargetColorClass(target.color)} pointer-events-none`}
                              />
                            )}
                            {isPlayer && (
                              <div className="relative z-10 w-5 h-5 rounded-full bg-white border border-black flex items-center justify-center text-[10px] text-black font-bold">
                                P
                              </div>
                            )}
                            {!isPlayer && block && (
                              <div className={`relative z-10 w-5 h-5 rounded ${getBlockColorClass(block.color)}`} />
                            )}
                          </div>
                        );
                      })}
                    </div>

                    <p className="text-xs text-center text-gray-400">
                      💡 Use buttons below to playtest and record optimal moves
                    </p>

                    {/* D-Pad controls */}
                    <div className="flex flex-col items-center gap-1 my-2 select-none">
                      <button
                        type="button"
                        onClick={() => executePlaytestMove('Up')}
                        disabled={playtestSolved}
                        className="w-12 h-10 bg-gray-700 hover:bg-gray-600 active:bg-blue-600 disabled:opacity-50 text-white font-bold rounded-t-lg flex items-center justify-center border border-gray-600 shadow cursor-pointer"
                      >
                        ▲
                      </button>
                      <div className="flex gap-1">
                        <button
                          type="button"
                          onClick={() => executePlaytestMove('Left')}
                          disabled={playtestSolved}
                          className="w-12 h-10 bg-gray-700 hover:bg-gray-600 active:bg-blue-600 disabled:opacity-50 text-white font-bold rounded-l-lg flex items-center justify-center border border-gray-600 shadow cursor-pointer"
                        >
                          ◀
                        </button>
                        <button
                          type="button"
                          onClick={() => executePlaytestMove('Down')}
                          disabled={playtestSolved}
                          className="w-12 h-10 bg-gray-700 hover:bg-gray-600 active:bg-blue-600 disabled:opacity-50 text-white font-bold rounded-b-lg flex items-center justify-center border border-gray-600 shadow cursor-pointer"
                        >
                          ▼
                        </button>
                        <button
                          type="button"
                          onClick={() => executePlaytestMove('Right')}
                          disabled={playtestSolved}
                          className="w-12 h-10 bg-gray-700 hover:bg-gray-600 active:bg-blue-600 disabled:opacity-50 text-white font-bold rounded-r-lg flex items-center justify-center border border-gray-600 shadow cursor-pointer"
                        >
                          ▶
                        </button>
                      </div>
                    </div>

                    {playtestSolved && (
                      <div className="bg-green-950/80 border border-green-700 rounded-lg p-3 text-center text-green-300 font-bold">
                        🎉 Level Solved in {playtestMoves.length} moves!
                      </div>
                    )}

                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          const calculatedPar = simulateSolutionPushes({
                            gridSize: Math.max(gridWidth, gridHeight),
                            startPos: editorPlayer,
                            walls: editorWalls,
                            blocks: editorBlocks.map((b) => ({ id: b.id, type: colorToBlockType(b.color), pos: { x: b.x, y: b.y } })),
                            destinations: editorTargets.map((t) => ({ id: t.id, type: colorToBlockType(t.color), pos: { x: t.x, y: t.y } })),
                            portals: editorPortals,
                            moves: playtestMoves,
                          });
                          setEditorMoves(playtestMoves);
                          setEditorPar(calculatedPar);
                          setPlaytestActive(false);
                          showToast({ text: `Recorded ${playtestMoves.length} moves (${calculatedPar} par pushes) for level.`, appearance: 'success' });
                        }}
                        className="flex-1 bg-green-600 hover:bg-green-500 font-bold py-2 rounded text-sm transition-colors text-white cursor-pointer"
                      >
                        Use Moves
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setPlaytestActive(false);
                          setSolutionPlaybackMoves(null);
                        }}
                        className="flex-1 bg-gray-700 hover:bg-gray-600 font-bold py-2 rounded text-sm transition-colors text-white cursor-pointer"
                      >
                        Close
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <h2 className="text-2xl font-bold mb-4 capitalize">
                      {editingId ? 'Edit Puzzle' : `Create ${activeTab} Puzzle`}
                    </h2>

                    {/* Mode Selector */}
                    <div className="flex gap-2 mb-4 bg-gray-900 p-1 rounded-xl border border-gray-700">
                      <button
                        type="button"
                        onClick={handleSwitchToVisual}
                        className={cn(
                          'flex-1 py-1.5 rounded-lg font-bold text-xs transition-colors cursor-pointer',
                          editMode === 'visual' ? 'bg-blue-600 text-white shadow' : 'text-gray-400 hover:text-white'
                        )}
                      >
                        🎨 Visual Creator
                      </button>
                      <button
                        type="button"
                        onClick={handleSwitchToJson}
                        className={cn(
                          'flex-1 py-1.5 rounded-lg font-bold text-xs transition-colors cursor-pointer',
                          editMode === 'json' ? 'bg-blue-600 text-white shadow' : 'text-gray-400 hover:text-white'
                        )}
                      >
                        📝 Raw JSON
                      </button>
                    </div>

                    <form onSubmit={handleSubmit} className="space-y-4">
                      {editingId && (
                        <div className="bg-blue-900/30 border border-blue-500/50 rounded-xl p-3 text-sm text-blue-200 mb-4 flex justify-between items-center">
                          <div>
                            Editing: <span className="font-mono font-bold">{editingId}</span>
                          </div>
                          <button
                            type="button"
                            onClick={resetForm}
                            className="text-blue-400 underline hover:text-blue-300 font-semibold cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      )}

                      <div>
                        <label className="block text-xs font-bold uppercase tracking-wider text-gray-300 mb-1">
                          Puzzle Name <span className="text-red-400">*</span>
                        </label>
                        <input
                          type="text"
                          value={puzzleName}
                          onChange={(e) => setPuzzleName(e.target.value)}
                          placeholder="e.g., Level 1"
                          className="w-full bg-gray-900 border border-gray-700 rounded-xl px-3 py-2 text-white placeholder-gray-500 focus:outline-none focus:border-blue-500 transition-colors text-sm"
                          required
                        />
                      </div>

                      {activeTab === 'daily' && !editingId && (
                        <div className="flex gap-4">
                          <div className="flex-1 text-left">
                            <label className="block text-xs font-bold uppercase tracking-wider text-gray-300 mb-1">
                              Date <span className="text-red-400">*</span>
                            </label>
                            <input
                              type="date"
                              value={dailyDate}
                              onChange={(e) => setDailyDate(e.target.value)}
                              className="w-full bg-gray-900 border border-gray-700 rounded-xl px-3 py-2 text-white focus:outline-none focus:border-blue-500 transition-colors text-sm"
                              required
                            />
                          </div>
                          <div className="w-1/3 text-left">
                            <label className="block text-xs font-bold uppercase tracking-wider text-gray-300 mb-1">
                              Counter
                            </label>
                            <input
                              type="number"
                              min="0"
                              value={resetCounterValue === undefined ? '' : resetCounterValue}
                              onChange={(e) =>
                                setResetCounterValue(e.target.value !== '' ? Number(e.target.value) : undefined)
                              }
                              placeholder="Issue #"
                              className="w-full bg-gray-900 border border-gray-700 rounded-xl px-3 py-2 text-white focus:outline-none focus:border-blue-500 transition-colors font-mono text-sm"
                            />
                          </div>
                        </div>
                      )}

                      {editMode === 'visual' ? (
                        <div className="space-y-4">
                          {/* Grid dimension controls */}
                          <div>
                            <label className="block text-xs font-bold uppercase tracking-wider text-gray-300 mb-1">
                              Grid Dimensions
                            </label>
                            <div className="bg-gray-900 border border-gray-800 rounded-xl px-3 py-2 text-xs font-mono text-gray-300 flex justify-between items-center">
                              <span>Dimensions:</span>
                              <span className="text-blue-400 font-bold">9 x 9 (Locked)</span>
                            </div>
                          </div>

                          {/* Par Field */}
                          <div>
                            <div className="flex justify-between items-center mb-1">
                              <label className="block text-xs font-bold uppercase tracking-wider text-gray-300">
                                Par (Target Pushes)
                              </label>
                              <span className="text-[10px] text-gray-500 font-mono">
                                {editorPar ? 'Saved Par' : 'Dynamic / Generated on test'}
                              </span>
                            </div>
                            <input
                              type="number"
                              min="1"
                              value={editorPar === undefined ? '' : editorPar}
                              onChange={(e) =>
                                setEditorPar(e.target.value !== '' ? parseInt(e.target.value, 10) : undefined)
                              }
                              placeholder="Generated automatically during playtest / solve"
                              className="w-full bg-gray-900 border border-gray-700 rounded-xl px-3 py-2 text-white placeholder-gray-500 focus:outline-none focus:border-blue-500 transition-colors font-mono text-sm"
                            />
                          </div>

                          {/* Drawing Tools */}
                          <div>
                            <label className="block text-xs font-bold uppercase tracking-wider text-gray-300 mb-1.5">
                              Toolbox
                            </label>
                            <div className="grid grid-cols-3 gap-1.5 mb-3">
                              {(['wall', 'player', 'block', 'target', 'portal', 'eraser'] as const).map((tool) => (
                                <button
                                  key={tool}
                                  type="button"
                                  onClick={() => {
                                    setSelectedTool(tool);
                                    if ((tool === 'target' || tool === 'portal') && (selectedColor === 'gray' || selectedColor === 'grey')) {
                                      setSelectedColor('red');
                                    }
                                  }}
                                  className={cn(
                                    'py-1.5 rounded-lg font-bold text-[10px] sm:text-xs capitalize transition-all border cursor-pointer',
                                    selectedTool === tool
                                      ? 'bg-blue-600 text-white border-blue-400 shadow'
                                      : 'bg-gray-700/80 text-gray-300 border-transparent hover:bg-gray-600'
                                  )}
                                >
                                  {tool === 'wall' && '🧱 Wall'}
                                  {tool === 'player' && '👤 Player'}
                                  {tool === 'block' && '📦 Block'}
                                  {tool === 'target' && '🎯 Target'}
                                  {tool === 'portal' && '🌀 Portal'}
                                  {tool === 'eraser' && '🧹 Eraser'}
                                </button>
                              ))}
                            </div>

                            {/* Tool Color Palette */}
                            <div className="mb-3">
                              <span
                                className={cn(
                                  'text-[10px] text-gray-400 block mb-1.5 font-semibold transition-opacity',
                                  (selectedTool === 'wall' || selectedTool === 'player' || selectedTool === 'eraser') && 'opacity-30 text-gray-600'
                                )}
                              >
                                Tool Color Palette:
                              </span>
                              <div
                                className={cn(
                                  'flex gap-1.5 flex-wrap min-h-[26px] transition-all',
                                  (selectedTool === 'wall' || selectedTool === 'player' || selectedTool === 'eraser') && 'invisible pointer-events-none'
                                )}
                              >
                                {(selectedTool === 'target' || selectedTool === 'portal'
                                  ? ['red', 'blue', 'yellow', 'purple', 'green', 'orange']
                                  : ['red', 'blue', 'yellow', 'purple', 'green', 'orange', 'gray']
                                ).map((color) => (
                                  <button
                                    key={color}
                                    type="button"
                                    onClick={() => {
                                      setSelectedColor(color);
                                      if (selectedTool === 'wall' || selectedTool === 'player' || selectedTool === 'eraser') {
                                        setSelectedTool('block');
                                      }
                                    }}
                                    className={cn(
                                      'w-6 h-6 rounded-full border-2 capitalize text-[9px] font-bold text-black flex items-center justify-center transition-all cursor-pointer',
                                      selectedColor === color
                                        ? 'border-white scale-110 shadow-md ring-2 ring-white/50'
                                        : 'border-transparent opacity-75 hover:opacity-100',
                                      getBlockColorClass(color).split(' ')[0]
                                    )}
                                    title={color}
                                  >
                                    {color.charAt(0).toUpperCase()}
                                  </button>
                                ))}
                              </div>
                            </div>

                            {selectedTool === 'portal' && (
                              <div className="text-[10px] text-gray-300 font-mono mb-3 flex gap-2 flex-wrap bg-gray-900/80 p-2 rounded-xl border border-gray-800">
                                <span className="text-gray-400 font-sans font-semibold">Portal Pairs:</span>
                                {['red', 'blue', 'yellow', 'purple', 'green', 'orange'].map((c) => {
                                  const count = editorPortals.filter((p) => p.color.toLowerCase() === c).length;
                                  if (count === 0) return null;
                                  const isPaired = count % 2 === 0;
                                  return (
                                    <span
                                      key={c}
                                      className={isPaired ? 'text-green-400 font-bold' : 'text-amber-400 font-bold animate-pulse'}
                                    >
                                      {c.charAt(0).toUpperCase() + c.slice(1)}: {count} {isPaired ? '✓' : '⚠️'}
                                    </span>
                                  );
                                })}
                                {editorPortals.length === 0 && <span className="text-gray-500 italic">No portals placed</span>}
                              </div>
                            )}
                          </div>

                          {/* Canvas Grid */}
                          <div>
                            <label className="block text-xs font-bold uppercase tracking-wider text-gray-300 mb-1.5">
                              Canvas (Click cell to place / toggle)
                            </label>
                            <div
                              className="grid gap-0.5 bg-gray-950 p-1.5 border border-gray-800 rounded-xl overflow-auto max-w-full styled-scrollbar mx-auto"
                              style={{
                                gridTemplateColumns: `repeat(${gridWidth}, 1fr)`,
                                aspectRatio: `${gridWidth} / ${gridHeight}`,
                                width: '100%',
                              }}
                            >
                              {Array.from({ length: gridWidth * gridHeight }).map((_, i) => {
                                const x = i % gridWidth;
                                const y = Math.floor(i / gridWidth);

                                const isWall = editorWalls.some((w) => w.x === x && w.y === y);
                                const isPlayer = editorPlayer.x === x && editorPlayer.y === y;
                                const block = editorBlocks.find((b) => b.x === x && b.y === y);
                                const target = editorTargets.find((t) => t.x === x && t.y === y);
                                const portal = editorPortals.find((p) => p.x === x && p.y === y);

                                let bgClass = 'bg-gray-900 hover:bg-gray-800 cursor-pointer';
                                if (isWall) {
                                  bgClass = 'bg-gray-700';
                                }

                                return (
                                  <div
                                    key={i}
                                    onClick={() => handleCellClick(x, y)}
                                    className={`relative aspect-square flex items-center justify-center transition-colors rounded-sm ${bgClass}`}
                                  >
                                    {portal && (
                                      (() => {
                                        const arrow =
                                          portal.dir === 'Up' ? '▲' : portal.dir === 'Down' ? '▼' : portal.dir === 'Left' ? '◀' : '▶';
                                        let edgePos = 'bottom-0 inset-x-0 h-2 border-t';
                                        if (portal.dir === 'Down') edgePos = 'top-0 inset-x-0 h-2 border-b';
                                        else if (portal.dir === 'Left') edgePos = 'right-0 inset-y-0 w-2 border-l';
                                        else if (portal.dir === 'Right') edgePos = 'left-0 inset-y-0 w-2 border-r';

                                        return (
                                          <div
                                            className={`absolute ${edgePos} flex items-center justify-center text-[6px] font-black text-white border-white/80 ${getBlockColorClass(
                                              portal.color
                                            )} z-0`}
                                          >
                                            {arrow}
                                          </div>
                                        );
                                      })()
                                    )}
                                    {target && (
                                      <div
                                        className={`absolute inset-0.5 rounded-sm ${getTargetColorClass(target.color)} pointer-events-none`}
                                      />
                                    )}
                                    {isPlayer && (
                                      <div className="relative z-10 w-4 h-4 rounded-full bg-white border border-black flex items-center justify-center text-[8px] font-black text-black">
                                        P
                                      </div>
                                    )}
                                    {!isPlayer && block && (
                                      <div className={`relative z-10 w-4 h-4 rounded-sm ${getBlockColorClass(block.color)}`} />
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          </div>

                          {/* Generator, Solution & Playtest Buttons */}
                          <div className="flex flex-col gap-2.5 bg-gray-900/60 p-3 rounded-2xl border border-gray-700/60 shadow-inner">
                            {/* Generator Preset Selector (Option B: Tiers 0-6 + Custom) */}
                            <div>
                              <div className="flex items-center justify-between mb-1.5">
                                <span className="text-[10px] font-extrabold uppercase tracking-wider text-purple-300">
                                  ⚡ Tier Generator (Tiers 0–6)
                                </span>
                                {selectedTier === 'custom' && (
                                  <button
                                    type="button"
                                    onClick={() => setIsGenCustomOpen(!isGenCustomOpen)}
                                    className="text-[10px] text-pink-400 hover:text-pink-300 underline font-mono cursor-pointer"
                                  >
                                    {isGenCustomOpen ? 'Hide Sliders ▲' : 'Tune Sliders ▼'}
                                  </button>
                                )}
                              </div>
                              <div className="grid grid-cols-4 gap-1.5">
                                {TIER_META.map((meta, idx) => {
                                  const isActive = selectedTier === idx;
                                  return (
                                    <button
                                      key={idx}
                                      type="button"
                                      onClick={() => setSelectedTier(idx)}
                                      className={`py-1.5 px-1 rounded-xl text-center transition-all cursor-pointer flex flex-col items-center justify-center ${
                                        isActive
                                          ? meta.activeColor
                                          : 'bg-gray-800/90 text-gray-400 hover:bg-gray-700 hover:text-gray-200 border border-gray-700/40'
                                      }`}
                                    >
                                      <span className="text-[11px] font-black">{meta.label}</span>
                                      <span className="text-[9px] font-mono opacity-80">{meta.desc}</span>
                                    </button>
                                  );
                                })}
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedTier('custom');
                                    setIsGenCustomOpen(true);
                                  }}
                                  className={`py-1.5 px-1 rounded-xl text-center transition-all cursor-pointer flex flex-col items-center justify-center ${
                                    selectedTier === 'custom'
                                      ? 'bg-pink-600 text-white shadow-[0_0_8px_rgba(219,39,119,0.4)]'
                                      : 'bg-gray-800/90 text-gray-400 hover:bg-gray-700 hover:text-gray-200 border border-gray-700/40'
                                  }`}
                                >
                                  <span className="text-[11px] font-black">⚙️ Cust</span>
                                  <span className="text-[9px] font-mono opacity-80">Manual</span>
                                </button>
                              </div>
                            </div>

                            {/* Fine-Tuning Drawer for Custom mode */}
                            {selectedTier === 'custom' && isGenCustomOpen && (
                              <div className="bg-gray-950/80 p-2.5 rounded-xl border border-pink-900/40 flex flex-col gap-2 text-[11px] animate-fadeIn">
                                <div className="flex items-center justify-between">
                                  <span className="text-gray-400">Blocks:</span>
                                  <div className="flex gap-1">
                                    {[2, 3, 4, 5, 6].map((n) => (
                                      <button
                                        key={n}
                                        type="button"
                                        onClick={() => setGenBlocks(n)}
                                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                          genBlocks === n ? 'bg-pink-600 text-white' : 'bg-gray-800 text-gray-400'
                                        }`}
                                      >
                                        {n}
                                      </button>
                                    ))}
                                  </div>
                                </div>

                                <div className="flex items-center justify-between">
                                  <span className="text-gray-400">Min Target Pushes:</span>
                                  <div className="flex items-center gap-1.5">
                                    <input
                                      type="number"
                                      min={3}
                                      max={20}
                                      value={genMinPushes}
                                      onChange={(e) => setGenMinPushes(Number(e.target.value))}
                                      className="w-12 bg-gray-900 border border-gray-700 rounded px-1 text-center text-white font-mono"
                                    />
                                  </div>
                                </div>
                              </div>
                            )}

                            {/* Generate Trigger Button */}
                            <button
                              type="button"
                              onClick={handleGeneratePuzzle}
                              className={`w-full font-bold py-2 rounded-xl text-xs transition-all cursor-pointer text-white shadow-md ${
                                typeof selectedTier === 'number'
                                  ? selectedTier === 0
                                    ? 'bg-emerald-600 hover:bg-emerald-500 shadow-[0_0_12px_rgba(16,185,129,0.3)]'
                                    : selectedTier === 1
                                    ? 'bg-teal-600 hover:bg-teal-500 shadow-[0_0_12px_rgba(20,184,166,0.3)]'
                                    : selectedTier === 2
                                    ? 'bg-blue-600 hover:bg-blue-500 shadow-[0_0_12px_rgba(37,99,235,0.3)]'
                                    : selectedTier === 3
                                    ? 'bg-amber-600 hover:bg-amber-500 shadow-[0_0_12px_rgba(217,119,6,0.3)]'
                                    : selectedTier === 4
                                    ? 'bg-orange-600 hover:bg-orange-500 shadow-[0_0_12px_rgba(234,88,12,0.3)]'
                                    : selectedTier === 5
                                    ? 'bg-purple-600 hover:bg-purple-500 shadow-[0_0_12px_rgba(147,51,234,0.3)]'
                                    : 'bg-rose-600 hover:bg-rose-500 shadow-[0_0_12px_rgba(244,63,94,0.3)]'
                                  : 'bg-pink-600 hover:bg-pink-500 shadow-[0_0_12px_rgba(219,39,119,0.3)]'
                              }`}
                            >
                              {typeof selectedTier === 'number'
                                ? `⚡ Generate Tier ${selectedTier} (${TIERS[selectedTier]?.blocks} Blocks, ${TIERS[selectedTier]?.minPushes}+ Pushes)`
                                : `⚡ Generate Custom Puzzle (${genBlocks} Blocks)`}
                            </button>
                          </div>

                          <div className="flex flex-col gap-2">
                            <button
                              type="button"
                              onClick={handlePlaySolution}
                              className={`w-full font-bold py-2.5 rounded-xl text-xs transition-all text-white cursor-pointer ${
                                solutionPlaybackMoves
                                  ? 'bg-rose-600 hover:bg-rose-500 shadow-[0_0_12px_rgba(244,63,94,0.4)]'
                                  : 'bg-emerald-600 hover:bg-emerald-500 shadow-[0_0_12px_rgba(16,185,129,0.3)]'
                              }`}
                            >
                              {solutionPlaybackMoves
                                ? '⏹️ Stop Playback'
                                : editorMoves && editorMoves.length > 0
                                ? `💡 Play Solution (${editorMoves.length} moves)`
                                : '💡 Show & Play Solution'}
                            </button>
                            <button
                              type="button"
                              onClick={startPlaytest}
                              className="w-full bg-amber-600 hover:bg-amber-500 font-bold py-2.5 rounded-xl text-xs transition-all shadow-[0_0_12px_rgba(217,119,6,0.3)] text-white cursor-pointer"
                            >
                              🎮 Playtest Level
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div>
                          <label className="block text-xs font-bold uppercase tracking-wider text-gray-300 mb-1">
                            Puzzle JSON <span className="text-red-400">*</span>
                          </label>
                          <textarea
                            value={puzzleJson}
                            onChange={(e) => setPuzzleJson(e.target.value)}
                            placeholder='{"width": 9, "height": 9, "player": {"x": 3, "y": 0}, "walls": [], "blocks": [], "targets": []}'
                            className="w-full bg-gray-900 border border-gray-700 rounded-xl px-3 py-2 text-white font-mono text-xs h-64 focus:outline-none focus:border-blue-500 transition-colors"
                            required
                          />
                        </div>
                      )}

                      <button
                        type="submit"
                        className="w-full bg-blue-600 hover:bg-blue-500 text-white font-bold py-3 rounded-xl transition-all shadow-[0_0_15px_rgba(37,99,235,0.4)] cursor-pointer text-sm"
                      >
                        {editingId ? 'Update Puzzle' : 'Create Puzzle'}
                      </button>
                    </form>
                  </>
                )}
              </div>
            </div>

            {/* Right Column: Filtered Puzzle List */}
            <div className="lg:col-span-2">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 min-h-[500px]">
                {/* Left Part: Puzzle List / Accordion */}
                <div className="lg:col-span-7 bg-gray-800 rounded-2xl p-6 border border-gray-700 shadow-xl flex flex-col h-fit text-left">
                  <div className="flex justify-between items-center mb-4">
                    <h2 className="text-2xl font-bold capitalize">
                      {activeTab} Puzzles
                    </h2>
                    <div className="flex items-center gap-2">
                      <span className="bg-gray-700 text-gray-300 px-3 py-1 rounded-full text-xs font-bold font-mono">
                        {puzzles.length} Total
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowEraseAllConfirm(true)}
                        disabled={erasingAll}
                        className="px-3 py-1.5 rounded-xl text-xs font-bold bg-red-600 hover:bg-red-500 text-white shadow-md flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-50"
                        title={`Erase all ${activeTab} puzzles from the database`}
                      >
                        <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                        </svg>
                        <span>Erase All</span>
                      </button>
                    </div>
                  </div>

                  {showEraseAllConfirm && (
                    <div className="mb-6 p-4 bg-red-950/80 border border-red-500/60 rounded-xl flex flex-col gap-3">
                      <div className="flex items-start gap-2.5 text-red-200 text-xs font-medium">
                        <svg className="w-5 h-5 text-red-400 shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                        </svg>
                        <div>
                          <p className="font-bold text-red-300">Permanently erase all {activeTab} puzzles?</p>
                          <p className="text-red-300/80 mt-0.5">
                            This will delete all {activeTab} puzzle records, stats, leaderboards, and related database keys. This action cannot be undone.
                          </p>
                        </div>
                      </div>
                      <div className="flex gap-2 justify-end">
                        <button
                          type="button"
                          onClick={() => setShowEraseAllConfirm(false)}
                          disabled={erasingAll}
                          className="px-3 py-1.5 rounded-lg text-xs font-bold bg-gray-700 hover:bg-gray-600 text-gray-200 transition-colors cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleEraseAllDifficultyPuzzles()}
                          disabled={erasingAll}
                          className="px-3 py-1.5 rounded-lg text-xs font-bold bg-red-600 hover:bg-red-500 text-white flex items-center gap-1.5 shadow-md shadow-red-950/50 transition-colors cursor-pointer disabled:opacity-50"
                        >
                          {erasingAll ? 'Erasing...' : 'Confirm Erase All'}
                        </button>
                      </div>
                    </div>
                  )}

                  {loadingPuzzles ? (
                    <div className="text-gray-400 text-center py-12 animate-pulse font-mono text-sm">
                      Loading puzzles...
                    </div>
                  ) : activeTab === 'daily' ? (
                    <DailyPuzzlesCalendar
                      puzzles={puzzles}
                      allPuzzles={allPuzzles}
                      selectedPuzzleId={selectedPuzzleId}
                      setSelectedPuzzleId={setSelectedPuzzleId}
                      handleEdit={handleEdit}
                      handleDeletePuzzle={handleDeletePuzzle}
                      handleClone={handleClone}
                      confirmDeleteId={confirmDeleteId}
                      setConfirmDeleteId={setConfirmDeleteId}
                      onEnsureEasyPuzzle={handleEnsureEasyPuzzle}
                    />
                  ) : puzzles.length === 0 ? (
                    <div className="text-gray-400 text-center py-12 border-2 border-dashed border-gray-700 rounded-2xl text-sm font-sans">
                      No puzzles found for <span className="capitalize font-bold text-white">{activeTab}</span>. Create one!
                    </div>
                  ) : (
                    <div className="flex flex-col gap-2 overflow-y-auto max-h-[500px] pr-2 styled-scrollbar">
                      {puzzles.map((puzzle) => {
                        const isSelected = selectedPuzzleId === puzzle.id;
                        const dateStr = puzzle.id.startsWith('daily-') ? puzzle.id.replace('daily-', '') : null;

                        return (
                          <div key={puzzle.id} className="flex flex-col">
                            <div
                              onClick={() => setSelectedPuzzleId(isSelected ? null : puzzle.id)}
                              className={cn(
                                'flex items-center justify-between p-4 bg-gray-900 border rounded-xl cursor-pointer transition-all hover:bg-gray-800',
                                isSelected
                                  ? 'border-blue-500 shadow-[0_0_10px_rgba(59,130,246,0.3)] bg-gray-800'
                                  : 'border-gray-700/60'
                              )}
                            >
                              <div className="flex flex-col min-w-0 pr-4 text-left">
                                <span className="font-bold text-white text-sm sm:text-base truncate">{puzzle.name}</span>
                                <span className="text-[9px] text-gray-500 font-mono truncate">{puzzle.id}</span>
                              </div>
                              <div className="flex items-center gap-2 shrink-0">
                                {dateStr && (
                                  <span className="bg-blue-950/50 text-blue-300 border border-blue-700/50 text-[10px] px-2 py-0.5 rounded-full font-bold font-mono flex items-center gap-1">
                                    <svg className="w-3 h-3 text-cyan-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                                      <path strokeLinecap="round" strokeLinejoin="round" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                                    </svg>
                                    <span>{dateStr}</span>
                                  </span>
                                )}
                                <span className="text-gray-400 text-xs transition-transform duration-200">
                                  {isSelected ? '▲' : '▼'}
                                </span>
                              </div>
                            </div>

                            {/* Mobile View Detail */}
                            {isSelected && (
                              <div className="block lg:hidden mt-2 p-4 bg-gray-900 border border-blue-500/40 rounded-xl">
                                <PuzzleDetailCard
                                  puzzle={puzzle}
                                  onEdit={() => handleEdit(puzzle)}
                                  onDelete={() => handleDeletePuzzle(puzzle.id)}
                                  onClone={(p, d) => void handleClone(p, d)}
                                  confirmDeleteId={confirmDeleteId}
                                  setConfirmDeleteId={setConfirmDeleteId}
                                />
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Desktop Sidebar Details */}
                <div className="hidden lg:block lg:col-span-5 h-fit sticky top-6">
                  {(() => {
                    const searchList = activeTab === 'daily' ? [...puzzles, ...allPuzzles] : puzzles;
                    const selectedPuzzle = searchList.find((p) => p.id === selectedPuzzleId);
                    if (selectedPuzzle) {
                      const selectedDate = getProperDateFromPuzzleId(selectedPuzzle.id);
                      const companionStandard = selectedDate
                        ? searchList.find((p) => p.id === `daily-${selectedDate}`)
                        : null;
                      const companionEasy = selectedDate
                        ? searchList.find((p) => p.id === `daily-easy-${selectedDate}`)
                        : null;

                      return (
                        <div className="bg-gray-800 rounded-2xl p-6 border border-blue-500/40 shadow-xl space-y-3">
                          {activeTab === 'daily' && companionStandard && companionEasy && (
                            <div className="flex items-center gap-2 bg-gray-950/80 p-1.5 rounded-xl border border-gray-800 font-mono text-xs">
                              <button
                                type="button"
                                onClick={() => setSelectedPuzzleId(companionStandard.id)}
                                className={cn(
                                  'flex-1 py-1.5 px-2.5 rounded-lg font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 border',
                                  selectedPuzzleId === companionStandard.id
                                    ? 'bg-emerald-600/30 text-emerald-300 border-emerald-500 shadow-sm'
                                    : 'bg-transparent text-gray-400 border-transparent hover:text-white'
                                )}
                              >
                                <span className="w-2 h-2 rounded-full bg-emerald-400" />
                                <span>Main Daily</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setSelectedPuzzleId(companionEasy.id)}
                                className={cn(
                                  'flex-1 py-1.5 px-2.5 rounded-lg font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 border',
                                  selectedPuzzleId === companionEasy.id
                                    ? 'bg-cyan-600/30 text-cyan-300 border-cyan-500 shadow-sm'
                                    : 'bg-transparent text-gray-400 border-transparent hover:text-white'
                                )}
                              >
                                <span className="w-2 h-2 rounded-full bg-cyan-400" />
                                <span>Easy Warm-Up</span>
                              </button>
                            </div>
                          )}
                          {activeTab === 'daily' && companionStandard && !companionEasy && selectedDate && (
                            <div className="flex items-center justify-between bg-cyan-950/40 border border-cyan-800/50 p-2.5 rounded-xl text-xs font-mono">
                              <span className="text-cyan-300">No Warm-Up for this date</span>
                              <button
                                type="button"
                                onClick={() => void handleEnsureEasyPuzzle(selectedDate)}
                                className="px-2.5 py-1 bg-cyan-600 hover:bg-cyan-500 text-white font-bold rounded-lg transition-all cursor-pointer"
                              >
                                Generate Warm-Up
                              </button>
                            </div>
                          )}
                          <PuzzleDetailCard
                            puzzle={selectedPuzzle}
                            onEdit={() => handleEdit(selectedPuzzle)}
                            onDelete={() => handleDeletePuzzle(selectedPuzzle.id)}
                            onClone={(p, d) => void handleClone(p, d)}
                            confirmDeleteId={confirmDeleteId}
                            setConfirmDeleteId={setConfirmDeleteId}
                          />
                        </div>
                      );
                    }
                    return (
                      <div className="bg-gray-800/40 rounded-2xl p-6 border border-gray-700 border-dashed text-gray-500 text-center py-12 text-sm font-sans">
                        Select a puzzle from the list to view details
                      </div>
                    );
                  })()}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
