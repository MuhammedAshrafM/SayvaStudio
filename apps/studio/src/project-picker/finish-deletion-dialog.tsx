'use client';

import type { ReactNode } from 'react';
import { SyDialog } from '@sayva/design-system';
import { FITS_THE_WINDOW } from '../fits-the-window';
import { DELETE_FAILED } from './delete-project-dialog';
import type { DeletionReview, FinishDialog } from './use-finish-deletion';

/**
 * Finishing an interrupted deletion — the approved recovery design (P9c), frames
 * R2 and R3.
 *
 * It shows what is gone and what is left, by name, and the confirm button names
 * what it deletes. Until that has been read the button is busy. When nothing can
 * be confirmed the button looks again instead, and is no red button.
 */

const CHECKING = 'Checking what is left.';
const CHECK_AGAIN = 'Check again';
const NOT_READY = 'Nothing more was deleted. Check again to see what is left.';
const IS_NEW = 'Something changed, so nothing more was deleted. This is what is left now.';
const ONLY_AS_AGREED = 'Studio only deletes what you agreed to, as it was then.';
const GONE = 'Deleted already';
const LEFT = 'Will be deleted now';

const theProject = (name: string) => `The project “${name}”`;
/** T6, C2: the person at this computer confirms, and this is what they confirm. */
const responsibility = (folder: string) =>
  `This can’t be undone. By continuing, you confirm that you look after the projects in ${folder} on this computer.`;

const languages = (count: number) => (count === 1 ? '1 language' : `${count} languages`);

function confirmLabel(review: DeletionReview): string {
  if (review.status !== 'ready') return CHECK_AGAIN;
  const { left, projectGone } = review;
  if (left.length === 0) return 'Delete the project';
  return `Delete ${languages(left.length)}${projectGone ? '' : ' and the project'}`;
}

export function FinishDeletionDialog({
  folder,
  dialog: { name, review, failure, trigger },
  busy,
  onCancel,
  onConfirm,
}: {
  /** The workspace folder's own name. */
  folder: string;
  dialog: FinishDialog;
  busy: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <SyDialog
      open
      onCancel={onCancel}
      title={`Finish deleting “${name}”?`}
      variant={review.status === 'ready' ? 'destructive' : 'default'}
      triggerRef={trigger}
      loading={busy || review.status === 'checking'}
      error={
        failure
          ? `${DELETE_FAILED}. ${failure.detail} — Trace ID ${failure.traceId}`
          : review.status === 'changed'
            ? whatChanged(review, name)
            : undefined
      }
      className={FITS_THE_WINDOW}
      confirm={{ label: confirmLabel(review), onSelect: onConfirm }}
    >
      {/* What was found replaces what was here when the dialog took focus, so it is announced. */}
      <div aria-live="polite">
        <Review review={review} name={name} folder={folder} />
      </div>
    </SyDialog>
  );
}

function Review({
  review,
  name,
  folder,
}: {
  review: DeletionReview;
  name: string;
  folder: string;
}) {
  switch (review.status) {
    case 'checking':
      return CHECKING;
    case 'not-ready':
      return NOT_READY;
    case 'changed':
      return ONLY_AS_AGREED;
    case 'ready': {
      const { gone, left, projectGone, isNew } = review;
      const project = theProject(name);
      return (
        <div className="flex flex-col gap-300">
          {isNew ? <p>{IS_NEW}</p> : null}
          <Names title={GONE}>{projectGone ? [...gone, project] : gone}</Names>
          <Names title={LEFT}>{projectGone ? left : [...left, project]}</Names>
          <p>{responsibility(folder)}</p>
        </div>
      );
    }
  }
}

function Names({ title, children }: { title: string; children: readonly string[] }): ReactNode {
  if (children.length === 0) return null;
  return (
    <div>
      <p className="text-body-strong">{title}</p>
      <ul aria-label={title}>
        {children.map((name, index) => (
          <li key={index}>{name}</li>
        ))}
      </ul>
    </div>
  );
}

/** R3: names every file that isn't as it was agreed, and what the author can do. */
function whatChanged(
  { languages, projectChanged, appeared }: Extract<DeletionReview, { status: 'changed' }>,
  name: string,
): string {
  const changed = projectChanged ? [...languages, theProject(name)] : languages;
  const said: string[] = [];
  if (changed.length > 0) {
    const what = changed.length === 1 ? 'A file was changed' : 'Files were changed';
    said.push(`${what} after the deletion began: ${changed.join(', ')}.`);
  }
  if (appeared.length > 0) {
    const what = appeared.length === 1 ? 'A file' : 'Files';
    const files = appeared.map(({ displayText }) => displayText).join(', ');
    said.push(`${what} appeared after the deletion began: ${files}.`);
  }
  const files = changed.length + appeared.length === 1 ? 'that file' : 'those files';
  const orPutBack = changed.length > 0 ? ', or put the old content back' : '';
  return `${said.join(' ')} Nothing was deleted. Move ${files} somewhere else${orPutBack}, then check again.`;
}
