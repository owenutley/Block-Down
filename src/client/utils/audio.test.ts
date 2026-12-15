import { describe, expect, it } from 'vitest';
import {
  getMuted,
  getSoundTheme,
  setMuted,
  setSoundTheme,
  playDock,
  playImpact,
  playLatch,
  playLost,
  playRewind,
  playStuck,
  playSystemsOnline,
  playThrust,
  playUndock,
} from './audio';

const playAll = () => {
  playLatch();
  playThrust(0);
  playThrust(300);
  playThrust(5000);
  playImpact();
  for (const i of [-1, 0, 1, 2, 3, 4, 99]) playDock(i);
  playUndock();
  playStuck();
  playLost();
  playRewind();
  playSystemsOnline();
};

describe('dock sound effects', () => {
  it('toggles muted state', () => {
    setMuted(true);
    expect(getMuted()).toBe(true);
    setMuted(false);
    expect(getMuted()).toBe(false);
  });

  it('plays nothing and never throws when muted', () => {
    setMuted(true);
    expect(playAll).not.toThrow();
  });

  it('never throws without an audio context (headless) in space or green theme', () => {
    setMuted(false);
    setSoundTheme('space');
    expect(getSoundTheme()).toBe('space');
    expect(playAll).not.toThrow();
    setSoundTheme('green');
    expect(getSoundTheme()).toBe('green');
    expect(playAll).not.toThrow();
  });
});
