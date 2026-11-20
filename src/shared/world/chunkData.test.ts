import { describe, it, expect } from 'vitest';
import {
  CHUNK_0_0,
  CHUNK_1_0,
  CHUNK_0_M1,
  CHUNK_1_M1,
  CHUNK_SIZE,
  WORLD_WIDTH,
  WORLD_HEIGHT,
  getTileAtWorldPos,
  isWalkableWorldTile,
} from './chunkData';

describe('World Chunk Blueprints & Connectivity', () => {
  it('ensures each chunk is strictly 15x15', () => {
    [CHUNK_0_0, CHUNK_1_0, CHUNK_0_M1, CHUNK_1_M1].forEach((chunk) => {
      expect(chunk.length).toBe(CHUNK_SIZE);
      chunk.forEach((row) => {
        expect(row.length).toBe(CHUNK_SIZE);
      });
    });
  });

  it('ensures spawn point at world (7, 7) is walkable ground', () => {
    expect(getTileAtWorldPos(7, 7)).toBe(0);
    expect(isWalkableWorldTile(7, 7)).toBe(true);
  });

  it('connects Chunk 0,0 and Chunk 1,0 horizontally along rows 6..8', () => {
    // Check horizontal crossing: x=14 (Chunk 0,0 right edge) -> x=15 (Chunk 1,0 left edge)
    [6, 7, 8].forEach((y) => {
      expect(getTileAtWorldPos(14, y)).toBe(0);
      expect(getTileAtWorldPos(15, y)).toBe(0);
    });

    // Check non-corridor border rows are void
    [0, 1, 2, 3, 4, 5, 9, 10, 11, 12, 13, 14].forEach((y) => {
      expect(getTileAtWorldPos(14, y)).toBe(-1);
      expect(getTileAtWorldPos(15, y)).toBe(-1);
    });
  });

  it('connects Chunk 0,0 and Chunk 0,1 vertically along cols 6..8', () => {
    // Check vertical crossing: y=14 (Chunk 0,0 bottom edge) -> y=15 (Chunk 0,1 top edge)
    [6, 7, 8].forEach((x) => {
      expect(getTileAtWorldPos(x, 14)).toBe(0);
      expect(getTileAtWorldPos(x, 15)).toBe(0);
    });

    // Check non-corridor border columns are void
    [0, 1, 2, 3, 4, 5, 9, 10, 11, 12, 13, 14].forEach((x) => {
      expect(getTileAtWorldPos(x, 14)).toBe(-1);
      expect(getTileAtWorldPos(x, 15)).toBe(-1);
    });
  });

  it('connects Chunk 0,1 and Chunk 1,1 horizontally along rows 21..23', () => {
    // Chunk 0,1 and 1,1 are at chunkY=1 (world y: 15 + local y)
    // Local rows 6..8 -> world rows 21..23
    [21, 22, 23].forEach((y) => {
      expect(getTileAtWorldPos(14, y)).toBe(0);
      expect(getTileAtWorldPos(15, y)).toBe(0);
    });

    [15, 16, 17, 18, 19, 20, 24, 25, 26, 27, 28, 29].forEach((y) => {
      expect(getTileAtWorldPos(14, y)).toBe(-1);
      expect(getTileAtWorldPos(15, y)).toBe(-1);
    });
  });

  it('connects Chunk 1,0 and Chunk 1,1 vertically along cols 21..23', () => {
    // Chunk 1,0 and 1,1 are at chunkX=1 (world x: 15 + local x)
    // Local cols 6..8 -> world cols 21..23
    [21, 22, 23].forEach((x) => {
      expect(getTileAtWorldPos(x, 14)).toBe(0);
      expect(getTileAtWorldPos(x, 15)).toBe(0);
    });

    [15, 16, 17, 18, 19, 20, 24, 25, 26, 27, 28, 29].forEach((x) => {
      expect(getTileAtWorldPos(x, 14)).toBe(-1);
      expect(getTileAtWorldPos(x, 15)).toBe(-1);
    });
  });

  it('correctly reports out-of-bounds as void (-1)', () => {
    expect(getTileAtWorldPos(-1, 0)).toBe(-1);
    expect(getTileAtWorldPos(0, -1)).toBe(-1);
    expect(getTileAtWorldPos(WORLD_WIDTH, 0)).toBe(-1);
    expect(getTileAtWorldPos(0, WORLD_HEIGHT)).toBe(-1);
    expect(isWalkableWorldTile(-5, -5)).toBe(false);
  });
});
