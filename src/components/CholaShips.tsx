import React from 'react';
import { getShipSpec, type Orientation, type ShipId } from '../shared/battleship';

const SHIP_ASSET_MAP: Record<ShipId, string> = {
  imperial_flagship: '/assets/chola/ship_flagship.png',
  warship: '/assets/chola/ship_warship.png',
  heavy_vessel: '/assets/chola/ship_heavy.png',
  patrol_vessel: '/assets/chola/ship_patrol.png',
  scout_vessel: '/assets/chola/ship_scout.png',
};

// Calibrated so the wooden hull sits comfortably within a 1-cell lane
// while oars dip slightly into adjacent water and the hull spans the full N blocks.
const HULL_WIDTH_SCALE: Record<ShipId, string> = {
  imperial_flagship: 'w-[134%]',
  warship: 'w-[124%]',
  heavy_vessel: 'w-[120%]',
  patrol_vessel: 'w-[116%]',
  scout_vessel: 'w-[108%]',
};

interface CholaShipSpriteProps {
  shipId: ShipId;
  orientation?: Orientation;
  sunk?: boolean;
  preview?: 'valid' | 'invalid' | null;
  className?: string;
}

/**
 * Renders the custom Chola naval vessel sprite spanning its exact N-cell length
 * (5, 4, 3, 3, or 2 blocks) in both vertical ('V') and horizontal ('H') orientations.
 */
export const CholaShipSprite: React.FC<CholaShipSpriteProps> = ({
  shipId,
  orientation = 'H',
  sunk = false,
  preview = null,
  className = '',
}) => {
  const spec = getShipSpec(shipId);
  const src = SHIP_ASSET_MAP[shipId];
  const widthScale = HULL_WIDTH_SCALE[shipId];

  const visualFilter = sunk
    ? 'opacity-70 grayscale-[45%] brightness-75'
    : preview === 'invalid'
    ? 'opacity-75 sepia hue-rotate-[-45deg] saturate-200'
    : 'drop-shadow-[0_3px_6px_rgba(0,0,0,0.75)]';

  if (orientation === 'V') {
    return (
      <div
        className={`relative w-full h-full flex items-center justify-center pointer-events-none ${className}`}
      >
        <img
          src={src}
          alt={spec.name}
          referrerPolicy="no-referrer"
          draggable={false}
          className={`${widthScale} max-w-none h-[96%] object-fill select-none ${visualFilter}`}
        />
      </div>
    );
  }

  // Horizontal orientation: place vertical sprite inside a swapped-aspect box centered at 50%,50% and rotate -90deg
  return (
    <div className={`relative w-full h-full pointer-events-none ${className}`}>
      <div
        className="absolute top-1/2 left-1/2 flex items-center justify-center"
        style={{
          width: `${100 / spec.size}%`,
          height: `${spec.size * 100}%`,
          transform: 'translate(-50%, -50%) rotate(-90deg)',
        }}
      >
        <img
          src={src}
          alt={spec.name}
          referrerPolicy="no-referrer"
          draggable={false}
          className={`${widthScale} max-w-none h-[96%] object-fill select-none ${visualFilter}`}
        />
      </div>
    </div>
  );
};

export const CholaShipDockThumbnail: React.FC<{
  shipId: ShipId;
  className?: string;
}> = ({ shipId, className = '' }) => {
  const spec = getShipSpec(shipId);
  const src = SHIP_ASSET_MAP[shipId];

  return (
    <img
      src={src}
      alt={spec.name}
      referrerPolicy="no-referrer"
      draggable={false}
      className={`object-contain select-none drop-shadow-[0_2px_4px_rgba(0,0,0,0.65)] ${className}`}
    />
  );
};
