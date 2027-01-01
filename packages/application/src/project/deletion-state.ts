import {
  isProjectId,
  toProjectId,
  ProjectFileFailure,
  type DeletionOutcome,
  type DeletionRecord,
  type OpenDeletion,
  type ProjectId,
  type StoredContents,
} from '@sayva/domain';
import { traced } from '../workspace/traced.js';
import type { PartlyDeleted } from './project-models.js';
import type { ProjectWorkspaceDeps } from './project-workspace.js';

/**
 * What became of a deletion that was begun — ADR-006 WL-21:
 *
 * - `untouched` — everything it named is still there, so it removed nothing;
 * - `gone` — nothing it named is there any more;
 * - `partly` — anything else.
 */
export type DeletionState = 'untouched' | 'gone' | 'partly';

export function classifyDeletion(
  { record }: OpenDeletion,
  contents: StoredContents,
): DeletionState {
  // Without its record, whatever is there may have been named in it.
  const left = record ? languagesLeft(record, contents) : contents.languages;
  if (contents.project.state === 'absent') return left.length === 0 ? 'gone' : 'partly';
  return record && left.length === record.languages.length ? 'untouched' : 'partly';
}

/** The Languages that a deletion named and that are still there, with whatever content. */
export function languagesLeft(
  { languages }: DeletionRecord,
  contents: StoredContents,
): DeletionRecord['languages'] {
  const present = new Set(contents.languages.map(({ id }) => id));
  return languages.filter(({ id }) => present.has(id));
}

/** A deletion that stopped part of the way, and what is left. `null` when that can't be read. */
export type UnfinishedDeletion = {
  readonly deletion: OpenDeletion;
  readonly contents: StoredContents | null;
};

type DeletionReview = {
  readonly unfinished: readonly UnfinishedDeletion[];
  /** Deletions whose outcome is certain and isn't written down yet. */
  readonly decided: readonly {
    readonly deletion: OpenDeletion;
    readonly outcome: DeletionOutcome;
  }[];
};

/**
 * Looks at every open deletion and writes nothing, so that a page may use it.
 * Fails with `ProjectFileFailure` when the records can't be read.
 */
export async function reviewDeletions(deps: ProjectWorkspaceDeps): Promise<DeletionReview> {
  const unfinished: UnfinishedDeletion[] = [];
  const decided: DeletionReview['decided'][number][] = [];
  for (const deletion of await deps.deletions.readOpen()) {
    let contents: StoredContents;
    try {
      contents = await deps.contents.inspect(deletion.project);
    } catch (failure) {
      if (!(failure instanceof ProjectFileFailure)) throw failure;
      unfinished.push({ deletion, contents: null });
      continue;
    }
    const state = classifyDeletion(deletion, contents);
    if (state === 'partly') unfinished.push({ deletion, contents });
    else decided.push({ deletion, outcome: state === 'gone' ? 'finished' : 'withdrawn' });
  }
  return { unfinished, decided };
}

/**
 * The same, and writes down each outcome that is certain. Every command that
 * changes a Project does this first: once something else has changed, what the
 * records say can't be told from the files any more.
 */
export async function settleDeletions(
  deps: ProjectWorkspaceDeps,
): Promise<readonly UnfinishedDeletion[]> {
  const { unfinished, decided } = await reviewDeletions(deps);
  for (const { deletion, outcome } of decided) await deps.deletions.conclude(deletion, outcome);
  return unfinished;
}

/**
 * What is shown instead of a Project that is partly deleted. It is shown as an
 * error, so it has a trace ID like any other (ADR-003 SR-11).
 */
export function partlyDeleted({ tracer }: ProjectWorkspaceDeps): PartlyDeleted {
  const traceId = tracer.trace(new Error('Part of the Project was deleted already.'));
  return { status: 'unfinished-deletion', traceId };
}

export function isBeingDeleted(
  unfinished: readonly UnfinishedDeletion[],
  project: ProjectId,
): boolean {
  return unfinished.some(({ deletion }) => deletion.project === project);
}

/**
 * Whether opening a Project would show one that is partly deleted. Opening only
 * reads, so records that can't be read don't stand in its way: the Picker says
 * that they can't be.
 */
export async function isUnfinishedDeletion(
  deps: ProjectWorkspaceDeps,
  id: string,
): Promise<boolean> {
  if (!isProjectId(id)) return false;
  try {
    return isBeingDeleted((await reviewDeletions(deps)).unfinished, toProjectId(id));
  } catch (failure) {
    if (!(failure instanceof ProjectFileFailure)) throw failure;
    return false;
  }
}

/** Writes an outcome down. Failing to isn't the deletion's failure: it is settled later. */
export async function concludeDeletion(
  deps: ProjectWorkspaceDeps,
  deletion: Pick<OpenDeletion, 'operation' | 'project'>,
  outcome: DeletionOutcome,
): Promise<void> {
  try {
    await deps.deletions.conclude(deletion, outcome);
  } catch (failure) {
    traced(deps, failure);
  }
}
