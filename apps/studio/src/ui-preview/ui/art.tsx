import type { ReactNode } from 'react';
import type { Art, AssetFixture } from '../fixtures';
import { cn } from './cn';
import { Icon } from './icons';

/**
 * Flat placeholder pictures for the sample library. They use token colours
 * only and stand in for the photos and drawings a real library would hold.
 */
const PICTURES: Record<Art, ReactNode> = {
  wave: (
    <>
      <rect width="120" height="90" className="fill-accent-subtle" />
      <g className="fill-accent-default">
        <rect x="45" y="22" width="7" height="34" rx="3.5" />
        <rect x="54" y="16" width="7" height="40" rx="3.5" />
        <rect x="63" y="18" width="7" height="38" rx="3.5" />
        <rect x="72" y="25" width="7" height="31" rx="3.5" />
        <rect x="45" y="44" width="34" height="28" rx="12" />
        <rect x="31" y="46" width="22" height="8" rx="4" transform="rotate(38 42 50)" />
      </g>
    </>
  ),
  sunrise: (
    <>
      <rect width="120" height="90" className="fill-status-warning-bg" />
      <circle cx="60" cy="58" r="20" className="fill-viz-fill-warning" />
      <rect y="58" width="120" height="32" className="fill-accent-border" />
      <path
        d="M60 20v10M30 32l7 7M90 32l-7 7"
        className="stroke-viz-fill-warning"
        strokeWidth="3"
        strokeLinecap="round"
      />
    </>
  ),
  dusk: (
    <>
      <rect width="120" height="90" className="fill-accent-ai-subtle" />
      <rect x="14" y="34" width="26" height="56" className="fill-accent-ai-border" />
      <rect x="44" y="22" width="32" height="68" className="fill-accent-ai" />
      <rect x="80" y="42" width="28" height="48" className="fill-accent-ai-border" />
      <rect x="55" y="36" width="9" height="11" className="fill-status-warning-bg" />
    </>
  ),
  moon: (
    <>
      <rect width="120" height="90" className="fill-text-primary" />
      <circle cx="60" cy="44" r="21" className="fill-status-warning-bg" />
      <circle cx="69" cy="38" r="18" className="fill-text-primary" />
      <circle cx="28" cy="26" r="2" className="fill-surface-default" />
      <circle cx="94" cy="60" r="2" className="fill-surface-default" />
    </>
  ),
  card: (
    <>
      <rect width="120" height="90" className="fill-surface-canvas" />
      <rect
        x="34"
        y="16"
        width="52"
        height="60"
        rx="3"
        className="fill-surface-default stroke-border-strong"
      />
      <path
        d="M60 58c-12-8-14-14-14-18a7 7 0 0 1 14-2 7 7 0 0 1 14 2c0 4-2 10-14 18z"
        className="fill-accent-default"
      />
    </>
  ),
  stall: (
    <>
      <rect width="120" height="90" className="fill-status-info-bg" />
      <path d="M20 24h80l8 18H12z" className="fill-accent-default" />
      <path d="M36 24h16l-1 18H33zM68 24h16l3 18H69z" className="fill-surface-default" />
      <rect x="20" y="42" width="4" height="38" className="fill-text-tertiary" />
      <rect x="96" y="42" width="4" height="38" className="fill-text-tertiary" />
      <rect x="24" y="58" width="72" height="22" className="fill-status-warning-border" />
    </>
  ),
  numbers: (
    <>
      <rect width="120" height="90" className="fill-surface-canvas" />
      {['1', '2', '3'].map((numeral, index) => (
        <text
          key={numeral}
          x={28 + index * 32}
          y="58"
          textAnchor="middle"
          fontSize="38"
          fontWeight="700"
          className={index === 1 ? 'fill-accent-default' : 'fill-text-secondary'}
        >
          {numeral}
        </text>
      ))}
    </>
  ),
  badge: (
    <>
      <rect width="120" height="90" className="fill-accent-subtle" />
      <path d="M44 0l16 26L76 0" className="fill-none stroke-accent-default" strokeWidth="3" />
      <rect
        x="34"
        y="26"
        width="52"
        height="44"
        rx="4"
        className="fill-surface-default stroke-accent-default"
        strokeWidth="2"
      />
      <rect x="43" y="42" width="34" height="5" rx="2.5" className="fill-border-strong" />
      <rect x="43" y="53" width="22" height="5" rx="2.5" className="fill-border-default" />
    </>
  ),
  calendar: (
    <>
      <rect width="120" height="90" className="fill-surface-canvas" />
      <rect
        x="22"
        y="16"
        width="76"
        height="60"
        rx="3"
        className="fill-surface-default stroke-border-strong"
      />
      <rect x="22" y="16" width="76" height="13" rx="3" className="fill-accent-default" />
      {Array.from({ length: 21 }, (_, index) => (
        <rect
          key={index}
          x={28 + (index % 7) * 9.5}
          y={36 + Math.floor(index / 7) * 12}
          width="6"
          height="6"
          rx="1"
          className={index === 9 ? 'fill-accent-default' : 'fill-border-default'}
        />
      ))}
    </>
  ),
  people: (
    <>
      <rect width="120" height="90" className="fill-accent-border" />
      <g className="fill-accent-hover">
        <circle cx="36" cy="40" r="9" />
        <path d="M20 90c0-26 32-26 32 0z" />
        <circle cx="84" cy="40" r="9" />
        <path d="M68 90c0-26 32-26 32 0z" />
      </g>
      <g className="fill-accent-default">
        <circle cx="60" cy="32" r="11" />
        <path d="M40 90c0-34 40-34 40 0z" />
      </g>
    </>
  ),
};

/** An asset's picture, or its sound wave. Decorative: the name sits beside it. */
export function AssetThumb({
  asset,
  className,
}: {
  asset: AssetFixture | undefined;
  className?: string;
}) {
  if (!asset) {
    return (
      <span
        className={cn(
          'flex items-center justify-center border border-dashed border-status-danger-border bg-status-danger-bg text-status-danger-fg',
          className,
        )}
      >
        <Icon name="warning" size="toolbar" />
      </span>
    );
  }
  if (asset.type === 'Audio' || !asset.art) {
    return (
      <span
        className={cn(
          'flex items-center justify-center bg-surface-canvas text-accent-default',
          className,
        )}
      >
        <Icon name="audio" size="grid" />
      </span>
    );
  }
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox="0 0 120 90"
      preserveAspectRatio="xMidYMid slice"
      className={cn('block', className)}
    >
      {PICTURES[asset.art]}
    </svg>
  );
}
