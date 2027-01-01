import {
  ProjectFileFailure,
  type DeletionRecord,
  type RemovalResult,
  type StoredContents,
} from '@sayva/domain';
import { traced } from '../workspace/traced.js';
import { classifyDeletion, concludeDeletion, type DeletionState } from './deletion-state.js';
import type {
  DeleteProjectResult,
  DeleteRefusedReason,
  DeleteRefusal,
  ReviewAgain,
} from './project-models.js';
import type { ProjectWorkspaceDeps } from './project-workspace.js';

const REFUSED: Partial<Record<RemovalResult, DeleteRefusedReason>> = {
  changed: 'changed',
  'in-use': 'in-use',
  refused: 'not-a-file',
  published: 'not-a-file',
  unavailable: 'unavailable',
};

export function refused(
  { tracer }: ProjectWorkspaceDeps,
  reason: DeleteRefusedReason,
): DeleteRefusal {
  const traceId = tracer.trace(new Error(`Delete was refused: ${reason}.`));
  return { status: 'refused', reason, traceId };
}

/** What would be deleted isn't what the author confirmed any more. Nothing was removed. */
export function reviewAgain({ tracer }: ProjectWorkspaceDeps): ReviewAgain {
  const traceId = tracer.trace(new Error('Delete was confirmed for other content.'));
  return { status: 'review-again', traceId };
}

/**
 * Removes exactly what a record names, and finds out what became of it. A
 * removal that fails says nothing about that: the files do.
 */
export async function removeRecorded(
  deps: ProjectWorkspaceDeps,
  record: DeletionRecord,
  { resuming }: { resuming: boolean },
): Promise<DeleteProjectResult> {
  let result: RemovalResult;
  try {
    result = await deps.remover.removePublished(record.project, record, { resuming });
  } catch (error) {
    const failure = traced(deps, error);
    const state = await look(deps, record);
    if (state === 'partly') return { status: 'unfinished', ...failure };
    await concludeDeletion(deps, record, state === 'gone' ? 'finished' : 'withdrawn');
    return state === 'gone' ? { status: 'deleted' } : { status: 'delete-failed', ...failure };
  }

  const reason = REFUSED[result];
  if (reason) {
    if (!resuming) await concludeDeletion(deps, record, 'withdrawn');
    return refused(deps, reason);
  }
  await concludeDeletion(deps, record, 'finished');
  return { status: 'deleted' };
}

async function look(deps: ProjectWorkspaceDeps, record: DeletionRecord): Promise<DeletionState> {
  let contents: StoredContents;
  try {
    contents = await deps.contents.inspect(record.project);
  } catch (failure) {
    if (!(failure instanceof ProjectFileFailure)) throw failure;
    return 'partly';
  }
  return classifyDeletion({ ...record, record }, contents);
}
