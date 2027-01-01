'use client';

import type { RefObject } from 'react';
import type {
  DeleteProjectResult,
  DeleteRefusedReason,
  DeletionPreviewResult,
} from '@sayva/application';
import { SyDialog } from '@sayva/design-system';
import { FITS_THE_WINDOW } from '../fits-the-window';
import { whyUnavailable } from '../workspace-unavailable-copy';

/**
 * The Delete dialog — LC-8, U6, and ADR-004 WS-08.
 *
 * What would be deleted is read from the files when the dialog opens, and every
 * Language is listed by name (P6b). Until that has been read, `Delete Project`
 * is busy: nothing is deleted that wasn't shown. The Owner approved the wording on
 * 2026-12-29.
 */

const TITLE = 'Delete Project?';
const CONFIRM = 'Delete Project';
export const DELETE_FAILED = 'Can’t delete the project';

/** The approved impact line, and the same line for a Project that has Languages. */
const impact = (name: string, languages: number) => {
  const also =
    languages === 0 ? '' : ` and its ${languages === 1 ? 'language' : `${languages} languages`}`;
  return `This permanently deletes the .sayva file for ${name}${also}. It can’t be undone.`;
};
const CHECKING = 'Checking what will be deleted.';
const NOT_CHECKED = 'Studio couldn’t check what this would delete, so nothing was deleted.';
const CHANGED = 'The project changed, so nothing was deleted. This is what it has now.';

const REFUSED: Record<DeleteRefusedReason, string> = {
  unavailable: 'Studio can’t delete safely on this computer',
  'owns-more':
    'It has files that Studio doesn’t recognise. See “Needs your attention” below the list of projects',
  changed: 'Its file changed after Studio read it',
  'in-use': 'Another program is using one of its files',
  'not-a-file': 'It isn’t an ordinary file directly in the projects folder',
  unfinished:
    'An earlier deletion of it didn’t finish. See “Needs your attention” below the list of projects',
};

/** What the dialog knows about what it would delete. */
export type DeletionPreview =
  | { readonly status: 'checking' }
  | {
      readonly status: 'ready';
      readonly languages: readonly string[];
      readonly confirmation: string;
      /** It isn't what the author was shown before. */
      readonly changed: boolean;
    }
  /** It couldn't be read. Pressing `Delete Project` reads it again. */
  | { readonly status: 'not-checked' };

export type DeleteFailure = { readonly traceId: string; readonly detail: string };

/** What is shown beside the trace ID: where it failed, or why it was refused. */
export function deleteFailure(
  result:
    | Exclude<DeleteProjectResult, { status: 'deleted' | 'not-here' }>
    | Exclude<DeletionPreviewResult, { status: 'ready' | 'not-here' }>,
): DeleteFailure {
  const { traceId } = result;
  switch (result.status) {
    case 'refused':
      return { traceId, detail: REFUSED[result.reason] };
    case 'unavailable':
      return { traceId, detail: whyUnavailable(result) };
    case 'review-again':
      return { traceId, detail: 'It changed after you confirmed. Nothing was deleted' };
    case 'unfinished':
      return {
        traceId,
        detail: `Part of it was deleted, and then Studio couldn’t delete ${result.location}. See “Needs your attention” below the list of projects`,
      };
    default:
      return { traceId, detail: result.location };
  }
}

export function DeleteProjectDialog({
  name,
  preview,
  failure,
  deleting,
  onCancel,
  onConfirm,
  triggerRef,
}: {
  name: string;
  preview: DeletionPreview;
  failure: DeleteFailure | undefined;
  deleting: boolean;
  onCancel: () => void;
  onConfirm: () => void;
  triggerRef: RefObject<HTMLElement | null>;
}) {
  return (
    <SyDialog
      open
      onCancel={onCancel}
      title={TITLE}
      variant="destructive"
      triggerRef={triggerRef}
      loading={deleting || preview.status === 'checking'}
      error={
        failure ? `${DELETE_FAILED}. ${failure.detail} — Trace ID ${failure.traceId}` : undefined
      }
      className={FITS_THE_WINDOW}
      confirm={{ label: CONFIRM, onSelect: onConfirm }}
    >
      {/* What was found replaces what was here when the dialog took focus, so it is announced. */}
      <div aria-live="polite">
        <WhatWouldBeDeleted name={name} preview={preview} />
      </div>
    </SyDialog>
  );
}

function WhatWouldBeDeleted({ name, preview }: { name: string; preview: DeletionPreview }) {
  switch (preview.status) {
    case 'checking':
      return CHECKING;
    case 'not-checked':
      return NOT_CHECKED;
    case 'ready':
      return (
        <>
          {preview.changed ? <p>{CHANGED}</p> : null}
          <p>{impact(name, preview.languages.length)}</p>
          {preview.languages.length > 0 ? (
            <ul aria-label="Languages">
              {preview.languages.map((language, index) => (
                <li key={index}>{language}</li>
              ))}
            </ul>
          ) : null}
        </>
      );
  }
}
