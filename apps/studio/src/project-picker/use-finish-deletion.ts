'use client';

import { useCallback, useEffect, useRef, useState, useTransition, type RefObject } from 'react';
import { useRouter } from 'next/navigation';
import type { DeletionReviewResult, ResumeDeletionResult } from '@sayva/application';
import { deleteFailure, type DeleteFailure } from './delete-project-dialog';
import { noticeAfter } from './notice-focus';
import { resumeDeletionAction } from './resume-deletion-action';
import { reviewDeletionAction } from './review-deletion-action';

type Reviewed<Status> = Extract<DeletionReviewResult, { status: Status }>;

/** What the dialog knows about the deletion it would finish. */
export type DeletionReview =
  | { readonly status: 'checking' }
  /** `isNew` when it isn't what the author was shown before. */
  | (Reviewed<'ready'> & { readonly isNew: boolean })
  | Reviewed<'changed'>
  /** Nothing can be confirmed. Pressing the button looks again. */
  | { readonly status: 'not-ready' };

export type FinishDialog = {
  readonly session: number;
  readonly operationId: string;
  readonly name: string;
  readonly trigger: RefObject<HTMLElement | null>;
  readonly review: DeletionReview;
  readonly failure?: DeleteFailure;
};

/** How it ended, once the list has been read again and the dialog is gone. */
export type FinishedDeletion = {
  /** `over` when somebody else finished it first. */
  readonly result: 'deleted' | 'over' | 'stopped-again';
  readonly name: string;
  readonly nextNotice: string | null;
};

/**
 * Finishing an interrupted deletion — ADR-006 WL-21, the approved recovery
 * design (P9c). It is only ever started by the author, and it deletes only what
 * the last review showed.
 *
 * Closing the dialog doesn't take a confirmation back (ADR-004 WS-06): the
 * deletion runs on, and how it ended is reported all the same.
 */
export function useFinishDeletion({
  newSession,
  onEnded,
}: {
  /** Numbers overlays across the whole Picker. */
  newSession: () => number;
  onEnded: (ended: FinishedDeletion) => void;
}) {
  const router = useRouter();
  const [dialog, setDialog] = useState<FinishDialog | null>(null);
  const [deleting, setDeleting] = useState<number | null>(null);
  const [rescanning, startRescan] = useTransition();
  const [ended, setEnded] = useState<(FinishedDeletion & { session: number }) | null>(null);
  // Read when a Server Action answers, which React may not have rendered yet.
  const dialogRef = useRef(dialog);
  const deletingRef = useRef(deleting);

  const commit = useCallback((next: FinishDialog | null) => {
    dialogRef.current = next;
    setDialog(next);
  }, []);

  /** Changes the dialog, if that session's is still the open one. */
  const update = useCallback(
    (session: number, change: Pick<FinishDialog, 'review' | 'failure'>) => {
      const open = dialogRef.current;
      if (open?.session === session) commit({ ...open, failure: undefined, ...change });
    },
    [commit],
  );

  /** Reads the list again. The dialog stays, and stays busy, until that has landed. */
  const rescan = useCallback(
    (result: FinishedDeletion['result'], { session, operationId, name }: FinishDialog) => {
      setEnded({ session, result, name, nextNotice: noticeAfter(operationId) });
      startRescan(() => router.refresh());
    },
    [router],
  );

  const check = useCallback(
    async (asked: FinishDialog, isNew = false) => {
      const { session, operationId } = asked;
      update(session, { review: { status: 'checking' } });
      let result: DeletionReviewResult;
      try {
        result = await reviewDeletionAction(operationId);
      } catch (error) {
        update(session, { review: { status: 'not-ready' } });
        throw error;
      }
      if (dialogRef.current?.session !== session) return;
      switch (result.status) {
        case 'ready':
          return update(session, { review: { ...result, isNew } });
        case 'changed':
          return update(session, { review: result });
        case 'nothing-to-review':
          return rescan('over', asked);
        default:
          update(session, { review: { status: 'not-ready' }, failure: failureOf(result) });
      }
    },
    [rescan, update],
  );

  const open = useCallback(
    (operationId: string, name: string, opener: HTMLElement) => {
      if (deletingRef.current !== null) return;
      const next: FinishDialog = {
        session: newSession(),
        operationId,
        name,
        trigger: { current: opener },
        review: { status: 'checking' },
      };
      commit(next);
      void check(next);
    },
    [check, commit, newSession],
  );

  const confirm = useCallback(async () => {
    const asked = dialogRef.current;
    if (!asked || asked.review.status === 'checking' || deletingRef.current !== null) return;
    if (asked.review.status !== 'ready') return check(asked);

    const { session, operationId } = asked;
    const settle = (next: number | null) => {
      deletingRef.current = next;
      setDeleting(next);
    };
    settle(session);
    let result: ResumeDeletionResult;
    try {
      result = await resumeDeletionAction(operationId, asked.review.confirmation);
    } catch (error) {
      settle(null);
      throw error;
    }

    if (result.status === 'deleted') return rescan('deleted', asked);
    if (result.status === 'not-here' || result.status === 'nothing-to-review') {
      return rescan('over', asked);
    }
    // The notice says what is left, so there is nothing for the dialog to add.
    if (result.status === 'unfinished' || dialogRef.current?.session !== session) {
      return rescan('stopped-again', asked);
    }
    settle(null);
    if (result.status === 'review-again') return check(asked, true);
    // The review names the file.
    if (result.status === 'refused' && result.reason === 'changed') return check(asked);
    update(session, {
      review: { status: 'not-ready' },
      failure: failureOf(result),
    });
  }, [check, rescan, update]);

  // The re-scan has landed: the dialog closes, and its own cleanup returns focus.
  useEffect(() => {
    if (rescanning || !ended) return;
    if (deletingRef.current === ended.session) {
      deletingRef.current = null;
      setDeleting(null);
    }
    if (dialogRef.current?.session === ended.session) commit(null);
  }, [commit, ended, rescanning]);

  // After that cleanup, so that focus moved here is moved last.
  useEffect(() => {
    if (rescanning || !ended || dialog?.session === ended.session) return;
    queueMicrotask(() => {
      setEnded(null);
      onEnded(ended);
    });
  }, [dialog, ended, onEnded, rescanning]);

  const isOpen = useCallback(() => dialogRef.current !== null, []);
  const cancel = useCallback(() => commit(null), [commit]);
  const busy = dialog !== null && [deleting, ended?.session].includes(dialog.session);
  return { dialog, busy, isOpen, open, confirm, cancel };
}

/** What stopped it, for the dialog. A damaged record has no trace: its notice says so. */
function failureOf(
  result: { readonly status: 'unknown' } | Parameters<typeof deleteFailure>[0],
): DeleteFailure | undefined {
  return result.status === 'unknown' ? undefined : deleteFailure(result);
}
