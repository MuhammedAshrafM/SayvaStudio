import {
  isOperationId,
  isProjectId,
  newOperationId,
  toOperationId,
  toProjectId,
  type DeletionOutcome,
  type DeletionRecord,
  type OperationId,
  type Project,
  type ProjectId,
  type StoredContents,
} from '@sayva/domain';
import { traced } from '../workspace/traced.js';
import { settleCopies, type UnsettledCopy } from './copy-state.js';
import {
  concludeDeletion,
  isBeingDeleted,
  reviewDeletions,
  settleDeletions,
  type UnfinishedDeletion,
} from './deletion-state.js';
import type { DeleteProjectResult, DeletionPreviewResult } from './project-models.js';
import type { ProjectWorkspaceDeps } from './project-workspace.js';
import { refused, removeRecorded, reviewAgain } from './remove-recorded.js';

export type PreviewDeletionRequest = { id: string };

export type DeleteProjectRequest = {
  id: string;
  /** From the preview the author confirmed, unchanged. */
  confirmation: string;
};

/**
 * Query. What deleting a Project would delete — P6b, T7. It writes nothing.
 *
 * The answer carries a sealed description of exactly what was looked at, so
 * that a Project which changed since is never deleted on an old answer. It names
 * the operation, too: once that has deleted something, the answer is used up.
 */
export async function previewDeletionUseCase(
  deps: ProjectWorkspaceDeps,
  request: PreviewDeletionRequest,
): Promise<DeletionPreviewResult> {
  if (!isProjectId(request.id)) return { status: 'not-here' };
  const found = await examine(deps, toProjectId(request.id));
  if ('status' in found) return found;

  try {
    const { unfinished } = await reviewDeletions(deps);
    if (isBeingDeleted(unfinished, found.project)) return refused(deps, 'unfinished');
  } catch (failure) {
    return { status: 'cant-read', ...traced(deps, failure) };
  }
  return {
    status: 'ready',
    languages: found.languages.map(({ name }) => name),
    confirmation: deps.sealer.seal(JSON.stringify([newOperationId(deps.ids), describe(found)])),
  };
}

/**
 * Command. Removes a Project with all its Languages (P6a) — destructive, per
 * Domain Model §8.
 *
 * Everything is looked at first. Then ADR-006 WL-08: the removal happens only
 * where it can act on exactly the files that were checked, and only on the
 * content the author confirmed. Otherwise nothing is removed, and the result
 * says why.
 */
export async function deleteProjectUseCase(
  deps: ProjectWorkspaceDeps,
  request: DeleteProjectRequest,
): Promise<DeleteProjectResult> {
  if (!isProjectId(request.id)) return { status: 'not-here' };
  const found = await examine(deps, toProjectId(request.id));
  if ('status' in found) return found;

  const confirmed = confirmedOperation(deps, request.confirmation, found);
  let copies: readonly UnsettledCopy[];
  let unfinished: readonly UnfinishedDeletion[];
  let ended: DeletionOutcome | null;
  try {
    // First, so that a copy confirmed now stays confirmed after it is deleted.
    copies = (await settleCopies(deps)).unsettled;
    unfinished = await settleDeletions(deps);
    ended = confirmed && (await deps.deletions.outcomeOf(confirmed));
  } catch (failure) {
    return { status: 'delete-failed', ...traced(deps, failure) };
  }
  if (isBeingDeleted(unfinished, found.project)) return refused(deps, 'unfinished');
  // An operation that deleted this once can't delete it again after it was restored.
  if (!confirmed || ended === 'finished') return reviewAgain(deps);

  // One that removed nothing may be tried again, as an operation of its own.
  const operation = ended === null ? confirmed : newOperationId(deps.ids);
  const record: DeletionRecord = { operation, ...found };
  try {
    await deps.deletions.begin(record);
  } catch (failure) {
    const result = { status: 'delete-failed', ...traced(deps, failure) } as const;
    // The record may be there although writing it failed. Nothing was removed.
    await concludeDeletion(deps, record, 'withdrawn');
    return result;
  }
  const result = await removeRecorded(deps, record, { resuming: false });
  const open = copies.find(({ copy }) => copy.copy === record.project);
  if (open && result.status === 'deleted') await noteRemoval(deps, open.copy);
  return result;
}

/** What is there to delete, by the content that was found. */
type Found = Omit<DeletionRecord, 'operation'>;

/**
 * Reads everything a deletion would remove, and refuses when any of it can't be
 * read, isn't recognised, or can't be removed safely here (T21).
 *
 * The stamps come before the content. A change between them is then a change
 * from what is confirmed, and never one that nobody was shown.
 */
async function examine(
  deps: ProjectWorkspaceDeps,
  id: ProjectId,
): Promise<Found | Exclude<DeletionPreviewResult, { status: 'ready' }>> {
  let project: Project | null;
  let contents: StoredContents;
  try {
    project = await deps.projects.findById(id);
    if (project === null) return { status: 'not-here' };
    if ((await deps.remover.availability()) !== null) return refused(deps, 'unavailable');
    contents = await deps.contents.inspect(id);
  } catch (failure) {
    return { status: 'cant-read', ...traced(deps, failure) };
  }
  if (contents.others.length > 0) return refused(deps, 'owns-more');
  if (contents.project.state === 'absent') return { status: 'not-here' };
  if (contents.project.state === 'link') return refused(deps, 'not-a-file');

  const names = new Map<string, string>();
  try {
    for (const language of await deps.languages.findAllByProject(id)) {
      names.set(language.id, language.displayName.base.text);
    }
  } catch (failure) {
    return { status: 'cant-read', ...traced(deps, failure) };
  }
  const languages: DeletionRecord['languages'][number][] = [];
  for (const stored of contents.languages) {
    const name = names.get(stored.id);
    if (name !== undefined) languages.push({ ...stored, name });
  }
  if (languages.length !== contents.languages.length || languages.length !== names.size) {
    return refused(deps, 'changed');
  }
  return { project: id, name: project.name, stamp: contents.project.stamp, languages };
}

/** The operation that a preview named, or `null` when it was about something else. */
function confirmedOperation(
  { sealer }: ProjectWorkspaceDeps,
  confirmation: string,
  found: Found,
): OperationId | null {
  const opened = sealer.open(confirmation);
  if (opened === null) return null;
  const [operation, described] = JSON.parse(opened) as unknown[];
  return typeof operation === 'string' && isOperationId(operation) && described === describe(found)
    ? toOperationId(operation)
    : null;
}

/** Everything that would be deleted, by content. Equal text means nothing changed. */
function describe({ project, stamp, languages }: Found): string {
  return JSON.stringify(['delete', project, stamp, ...languages.map((l) => [l.id, l.stamp])]);
}

/** The Project is gone either way. Without this note, its operation stays unresolved. */
async function noteRemoval(
  deps: ProjectWorkspaceDeps,
  copy: Parameters<ProjectWorkspaceDeps['journal']['conclude']>[0],
): Promise<void> {
  try {
    await deps.journal.conclude(copy, 'removed');
  } catch (failure) {
    traced(deps, failure);
  }
}
