import { describe, it, expect } from 'vitest';
import { DUCK_SPRITES, type DuckFacing } from './duckSprites';

describe('DuckCharacter Sprites & Animations', () => {
  it('defines forward, down, left, and right-down directional facing options with stand and 3 walk frames', () => {
    const facings: DuckFacing[] = ['forward', 'down', 'left', 'right-down', 'left-forward'];
    facings.forEach((facing) => {
      const animSet = DUCK_SPRITES[facing];
      expect(animSet).toBeDefined();
      expect(animSet.stand).toBeDefined();
      expect(animSet.walk.length).toBe(3);
    });
  });

  it('ensures each frame is a valid base64 PNG data URI', () => {
    Object.values(DUCK_SPRITES).forEach((animSet) => {
      expect(animSet.stand).toMatch(/^data:image\/png;base64,/);
      animSet.walk.forEach((frame) => {
        expect(frame).toMatch(/^data:image\/png;base64,/);
        expect(frame.length).toBeGreaterThan(100);
      });
    });
  });

  it('verifies walk frames are distinct for smooth forward and lateral walking animations', () => {
    const forwardWalk = DUCK_SPRITES['forward'].walk;
    expect(forwardWalk[0]).not.toEqual(forwardWalk[1]);
    expect(forwardWalk[1]).not.toEqual(forwardWalk[2]);

    const leftWalk = DUCK_SPRITES['left'].walk;
    expect(leftWalk[0]).not.toEqual(leftWalk[1]);
    expect(leftWalk[1]).not.toEqual(leftWalk[2]);

    const rightWalk = DUCK_SPRITES['right-down'].walk;
    expect(rightWalk[0]).not.toEqual(rightWalk[1]);
    expect(rightWalk[1]).not.toEqual(rightWalk[2]);

    const downWalk = DUCK_SPRITES['down'].walk;
    expect(downWalk[0]).not.toEqual(downWalk[1]);
    expect(downWalk[1]).not.toEqual(downWalk[2]);
  });
});
