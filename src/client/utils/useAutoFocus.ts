import { useEffect, type RefObject } from 'react';

/**
 * Aggressively focuses the game window and container element on mount and across
 * short post-mount intervals / visibility changes so players inside Devvit
 * iframes can use keyboard controls immediately without clicking first.
 */
export const useAutoFocus = (ref: RefObject<HTMLElement | null>) => {
  useEffect(() => {
    const focusGame = () => {
      try {
        window.focus();
      } catch {
        // Ignore if browser blocks programmatic window focus
      }
      if (ref.current && document.activeElement !== ref.current) {
        ref.current.focus({ preventScroll: true });
      }
    };

    focusGame();
    const animFrame = requestAnimationFrame(focusGame);
    const timers = [50, 150, 350, 700].map((ms) => window.setTimeout(focusGame, ms));

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        focusGame();
      }
    };

    window.addEventListener('focus', focusGame);
    window.addEventListener('pageshow', focusGame);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      cancelAnimationFrame(animFrame);
      timers.forEach((id) => window.clearTimeout(id));
      window.removeEventListener('focus', focusGame);
      window.removeEventListener('pageshow', focusGame);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [ref]);
};
