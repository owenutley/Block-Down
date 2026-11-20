import { useState, useEffect } from 'react';
import { DUCK_SPRITES, type DuckFacing } from './duckSprites';

export type DuckCharacterProps = {
  facing?: DuckFacing;
  isMoving?: boolean;
  className?: string;
};

export const DuckCharacter = ({
  facing = 'right-down',
  isMoving = false,
  className = '',
}: DuckCharacterProps) => {
  const [walkFrame, setWalkFrame] = useState<number>(0);

  useEffect(() => {
    if (!isMoving) return;

    const interval = setInterval(() => {
      setWalkFrame((prev) => (prev + 1) % 3);
    }, 120);

    return () => clearInterval(interval);
  }, [isMoving]);

  const animSet = DUCK_SPRITES[facing];
  const frameIndex = isMoving ? walkFrame % animSet.walk.length : 0;
  const currentSprite = isMoving ? animSet.walk[frameIndex] : animSet.stand;

  return (
    <div
      className={`relative flex items-center justify-center select-none pointer-events-none ${className}`}
      aria-label={`Duck facing ${facing}`}
    >
      <img
        src={currentSprite}
        alt="Duck Character"
        className="w-full h-full object-contain [image-rendering:pixelated] drop-shadow-[0_4px_8px_rgba(0,0,0,0.6)]"
        draggable={false}
      />
    </div>
  );
};
