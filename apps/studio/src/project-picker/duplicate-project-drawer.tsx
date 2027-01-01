'use client';

import { useEffect, useRef, useState, useTransition, type RefObject } from 'react';
import { useRouter } from 'next/navigation';
import type { DuplicateBlockedReason, DuplicateProjectResult, Leftovers } from '@sayva/application';
import { SyButton, SyDrawer, SyField, SyStateBlock } from '@sayva/design-system';
import { newOperationId } from '../operation-id';
import {
  LANGUAGES_CANT_BE_COPIED,
  PROJECTS_CANT_BE_COPIED,
  whyUnavailable,
} from '../workspace-unavailable-copy';
import { confirmDuplicateAction } from './confirm-duplicate-action';
import { duplicateProjectAction } from './duplicate-project-action';

/**
 * The Duplicate drawer — Screens §04 §7, as closed by the Duplicate closure
 * (D1–D10).
 *
 * The same surface as Create — `SyDrawer`, `SyField`, `SyButton` and
 * `SyStateBlock`, and nothing else — with its own copy and its own outcome.
 * The field starts empty and the drawer never names the source (D2): names
 * carry no uniqueness, so a prefilled or source-derived name would quietly
 * make a second Project of the same name. Like Create's, it is never dirty:
 * `Esc` and `Cancel` close it directly.
 *
 * Each opening is its own session, mounted fresh by the frame (DP-6), so a
 * new `SyDrawer` registers its own trigger and takes focus into its panel.
 * A session ends when it is closed, replaced by another drawer, or left by
 * navigating away. A result that arrives after that changes nothing here,
 * announces nothing and moves no focus; a copy that was written, or a source
 * that has gone, still re-scans the list so it is shown as it is.
 *
 * The outcomes, in the closure's terms:
 * - D3, a refused name: "Give the project a name." on the field, until the
 *   next result replaces it — the Domain decides, on submission only (B13).
 * - D4, busy: `Duplicate Project` shows `SyButton`'s loading state, so it
 *   keeps its label and focus and ignores activation; `Cancel` stays.
 * - D5, duplicated: close — A07 returns focus to this row's Duplicate — then
 *   re-scan, so the copy takes its place by `updatedAt`. Nothing opens and
 *   nothing is announced.
 * - D6, the source is not here: stay open and busy while the list re-scans,
 *   and close only once the re-scan has settled — listed, first-run or the
 *   list's own error — then announce "Can’t find that project" in the
 *   frame's region. By then the row is gone, so A07 has nothing to return
 *   focus to; if the re-scan still lists it, focus returns there as on any
 *   close.
 * - D7 and D8, the source can't be read or the copy can't be written: the
 *   error panel, below the field, with the location and this occurrence's
 *   trace ID. The list is not re-scanned. What the attempt left is said first
 *   (WL-25): Studio has looked, so nobody has to go to the list to find out.
 * - D9, Retry: the whole command again, with the name now in the field.
 *
 * And ADR-006's, whose wording the Owner approved on 2026-12-29, and for what an
 * attempt left behind on 2026-12-31:
 * - a copy may already exist: a question below the field, with `Duplicate
 *   anyway`. Editing the name or closing drops it. `Duplicate Project` asks
 *   again, and never copies past a question.
 * - the project changed while it was being copied: the same question, saying so
 *   (WL-20), and what the attempt left behind (WL-25).
 * - blocked, or uncertain: the error panel, saying why. Where only a newer page
 *   helps, its action closes the drawer and re-scans.
 */

const TITLE = 'Duplicate'; // D2
const FIELD_LABEL = 'Project name'; // D2
const INVALID = 'Give the project a name.'; // D3
const CONFIRM = 'Duplicate Project'; // D2
const DISMISS = 'Cancel'; // D2
const FAILED = 'Can’t duplicate the project'; // D7, D8
const RETRY = 'Retry'; // D9

const MAY_EXIST = 'This project may already have been copied';
const SOURCE_CHANGED = 'This project changed while it was being copied';
const COPY_AS_IT_IS = '“Duplicate anyway” copies the project as it is now.';
/** What Studio saw when it looked for files that no copy came of (WL-25). Never a guess. */
const LEFT_BEHIND: Record<Leftovers, string> = {
  none: 'No project copy was created.',
  some: 'The copy wasn’t finished. Some of its files remain in the Projects folder.',
  unknown: 'The copy wasn’t finished. Some of its files may remain in the Projects folder.',
};
const ANYWAY = 'Duplicate anyway';
const UNCERTAIN = 'Studio can’t confirm the copy';
const REFRESH = 'Refresh the list';

type Failure = {
  traceId: string;
  heading: string;
  /** Each on a line of its own, so that a location isn't read as where the files are. */
  details: readonly string[];
  /** What helps: the command again, or a newer page. */
  action: 'retry' | 'refresh';
};

type Question = Extract<DuplicateProjectResult, { status: 'confirm' }>;

const BLOCKED: Record<DuplicateBlockedReason, string> = {
  'recovery-unreadable': 'Studio can’t read its recovery records.',
  'unidentified-record':
    'Studio can’t identify a file in its recovery folder. See “Needs your attention” below the list of projects.',
  'unsettled-source':
    'This project is a copy that Studio can’t confirm. See “Needs your attention” below the list of projects.',
  'owns-more':
    'This project has files that Studio doesn’t recognise. See “Needs your attention” below the list of projects.',
  'stale-page': 'Studio was restarted after this list was loaded.',
  'stale-question':
    'This confirmation is no longer available. Check the project’s current status before starting a new operation.',
  'has-languages': LANGUAGES_CANT_BE_COPIED,
  'unsafe-here': PROJECTS_CANT_BE_COPIED,
  'unfinished-deletion':
    'An earlier deletion of this project didn’t finish. See “Needs your attention” below the list of projects.',
  'made-nothing': LEFT_BEHIND.none,
  'left-files': LEFT_BEHIND.some,
  'may-have-left-files': LEFT_BEHIND.unknown,
  'outcome-unknown':
    'Studio can’t confirm whether this Duplicate operation created a copy. Check the Projects list and “Needs your attention” before starting another Duplicate operation.',
};

/**
 * The command again can help here: it is known that there is no copy yet. For
 * anything else, only a newer page can: one text even says to look at the list first.
 */
const CAN_BE_RETRIED: readonly DuplicateBlockedReason[] = [
  'recovery-unreadable',
  'made-nothing',
  'left-files',
  'may-have-left-files',
];

/** What a failed attempt left, where there was one. */
const leftBehind = (leftovers?: Leftovers) => (leftovers ? [LEFT_BEHIND[leftovers]] : []);

/** What went wrong, or `null` for an outcome that isn't shown as an error. */
function describeFailure(result: DuplicateProjectResult): Failure | null {
  switch (result.status) {
    case 'cant-read':
    case 'write-failed':
      return {
        traceId: result.traceId,
        heading: FAILED,
        details: [...leftBehind(result.leftovers), result.location],
        action: 'retry',
      };
    case 'unavailable':
      return {
        traceId: result.traceId,
        heading: FAILED,
        details: [whyUnavailable(result)],
        action: 'retry',
      };
    case 'blocked':
      return {
        traceId: result.traceId,
        heading: FAILED,
        details: [
          ...leftBehind(result.leftovers),
          [BLOCKED[result.reason], result.location].filter(Boolean).join(' '),
        ],
        action: CAN_BE_RETRIED.includes(result.reason) ? 'retry' : 'refresh',
      };
    case 'uncertain':
      return {
        traceId: result.traceId,
        heading: UNCERTAIN,
        details: ['A copy may have been made. Check the list before you try again.'],
        action: 'refresh',
      };
    default:
      return null;
  }
}

export function DuplicateProjectDrawer({
  projectId,
  copyToken,
  onClose,
  onNotHere,
  triggerRef,
}: {
  /** The source: the Project whose row's Duplicate opened this drawer. */
  projectId: string;
  /**
   * What the list had seen when the drawer opened (ADR-006 WL-14). Kept for the
   * session, so a list that refreshes behind it can't hide a question.
   */
  copyToken: string;
  onClose: () => void;
  /** Announces "Can’t find that project" in the frame's live region (D6). */
  onNotHere: () => void;
  /** The control that opened the drawer — where A07 returns focus. */
  triggerRef: RefObject<HTMLElement | null>;
}) {
  const router = useRouter();
  const [name, setName] = useState('');
  const [invalid, setInvalid] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [question, setQuestion] = useState<Question | null>(null);
  /** `Duplicate Project` is busy: from a submission until its outcome has been shown. */
  const [pending, setPending] = useState(false);
  const [rescanning, startRescan] = useTransition();

  const submitButton = useRef<HTMLButtonElement>(null);

  /** This session has ended — closed, replaced or navigated away from. */
  const ended = useRef(false);
  /** Guards a second submission — ⌘Enter and Retry included — before `pending` has rendered. */
  const inFlight = useRef(false);
  /**
   * This attempt's id, until its result arrives. When the answer is lost instead,
   * trying again is still the same attempt, and never makes a second copy (WL-19).
   */
  const attempt = useRef<string | null>(null);
  /** The source was not here, and the drawer is waiting for the re-scan to settle (D6). */
  const awaitingRescan = useRef(false);

  // A renewed question replaces the button that was pressed. Focus goes to
  // Duplicate Project, which asks again, and not to the new answer, which copies.
  useEffect(() => {
    if (question && document.activeElement === document.body) submitButton.current?.focus();
  }, [question]);

  // Unmounting ends the session: the frame replaced it, or the Picker is gone.
  useEffect(() => {
    ended.current = false;
    const trigger = triggerRef.current;
    return () => {
      ended.current = true;
      // `SyDrawer` stops returning focus once focus has left it, even if the
      // author comes back and it closes under them. Then focus is nowhere, and
      // the trigger takes it, as A07 says. Focus elsewhere is left alone.
      if (trigger?.isConnected && document.activeElement === document.body) trigger.focus();
    };
  }, [triggerRef]);

  // D6, once the re-scan has settled: close, then announce.
  useEffect(() => {
    if (rescanning || !awaitingRescan.current) return;
    awaitingRescan.current = false;
    if (ended.current) return;
    ended.current = true;
    onClose();
    onNotHere();
  }, [rescanning, onClose, onNotHere]);

  function close() {
    ended.current = true;
    onClose();
  }

  /** Only a newer page helps: leave, and scan again. */
  function refresh() {
    close();
    router.refresh();
  }

  function submit() {
    return run(() => {
      attempt.current ??= newOperationId();
      return duplicateProjectAction(projectId, name, copyToken, attempt.current);
    });
  }

  /** Answers the question. Only its id goes back; the server holds the rest. */
  const answer = ({ operationId }: Question) => run(() => confirmDuplicateAction(operationId));

  async function run(command: () => Promise<DuplicateProjectResult>) {
    if (inFlight.current || pending || ended.current) return;
    inFlight.current = true;
    setPending(true);

    let result: DuplicateProjectResult;
    try {
      result = await command();
    } catch (error) {
      inFlight.current = false;
      if (!ended.current) setPending(false);
      throw error;
    }
    attempt.current = null;

    if (ended.current) {
      // The session ended while this was in flight. The list still shows
      // what happened on disk; nothing else does.
      if (['duplicated', 'not-here', 'uncertain'].includes(result.status)) router.refresh();
      return;
    }

    if (result.status === 'duplicated') {
      // D5: close first, so A07 hands focus back to the row's Duplicate.
      close();
      router.refresh();
      return;
    }

    if (result.status === 'not-here') {
      // D6: still busy, the drawer still open. The effect above closes and
      // announces once the re-scan has settled.
      awaitingRescan.current = true;
      startRescan(() => router.refresh());
      return;
    }

    inFlight.current = false;
    setPending(false);

    // B13: the result replaces whatever the last one showed, and only then.
    setInvalid(result.status === 'invalid-name');
    setQuestion(result.status === 'confirm' ? result : null);
    setFailure(describeFailure(result));
  }

  return (
    <SyDrawer
      open
      onClose={close}
      title={TITLE}
      variant="right"
      triggerRef={triggerRef}
      // As wide as New Language's: up to `max-w-lg`, and never wider than the
      // window. Longer text and long names wrap there, so that nothing is cut off.
      className="max-w-lg min-w-0 wrap-anywhere"
      onSubmit={() => void submit()}
      footer={
        <>
          <SyButton variant="secondary" onClick={close}>
            {DISMISS}
          </SyButton>
          <SyButton ref={submitButton} loading={pending} onClick={() => void submit()}>
            {CONFIRM}
          </SyButton>
        </>
      }
    >
      <SyField
        label={FIELD_LABEL}
        value={name}
        onValueChange={(next) => {
          setName(next);
          // The question was about the name that was submitted.
          setQuestion(null);
        }}
        invalid={invalid ? INVALID : undefined}
      />

      {failure ? (
        // D7, D8: below the name field, `panel` size, and never on the field.
        // Keyed by trace ID because each failure is its own occurrence: a new
        // one mounts a new block, which hands Retry focus again.
        <SyStateBlock
          key={failure.traceId}
          state="error"
          size="panel"
          headingLevel={3}
          heading={failure.heading}
          description={failure.details.map((detail) => (
            <span key={detail} className="block">
              {detail}
            </span>
          ))}
          traceId={failure.traceId}
          userInitiated
          action={
            failure.action === 'retry'
              ? { label: RETRY, onAction: () => void submit() }
              : { label: REFRESH, onAction: refresh }
          }
        />
      ) : null}

      {question ? (
        <MayAlreadyExist
          key={question.operationId}
          question={question}
          busy={pending}
          onAnswer={() => void answer(question)}
        />
      ) : null}
    </SyDrawer>
  );
}

/**
 * The one question a Duplicate can ask — ADR-006 WL-15, WL-20.
 *
 * An alert, so that it is announced when it appears. Focus stays where it was:
 * an answer that makes a second copy shouldn't be one more press of Enter away.
 */
function MayAlreadyExist({
  question: { mayExist, copies, sourceChanged, leftovers },
  busy,
  onAnswer,
}: {
  question: Question;
  busy: boolean;
  onAnswer: () => void;
}) {
  const isAboutCopies = mayExist.length > 0 || copies.length > 0;
  // "No copy was created" is only about this attempt. Beside the copies named below
  // it would read as if there were none, so there only what is left is said.
  const says = [
    ...(leftovers !== 'none' || (sourceChanged && !isAboutCopies) ? [LEFT_BEHIND[leftovers]] : []),
    ...(sourceChanged ? [COPY_AS_IT_IS] : []),
  ].join(' ');
  return (
    <div role="alert">
      {sourceChanged ? <h3>{SOURCE_CHANGED}</h3> : null}
      {says ? <p>{says}</p> : null}
      {isAboutCopies ? (
        <>
          <h3>{MAY_EXIST}</h3>
          <ul>
            {mayExist.map(({ name }, index) => (
              <li key={`may-exist-${index}`}>
                Studio can’t confirm whether{' '}
                {name === null ? 'an earlier copy' : `the copy “${name}”`} was made.
              </li>
            ))}
            {copies.map(({ name }, index) => (
              <li key={`copy-${index}`}>
                {name === null ? 'A copy' : `The copy “${name}”`} was made after this list was
                loaded.
              </li>
            ))}
          </ul>
        </>
      ) : null}
      <SyButton variant="secondary" loading={busy} onClick={onAnswer}>
        {ANYWAY}
      </SyButton>
    </div>
  );
}
