import {
  isOperationId,
  toOperationId,
  type DeletionRecord,
  type OperationId,
  type StoredContents,
} from '@sayva/domain';
import { traced } from '../workspace/traced.js';
import {
  languagesLeft,
  reviewDeletions,
  settleDeletions,
  type UnfinishedDeletion,
} from './deletion-state.js';
import { toEntryLabel } from './entry-label.js';
import type { DeletionReviewResult, ResumeDeletionResult } from './project-models.js';
import type { ProjectWorkspaceDeps } from './project-workspace.js';
import { refused, removeRecorded, reviewAgain } from './remove-recorded.js';

export type ReviewDeletionRequest = { operationId: string };

export type ResumeDeletionRequest = {
  operationId: string;
  /** From the review the author confirmed, unchanged. */
  confirmation: string;
};

/**
 * Query. What an unfinished deletion was going to delete, and what of it is
 * left — T6. Nothing can be resumed without having been shown this.
 */
export async function reviewDeletionUseCase(
  deps: ProjectWorkspaceDeps,
  request: ReviewDeletionRequest,
): Promise<DeletionReviewResult> {
  if (!isOperationId(request.operationId)) return { status: 'nothing-to-review' };
  try {
    const { unfinished } = await reviewDeletions(deps);
    const found = byOperation(unfinished, toOperationId(request.operationId));
    if (!found) return { status: 'nothing-to-review' };
    const { record } = found.deletion;
    const { contents } = found;
    if (!record || !contents) return { status: 'unknown', name: record?.name ?? null };
    const differences = findDifferences(record, contents);
    if (differences) return { status: 'changed', name: record.name, ...differences };

    const left = languagesLeft(record, contents);
    return {
      status: 'ready',
      name: record.name,
      gone: namesOf(record.languages.filter((language) => !left.includes(language))),
      left: namesOf(left),
      projectGone: contents.project.state === 'absent',
      confirmation: deps.sealer.seal(describe(found)),
    };
  } catch (failure) {
    return { status: 'cant-read', ...traced(deps, failure) };
  }
}

/**
 * Command. Finishes a deletion that stopped part of the way — T5.
 *
 * Only what the record names is removed, and only while it still has the
 * content the author agreed to delete. A file that changed or appeared since is
 * kept, and then nothing is removed.
 *
 * Where nothing can be removed safely, no record is touched either: finding out
 * what became of a deletion writes that down.
 */
export async function resumeDeletionUseCase(
  deps: ProjectWorkspaceDeps,
  request: ResumeDeletionRequest,
): Promise<ResumeDeletionResult> {
  if (!isOperationId(request.operationId)) return { status: 'nothing-to-review' };
  try {
    if ((await deps.remover.availability()) !== null) return refused(deps, 'unavailable');
    const unfinished = await settleDeletions(deps);
    const found = byOperation(unfinished, toOperationId(request.operationId));
    if (!found) return { status: 'nothing-to-review' };
    const { record } = found.deletion;
    if (!record || !found.contents) return { status: 'unknown', name: record?.name ?? null };
    if (findDifferences(record, found.contents)) return refused(deps, 'changed');
    if (deps.sealer.open(request.confirmation) !== describe(found)) return reviewAgain(deps);
    return await removeRecorded(deps, record, { resuming: true });
  } catch (failure) {
    return { status: 'cant-read', ...traced(deps, failure) };
  }
}

function byOperation(
  unfinished: readonly UnfinishedDeletion[],
  operation: OperationId,
): UnfinishedDeletion | undefined {
  return unfinished.find(({ deletion }) => deletion.operation === operation);
}

/**
 * What isn't as the author agreed to delete it, or `null`. A file that is gone
 * is no difference: the deletion may have removed it.
 */
function findDifferences(
  record: DeletionRecord,
  { project, languages, others }: StoredContents,
): Pick<
  Extract<DeletionReviewResult, { status: 'changed' }>,
  'languages' | 'projectChanged' | 'appeared'
> | null {
  const agreed = new Map(record.languages.map((language) => [language.id, language]));
  const changed = languages.flatMap(({ id, stamp }) => {
    const language = agreed.get(id);
    return language && language.stamp !== stamp ? language : [];
  });
  const unknown = languages.filter(({ id }) => !agreed.has(id)).map(({ id }) => `${id}.json`);
  const appeared = [...unknown, ...others].map(toEntryLabel);
  const projectChanged =
    project.state === 'link' || (project.state === 'present' && project.stamp !== record.stamp);
  return changed.length + appeared.length > 0 || projectChanged
    ? { languages: namesOf(changed), projectChanged, appeared }
    : null;
}

const namesOf = (languages: DeletionRecord['languages']): string[] =>
  languages.map(({ name }) => name);

/** What is left, by content. Equal text means that nothing changed since it was shown. */
function describe({ deletion, contents }: UnfinishedDeletion): string {
  return JSON.stringify(['resume', deletion.operation, contents]);
}
