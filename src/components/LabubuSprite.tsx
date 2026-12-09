import React from 'react';
import type { LabubuCharacterDef } from '../lib/labubuGame';

interface LabubuSpriteProps {
  character: LabubuCharacterDef;
  /** Render an unread silhouette (locked catalog preview). */
  silhouette?: boolean;
  className?: string;
  /** Gentle continuous idle bounce (squash-and-stretch, transform-only). */
  idleBounce?: boolean;
  /**
   * Increment to replay the cuddle jump reaction. Changing the key remounts
   * the animated wrapper so the jump animation restarts on every cuddle tap.
   */
  jumpKey?: number;
}

/**
 * Labubu artwork: bundled WebP converted from the uploaded pixel-art masters
 * in `/labubu` (see `src/assets/labubu/`). `image-rendering: pixelated` keeps
 * the crisp blocks at any display size, and all motion is transform-only so
 * the fixed-size wrapper never shifts layout (CLS = 0).
 */
export const LabubuSprite: React.FC<LabubuSpriteProps> = ({
  character,
  silhouette = false,
  className,
  idleBounce = false,
  jumpKey = 0,
}) => {
  return (
    <span className={`relative inline-block ${className ?? ''}`}>
      <span
        key={jumpKey}
        className={`block ${idleBounce ? 'labubu-idle' : jumpKey > 0 ? 'labubu-jump' : ''}`}
        style={{ transformOrigin: '50% 100%' }}
      >
        <img
          src={character.image}
          alt={silhouette ? `${character.name} (chưa mở khóa · locked)` : character.name}
          draggable={false}
          className="block h-full w-full [image-rendering:pixelated]"
          style={silhouette ? { filter: 'brightness(0) opacity(0.35)' } : undefined}
        />
      </span>
    </span>
  );
};

/** Tiny pixel heart used for cuddle feedback bursts. */
export const PixelHeart: React.FC<{ color?: string; size?: number }> = ({ color = '#EA4335', size = 14 }) => (
  <svg
    viewBox="0 0 7 6"
    width={size}
    height={Math.round(size * (6 / 7))}
    shapeRendering="crispEdges"
    aria-hidden="true"
  >
    {[
      [1, 0], [2, 0], [4, 0], [5, 0],
      [0, 1], [1, 1], [2, 1], [3, 1], [4, 1], [5, 1], [6, 1],
      [0, 2], [1, 2], [2, 2], [3, 2], [4, 2], [5, 2], [6, 2],
      [1, 3], [2, 3], [3, 3], [4, 3], [5, 3],
      [2, 4], [3, 4], [4, 4],
      [3, 5],
    ].map(([x, y], i) => (
      <rect key={i} x={x} y={y} width={1} height={1} fill={color} />
    ))}
  </svg>
);
