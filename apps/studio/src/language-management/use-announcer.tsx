'use client';

import { useCallback, useEffect, useState, type ReactNode } from 'react';

/**
 * How long an announcement stays before it is cleared, as on the Picker: a
 * screen reader takes the words when they change, and browsing the page later
 * finds nothing stale.
 */
const LIFETIME_MS = 2000;

export type Announce = (says: string, how?: 'polite' | 'assertive') => void;

type Said = { readonly occurrence: number; readonly says: string; readonly isAlert: boolean };

/** What a screen reader is told, and the two regions, which the page always renders. */
export function useAnnouncer(): readonly [ReactNode, Announce] {
  const [said, setSaid] = useState<Said | null>(null);

  const announce = useCallback<Announce>((says, how = 'polite') => {
    setSaid((last) => ({
      occurrence: (last?.occurrence ?? 0) + 1,
      says,
      isAlert: how === 'assertive',
    }));
  }, []);

  useEffect(() => {
    if (!said) return;
    const clear = setTimeout(() => setSaid(null), LIFETIME_MS);
    return () => clearTimeout(clear);
  }, [said]);

  // Each occurrence is a new node, so the same words are announced again.
  const words = said ? <span key={said.occurrence}>{said.says}</span> : null;
  return [
    <div key="announcements" className="sr-only">
      <div aria-live="polite">{said?.isAlert ? null : words}</div>
      <div aria-live="assertive">{said?.isAlert ? words : null}</div>
    </div>,
    announce,
  ];
}
