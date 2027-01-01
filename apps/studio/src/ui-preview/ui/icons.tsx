import type { ReactNode } from 'react';
import { cn } from './cn';

/**
 * A small outline set drawn for the prototype at the approved 1.5px stroke.
 * The product's icon set is not chosen (D6); these stand in for it.
 */
const PATHS = {
  languages: <path d="M3 4.5h9v6H7.5L5 13v-2.5H3zM14.5 8H17v6h-2v2.5L12.5 14H9.5v-1" />,
  content: <path d="M4 3.5h8.5L16 7v9.5H4zM12.5 3.5V7H16M6.5 10h7M6.5 13h5" />,
  assets: <path d="M3.5 4.5h13v11h-13zM3.5 13l3.5-3.5 3 3 2.5-2.5 4 4M12.5 7.5h.01" />,
  validate: <path d="M10 3l6 2v5c0 3.5-2.5 6-6 7-3.5-1-6-3.5-6-7V5zM7.5 10l2 2 3.5-4" />,
  packs: <path d="M10 3l6.5 3.500v7L10 17l-6.5-3.500v-7zM3.5 6.500L10 10l6.5-3.500M10 10v7" />,
  transfer: <path d="M6.5 16V4M3.5 7l3-3 3 3M13.5 4v12M10.5 13l3 3 3-3" />,
  'chevron-down': <path d="M6 8l4 4 4-4" />,
  'chevron-right': <path d="M8 6l4 4-4 4" />,
  up: <path d="M10 16V5M6 9l4-4 4 4" />,
  down: <path d="M10 4v11M6 11l4 4 4-4" />,
  more: <path d="M5 10h.01M10 10h.01M15 10h.01" strokeWidth="2.5" />,
  plus: <path d="M10 4.500v11M4.5 10h11" />,
  close: <path d="M5.5 5.500l9 9M14.5 5.500l-9 9" />,
  search: <path d="M9 4a5 5 0 1 1 0 10A5 5 0 0 1 9 4zM12.7 12.700L16.5 16.5" />,
  check: <path d="M4.5 10.500l3.5 3.5 7.5-8" />,
  warning: <path d="M10 3.500l7 12.500H3zM10 8.500v3.500M10 14h.01" />,
  error: <path d="M10 3a7 7 0 1 1 0 14 7 7 0 0 1 0-14zM10 6.500v4.500M10 13.500h.01" />,
  image: <path d="M3.5 4.500h13v11h-13zM3.5 13l3.5-3.5 3 3 2.5-2.5 4 4" />,
  audio: <path d="M4 8.500v3M7 6v8M10 4v12M13 7v6M16 8.500v3" />,
  tip: <path d="M7.5 13.500c0-1.5-2-2.5-2-5a4.5 4.5 0 0 1 9 0c0 2.5-2 3.5-2 5zM8 16.500h4" />,
  signs: <path d="M4 4.500h12M4 8.500h12M4 12.500h7M4 16h5" />,
  exercise: (
    <path d="M10 3a7 7 0 1 1 0 14 7 7 0 0 1 0-14zM8 8.300c0-2.6 4-2.6 4 0 0 1.5-2 1.5-2 3M10 13.800h.01" />
  ),
  grid: <path d="M4 4h5v5H4zM11 4h5v5h-5zM4 11h5v5H4zM11 11h5v5h-5z" />,
  list: <path d="M4 5.500h12M4 10h12M4 14.500h12" />,
  play: <path d="M7 5l8 5-8 5z" />,
  menu: <path d="M3.5 6h13M3.5 10h13M3.5 14h13" />,
  panel: <path d="M3.5 4.500h13v11h-13zM12 4.500v11" />,
  file: <path d="M5 3h6.500L15 6.500V17H5zM11.5 3v3.500H15" />,
  lock: <path d="M5 9h10v7.500H5zM7 9V6.500a3 3 0 0 1 6 0V9" />,
} satisfies Record<string, ReactNode>;

export type IconName = keyof typeof PATHS;

export function Icon({
  name,
  size = 'dense',
  className,
}: {
  name: IconName;
  size?: 'dense' | 'toolbar' | 'grid';
  className?: string;
}) {
  const box = {
    dense: 'size-[var(--icon-dense)]',
    toolbar: 'size-[var(--icon-toolbar)]',
    grid: 'size-[var(--icon-grid)]',
  }[size];
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={cn('shrink-0', box, className)}
    >
      {PATHS[name]}
    </svg>
  );
}
