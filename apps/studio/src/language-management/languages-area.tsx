'use client';

import { useCallback, useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { LanguageOwner, LanguageView } from '@sayva/application';
import { SyButton, SyStateBlock, SyStatusBadge } from '@sayva/design-system';
import {
  consumeOpenArrival,
  isOpenArrival,
  markOpenArrival,
} from '../workspace-entry/open-arrival';
import { CANT_READ_THE_LANGUAGES } from '../workspace-entry/workspace-entry-copy';
import { LOADING_LANGUAGES, RETRY, unreadable } from './language-copy';

/**
 * What the pages of the languages area share — ADR-004 WS-09, the approved
 * design (P9b). One `main`, a heading, and a link up. No rail, no sidebar, and no
 * way back to Projects (WS-05).
 */

/**
 * Where focus goes when a page of the area appears: to its heading after a link
 * or a successful Retry, and nowhere after a page load, Back or Forward. The
 * mark is the Workspace Entry's own (`open-arrival`).
 */
export function useArrival(
  place: string,
  /** What the page says under its heading, or `null` while it has no heading. */
  says: string | null,
) {
  const router = useRouter();
  const heading = useRef<HTMLHeadingElement>(null);
  const [arrivedByLink] = useState(() => isOpenArrival(place));
  const [retried, setRetried] = useState(false);
  const isAuthors = arrivedByLink || retried;

  useEffect(() => {
    consumeOpenArrival(place);
  }, [place]);
  useEffect(() => {
    if (says !== null && isAuthors) heading.current?.focus();
  }, [isAuthors, says]);

  const retry = useCallback(() => {
    setRetried(true);
    router.refresh();
  }, [router]);
  return { heading, isAuthors, retry };
}

const LINK =
  'inline-flex min-h-[var(--hit-min)] items-center text-accent-default underline underline-offset-4 wrap-anywhere pointer-coarse:min-h-[var(--hit-touch)]';

/**
 * A link to another page of Studio. `beforeLeaving` may keep the author here, and
 * then takes over. A click that opens another tab leaves nothing, so it isn't
 * asked about.
 */
export function AreaLink({
  href,
  arrivesAt = href,
  className = 'text-body',
  beforeLeaving,
  children,
}: {
  href: string;
  /** What the page it leads to calls itself, when that isn't its path. */
  arrivesAt?: string;
  className?: string;
  beforeLeaving?: (href: string) => 'stay' | 'leave';
  children: ReactNode;
}) {
  return (
    // Nothing is read before the author asks for it.
    <Link
      href={href}
      prefetch={false}
      className={`${LINK} ${className}`}
      onNavigate={(event) => {
        if (beforeLeaving?.(href) === 'stay') event.preventDefault();
        else markOpenArrival(arrivesAt);
      }}
    >
      {children}
    </Link>
  );
}

/** Up to the Workspace Entry, by the Project's name. Not a way back to Projects (B3, WS-05). */
export const ProjectLink = ({ project: { id, name } }: { project: LanguageOwner }) => (
  <AreaLink href={`/workspace/${encodeURIComponent(id)}`} arrivesAt={id}>
    {name}
  </AreaLink>
);

const PAGE = 'flex flex-col gap-400 p-600 max-md:p-400';

/** A page: the link up, the heading, what belongs to it, and the content. */
export function AreaPage({
  headingRef,
  up,
  title,
  badge,
  meta,
  action,
  children,
}: {
  headingRef?: RefObject<HTMLHeadingElement | null>;
  up: ReactNode;
  title: ReactNode;
  badge?: ReactNode;
  meta?: ReactNode;
  action?: ReactNode;
  children?: ReactNode;
}) {
  const headingId = 'languages-area-heading';
  return (
    <main aria-labelledby={headingId} className={PAGE}>
      <header className="flex flex-wrap items-end justify-between gap-300">
        <div className="flex min-w-0 flex-col items-start gap-100">
          {up}
          <div className="flex flex-wrap items-center gap-300">
            <h1
              ref={headingRef}
              id={headingId}
              tabIndex={-1}
              className="text-heading-lg wrap-anywhere"
            >
              {title}
            </h1>
            {badge}
          </div>
          {meta ? <p className="text-body text-text-secondary">{meta}</p> : null}
        </div>
        {action}
      </header>
      {children}
    </main>
  );
}

/** One Language can't be read, so none is shown (T4) — L4. */
export function LanguagesUnreadable({
  location,
  traceId,
  isAuthors,
  onRetry,
}: {
  location: string;
  traceId: string;
  /** The author's own link or Retry led here, so Retry takes focus. */
  isAuthors: boolean;
  onRetry: () => void;
}) {
  return (
    <SyStateBlock
      key={traceId}
      state="error"
      className="wrap-anywhere"
      heading={CANT_READ_THE_LANGUAGES}
      description={unreadable(location)}
      traceId={traceId}
      userInitiated={isAuthors}
      action={{ label: RETRY, onAction: onRetry }}
    />
  );
}

export function LanguagesLoading() {
  return (
    <main aria-busy="true" className={PAGE}>
      <SyStateBlock state="loading" label={LOADING_LANGUAGES} />
    </main>
  );
}

type LanguageState = LanguageView['state'];

const LOOK = {
  Draft: { tone: 'neutral', glyph: '○' },
  Active: { tone: 'success', glyph: '●' },
  Archived: { tone: 'neutral', glyph: '▣' },
} as const satisfies Record<LanguageState, object>;

/** The state, always by its word. */
export const StateBadge = ({ state }: { state: LanguageState }) => (
  <SyStatusBadge label={state} {...LOOK[state]} />
);

/** A button that can't be used now, and why, for everybody. */
export function UnavailableButton({
  label,
  reason,
  variant,
}: {
  label: string;
  reason: string;
  variant?: 'secondary';
}) {
  return (
    <div className="flex flex-col items-start gap-100">
      <SyButton variant={variant} disabled disabledReason={reason}>
        {label}
      </SyButton>
      {/* `SyButton` gives it to assistive technology. */}
      <p aria-hidden="true" className="text-caption text-text-tertiary">
        {reason}
      </p>
    </div>
  );
}
