'use client';

import { usePathname, useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { LANGUAGES } from './fixtures';
import {
  DEFAULT_LANGUAGE,
  PREVIEW_ROOT,
  PreviewContext,
  previewHref,
  useMediaQuery,
  type PaneRule,
  type PreviewValue,
  type Target,
} from './preview-context';
import { PreviewBar } from './preview-bar';
import { renderScreen } from './screens/render';
import { findScreen, SCREENS, type ScreenMeta } from './screens';

type Notice = { id: number; message: string };

/**
 * Only one sample language has content. Choosing another opens the screens the
 * way a new language would find them, instead of showing it someone else's.
 */
function firstState(screen: ScreenMeta | undefined, lang: string): string {
  const states = screen?.states ?? [];
  if (lang !== DEFAULT_LANGUAGE) {
    const bare = states.find(({ id }) => id === 'empty' || id === 'not-run');
    if (bare && screen?.area !== 'Languages' && screen?.area !== 'Assets') return bare.id;
    if (bare && screen?.path === 'language') return bare.id;
  }
  return states[0]?.id ?? 'default';
}

/**
 * The prototype's frame: it reads the address, picks the screen and provides
 * the few things every screen shares.
 *
 * Moving between screens and states only ever changes the address, through the
 * History API that the App Router tracks. No request is made and nothing is
 * stored, so a refresh always shows the same sample data again.
 */
export function PreviewApp() {
  const pathname = usePathname();
  const search = useSearchParams();
  const path = pathname.slice(PREVIEW_ROOT.length).replace(/^\//, '');
  const screen = findScreen(path);

  const lang = search.get('lang') ?? DEFAULT_LANGUAGE;
  const language = LANGUAGES.find((candidate) => candidate.id === lang) ?? LANGUAGES[0]!;

  const requested = search.get('state');
  const known = screen?.states.some((candidate) => candidate.id === requested);
  const state = known && requested ? requested : firstState(screen, language.id);
  const id = search.get('id');

  const canEdit = useMediaQuery('(min-width: 900px)');
  const isLarge = useMediaQuery('(min-width: 1280px)');
  // Not a breakpoint. 1560px is the width one of the two documented rules
  // gives, and it exists here only so the two can be compared (PD-10).
  const isPast1560 = useMediaQuery('(min-width: 1560px)');
  const [chosenRule, setPaneRule] = useState<PaneRule | null>(null);
  const paneRule = chosenRule ?? (search.get('panes') === '1560' ? '1560' : '1280');

  const [notice, setNotice] = useState<Notice | null>(null);
  const [barHidden, setBarHidden] = useState(false);
  const barVisible = !barHidden && search.get('bar') !== 'off';

  const value = useMemo<PreviewValue | null>(() => {
    if (!screen) return null;
    const move = (to: string, target?: Target) => {
      setNotice(null);
      window.history.pushState(null, '', previewHref(to, { lang: language.id, ...target }));
    };
    const notify = (message: string) =>
      setNotice((previous) => ({ id: (previous?.id ?? 0) + 1, message }));
    return {
      screen,
      state,
      id,
      language,
      go: move,
      setState: (next) =>
        move(screen.path, {
          // Choosing a state with content while an empty language is in scope
          // means the sample language, the only one that has any.
          lang: next === screen.states[0]?.id ? DEFAULT_LANGUAGE : language.id,
          id: id ?? undefined,
          state: next === screen.states[0]?.id ? undefined : next,
        }),
      closeOverlay: () => move(screen.path, { id: id ?? undefined }),
      notify,
      notBuilt: (doing) => notify(`${doing} isn’t built yet. Nothing was changed.`),
      hasContent: language.id === DEFAULT_LANGUAGE,
      canEdit,
      isLarge,
      inspectorDocks: paneRule === '1280' ? isLarge : isPast1560,
    };
  }, [screen, state, id, language, canEdit, isLarge, isPast1560, paneRule]);

  useEffect(() => {
    document.title = `${screen?.title ?? 'Not found'} — Sayva Studio UI prototype`;
  }, [screen]);

  // As after Open in the product: arriving by a link moves focus to the page
  // heading; a page load leaves it where the browser puts it.
  const stage = useRef<HTMLDivElement>(null);
  const address = `${path}?${id ?? ''}`;
  const lastAddress = useRef(address);
  useEffect(() => {
    if (lastAddress.current === address) return;
    lastAddress.current = address;
    stage.current?.querySelector<HTMLElement>('[data-page-heading]')?.focus();
  }, [address]);

  if (!value) return <UnknownScreen path={path} />;

  return (
    <PreviewContext.Provider value={value}>
      <div className="sy-preview flex h-dvh flex-col bg-surface-canvas text-body text-text-primary">
        {barVisible ? (
          <PreviewBar
            paneRule={paneRule}
            onPaneRule={setPaneRule}
            onHide={() => setBarHidden(true)}
          />
        ) : null}
        {/* Layout containment makes this box, not the window, the frame that
            fixed drawers and dialogs fill, so they never cover the bar. */}
        <div
          ref={stage}
          className="relative min-h-0 flex-1 overflow-hidden bg-surface-default [contain:layout]"
        >
          <div key={path} className="h-full">
            {renderScreen(screen!.path)}
          </div>
          <div role="status" className="absolute inset-x-0 bottom-0 z-20 flex justify-center">
            {notice ? (
              <NoticeCard key={notice.id} onDismiss={() => setNotice(null)}>
                {notice.message}
              </NoticeCard>
            ) : null}
          </div>
        </div>
        {barHidden ? (
          <button
            type="button"
            onClick={() => setBarHidden(false)}
            className="absolute start-200 bottom-200 z-30 rounded-sm bg-text-primary px-200 py-100 text-caption text-surface-default"
          >
            Show prototype bar
          </button>
        ) : null}
      </div>
    </PreviewContext.Provider>
  );
}

const NOTICE_LIFETIME_MS = 7000;

/** Deliberately not product styling: it speaks for the prototype, not Studio. */
function NoticeCard({ children, onDismiss }: { children: ReactNode; onDismiss: () => void }) {
  const dismiss = useRef(onDismiss);
  useEffect(() => {
    dismiss.current = onDismiss;
  });
  useEffect(() => {
    const timer = setTimeout(() => dismiss.current(), NOTICE_LIFETIME_MS);
    return () => clearTimeout(timer);
  }, []);

  return (
    <div className="m-400 flex max-w-xl items-start gap-300 rounded-md bg-text-primary px-400 py-300 text-surface-default shadow-elev-3">
      <p>
        <strong className="text-body-strong">Prototype.</strong> {children}
      </p>
      <button
        type="button"
        onClick={onDismiss}
        className="shrink-0 underline outline-offset-4 focus-visible:outline-surface-default"
      >
        Dismiss
      </button>
    </div>
  );
}

function UnknownScreen({ path }: { path: string }) {
  return (
    <main className="sy-preview flex flex-col gap-300 p-600 text-body">
      <h1 className="text-heading-lg">The prototype has no screen called “{path}”</h1>
      <p>Choose one of these {SCREENS.length} screens.</p>
      <ul className="flex flex-col gap-100">
        {SCREENS.map((screen) => (
          <li key={screen.path}>
            <a className="text-accent-default underline" href={previewHref(screen.path)}>
              {screen.title}
            </a>
          </li>
        ))}
      </ul>
    </main>
  );
}
