'use client';

import { useEffect, useId, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { SyStateBlock } from '@sayva/design-system';
import { consumeOpenArrival, isOpenArrival, markOpenArrival } from './open-arrival';
import {
  CANT_READ_THE_LANGUAGES,
  MANAGE_LANGUAGES,
  OPENING_THE_PROJECT,
  RETRY,
  couldNotRead,
  errorHeading,
  errorLine,
  languagesHeading,
  languagesHref,
  languagesLine,
  type LanguagesSummary,
  type WorkspaceResult,
} from './workspace-entry-copy';

/**
 * The temporary pre-shell Workspace Entry, at `/workspace/{projectId}`.
 *
 * Canonical source: `Sayva Studio Screens.dc.html` §04.1 (specified-not-drawn),
 * with its planning-side text in docs/planning/phase-2-workspace-entry-design.md
 * and its recipe, `workspace-entry`, in the vendored inventory. Governed by
 * ADR-004 WS-05 and ADR-005 OP-01 to OP-08. It is replaced by the shell.
 *
 * One `main` landmark holding exactly one state: the resolved Project, its
 * loading state, or can't read. No banner, navigation or complementary
 * landmark, and no return control of any kind (WS-05): returning is by
 * navigating to `/`. Not here never reaches this component — the route
 * redirects first (F7).
 *
 * Focus on arrival follows §04.1's focus table. It moves only when Open
 * caused the arrival — told apart by the in-memory mark Open sets before it
 * navigates (`open-arrival`), since Back and Forward are client-side
 * navigations too; a successful Create sets the same mark (CO-2) — or when
 * the author's Retry succeeded:
 * - arrived from Open and resolved, or resolved after Retry: the h1;
 * - arrived from Open and can't read: Retry, by `SyStateBlock`'s own rule;
 * - a document load or a history navigation: nowhere.
 * The mark is read once, when this surface first renders, and cleared after
 * it commits. It is read in the state initializer rather than consumed there
 * because rendering may run twice; it is only read for this Project.
 *
 * Temporary boundaries of this slice, each a ruling rather than an
 * oversight:
 * - Retry has no loading state. `SyStateBlock`'s action has none to pass,
 *   and the frozen contract is not widened.
 * - Loading is `SyStateBlock`'s own two-bar skeleton, not §04.1's three
 *   lines, for the same reason.
 * - Loading has no tab title of its own — see `WorkspaceEntryLoading`.
 */
export function WorkspaceEntry({ result }: { result: WorkspaceResult }) {
  const { projectId } = useParams<{ projectId: string }>();
  const router = useRouter();
  const [arrivedFromOpen] = useState(() => isOpenArrival(projectId));
  const [retried, setRetried] = useState(false);
  const [retriedLanguages, setRetriedLanguages] = useState(false);

  useEffect(() => {
    consumeOpenArrival(projectId);
  }, [projectId]);

  function retry() {
    setRetried(true);
    router.refresh();
  }

  function retryLanguages() {
    setRetriedLanguages(true);
    router.refresh();
  }

  return result.status === 'opened' ? (
    <OpenedProject
      projectId={result.project.id}
      name={result.project.name}
      languages={result.languages}
      takeFocus={arrivedFromOpen || retried}
      retriedLanguages={retriedLanguages}
      onRetryLanguages={retryLanguages}
    />
  ) : (
    <CantOpenTheProject
      traceId={result.traceId}
      heading={errorHeading(result)}
      line={errorLine(result)}
      userCaused={arrivedFromOpen || retried || retriedLanguages}
      onRetry={retry}
    />
  );
}

/**
 * Resolved: the Project's name as the h1, then what it has in Languages as
 * screen-local text under it — §04.1 Decision 3, widened by ADR-004 WS-09 from
 * the zero-Language state to any number — and the link to where they are managed.
 *
 * Type tokens only, as §04.1 names them: `heading.lg` for the name, which is
 * plain text rather than mono and wraps rather than truncating; `heading.md`
 * and `body` for the Languages heading and line.
 *
 * The h1 is the arrival target (WE-A3): focusable from script through
 * `tabIndex={-1}`, which adds no Tab stop. It takes focus once it renders
 * when Open caused the arrival or the author's Retry succeeded; the global
 * focus-visible rule then shows the ring when that came from the keyboard.
 */
function OpenedProject({
  projectId,
  name,
  languages,
  takeFocus,
  retriedLanguages,
  onRetryLanguages,
}: {
  projectId: string;
  name: string;
  languages: LanguagesSummary;
  takeFocus: boolean;
  /** The author pressed the Languages' own Retry. */
  retriedLanguages: boolean;
  onRetryLanguages: () => void;
}) {
  const headingId = useId();
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (takeFocus) heading.current?.focus();
  }, [takeFocus]);

  // That Retry goes away when it succeeds, and the focus it had moves here.
  const counted = languages.status === 'counted';
  useEffect(() => {
    if (retriedLanguages && counted) heading.current?.focus();
  }, [counted, retriedLanguages]);

  return (
    <main aria-labelledby={headingId}>
      <h1 ref={heading} id={headingId} tabIndex={-1} className="text-heading-lg wrap-break-word">
        {name}
      </h1>
      <Languages summary={languages} retried={retriedLanguages} onRetry={onRetryLanguages} />
      {/* Nothing is read before the author asks for it. */}
      <Link
        href={languagesHref(projectId)}
        prefetch={false}
        className={LINK}
        onNavigate={() => markOpenArrival(languagesHref(projectId))}
      >
        {MANAGE_LANGUAGES}
      </Link>
    </main>
  );
}

/** Underlined as the design system's inline references are, at its hit-area sizes. */
const LINK =
  'inline-flex min-h-[var(--hit-min)] items-center text-body underline pointer-coarse:min-h-[var(--hit-touch)]';

/**
 * How many Languages the Project has. When one of them can't be read, no number
 * is given and the Project stays open: the error has its own Retry (T4), which
 * takes focus only when the author's own Retry failed again.
 */
function Languages({
  summary,
  retried,
  onRetry,
}: {
  summary: LanguagesSummary;
  retried: boolean;
  onRetry: () => void;
}) {
  if (summary.status === 'cant-read') {
    return (
      <SyStateBlock
        key={summary.traceId}
        state="error"
        size="panel"
        heading={CANT_READ_THE_LANGUAGES}
        description={couldNotRead(summary.location)}
        traceId={summary.traceId}
        userInitiated={retried}
        action={{ label: RETRY, onAction: onRetry }}
      />
    );
  }
  return (
    <>
      <h2 className="text-heading-md">{languagesHeading(summary.count)}</h2>
      <p className="text-body">{languagesLine(summary.count)}</p>
    </>
  );
}

/**
 * Can't read: `SyStateBlock`'s frozen error state at pane size, the main
 * landmark's sole content — §04.1 Decision 5.
 *
 * Its heading keeps the block's default h2 and this state has no h1 (WE-A2).
 * The landmark is named by an `aria-label` carrying the error heading's own
 * text, as approved: `SyStateBlock` keeps its heading id internal, so the
 * landmark cannot point at it, and the accessible name is the same either
 * way. No new string.
 *
 * Retry re-runs the resolution: `router.refresh()` renders the route again
 * on the server, which resolves the Project again. A failure that persists is
 * a new occurrence with a new trace ID; a Project that has become readable
 * replaces this state.
 *
 * Focus follows the frozen contract, as the Picker's error state does: the
 * action "receives focus on appearance only when the user's action caused
 * the state". The author's action is the Open that navigated here, or their
 * Retry; on a document load Retry does not take focus. Keyed by trace ID
 * because each occurrence is its own appearance — without the key the block
 * would update in place and never hand focus back.
 *
 * A folder this Studio can't use is the same state with its own heading and
 * line (ADR-005 OP-12). Nothing else is added to it (WS-05).
 *
 * The languages area shows it too, in the same words, when it is the Project that
 * can't be read (P9b).
 */
export function CantOpenTheProject({
  traceId,
  heading,
  line,
  userCaused,
  onRetry,
}: {
  traceId: string;
  heading: string;
  line: string;
  userCaused: boolean;
  onRetry: () => void;
}) {
  return (
    <main aria-label={heading}>
      <SyStateBlock
        key={traceId}
        state="error"
        size="pane"
        heading={heading}
        description={line}
        traceId={traceId}
        userInitiated={userCaused}
        action={{ label: RETRY, onAction: onRetry }}
      />
    </main>
  );
}

/**
 * Loading — shown while the resolution is pending on first paint, as the
 * route's loading boundary. `SyStateBlock`'s loading state at pane size,
 * named "Opening the project", inside a busy main landmark. No heading and
 * nothing focusable.
 *
 * Without §04.1's loading tab title, "Opening the project — Sayva Studio",
 * because no existing mechanism can show it. Next streams the route's
 * `generateMetadata` titles, so none exists until the resolution does; and
 * React leaves a `<title>` rendered inside a Suspense fallback out of the
 * server HTML. Recorded as an open item rather than solved by a new one.
 */
export function WorkspaceEntryLoading() {
  return (
    <main aria-busy="true">
      <SyStateBlock state="loading" size="pane" label={OPENING_THE_PROJECT} />
    </main>
  );
}
