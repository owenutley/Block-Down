import { memo } from 'react';
import { PIXEL_SENTINEL_SPRITES } from './pixelArt25DSprites';

export type SentinelFacing = 'up' | 'down' | 'left' | 'right';

export type SentinelCharacterProps = {
  facing?: SentinelFacing;
  isMoving?: boolean;
  isPushing?: boolean;
  className?: string;
};

/**
 * Pixel-art 2.5D Rune Automaton / Sentinel character with 4-way directional sprites,
 * hover glow, and push-surge animation.
 */
export const SentinelCharacter = memo(
  ({
    facing = 'down',
    isMoving = false,
    isPushing = false,
    className = 'w-full h-full',
  }: SentinelCharacterProps) => {
    const sprite = PIXEL_SENTINEL_SPRITES[facing] || PIXEL_SENTINEL_SPRITES.down;
    const glowColor = isPushing ? 'rgba(251, 191, 36, 0.85)' : 'rgba(34, 211, 238, 0.6)';

    return (
      <div
        className={`relative flex items-center justify-center select-none pointer-events-none ${className}`}
        style={{
          transform: isPushing
            ? 'translateY(-3px) scale(1.08)'
            : isMoving
              ? 'translateY(-2px) scale(1.03)'
              : 'translateY(0px)',
          transition: 'transform 130ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
      >
        <img
          src={sprite}
          alt="Rune Sentinel"
          draggable={false}
          className="w-full h-full object-contain [image-rendering:pixelated]"
          style={{
            filter: `drop-shadow(0 6px 8px rgba(0, 0, 0, 0.85)) drop-shadow(0 0 8px ${glowColor})`,
          }}
        />
      </div>
    );
  }
);

SentinelCharacter.displayName = 'SentinelCharacter';
