// World Dimensions & Multi-Board Sanctuary Data
// Legend: -1 = Void / Empty ('_'), 0 = Walkable Floor ('.'), 1 = Wall ('#'), 2 = Player ('P'), 3 = Block ('B'), 4 = Goal ('G'), 5 = Door ('D'), 6 = G Block ('&')

export const WORLD_WIDTH = 19;
export const WORLD_HEIGHT = 17;

export type BoardId = 'sanctuary-1' | 'sanctuary-2';
export type CardinalDirection = 'up' | 'down' | 'left' | 'right';
export type WorldMatrix = number[][];

export type FloorSection = {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
};

export type CliffEdge = {
  id: string;
  x: number;
  y: number;
  w: number;
};

export type DoorConfig = {
  id: string;
  x: number;
  y: number;
  targetBoardId: BoardId;
  targetSpawn: { x: number; y: number };
  targetFacing: CardinalDirection;
  lockedByDefault: boolean;
  label: string;
};

export type GameTableConfig = {
  id: string;
  x: number;
  y: number;
  label: string;
};

export type WorldBoardConfig = {
  id: BoardId;
  name: string;
  width: number;
  height: number;
  map: WorldMatrix;
  floorSections: FloorSection[];
  southCliffEdges: CliffEdge[];
  doors: DoorConfig[];
  gameTables: GameTableConfig[];
  originSeal?: { x: number; y: number };
};

export const WORLD_MAP: WorldMatrix = [
  [-1, -1, -1, -1, -1, -1, -1,  5, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1],
  [-1,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0, -1, -1,  0,  0, -1],
  [-1,  0,  0, -1, -1, -1, -1, -1, -1, -1, -1, -1,  0,  0, -1, -1,  0,  0, -1],
  [-1,  0,  0, -1, -1, -1, -1, -1, -1, -1, -1, -1,  0,  0, -1, -1,  0,  0, -1],
  [-1,  0,  0, -1, -1, -1, -1, -1, -1, -1, -1, -1,  0,  0, -1, -1,  0,  0, -1],
  [-1,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0, -1, -1,  0,  0, -1],
  [-1,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0, -1, -1,  0,  0, -1],
  [-1,  0,  0, -1, -1, -1, -1,  0,  0, -1, -1, -1,  0,  0, -1, -1,  0,  0, -1],
  [-1,  0,  0, -1, -1, -1, -1,  0,  0, -1, -1, -1,  0,  0, -1, -1,  0,  0, -1],
  [-1,  0,  0, -1, -1, -1, -1,  0,  0, -1, -1, -1,  0,  0, -1, -1,  0,  0, -1],
  [-1,  0,  0, -1, -1, -1, -1,  0,  0,  0,  0,  0,  0,  0, -1, -1,  0,  0, -1],
  [-1,  0,  0, -1, -1, -1, -1,  0,  0,  0,  0,  0,  0,  0, -1, -1,  0,  0, -1],
  [-1,  0,  0, -1, -1, -1, -1,  0,  0, -1, -1, -1, -1, -1, -1, -1,  0,  0, -1],
  [-1,  0,  0, -1, -1, -1, -1,  0,  0, -1, -1, -1, -1, -1, -1, -1,  0,  0, -1],
  [-1,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0, -1],
  [-1,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0, -1],
  [-1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1],
];

export const BOARD_2_MAP: WorldMatrix = [
  [-1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1],
  [-1,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0, -1],
  [-1,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0, -1],
  [-1,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0, -1],
  [-1,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0, -1],
  [-1,  0,  0,  0,  0,  0,  6,  0,  0,  0,  0,  0, -1],
  [-1,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0, -1],
  [-1,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0, -1],
  [-1,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0, -1],
  [-1,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0, -1],
  [-1,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0, -1],
  [-1, -1, -1, -1, -1, -1,  5, -1, -1, -1, -1, -1, -1],
  [-1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1],
];

export const WORLD_BOARDS: Record<BoardId, WorldBoardConfig> = {
  'sanctuary-1': {
    id: 'sanctuary-1',
    name: 'SANCTUARY',
    width: WORLD_WIDTH,
    height: WORLD_HEIGHT,
    map: WORLD_MAP,
    floorSections: [
      { id: 'north-door-alcove', x: 7, y: 0, w: 1, h: 1 },
      { id: 'north-corridor', x: 1, y: 1, w: 13, h: 1 },
      { id: 'east-outer-col', x: 16, y: 1, w: 2, h: 15 },
      { id: 'west-outer-col', x: 1, y: 2, w: 2, h: 14 },
      { id: 'east-inner-col', x: 12, y: 2, w: 2, h: 10 },
      { id: 'mid-upper-room', x: 3, y: 5, w: 9, h: 2 },
      { id: 'center-spine', x: 7, y: 7, w: 2, h: 9 },
      { id: 'mid-lower-link', x: 9, y: 10, w: 3, h: 2 },
      { id: 'south-west-span', x: 3, y: 14, w: 4, h: 2 },
      { id: 'south-east-span', x: 9, y: 14, w: 7, h: 2 },
    ],
    southCliffEdges: [
      { id: 'cliff-top-inner', x: 3, y: 2, w: 9 },
      { id: 'cliff-mid-left', x: 3, y: 7, w: 4 },
      { id: 'cliff-mid-right', x: 9, y: 7, w: 3 },
      { id: 'cliff-lower-mid', x: 9, y: 12, w: 5 },
      { id: 'cliff-bottom-main', x: 1, y: 16, w: 17 },
    ],
    doors: [
      {
        id: 'sanctuary-1-north-door',
        x: 7,
        y: 0,
        targetBoardId: 'sanctuary-2',
        targetSpawn: { x: 6, y: 10 },
        targetFacing: 'up',
        lockedByDefault: true,
        label: 'Chamber Door',
      },
    ],
    gameTables: [],
    originSeal: { x: 7, y: 7 },
  },
  'sanctuary-2': {
    id: 'sanctuary-2',
    name: 'GAME CHAMBER',
    width: 13,
    height: 13,
    map: BOARD_2_MAP,
    floorSections: [
      { id: 'b2-main-room', x: 1, y: 1, w: 11, h: 10 },
      { id: 'b2-door-alcove', x: 6, y: 11, w: 1, h: 1 },
    ],
    southCliffEdges: [
      { id: 'b2-cliff-left', x: 1, y: 11, w: 5 },
      { id: 'b2-cliff-right', x: 7, y: 11, w: 5 },
      { id: 'b2-cliff-door', x: 6, y: 12, w: 1 },
    ],
    doors: [
      {
        id: 'sanctuary-2-south-door',
        x: 6,
        y: 11,
        targetBoardId: 'sanctuary-1',
        targetSpawn: { x: 7, y: 1 },
        targetFacing: 'down',
        lockedByDefault: false,
        label: 'Sanctuary Door',
      },
    ],
    gameTables: [
      {
        id: 'sanctuary-2-game-table',
        x: 6,
        y: 5,
        label: 'Game Table',
      },
    ],
  },
};

export const CARDINAL_OFFSETS: Record<CardinalDirection, { x: number; y: number }> = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};

/**
 * Returns the tile value at a given global world coordinate on the specified board.
 * 0 = Walkable Floor, 5 = Door, 6 = G Block, -1 = Void
 */
export const getTileAtWorldPos = (
  worldX: number,
  worldY: number,
  boardId: BoardId = 'sanctuary-1'
): number => {
  const board = WORLD_BOARDS[boardId];
  if (worldX < 0 || worldX >= board.width || worldY < 0 || worldY >= board.height) {
    return -1;
  }

  const row = board.map[worldY];
  if (!row) return -1;

  const tile = row[worldX];
  return typeof tile === 'number' ? tile : -1;
};

/**
 * Checks whether a given coordinate is a valid, walkable floor tile.
 * Solid interactables (Door = 5, G Block = 6) block walking onto them.
 */
export const isWalkableWorldTile = (
  worldX: number,
  worldY: number,
  boardId: BoardId = 'sanctuary-1'
): boolean => {
  return getTileAtWorldPos(worldX, worldY, boardId) === 0;
};

export type FacingInteractable =
  | { type: 'door'; door: DoorConfig }
  | { type: 'game-table'; table: GameTableConfig };

/**
 * Returns the interactable object directly in front of the player's cardinal facing direction, if any.
 */
export const getInteractableInFront = (
  playerX: number,
  playerY: number,
  facing: CardinalDirection,
  boardId: BoardId
): FacingInteractable | null => {
  const board = WORLD_BOARDS[boardId];
  const offset = CARDINAL_OFFSETS[facing];
  const targetX = playerX + offset.x;
  const targetY = playerY + offset.y;

  const door = board.doors.find((d) => d.x === targetX && d.y === targetY);
  if (door) {
    return { type: 'door', door };
  }

  const table = board.gameTables.find((t) => t.x === targetX && t.y === targetY);
  if (table) {
    return { type: 'game-table', table };
  }

  return null;
};
