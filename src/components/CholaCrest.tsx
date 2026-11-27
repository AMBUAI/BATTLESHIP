import React from 'react';

interface AssetProps {
  className?: string;
}

export const CholaTigerCrest: React.FC<AssetProps> = ({ className = 'w-14 h-14' }) => {
  return (
    <img
      src="/assets/chola/chola_crest.png"
      alt="Chola Samrajya Royal Tiger Emblem"
      referrerPolicy="no-referrer"
      draggable={false}
      className={`object-contain select-none ${className}`}
    />
  );
};

export const CholaFlagBanner: React.FC<AssetProps & { flipped?: boolean }> = ({
  className = 'w-10 h-14',
  flipped = false,
}) => {
  return (
    <img
      src="/assets/chola/chola_flag.png"
      alt="Chola Samrajya Tiger Flag"
      referrerPolicy="no-referrer"
      draggable={false}
      className={`object-contain select-none ${flipped ? '-scale-x-100' : ''} ${className}`}
    />
  );
};

export const CholaCompassRose: React.FC<AssetProps> = ({ className = 'w-8 h-8' }) => {
  return (
    <img
      src="/assets/chola/compass.png"
      alt="Chola Naval Compass"
      referrerPolicy="no-referrer"
      draggable={false}
      className={`object-contain select-none ${className}`}
    />
  );
};
