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

const VOTE_TAB_KEY = 'bd_open_vote_tab';
const BUILDER_KEY = 'bd_open_builder';

/** Open the expanded game view directly in the puzzle builder. */
export const openBuilder = (e: ReactMouseEvent | MouseEvent): boolean => {
  try {
    localStorage.setItem(BUILDER_KEY, '1');
  } catch {
    // storage can be unavailable in private modes
  }
  return openGame(e);
};

/** Consume the pending "open puzzle builder" flag set from the splash page. */
export const consumeBuilderFlag = (): boolean => {
  try {
    if (localStorage.getItem(BUILDER_KEY)) {
      localStorage.removeItem(BUILDER_KEY);
      return true;
    }
  } catch {
    // ignore storage errors
  }
  return false;
};

/** Open the mission splash page with the Vote tab selected. */
export const openMissionVote = (e: ReactMouseEvent | MouseEvent, statusPostId?: string | null): boolean => {
  try {
    localStorage.setItem(VOTE_TAB_KEY, '1');
  } catch {
    // storage can be unavailable in private modes
  }
  const nativeEv: MouseEvent = 'nativeEvent' in e ? e.nativeEvent : e;
  const entrypoints = (globalThis as { devvit?: { entrypoints?: Record<string, string> } }).devvit?.entrypoints;
  if (entrypoints?.['rocket']) {
    try {
      requestExpandedMode(nativeEv, 'rocket');
      return true;
    } catch (err) {
      console.error('requestExpandedMode(rocket) failed:', err);
    }
  }
  if (statusPostId) {
    openPost(statusPostId);
    return true;
  }
  return false;
};

/** Consume the pending "open Vote tab" flag set before navigating to the mission page. */
export const consumeVoteTabFlag = (): boolean => {
  try {
    if (new URLSearchParams(window.location.search).get('tab') === 'vote') return true;
    if (localStorage.getItem(VOTE_TAB_KEY)) {
      localStorage.removeItem(VOTE_TAB_KEY);
      return true;
    }
  } catch {
    // ignore storage errors
  }
  return false;
};
