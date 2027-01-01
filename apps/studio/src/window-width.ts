'use client';

import { useSyncExternalStore } from 'react';

/**
 * Whether the window is at `bp.md` or wider, which is where Studio can be edited
 * with. Layout follows the width by itself, through `md:` and `max-md:`. This is
 * for what CSS can't do: whether a field can be typed in, and where focus goes.
 */
const EDITING_WIDTH = '(min-width: 900px)';

export const isWide = (): boolean => window.matchMedia?.(EDITING_WIDTH).matches ?? true;

/** The same, followed while the window changes. The server renders the wide form. */
export const useIsWide = (): boolean => useSyncExternalStore(subscribe, isWide, () => true);

function subscribe(onChange: () => void): () => void {
  const width = window.matchMedia?.(EDITING_WIDTH);
  width?.addEventListener('change', onChange);
  return () => width?.removeEventListener('change', onChange);
}
