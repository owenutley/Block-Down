import type { MouseEvent as ReactMouseEvent } from 'react';
import { navigateTo, requestExpandedMode } from '@devvit/web/client';

/**
 * Open the expanded game view. On some mobile clients `devvit.entrypoints` is missing, and passing
 * an entry name then throws; passing undefined opens the default expanded entry instead.
 */
export const openGame = (e: ReactMouseEvent | MouseEvent): boolean => {
  const nativeEv: MouseEvent = 'nativeEvent' in e ? e.nativeEvent : e;
  const entrypoints = (globalThis as { devvit?: { entrypoints?: Record<string, string> } }).devvit?.entrypoints;
  const entry = entrypoints && Object.keys(entrypoints).length > 0 ? (entrypoints['game'] ? 'game' : undefined) : undefined;
  try {
    requestExpandedMode(nativeEv, entry as string);
    return true;
  } catch (err) {
    console.error('requestExpandedMode failed:', err);
    return false;
  }
};

/** Open another post (e.g. today's daily from a retired one). */
export const openPost = (postId: string): void => {
  navigateTo(`https://www.reddit.com/comments/${postId.replace(/^t3_/, '')}`);
};
