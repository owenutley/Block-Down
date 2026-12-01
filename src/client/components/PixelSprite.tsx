import { memo, type CSSProperties } from 'react';
import type { PixelSpriteData } from './pixelArt25DSprites';

export type PixelSpriteProps = {
  sprite: PixelSpriteData;
  className?: string;
  style?: CSSProperties;
  /** 'contain' keeps the pixel aspect ratio; 'fill' stretches to the box (like object-fill). */
  fit?: 'contain' | 'fill';
  title?: string;
};

/** Renders pixel-art sprite data as inline SVG (no image URL involved). */
export const PixelSprite = memo(({ sprite, className, style, fit = 'contain', title }: PixelSpriteProps) => (
  <svg
    viewBox={`0 0 ${sprite.width} ${sprite.height}`}
    preserveAspectRatio={fit === 'fill' ? 'none' : 'xMidYMid meet'}
    shapeRendering="crispEdges"
    className={className ? `block ${className}` : 'block'}
    style={style}
    role={title ? 'img' : undefined}
    aria-label={title}
    aria-hidden={title ? undefined : true}
    xmlns="http://www.w3.org/2000/svg"
  >
    {sprite.background && <rect x={0} y={0} width={sprite.width} height={sprite.height} fill={sprite.background} />}
    {sprite.runs.map((r, i) => (
      <rect key={i} x={r.x} y={r.y} width={r.w} height={1} fill={r.fill} />
    ))}
  </svg>
));

PixelSprite.displayName = 'PixelSprite';
