'use client';

import { useSyncExternalStore } from 'react';

/**
 * What an author typed and hasn't saved, kept for as long as the tab is open —
 * requirement 1 of the approved design (P9b), ADR-006 WL-23.
 *
 * Next.js gives no way to stop Back or Forward, and takes the page away. So
 * nothing asks, and nothing is lost: the draft is here when the page comes back.
 *
 * It is held in memory, and copied to `sessionStorage` so that a reload finds it.
 * A browser that refuses to store it costs only that copy. What is read from
 * there was written by some page of Studio, maybe an older one, so it is checked.
 */
export type DraftStore<T> = {
  read(id: string): T | null;
  /** `null` ends the draft. */
  keep(id: string, draft: T | null): void;
  subscribe(onChange: () => void): () => void;
};

export function createDraftStore<T>(
  name: string,
  /** The draft, or `null` when it isn't one, or changes nothing any more. */
  parse: (value: unknown) => T | null,
): DraftStore<T> {
  const drafts = new Map<string, T | null>();
  const listeners = new Set<() => void>();
  const place = (id: string) => `sayva.${name}.${id}`;

  return {
    read(id) {
      if (!drafts.has(id)) drafts.set(id, load(place(id), parse));
      return drafts.get(id) ?? null;
    },
    keep(id, draft) {
      drafts.set(id, draft);
      store(place(id), draft);
      listeners.forEach((listener) => listener());
    },
    subscribe(onChange) {
      listeners.add(onChange);
      return () => listeners.delete(onChange);
    },
  };
}

/** The kept draft, or `null`. The server has none, so it appears after hydration. */
export function useKept<T>(store: DraftStore<T>, id: string): T | null {
  return useSyncExternalStore(
    store.subscribe,
    () => store.read(id),
    () => null,
  );
}

function load<T>(place: string, parse: (value: unknown) => T | null): T | null {
  try {
    const kept = window.sessionStorage.getItem(place);
    return kept === null ? null : parse(JSON.parse(kept));
  } catch {
    // Not readable, or not JSON: there is no draft.
    return null;
  }
}

function store(place: string, draft: unknown): void {
  try {
    if (draft === null) window.sessionStorage.removeItem(place);
    else window.sessionStorage.setItem(place, JSON.stringify(draft));
  } catch {
    // Refused or full. The draft stays in memory, which Back and Forward need.
  }
}
