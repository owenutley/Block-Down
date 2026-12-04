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
