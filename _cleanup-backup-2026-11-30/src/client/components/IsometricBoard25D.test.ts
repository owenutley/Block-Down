import { describe, it, expect } from 'vitest';
import {
  gridToIso,
  getIsoDepth,
  getIsoBoardDimensions,
  mapIsoSwipeToGridDirection,
  ISO_TILE_W,
  ISO_TILE_H,
} from './IsometricBoard25D';

describe('Horizontal 2.5D Board math & sorting helpers', () => {
  it('projects grid coordinates onto horizontal/vertical 2.5D axes', () => {
    expect(gridToIso(0, 0)).toEqual({ x: 0, y: 0 });
    expect(gridToIso(1, 0)).toEqual({ x: ISO_TILE_W, y: 0 });
    expect(gridToIso(0, 1)).toEqual({ x: 0, y: ISO_TILE_H });
    expect(gridToIso(2, 3)).toEqual({ x: ISO_TILE_W * 2, y: ISO_TILE_H * 3 });
  });

  it('sorts lower rows and higher layers above upper rows', () => {
    expect(getIsoDepth(0, 0, 4)).toBeLessThan(getIsoDepth(0, 1, 4));
    expect(getIsoDepth(3, 1, 4)).toBeLessThan(getIsoDepth(0, 2, 4));
    expect(getIsoDepth(2, 2, 4)).toBeLessThan(getIsoDepth(2, 2, 6));
  });

  it('computes board dimensions from grid size', () => {
    const dims = getIsoBoardDimensions(9);
    expect(dims.width).toBe(9 * ISO_TILE_W);
    expect(dims.height).toBe(9 * ISO_TILE_H);
  });

  it('maps screen-space swipes onto cardinal horizontal/vertical grid directions', () => {
    expect(mapIsoSwipeToGridDirection(0, -40)).toEqual({ x: 0, y: -1 }); // Up -> Up
    expect(mapIsoSwipeToGridDirection(0, 40)).toEqual({ x: 0, y: 1 }); // Down -> Down
    expect(mapIsoSwipeToGridDirection(-40, 0)).toEqual({ x: -1, y: 0 }); // Left -> Left
    expect(mapIsoSwipeToGridDirection(40, 0)).toEqual({ x: 1, y: 0 }); // Right -> Right
  });
});
