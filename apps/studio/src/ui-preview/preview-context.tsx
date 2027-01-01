'use client';

import {
  createContext,
  useContext,
  useSyncExternalStore,
  type AnchorHTMLAttributes,
  type MouseEvent,
  type ReactNode,
} from 'react';
import type { LanguageFixture } from './fixtures';
import type { ScreenMeta } from './screens';

/** Everything about an address inside the prototype except its screen. */
export type Target = { state?: string; id?: string; lang?: string };

/**
 * Which of the two documented three-pane rules the shell follows. The handoff
 * gives both, so the prototype shows both and settles neither (PD-10).
 */
export type PaneRule = '1280' | '1560';

export type PreviewValue = {
  screen: ScreenMeta;
  state: string;
  id: string | null;
  /** The language in scope. Every language-level screen reads this one. */
  language: LanguageFixture;
  go: (path: string, target?: Target) => void;
  setState: (state: string) => void;
  /** Back to the screen as it was before a drawer or dialog opened. */
  closeOverlay: () => void;
  /** Says, in the prototype's own voice, what did not happen. */
  notify: (message: string) => void;
  /** `notBuilt('Creating a course')`: the usual form of that notice. */
  notBuilt: (doing: string) => void;
  /** False for a sample language with nothing in it yet. */
  hasContent: boolean;
  /** False below 900px, where the design is "read and review only". */
  canEdit: boolean;
  /** True from 1280px, where the sidebar docks. */
  isLarge: boolean;
  inspectorDocks: boolean;
};

export const PREVIEW_ROOT = '/ui-preview';

/** The language the sample content belongs to, so the address can leave it out. */
export const DEFAULT_LANGUAGE = 'arsl';

export const PreviewContext = createContext<PreviewValue | null>(null);

export function usePreview(): PreviewValue {
  const value = useContext(PreviewContext);
  if (!value) throw new Error('A prototype screen was rendered outside PreviewApp.');
  return value;
}

export function previewHref(path: string, target: Target = {}): string {
  const query = new URLSearchParams();
  if (target.lang && target.lang !== DEFAULT_LANGUAGE) query.set('lang', target.lang);
  if (target.id) query.set('id', target.id);
  if (target.state) query.set('state', target.state);
  const search = query.toString();
  return `${PREVIEW_ROOT}${path ? `/${path}` : ''}${search ? `?${search}` : ''}`;
}

export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const list = window.matchMedia?.(query);
      list?.addEventListener('change', onChange);
      return () => list?.removeEventListener('change', onChange);
    },
    () => window.matchMedia?.(query).matches ?? true,
    () => true,
  );
}

type PreviewLinkProps = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'> &
  Target & { to: string; children: ReactNode };

/** A real link, so it can be opened in a new tab, that moves without a reload. */
export function PreviewLink({ to, state, id, lang, onClick, children, ...rest }: PreviewLinkProps) {
  const { go, language } = usePreview();
  const target = { state, id, lang: lang ?? language.id };

  function handleClick(event: MouseEvent<HTMLAnchorElement>) {
    onClick?.(event);
    if (event.defaultPrevented || event.button !== 0) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    go(to, target);
  }

  return (
    <a {...rest} href={previewHref(to, target)} onClick={handleClick}>
      {children}
    </a>
  );
}
