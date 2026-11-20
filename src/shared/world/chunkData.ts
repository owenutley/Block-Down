// Chunk Dimensions: 15x15
// Legend: -1 = Void (Dropoff), 0 = Walkable Floor

export const CHUNK_SIZE = 15;
export const WORLD_CHUNKS_X = 2;
export const WORLD_CHUNKS_Y = 2;
export const WORLD_WIDTH = CHUNK_SIZE * WORLD_CHUNKS_X; // 30
export const WORLD_HEIGHT = CHUNK_SIZE * WORLD_CHUNKS_Y; // 30

export type ChunkMatrix = number[][];

// 1. Chunk 0, 0 (Top-Left / Spawn Sanctuary)
// Exits East (rows 6..8, cols 12..14) and South (rows 12..14, cols 6..8)
export const CHUNK_0_0: ChunkMatrix = [
  [-1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1],
  [-1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1],
  [-1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1],
  [-1, -1, -1,  0,  0,  0,  0,  0,  0,  0,  0,  0, -1, -1, -1],
  [-1, -1, -1,  0,  0,  0,  0,  0,  0,  0,  0,  0, -1, -1, -1],
  [-1, -1, -1,  0,  0,  0,  0,  0,  0,  0,  0,  0, -1, -1, -1],
  [-1, -1, -1,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0],
  [-1, -1, -1,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0],
  [-1, -1, -1,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0],
  [-1, -1, -1,  0,  0,  0,  0,  0,  0,  0,  0,  0, -1, -1, -1],
  [-1, -1, -1,  0,  0,  0,  0,  0,  0,  0,  0,  0, -1, -1, -1],
  [-1, -1, -1,  0,  0,  0,  0,  0,  0,  0,  0,  0, -1, -1, -1],
  [-1, -1, -1, -1, -1, -1,  0,  0,  0, -1, -1, -1, -1, -1, -1],
  [-1, -1, -1, -1, -1, -1,  0,  0,  0, -1, -1, -1, -1, -1, -1],
  [-1, -1, -1, -1, -1, -1,  0,  0,  0, -1, -1, -1, -1, -1, -1],
];

// 2. Chunk 1, 0 (Top-Right Sanctuary)
// Connects West (rows 6..8, cols 0..2) and exits South (rows 12..14, cols 6..8)
export const CHUNK_1_0: ChunkMatrix = [
  [-1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1],
  [-1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1],
  [-1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1],
  [-1, -1, -1,  0,  0,  0,  0,  0,  0,  0,  0,  0, -1, -1, -1],
  [-1, -1, -1,  0,  0,  0,  0,  0,  0,  0,  0,  0, -1, -1, -1],
  [-1, -1, -1,  0,  0,  0,  0,  0,  0,  0,  0,  0, -1, -1, -1],
  [ 0,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0, -1, -1, -1],
  [ 0,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0, -1, -1, -1],
  [ 0,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0, -1, -1, -1],
  [-1, -1, -1,  0,  0,  0,  0,  0,  0,  0,  0,  0, -1, -1, -1],
  [-1, -1, -1,  0,  0,  0,  0,  0,  0,  0,  0,  0, -1, -1, -1],
  [-1, -1, -1,  0,  0,  0,  0,  0,  0,  0,  0,  0, -1, -1, -1],
  [-1, -1, -1, -1, -1, -1,  0,  0,  0, -1, -1, -1, -1, -1, -1],
  [-1, -1, -1, -1, -1, -1,  0,  0,  0, -1, -1, -1, -1, -1, -1],
  [-1, -1, -1, -1, -1, -1,  0,  0,  0, -1, -1, -1, -1, -1, -1],
];

// 3. Chunk 1, -1 (Bottom-Right Sanctuary / Screen row 1, col 1)
// Connects North (rows 0..2, cols 6..8) and exits West (rows 6..8, cols 0..2)
export const CHUNK_1_M1: ChunkMatrix = [
  [-1, -1, -1, -1, -1, -1,  0,  0,  0, -1, -1, -1, -1, -1, -1],
  [-1, -1, -1, -1, -1, -1,  0,  0,  0, -1, -1, -1, -1, -1, -1],
  [-1, -1, -1, -1, -1, -1,  0,  0,  0, -1, -1, -1, -1, -1, -1],
  [-1, -1, -1,  0,  0,  0,  0,  0,  0,  0,  0,  0, -1, -1, -1],
  [-1, -1, -1,  0,  0,  0,  0,  0,  0,  0,  0,  0, -1, -1, -1],
  [-1, -1, -1,  0,  0,  0,  0,  0,  0,  0,  0,  0, -1, -1, -1],
  [ 0,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0, -1, -1, -1],
  [ 0,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0, -1, -1, -1],
  [ 0,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0, -1, -1, -1],
  [-1, -1, -1,  0,  0,  0,  0,  0,  0,  0,  0,  0, -1, -1, -1],
  [-1, -1, -1,  0,  0,  0,  0,  0,  0,  0,  0,  0, -1, -1, -1],
  [-1, -1, -1,  0,  0,  0,  0,  0,  0,  0,  0,  0, -1, -1, -1],
  [-1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1],
  [-1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1],
  [-1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1],
];

// 4. Chunk 0, -1 (Bottom-Left Sanctuary / Screen row 1, col 0)
// Connects North (rows 0..2, cols 6..8) and exits East (rows 6..8, cols 12..14)
export const CHUNK_0_M1: ChunkMatrix = [
  [-1, -1, -1, -1, -1, -1,  0,  0,  0, -1, -1, -1, -1, -1, -1],
  [-1, -1, -1, -1, -1, -1,  0,  0,  0, -1, -1, -1, -1, -1, -1],
  [-1, -1, -1, -1, -1, -1,  0,  0,  0, -1, -1, -1, -1, -1, -1],
  [-1, -1, -1,  0,  0,  0,  0,  0,  0,  0,  0,  0, -1, -1, -1],
  [-1, -1, -1,  0,  0,  0,  0,  0,  0,  0,  0,  0, -1, -1, -1],
  [-1, -1, -1,  0,  0,  0,  0,  0,  0,  0,  0,  0, -1, -1, -1],
  [-1, -1, -1,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0],
  [-1, -1, -1,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0],
  [-1, -1, -1,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0,  0],
  [-1, -1, -1,  0,  0,  0,  0,  0,  0,  0,  0,  0, -1, -1, -1],
  [-1, -1, -1,  0,  0,  0,  0,  0,  0,  0,  0,  0, -1, -1, -1],
  [-1, -1, -1,  0,  0,  0,  0,  0,  0,  0,  0,  0, -1, -1, -1],
  [-1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1],
  [-1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1],
  [-1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1],
];

// Map of screen chunk coordinates [cx, cy] -> ChunkMatrix
// cx: 0..1 (horizontal), cy: 0..1 (vertical down)
export const WORLD_CHUNK_MAP: Record<string, ChunkMatrix> = {
  '0,0': CHUNK_0_0,
  '1,0': CHUNK_1_0,
  '0,1': CHUNK_0_M1,
  '1,1': CHUNK_1_M1,
};

/**
 * Returns the tile value at a given global world coordinate.
 * 0 = Walkable Floor
 * -1 = Void (Dropoff / Boundary)
 */
export const getTileAtWorldPos = (worldX: number, worldY: number): number => {
  if (worldX < 0 || worldX >= WORLD_WIDTH || worldY < 0 || worldY >= WORLD_HEIGHT) {
    return -1;
  }

  const chunkX = Math.floor(worldX / CHUNK_SIZE);
  const chunkY = Math.floor(worldY / CHUNK_SIZE);
  const localX = worldX % CHUNK_SIZE;
  const localY = worldY % CHUNK_SIZE;

  const chunk = WORLD_CHUNK_MAP[`${chunkX},${chunkY}`];
  if (!chunk) return -1;

  const row = chunk[localY];
  if (!row) return -1;

  const tile = row[localX];
  return typeof tile === 'number' ? tile : -1;
};

/**
 * Checks whether a given global world coordinate is a valid, walkable floor tile.
 */
export const isWalkableWorldTile = (worldX: number, worldY: number): boolean => {
  return getTileAtWorldPos(worldX, worldY) === 0;
};
