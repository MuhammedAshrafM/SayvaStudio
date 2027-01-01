'use client';

import { useEffect } from 'react';

/**
 * Has the browser ask before the page is left with unsaved changes — P17b,
 * ADR-006 WL-23. It covers closing the tab, reloading, and going to another site
 * or typed address. The words of the question are the browser's own.
 *
 * It doesn't cover links inside Studio: those ask with Studio's own dialog. Nor
 * Back and Forward inside Studio, which nothing can stop: the tab keeps the draft.
 */
export function useUnsavedChangesWarning(hasUnsavedChanges: boolean): void {
  useEffect(() => {
    if (!hasUnsavedChanges) return;
    const ask = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', ask);
    return () => window.removeEventListener('beforeunload', ask);
  }, [hasUnsavedChanges]);
}
