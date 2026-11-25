import { describe, it, expect } from 'vitest';
import {
  WORLD_MAP,
  BOARD_2_MAP,
  WORLD_BOARDS,
  WORLD_WIDTH,
  WORLD_HEIGHT,
  getTileAtWorldPos,
  isWalkableWorldTile,
  getInteractableInFront,
} from './chunkData';

describe('Sanctuary World Boards & Connectivity', () => {
  it('ensures sanctuary-1 is strictly 19x17 and sanctuary-2 is strictly 13x13', () => {
    expect(WORLD_WIDTH).toBe(19);
    expect(WORLD_HEIGHT).toBe(17);
    expect(WORLD_MAP.length).toBe(17);
    WORLD_MAP.forEach((row) => {
      expect(row.length).toBe(19);
    });

    const board2 = WORLD_BOARDS['sanctuary-2'];
    expect(board2.width).toBe(13);
    expect(board2.height).toBe(13);
    expect(BOARD_2_MAP.length).toBe(13);
    BOARD_2_MAP.forEach((row) => {
      expect(row.length).toBe(13);
    });
  });

  it('ensures spawn point at world (7, 7) on sanctuary-1 is walkable ground', () => {
    expect(getTileAtWorldPos(7, 7, 'sanctuary-1')).toBe(0);
    expect(isWalkableWorldTile(7, 7, 'sanctuary-1')).toBe(true);
  });

  it('ensures outer perimeter is void (-1) on both boards (except door alcoves)', () => {
    for (let x = 0; x < WORLD_WIDTH; x++) {
      if (x !== 7) {
        expect(getTileAtWorldPos(x, 0, 'sanctuary-1')).toBe(-1);
      }
      expect(getTileAtWorldPos(x, WORLD_HEIGHT - 1, 'sanctuary-1')).toBe(-1);
    }
    for (let y = 0; y < WORLD_HEIGHT; y++) {
      expect(getTileAtWorldPos(0, y, 'sanctuary-1')).toBe(-1);
      expect(getTileAtWorldPos(WORLD_WIDTH - 1, y, 'sanctuary-1')).toBe(-1);
    }

    for (let x = 0; x < 13; x++) {
      expect(getTileAtWorldPos(x, 0, 'sanctuary-2')).toBe(-1);
      expect(getTileAtWorldPos(x, 12, 'sanctuary-2')).toBe(-1);
    }
  });

  it('places locked door (5) at (7, 0) on sanctuary-1 leaving (7, 1) walkable, and return door (5) at (6, 11) + G block (6) at (6, 5) on sanctuary-2', () => {
    expect(getTileAtWorldPos(7, 0, 'sanctuary-1')).toBe(5);
    expect(isWalkableWorldTile(7, 0, 'sanctuary-1')).toBe(false);
    expect(isWalkableWorldTile(7, 1, 'sanctuary-1')).toBe(true);

    expect(getTileAtWorldPos(6, 11, 'sanctuary-2')).toBe(5);
    expect(isWalkableWorldTile(6, 11, 'sanctuary-2')).toBe(false);

    expect(getTileAtWorldPos(6, 5, 'sanctuary-2')).toBe(6);
    expect(isWalkableWorldTile(6, 5, 'sanctuary-2')).toBe(false);
  });

  it('detects facing interactables only when standing adjacent and facing toward them', () => {
    // Facing up toward sanctuary-1 door at (7, 0) from (7, 1)
    const doorFromBelow = getInteractableInFront(7, 1, 'up', 'sanctuary-1');
    expect(doorFromBelow?.type).toBe('door');

    // Facing down from (7, 1) should NOT detect the door
    expect(getInteractableInFront(7, 1, 'down', 'sanctuary-1')).toBeNull();

    // Facing up toward G table at (6, 5) from (6, 6)
    const tableFront = getInteractableInFront(6, 6, 'up', 'sanctuary-2');
    expect(tableFront?.type).toBe('game-table');

    // Facing down toward return door at (6, 11) from (6, 10)
    const returnDoorFront = getInteractableInFront(6, 10, 'down', 'sanctuary-2');
    expect(returnDoorFront?.type).toBe('door');
  });

  it('correctly reports out-of-bounds coordinates as void (-1)', () => {
    expect(getTileAtWorldPos(-1, 0)).toBe(-1);
    expect(getTileAtWorldPos(0, -1)).toBe(-1);
    expect(getTileAtWorldPos(WORLD_WIDTH, 0)).toBe(-1);
    expect(getTileAtWorldPos(0, WORLD_HEIGHT)).toBe(-1);
    expect(isWalkableWorldTile(-5, -5)).toBe(false);
  });
});
