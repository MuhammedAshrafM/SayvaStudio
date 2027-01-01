'use client';

import { useEffect, useId, useState, useTransition, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import type {
  DismissCopyResult,
  KeepCopyResult,
  ProjectFinding,
  ProjectPickerView,
} from '@sayva/application';
import { SyButton, SyStateBlock } from '@sayva/design-system';
import { CANT_READ_THE_FOLDER, whyUnavailable } from '../workspace-unavailable-copy';
import { dismissCopyAction } from './dismiss-copy-action';
import { keepCopyAction } from './keep-copy-action';
import { focusNotice, isFocusLost, noticeAfter } from './notice-focus';

/**
 * What the author should know about the workspace — ADR-004 WS-07, as drawn in
 * the approved recovery design (P9c), frames R1 and R4 to R8.
 *
 * It comes after the Projects, or after whatever state replaces them: a
 * workspace whose list can't be read may be the one with something to say. On
 * page load it takes no focus and announces nothing.
 *
 * **Dismissing hides a notice and claims nothing** (ADR-006 WL-24). What was
 * dismissed is listed below, always, and says that the copy isn't confirmed.
 */

const HEADING = 'Needs your attention';
const dismissedHeading = (count: number) => `Dismissed notices (${count})`;

const FINISH = 'Review and finish…';
const FINISH_NARROW_REASON = 'Deleting a project needs a window at least 900px wide.';
const FINISH_UNSAFE_REASON = 'Studio can’t delete safely on this computer.';
const KEEP = 'Keep this copy';
const CANT_KEEP = 'Can’t keep this copy';
const KEEP_NARROW_REASON = 'Keeping a copy needs a window at least 900px wide.';
const KEEP_UNSAFE_REASON =
  'Keeping a copy is turned off because Studio can’t safely save your choice on this computer.';
const DISMISS = 'Dismiss';
const CANT_DISMISS = 'Can’t dismiss this notice';
const DISMISS_NARROW_REASON = 'Dismissing a notice needs a window at least 900px wide.';
const DISMISS_UNSAFE_REASON =
  'Dismissing a notice is turned off because Studio can’t safely save your choice on this computer.';
const NOTICE_DISMISSED = 'Notice dismissed. The copy still isn’t confirmed.';
const CHECK_AGAIN = 'Check again';
const NOTHING_CHANGED = 'Nothing has changed.';
const CANT_READ_THE_RECORDS = 'Can’t read the recovery records';
const RETRY = 'Retry';

type Finding<Kind extends ProjectFinding['kind']> = Extract<ProjectFinding, { kind: Kind }>;
type DeletionUnavailable = ProjectPickerView['deletionUnavailable'];
type WritingUnavailable = ProjectPickerView['writingUnavailable'];

/** Opens the dialog that finishes a deletion, from the button that was pressed. */
export type OpenFinish = (operationId: string, name: string, opener: HTMLElement) => void;

/**
 * A look at the folder that a notice asked for: what was shown then, and, once
 * it arrives, what answered it. The next look after that is somebody else's.
 */
type Scan = {
  readonly key: string;
  readonly reason: 'checked' | 'kept' | 'dismissed';
  readonly nextNotice: string | null;
  readonly on: readonly ProjectFinding[];
  readonly answer?: readonly ProjectFinding[];
};

export function ProjectFindings({
  findings,
  deletionUnavailable,
  writingUnavailable,
  onFinish,
  announce,
}: {
  findings: readonly ProjectFinding[];
  deletionUnavailable: DeletionUnavailable;
  /** Why no notice can be answered, which Studio writes down, or `null`. */
  writingUnavailable: WritingUnavailable;
  onFinish: OpenFinish;
  announce: (says: string) => void;
}) {
  const router = useRouter();
  const headingId = useId();
  const [scanning, startScan] = useTransition();
  const [scan, setScan] = useState<Scan | null>(null);
  // Adjusted while rendering, as React prescribes for state that follows a prop.
  if (scan && findings !== scan.on && findings !== scan.answer) {
    setScan(scan.answer ? null : { ...scan, answer: findings });
  }
  const answered = scan?.answer === findings ? scan : null;

  // A notice that went away took its button with it.
  useEffect(() => {
    if (!answered) return;
    if (isFocusLost(document.activeElement)) focusNotice(answered.nextNotice);
    if (answered.reason === 'dismissed') announce(NOTICE_DISMISSED);
  }, [announce, answered]);

  function lookAgain(key: string, reason: Scan['reason']) {
    setScan({ key, reason, nextNotice: noticeAfter(key), on: findings });
    startScan(() => router.refresh());
  }

  const show = (finding: Exclude<ProjectFinding, Finding<'recovery-unreadable'>>) => {
    const key = keyOf(finding);
    const isAbout = scan?.key === key && scan.reason === 'checked';
    return (
      <Notice
        key={key}
        id={key}
        finding={finding}
        deletionUnavailable={deletionUnavailable}
        writingUnavailable={writingUnavailable}
        checking={scanning && isAbout}
        unchanged={isAbout && answered !== null && fingerprint(scan.on) === fingerprint(findings)}
        onCheck={() => lookAgain(key, 'checked')}
        onDone={(reason) => lookAgain(key, reason)}
        onFinish={onFinish}
      />
    );
  };

  const notices = findings.filter((finding) => finding.kind !== 'recovery-unreadable');
  const unreadable = findings.find((finding) => finding.kind === 'recovery-unreadable');
  const open = notices.filter((finding) => !isDismissed(finding));
  const dismissed = notices.filter(isDismissed);

  return (
    <>
      {open.length > 0 || unreadable ? (
        <section aria-labelledby={headingId} className="mt-600 flex flex-col gap-300">
          <h2 id={headingId} data-notices-heading tabIndex={-1} className="text-heading-md">
            {HEADING}
          </h2>
          {unreadable ? (
            <RecordsUnreadable
              finding={unreadable}
              retried={answered?.key === unreadable.kind}
              onRetry={() => lookAgain(unreadable.kind, 'checked')}
            />
          ) : null}
          {open.length > 0 ? <Notices>{open.map(show)}</Notices> : null}
        </section>
      ) : null}
      {dismissed.length > 0 ? (
        <details className="mt-600">
          <summary data-dismissed-notices className="text-body-strong">
            {dismissedHeading(dismissed.length)}
          </summary>
          <div className="mt-300">
            <Notices>{dismissed.map(show)}</Notices>
          </div>
        </details>
      ) : null}
    </>
  );
}

const isDismissed = (finding: ProjectFinding) =>
  finding.kind === 'uncertain-copy' && finding.dismissed;

/** Equal text means that a second look found the same. A new trace isn't news. */
const fingerprint = (findings: readonly ProjectFinding[]) =>
  JSON.stringify(findings, (key, value: unknown) => (key === 'traceId' ? undefined : value));

/** Names a notice, in its `data-notice` and for whoever moves focus to it. */
export function keyOf(finding: ProjectFinding): string {
  switch (finding.kind) {
    case 'uncertain-copy':
    case 'changed-copy':
    case 'unfinished-deletion':
      return finding.operationId;
    case 'unreadable-project':
    case 'unidentified-record':
    case 'linked-entry':
      return `${finding.kind} ${finding.entry.displayText}`;
    case 'unclassified-files':
    case 'recovery-unreadable':
      return finding.kind;
  }
}

const Notices = ({ children }: { children: ReactNode }) => (
  <ul className="divide-y divide-border-default border border-border-default">{children}</ul>
);

/** R5: nothing that needs the records works until they can be read. */
function RecordsUnreadable({
  finding: { location, traceId },
  retried,
  onRetry,
}: {
  finding: Finding<'recovery-unreadable'>;
  retried: boolean;
  onRetry: () => void;
}) {
  return (
    <SyStateBlock
      key={traceId}
      state="error"
      size="panel"
      headingLevel={3}
      className="wrap-anywhere"
      heading={CANT_READ_THE_RECORDS}
      description={`Studio couldn’t read ${location}. Until it can, no project can be duplicated or deleted, and no languages can be shown or changed.`}
      traceId={traceId}
      userInitiated={retried}
      action={{ label: RETRY, onAction: onRetry }}
    />
  );
}

/** One notice: its title, what it means, and the buttons that apply to it. */
function Notice({
  id,
  finding,
  deletionUnavailable,
  writingUnavailable,
  checking,
  unchanged,
  onCheck,
  onDone,
  onFinish,
}: {
  id: string;
  finding: Exclude<ProjectFinding, Finding<'recovery-unreadable'>>;
  deletionUnavailable: DeletionUnavailable;
  writingUnavailable: WritingUnavailable;
  checking: boolean;
  /** The last look found the same as before. */
  unchanged: boolean;
  onCheck: () => void;
  onDone: (reason: 'kept' | 'dismissed') => void;
  onFinish: OpenFinish;
}) {
  const titleId = useId();
  const { title, says } = describe(finding);
  const check = (
    <SyButton variant="secondary" loading={checking} onClick={onCheck}>
      {CHECK_AGAIN}
    </SyButton>
  );

  return (
    <li data-notice={id} className="wrap-anywhere">
      {/* The group's name tells buttons with the same words apart. */}
      <div
        role="group"
        aria-labelledby={titleId}
        className="flex items-start justify-between gap-300 p-300 max-md:flex-col"
      >
        <div className="min-w-0 flex-1">
          <h3 id={titleId} className="text-body-strong">
            {title}
          </h3>
          <div className="text-body text-text-secondary">{says}</div>
          <p role="status" className="text-body">
            {unchanged ? NOTHING_CHANGED : null}
          </p>
        </div>
        <div className="flex flex-wrap items-start gap-200">{actions()}</div>
      </div>
    </li>
  );

  function actions(): ReactNode {
    switch (finding.kind) {
      case 'unfinished-deletion': {
        const { operationId, name, languages } = finding;
        // Without its record, or without what is left, there is nothing to confirm.
        if (name === null || languages === null) return check;
        return (
          <FinishAction
            unavailable={deletionUnavailable}
            onPress={(opener) => onFinish(operationId, name, opener)}
          />
        );
      }
      case 'changed-copy':
        return finding.canKeep ? (
          <NoticeCommand
            label={KEEP}
            variant="secondary"
            writingUnavailable={writingUnavailable}
            narrowReason={KEEP_NARROW_REASON}
            unsafeReason={KEEP_UNSAFE_REASON}
            failed={CANT_KEEP}
            run={() => keepCopyAction(finding.operationId)}
            onDone={() => onDone('kept')}
          />
        ) : (
          check
        );
      case 'uncertain-copy':
        return (
          <>
            {check}
            {finding.dismissed ? null : (
              <NoticeCommand
                label={DISMISS}
                variant="ghost"
                writingUnavailable={writingUnavailable}
                narrowReason={DISMISS_NARROW_REASON}
                unsafeReason={DISMISS_UNSAFE_REASON}
                failed={CANT_DISMISS}
                run={() => dismissCopyAction(finding.operationId)}
                onDone={() => onDone('dismissed')}
              />
            )}
          </>
        );
      default:
        return check;
    }
  }
}

/** The approved wording of every notice (C5). */
function describe(finding: Exclude<ProjectFinding, Finding<'recovery-unreadable'>>): {
  title: string;
  says: ReactNode;
} {
  switch (finding.kind) {
    case 'unfinished-deletion':
      return describeDeletion(finding);
    case 'uncertain-copy':
      return {
        title: `${copyNamed(finding.name)} may have been made`,
        says: finding.dismissed
          ? 'You dismissed this notice. Studio still can’t confirm the copy, and asks before copying that project again.'
          : 'Studio can’t confirm it, and asks before copying that project again. If the copy is in the list above, open it to check.',
      };
    case 'changed-copy':
      return {
        title: `${copyNamed(finding.name)} isn’t what Studio wrote`,
        says: finding.canKeep
          ? 'Something changed it. It can’t be duplicated until you keep it.'
          : 'Something changed it. It can’t be duplicated, and it doesn’t open as a project.',
      };
    // T29.
    case 'unreadable-project':
      return {
        title: `Studio can’t read this file: ${finding.entry.displayText}.`,
        says: (
          <>
            <p>
              Studio can’t read this project file. Make a backup before repairing or moving it
              outside the Projects folder. Then select {CHECK_AGAIN}. Other readable projects remain
              available.
            </p>
            <p className="text-caption text-text-tertiary">
              Trace ID <span className="text-mono">{finding.traceId}</span>
            </p>
          </>
        ),
      };
    case 'unidentified-record':
      return {
        title: `Studio can’t identify “${finding.entry.displayText}”`,
        says: 'It is in the recovery folder. No project can be duplicated until it is moved somewhere else.',
      };
    case 'linked-entry':
      return {
        title: `“${finding.entry.displayText}” is a link`,
        says: 'It is in the projects folder. Studio doesn’t follow links.',
      };
    case 'unclassified-files':
      return describeFiles(finding);
  }
}

const copyNamed = (name: string | null) => (name === null ? 'A copy' : `The copy “${name}”`);

function describeDeletion({ name, projectId, languages }: Finding<'unfinished-deletion'>) {
  if (name !== null && languages !== null) {
    const { gone, of } = languages;
    const deleted = `${gone} of ${of} ${of === 1 ? 'language' : 'languages'} ${gone === 1 ? 'was' : 'were'} deleted.`;
    return {
      title: `Deleting “${name}” stopped before it was done`,
      says: `${deleted} The project can’t be used until this is finished.`,
    };
  }
  const where = `The project can’t be used. The names of its files in the projects folder begin with ${projectId}. Other projects aren’t affected.`;
  return name === null
    ? {
        title: 'Deleting a project stopped, and its record is damaged',
        says: `Studio can’t tell what you agreed to delete, so it can’t finish this. ${where}`,
      }
    : {
        title: `Deleting “${name}” stopped before it was done`,
        says: `Studio can’t read what is left of it, so it can’t finish this yet. ${where}`,
      };
}

function describeFiles({ entries, more, blocks }: Finding<'unclassified-files'>) {
  const count = entries.length + more;
  const [files, they, them] =
    count === 1 ? ['1 file', 'It is', 'it'] : [`${count} files`, 'They are', 'them'];
  return {
    title: `${files} that Studio doesn’t recognise`,
    says: (
      <>
        <p>
          {they} in the projects folder. Studio never deletes {them}. Look at {them} yourself, then
          move or remove {them} there.
        </p>
        <ul className="text-mono">
          {entries.map(({ displayText }, index) => (
            <li key={index}>{displayText}</li>
          ))}
          {more > 0 ? <li>and {more} more</li> : null}
        </ul>
        {blocks.length > 0 ? (
          <p>
            Because of {them}, {blocks.map((name) => `“${name}”`).join(', ')} can’t be deleted or
            duplicated.
          </p>
        ) : null}
      </>
    ),
  };
}

/** Finishing a deletion: disabled at every width where it can't be safe (T21, R6). */
function FinishAction({
  unavailable,
  onPress,
}: {
  unavailable: DeletionUnavailable;
  onPress: (opener: HTMLElement) => void;
}) {
  return unavailable ? (
    <DisabledWithReason label={FINISH} variant="secondary" reason={FINISH_UNSAFE_REASON} />
  ) : (
    <>
      <SyButton
        className="max-md:hidden"
        variant="secondary"
        onClick={(event) => onPress(event.currentTarget)}
      >
        {FINISH}
      </SyButton>
      <div className="md:hidden">
        <DisabledWithReason label={FINISH} variant="secondary" reason={FINISH_NARROW_REASON} />
      </div>
    </>
  );
}

/**
 * Keeping and dismissing write a note, so both need what writing needs (WL-09).
 * Only what makes that unsafe is said about each of them (T21).
 */
function whyOff(unavailable: NonNullable<WritingUnavailable>, unsafeReason: string): string {
  switch (unavailable) {
    case 'component':
      return 'This is turned off because Studio’s required Windows component couldn’t start.';
    case 'platform':
      return unsafeReason;
    // There is a list error above. A folder that can't be used has no notices.
    case 'workspace':
      return CANT_READ_THE_FOLDER;
  }
}

type CommandVariant = 'secondary' | 'ghost';

/** `SyButton` gives the reason to assistive technology, and the screen shows it. */
function DisabledWithReason({
  label,
  variant,
  reason,
}: {
  label: string;
  variant: CommandVariant;
  reason: string;
}) {
  return (
    <div>
      <SyButton variant={variant} disabled disabledReason={reason}>
        {label}
      </SyButton>
      <p aria-hidden="true" className="text-caption text-text-tertiary">
        {reason}
      </p>
    </div>
  );
}

/** Keep or Dismiss, in both of the forms that the Picker gives a command (§8). */
function NoticeCommand({
  label,
  variant,
  writingUnavailable,
  narrowReason,
  unsafeReason,
  failed,
  run,
  onDone,
}: {
  label: string;
  variant: CommandVariant;
  writingUnavailable: WritingUnavailable;
  narrowReason: string;
  /** Why it is off where no note can be stored safely. */
  unsafeReason: string;
  /** The heading when it couldn't be written down. */
  failed: string;
  run: () => Promise<KeepCopyResult | DismissCopyResult>;
  /** It was done, or there is nothing to do any more: the list is out of date. */
  onDone: () => void;
}) {
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState<{ traceId: string; detail: string } | null>(null);

  async function press() {
    if (pending) return;
    setPending(true);
    let result: KeepCopyResult | DismissCopyResult;
    try {
      result = await run();
    } finally {
      setPending(false);
    }
    if (result.status === 'keep-failed' || result.status === 'dismiss-failed') {
      setFailure({ traceId: result.traceId, detail: result.location });
    } else if (result.status === 'unsafe-here') {
      setFailure({ traceId: result.traceId, detail: unsafeReason });
    } else if (result.status === 'unavailable') {
      setFailure({ traceId: result.traceId, detail: whyUnavailable(result) });
    } else {
      setFailure(null);
      onDone();
    }
  }

  if (writingUnavailable) {
    const reason = whyOff(writingUnavailable, unsafeReason);
    return <DisabledWithReason label={label} variant={variant} reason={reason} />;
  }
  if (failure) {
    return (
      <SyStateBlock
        key={failure.traceId}
        state="error"
        size="panel"
        headingLevel={4}
        heading={failed}
        description={failure.detail}
        traceId={failure.traceId}
        userInitiated
        action={{ label: RETRY, onAction: () => void press() }}
      />
    );
  }
  return (
    <>
      <SyButton
        className="max-md:hidden"
        variant={variant}
        loading={pending}
        onClick={() => void press()}
      >
        {label}
      </SyButton>
      <div className="md:hidden">
        <DisabledWithReason label={label} variant={variant} reason={narrowReason} />
      </div>
    </>
  );
}
