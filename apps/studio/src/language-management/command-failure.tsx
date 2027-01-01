'use client';

import type {
  ChangeLanguageStateResult,
  CreateLanguageResult,
  UpdateLanguageResult,
} from '@sayva/application';
import { SyStateBlock } from '@sayva/design-system';
import { couldNotRead, PARTLY_DELETED } from '../workspace-entry/workspace-entry-copy';
import { whyUnavailable } from '../workspace-unavailable-copy';
import { RETRY, UNSETTLED_COPY } from './language-copy';

type Failed = 'write-failed' | 'cant-read' | 'unavailable' | 'unfinished-deletion';
type AnyResult = CreateLanguageResult | UpdateLanguageResult | ChangeLanguageStateResult;

/** Nothing was written, for a reason that isn't a field's. */
export type CommandFailure = Extract<AnyResult, { status: Failed | 'unsettled-copy' }>;

/**
 * A command that failed, where it was pressed. Everything typed stays, and
 * `Retry` presses it again. It appears because of the author, so `Retry` takes
 * focus.
 */
export function CommandFailed({
  heading,
  failure,
  onRetry,
}: {
  heading: string;
  failure: CommandFailure;
  onRetry: () => void;
}) {
  // It isn't an error with a trace: the Projects page has the way out.
  if (failure.status === 'unsettled-copy') {
    return (
      <div role="alert" className="flex flex-col gap-100 text-body">
        <p className="text-body-strong">{heading}</p>
        <p>{UNSETTLED_COPY}</p>
      </div>
    );
  }
  return (
    <SyStateBlock
      key={failure.traceId}
      state="error"
      size="panel"
      className="wrap-anywhere"
      heading={heading}
      description={reasonOf(failure)}
      traceId={failure.traceId}
      userInitiated
      action={{ label: RETRY, onAction: onRetry }}
    />
  );
}

function reasonOf(failure: Extract<CommandFailure, { status: Failed }>): string {
  switch (failure.status) {
    case 'write-failed':
      return `Studio couldn’t write ${failure.location}.`;
    case 'cant-read':
      return couldNotRead(failure.location);
    case 'unavailable':
      return whyUnavailable(failure);
    case 'unfinished-deletion':
      return PARTLY_DELETED;
  }
}
