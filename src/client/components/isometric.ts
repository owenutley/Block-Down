import { Position } from '../types';

export const ISO_TILE_W = 48;
export const ISO_TILE_H = 44;

export type IsoPoint = {
  x: number;
  y: number;
};

/**
 * Projects a 2D grid coordinate (x, y) onto the horizontal-axis 2.5D board.
 */
export const gridToIso = (
  gx: number,
  gy: number,
  tileW: number = ISO_TILE_W,
  tileH: number = ISO_TILE_H
): IsoPoint => ({
  x: gx * tileW,
  y: gy * tileH,
});

/**
 * Deterministic row-based depth key so lower rows overlap upper rows naturally in 2.5D.
 */
export const getIsoDepth = (_gx: number, gy: number, layer: number = 0): number =>
  gy * 10 + layer;

export const getIsoBoardDimensions = (gridSize: number) => {
  const width = gridSize * ISO_TILE_W;
  const height = gridSize * ISO_TILE_H;
  return { width, height, originX: 0, originY: 0 };
};

/**
 * Maps a screen-space swipe delta onto the horizontal/vertical grid axes.
 */
export const mapIsoSwipeToGridDirection = (dx: number, dy: number): Position => {
  if (Math.abs(dx) > Math.abs(dy)) {
    return { x: dx > 0 ? 1 : -1, y: 0 };
  }
  return { x: 0, y: dy > 0 ? 1 : -1 };
};
