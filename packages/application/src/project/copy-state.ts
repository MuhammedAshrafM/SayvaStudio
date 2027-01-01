import {
  ProjectFileFailure,
  type JournalledCopy,
  type ProjectId,
  type ProjectInventory,
  type StoredContents,
} from '@sayva/domain';
import type { Leftovers } from './project-models.js';
import type { ProjectWorkspaceDeps } from './project-workspace.js';

/**
 * What is known about a copy — ADR-006 WL-12.
 *
 * `removed` isn't a claim that the copy was ever confirmed: a file was there,
 * and the author deleted it.
 */
export type CopyState =
  'published' | 'published-then-deleted' | 'not-published' | 'removed' | 'finding' | 'unresolved';

/**
 * Decides from evidence only.
 *
 * **A missing file is never evidence that nothing was published**: someone may
 * have deleted the copy. The one proof that it wasn't is the prepared file,
 * still at the name that only the publishing rename takes away.
 */
export function classifyCopy(copy: JournalledCopy, contents: StoredContents): CopyState {
  const { outcomes } = copy;
  const { project, prepared } = contents;
  if (outcomes.includes('not-published')) {
    // Beside any other outcome it contradicts the record, so nothing is known.
    return outcomes.length === 1 ? 'not-published' : 'unresolved';
  }
  if (outcomes.includes('published') || outcomes.includes('kept')) {
    return project.state === 'absent' ? 'published-then-deleted' : 'published';
  }
  if (outcomes.includes('removed')) return 'removed';
  // The copy is only begun once its record is complete.
  if (!copy.begun) return 'not-published';

  if (copy.record && holdsExactly(contents, copy.record.contents)) return 'published';
  if (project.state !== 'absent') return 'finding';
  return prepared.some(({ operation }) => operation === copy.operation)
    ? 'not-published'
    : 'unresolved';
}

/** Whether a published Project consists of exactly this, and of no other Language. */
function holdsExactly({ project, languages }: StoredContents, expected: ProjectInventory): boolean {
  const stamps = new Map(expected.languages.map(({ id, stamp }) => [id, stamp]));
  return (
    project.state === 'present' &&
    project.stamp === expected.stamp &&
    languages.length === stamps.size &&
    languages.every(({ id, stamp }) => stamps.get(id) === stamp)
  );
}

/** An operation that is still open: it may have made a copy, or made another one. */
export type UnsettledCopy = {
  readonly copy: JournalledCopy;
  readonly state: 'finding' | 'unresolved';
};

export type CopyReview = {
  readonly unsettled: readonly UnsettledCopy[];
  /** Operations whose outcome is now certain and isn't written down yet. */
  readonly decided: readonly {
    readonly copy: JournalledCopy;
    readonly state: 'published' | 'not-published';
    readonly contents: StoredContents;
  }[];
  readonly unidentified: readonly string[];
};

/**
 * Looks at every open operation and writes nothing, so that a page may use it.
 * Fails with `ProjectFileFailure` when the records can't be read.
 */
export async function reviewCopies(deps: ProjectWorkspaceDeps): Promise<CopyReview> {
  const { copies, unidentified } = await deps.journal.read();
  const unsettled: UnsettledCopy[] = [];
  const decided: CopyReview['decided'][number][] = [];

  for (const copy of withRemembered(copies, deps.ledger.unsettled)) {
    if (isSettled(copy)) continue;
    let contents: StoredContents;
    try {
      contents = await deps.contents.inspect(copy.copy);
    } catch (failure) {
      if (!(failure instanceof ProjectFileFailure)) throw failure;
      unsettled.push({ copy, state: 'unresolved' });
      continue;
    }
    // Confirmed earlier in this run, even if writing that down failed.
    const state = deps.ledger.isConfirmed(copy.operation)
      ? 'published'
      : classifyCopy(copy, contents);
    if (state === 'published' || state === 'not-published') {
      decided.push({ copy, state, contents });
    } else {
      unsettled.push({ copy, state: state === 'finding' ? 'finding' : 'unresolved' });
    }
  }

  deps.ledger.rememberUnsettled([...unsettled, ...decided].map(({ copy }) => copy));
  return { unsettled, decided, unidentified };
}

/**
 * Looks at every open operation, and writes down each outcome that is certain
 * now. Commands use this, before they rely on what is known.
 */
export async function settleCopies(
  deps: ProjectWorkspaceDeps,
): Promise<Pick<CopyReview, 'unsettled' | 'unidentified'>> {
  const { decided, ...review } = await reviewCopies(deps);
  for (const { copy, state, contents } of decided) {
    if (state === 'published') confirmCopy(deps, copy);
    await deps.journal.conclude(copy, state);
    if (state === 'not-published') await clearPrepared(deps, copy, contents);
  }
  deps.ledger.rememberUnsettled(review.unsettled.map(({ copy }) => copy));
  return review;
}

export function confirmCopy({ ledger }: ProjectWorkspaceDeps, copy: JournalledCopy): void {
  const { operation, source, record } = copy;
  ledger.confirm({ operation, source, copy: copy.copy, name: record?.name ?? null });
}

/**
 * Clears what a copy left behind, once it is written down that it was never
 * published: until then the prepared file is the evidence. Where nothing can be
 * removed safely the file stays, and nothing reads it.
 */
export async function clearPrepared(
  deps: ProjectWorkspaceDeps,
  { copy, operation, record }: JournalledCopy,
  contents: StoredContents,
): Promise<void> {
  const prepared = contents.prepared.find((left) => left.operation === operation)?.stamp ?? null;
  // Only the Languages this copy was going to have. Anything else isn't its own.
  const languages = contents.languages.length > 0 ? (record?.contents.languages ?? []) : [];
  if (!prepared && languages.length === 0) return;
  try {
    await deps.remover.clearUnpublished(copy, operation, { prepared, languages });
  } catch (failure) {
    if (!(failure instanceof ProjectFileFailure)) throw failure;
    // Only a leftover file. The copy itself is settled.
    deps.tracer.trace(failure);
  }
}

/** What a copy that was never published left behind. */
export async function findLeftovers(
  deps: ProjectWorkspaceDeps,
  { copy, operation }: Pick<JournalledCopy, 'copy' | 'operation'>,
): Promise<Leftovers> {
  try {
    return (await deps.contents.holdsAnythingOf(copy, operation)) ? 'some' : 'none';
  } catch (failure) {
    if (!(failure instanceof ProjectFileFailure)) throw failure;
    deps.tracer.trace(failure);
    return 'unknown';
  }
}

/**
 * The same, for every attempt of this run to copy a Project that published
 * nothing, or `null` when there was none. An earlier one counts as well: trying
 * again has other file names, and neither touches nor clears its files.
 */
export async function reviewLeftovers(
  deps: ProjectWorkspaceDeps,
  source: ProjectId,
): Promise<Leftovers | null> {
  let found: Leftovers | null = null;
  for (const copy of deps.ledger.unpublishedOf(source)) {
    const left = await findLeftovers(deps, copy);
    if (left === 'some') return 'some';
    if (left === 'none') deps.ledger.forgetUnpublished(copy.operation);
    if (found !== 'unknown') found = left;
  }
  return found;
}

function isSettled({ outcomes }: JournalledCopy): boolean {
  return outcomes.length > 0 && !(outcomes.includes('not-published') && outcomes.length > 1);
}

/** The records, and what this run remembers of any that are gone or damaged since. */
function withRemembered(
  copies: readonly JournalledCopy[],
  remembered: readonly JournalledCopy[],
): readonly JournalledCopy[] {
  const known = new Map(remembered.map((copy) => [copy.operation, copy]));
  const current = copies.map((copy) => {
    const before = known.get(copy.operation);
    known.delete(copy.operation);
    return copy.record || !before?.record ? copy : { ...copy, record: before.record, begun: true };
  });
  return [...current, ...known.values()];
}
