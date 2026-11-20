import { describe, it, expect } from 'vitest';
import { MONUMENTS, type MonumentType } from './types';

describe('Open World Spatial Coordinates & Monuments', () => {
  const WORLD_SIZE = 30;

  it('contains exactly four cardinal monuments', () => {
    const keys = Object.keys(MONUMENTS) as MonumentType[];
    expect(keys).toEqual(expect.arrayContaining(['daily', 'archive', 'tuning', 'hearth']));
    expect(keys.length).toBe(4);
  });

  it('ensures all monuments sit strictly within the 30x30 world boundaries', () => {
    Object.values(MONUMENTS).forEach((m) => {
      expect(m.x).toBeGreaterThanOrEqual(0);
      expect(m.x).toBeLessThan(WORLD_SIZE);
      expect(m.y).toBeGreaterThanOrEqual(0);
      expect(m.y).toBeLessThan(WORLD_SIZE);
    });
  });

  it('ensures all monuments have unique coordinates and do not collide with center spawn (7, 7)', () => {
    const occupied = new Set<string>();
    occupied.add('7,7'); // Origin Seal at center

    Object.values(MONUMENTS).forEach((m) => {
      const coordKey = `${m.x},${m.y}`;
      expect(occupied.has(coordKey)).toBe(false);
      occupied.add(coordKey);
    });
  });

  it('detects proximity correctly when player is within 1.5 distance', () => {
    const findNearby = (px: number, py: number) => {
      for (const m of Object.values(MONUMENTS)) {
        if (Math.hypot(px - m.x, py - m.y) <= 1.5) {
          return m.id;
        }
      }
      return null;
    };

    // Standing adjacent to Chrono Monolith at (22, 22)
    expect(findNearby(22, 23)).toBe('daily');
    expect(findNearby(22, 22)).toBe('daily');
    expect(findNearby(21, 22)).toBe('daily');

    // Standing at center (7, 7) -> not close enough to any monument
    expect(findNearby(7, 7)).toBeNull();

    // Standing adjacent to Archive Altar at (22, 7)
    expect(findNearby(21, 7)).toBe('archive');
    expect(findNearby(22, 7)).toBe('archive');

    // Standing adjacent to Tuning Stone at (7, 22)
    expect(findNearby(7, 21)).toBe('tuning');
    expect(findNearby(7, 22)).toBe('tuning');

    // Standing adjacent to Community Hearth at (7, 4)
    expect(findNearby(7, 3)).toBe('hearth');
    expect(findNearby(7, 4)).toBe('hearth');
    expect(findNearby(7, 5)).toBe('hearth');
  });

  it('ensures boundaries clamp coordinates between [0, 29]', () => {
    const clampPos = (x: number, y: number) => ({
      x: Math.max(0, Math.min(WORLD_SIZE - 1, x)),
      y: Math.max(0, Math.min(WORLD_SIZE - 1, y)),
    });

    expect(clampPos(-1, 5)).toEqual({ x: 0, y: 5 });
    expect(clampPos(35, 5)).toEqual({ x: 29, y: 5 });
    expect(clampPos(5, -3)).toEqual({ x: 5, y: 0 });
    expect(clampPos(5, 40)).toEqual({ x: 5, y: 29 });
    expect(clampPos(7, 7)).toEqual({ x: 7, y: 7 });
  });
});
