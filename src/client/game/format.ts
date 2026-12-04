/** Leaderboard time for solves the server couldn't time (shown as a dash). */
const UNTIMED_SECONDS = 99_999;

export const formatTime = (sec: number | null | undefined): string => {
  if (sec === null || sec === undefined || sec >= UNTIMED_SECONDS) return '–';
  if (sec < 60) return `${sec}s`;
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = String(sec % 60).padStart(2, '0');
  return h > 0 ? `${h}h ${String(m).padStart(2, '0')}m` : `${m}:${s}`;
};

export const starText = (stars: number): string => '★'.repeat(stars) + '☆'.repeat(Math.max(0, 3 - stars));

/** One line that explains the stars: how a run compares with par and what the next star needs. */
export const parLine = (launches: number, par: number): string => {
  const over = launches - par;
  if (over < 0) return `Under par by ${-over}. That beats the solver.`;
  if (over === 0) return 'Matched par. A perfect run.';
  const what = `${over} over par.`;
  return over <= 2 ? `${what} Match par (${par}) for 3 stars.` : `${what} Within 2 of par earns 2 stars.`;
};

/** Milliseconds until the next UTC midnight, when the next daily posts. */
export const msUntilNextDaily = (now: number): number => {
  const d = new Date(now);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1) - now;
};

/** "5h 07m" for long waits, "4m 09s" in the last hour. */
export const formatCountdown = (ms: number): string => {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return h > 0 ? `${h}h ${String(m).padStart(2, '0')}m` : `${m}m ${String(s).padStart(2, '0')}s`;
};
