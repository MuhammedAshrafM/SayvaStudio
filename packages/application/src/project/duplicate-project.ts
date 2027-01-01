import {
  copyLanguage,
  createProject,
  isOperationId,
  isProjectId,
  newOperationId,
  toOperationId,
  toProjectId,
  CURRENT_PROJECT_SCHEMA_VERSION,
  ProjectFileFailure,
  ProjectNameRequiredError,
  type Clock,
  type CopyRecord,
  type IdGenerator,
  type JournalledCopy,
  type Language,
  type OperationId,
  type Project,
  type ProjectId,
  type StoredContents,
} from '@sayva/domain';
import { traced, type TracedFailure } from '../workspace/traced.js';
import type { WaitingDuplicate } from './copy-ledger.js';
import {
  classifyCopy,
  clearPrepared,
  confirmCopy,
  findLeftovers,
  reviewLeftovers,
  settleCopies,
  type CopyReview,
  type UnsettledCopy,
} from './copy-state.js';
import { readCopyToken } from './copy-token.js';
import { isBeingDeleted, reviewDeletions, type UnfinishedDeletion } from './deletion-state.js';
import {
  toProjectView,
  type DuplicateBlockedReason,
  type DuplicateProjectResult,
  type Leftovers,
  type ProjectListView,
} from './project-models.js';
import type { ProjectWorkspaceDeps } from './project-workspace.js';

export type DuplicateProjectRequest = {
  id: string;
  /** The copy's name. Required, like any Project's — it is a new entity. */
  name: string;
  /** What the page had seen, as the page was given it. */
  copyToken: string;
  /**
   * Which attempt this is — N1. Sending the same one again never makes a second
   * copy, whatever else changed. A deliberate new Duplicate has a new one.
   */
  operationId: string;
};

/**
 * Whether Domain accepts a name — the Duplicate closure's D3, which checks it
 * before anything is read. Domain offers the rule only through `createProject`,
 * so this makes a Project and discards it.
 */
export function acceptsProjectName(
  name: string,
  factory: { ids: IdGenerator; clock: Clock },
): boolean {
  try {
    createProject({ name, schemaVersion: CURRENT_PROJECT_SCHEMA_VERSION }, factory);
    return true;
  } catch (error) {
    if (error instanceof ProjectNameRequiredError) return false;
    throw error;
  }
}

/**
 * Command. Copies a Project and its Languages under fresh identities.
 *
 * The Duplicate closure's order holds (D1–D10): the name, then the source as
 * Open classifies it, then the copy — a new id, new timestamps, the source's
 * tags, no notes, at the current schema version — and the source is only read.
 * Its Languages come along with everything in them, in the state they are in
 * (P8a, P8b).
 *
 * Between the source and the copy, ADR-006 adds what makes it safe to repeat:
 * unfinished copies are settled first, and the author is asked before a copy
 * that may already exist (WL-15), or once the source has changed (WL-20).
 */
export async function duplicateProjectUseCase(
  deps: ProjectWorkspaceDeps,
  request: DuplicateProjectRequest,
): Promise<DuplicateProjectResult> {
  if (!acceptsProjectName(request.name, deps)) return { status: 'invalid-name' };
  if (!isProjectId(request.id)) return { status: 'not-here' };
  if (!isOperationId(request.operationId)) return blocked(deps, 'stale-page');
  const source = toProjectId(request.id);
  const operation = toOperationId(request.operationId);

  const earlier = await recall(deps, operation, source);
  if (earlier) return earlier;

  const { name } = request;
  const seenUpTo = readCopyToken(deps, request.copyToken);
  const result = await copyUnlessAsking(deps, { source, name, seenUpTo }, operation, null);
  // The question has its own operation, and repeating this one asks it again.
  if (result.status === 'confirm') deps.ledger.finish(operation, { source, result });
  return result;
}

export type ConfirmDuplicateRequest = { operationId: string };

/**
 * Command. Answers the question a Duplicate asked, once.
 *
 * The browser sends only the operation's id: what was asked is held by the
 * server. Everything is checked again, and the answer counts only if the
 * question would still be the same.
 */
export async function confirmDuplicateUseCase(
  deps: ProjectWorkspaceDeps,
  request: ConfirmDuplicateRequest,
): Promise<DuplicateProjectResult> {
  if (!isOperationId(request.operationId)) return blocked(deps, 'stale-question');
  const operation = toOperationId(request.operationId);

  const question = deps.ledger.take(operation);
  if (!question) {
    return (await recall(deps, operation, null)) ?? blocked(deps, 'stale-question');
  }
  const result = await copyUnlessAsking(deps, question, operation, question);
  deps.ledger.finish(operation, { source: question.source, result });
  return result;
}

/** What is said about an attempt that published nothing — ADR-006 WL-25. */
const MADE_NO_COPY: Record<Leftovers, DuplicateBlockedReason> = {
  none: 'made-nothing',
  some: 'left-files',
  unknown: 'may-have-left-files',
};

/**
 * How an operation already ended, or `null` when it never began — ADR-006 WL-19.
 *
 * This run's memory answers first, and after a restart the records do. When
 * neither can say that nothing was begun, nothing is copied.
 */
async function recall(
  deps: ProjectWorkspaceDeps,
  operation: OperationId,
  source: ProjectId | null,
): Promise<DuplicateProjectResult | null> {
  const isOther = (known: string) => source !== null && known !== source;
  const finished = deps.ledger.resultOf(operation);
  if (finished) {
    return isOther(finished.source) ? blocked(deps, 'outcome-unknown') : finished.result;
  }

  let copy: JournalledCopy | undefined;
  let isOpen: boolean;
  try {
    const { unsettled } = await settleCopies(deps);
    isOpen = unsettled.some((open) => open.copy.operation === operation);
    copy = (await deps.journal.read()).copies.find((known) => known.operation === operation);
  } catch (failure) {
    const refusal = {
      status: 'blocked',
      reason: 'recovery-unreadable',
      ...traced(deps, failure),
    } as const;
    return source ? withLeftovers(deps, source, refusal) : refusal;
  }
  if (!copy && !isOpen) return null;
  if (copy && isOther(copy.source)) return blocked(deps, 'outcome-unknown');
  if (!copy || isOpen) return uncertain(deps, null);
  const { outcomes } = copy;
  try {
    // Only the copy itself shows that it was made. That one was is not claimed
    // once it is gone, whatever the records say.
    const project = await deps.projects.findById(copy.copy);
    if (!project) {
      const wasNotPublished = outcomes.every((outcome) => outcome === 'not-published');
      return blocked(
        deps,
        wasNotPublished ? MADE_NO_COPY[await findLeftovers(deps, copy)] : 'outcome-unknown',
      );
    }
    return outcomes.includes('published') || outcomes.includes('kept')
      ? { status: 'duplicated', project: toProjectView(project) }
      : blocked(deps, 'outcome-unknown');
  } catch (failure) {
    if (!(failure instanceof ProjectFileFailure)) throw failure;
    return uncertain(deps, failure);
  }
}

/** A copy stores Languages, too, so it needs what creating one needs (WL-17). */
async function canStoreLanguages({ languages }: ProjectWorkspaceDeps): Promise<boolean> {
  return (await languages.availability()) === null;
}

/**
 * Query. The listed Projects that can't be duplicated here because they have
 * Languages, so that nobody has to try it to find out. One whose Languages can't
 * be read isn't among them: its Duplicate says so itself.
 */
export async function findNotDuplicable(
  deps: ProjectWorkspaceDeps,
  list: ProjectListView,
): Promise<readonly string[]> {
  if (list.status !== 'listed' || (await canStoreLanguages(deps))) return [];
  const found: string[] = [];
  for (const { id } of list.projects) {
    try {
      if ((await deps.languages.findAllByProject(toProjectId(id))).length > 0) found.push(id);
    } catch (failure) {
      if (!(failure instanceof ProjectFileFailure)) throw failure;
    }
  }
  return found;
}

type CopyRequest = {
  readonly source: string;
  readonly name: string;
  readonly seenUpTo: number | null;
};

/** What the author agreed to, when they were asked. */
type Agreement = Pick<WaitingDuplicate, 'asked' | 'snapshot'>;

async function copyUnlessAsking(
  deps: ProjectWorkspaceDeps,
  request: CopyRequest,
  operation: OperationId,
  agreed: Agreement | null,
): Promise<DuplicateProjectResult> {
  const source = toProjectId(request.source);
  const prepared = await prepare(deps, request);
  if ('status' in prepared) return withLeftovers(deps, source, prepared);
  const sourceChanged = agreed !== null && agreed.snapshot !== prepared.snapshot;
  if (sourceChanged || (prepared.mustAsk && prepared.asked !== agreed?.asked)) {
    return ask(deps, prepared, sourceChanged);
  }

  const made = await makeCopy(deps, prepared, request.name, operation);
  if (made.status !== 'source-changed') {
    deps.ledger.finish(operation, { source: request.source, result: made });
    return made;
  }
  // What is left is looked for after this: preparing settles, and so clears, what is still open.
  const again = await prepare(deps, request);
  if (!('status' in again)) return ask(deps, again, true);
  if (again.status !== 'not-here') return withLeftovers(deps, source, again);
  // The drawer closes for a Project that is gone. What is left has to be said before that.
  const left = await reviewLeftovers(deps, source);
  return left === 'some' || left === 'unknown' ? blocked(deps, MADE_NO_COPY[left]) : again;
}

type Refusal = Extract<DuplicateProjectResult, { status: 'not-here' | 'cant-read' | 'blocked' }>;

/** A refusal replaces what the drawer said about an attempt before it, so it says that too. */
async function withLeftovers(
  deps: ProjectWorkspaceDeps,
  source: ProjectId,
  refusal: Refusal,
): Promise<Refusal> {
  if (refusal.status === 'not-here') return refusal;
  const leftovers = await reviewLeftovers(deps, source);
  return leftovers ? { ...refusal, leftovers } : refusal;
}

/** A source that can be copied, as it was at one moment, and what has to be asked first. */
type PreparedCopy = {
  readonly source: Project;
  readonly languages: readonly Language[];
  readonly snapshot: string;
  readonly mayExist: readonly UnsettledCopy[];
  readonly unseen: readonly { readonly operation: OperationId; readonly name: string | null }[];
  readonly mustAsk: boolean;
  readonly asked: string;
  readonly name: string;
  readonly seenUpTo: number;
};

/**
 * Reads the source, and checks everything that could stand in the way.
 *
 * The stamps are read before the content. When they are still the same just
 * before the copy is published, all that was read belongs together (N3).
 */
async function prepare(
  deps: ProjectWorkspaceDeps,
  { source: id, name, seenUpTo }: CopyRequest,
): Promise<PreparedCopy | Refusal> {
  const sourceId = toProjectId(id);
  let source: Project | null;
  let contents: StoredContents;
  let languages: readonly Language[];
  try {
    contents = await deps.contents.inspect(sourceId);
    source = await deps.projects.findById(sourceId);
    if (source === null) return { status: 'not-here' };
    if (contents.others.length > 0) return blocked(deps, 'owns-more');
    languages = await deps.languages.findAllByProject(sourceId);
    if (languages.length > 0 && !(await canStoreLanguages(deps))) {
      return blocked(deps, 'has-languages');
    }
  } catch (failure) {
    return { status: 'cant-read', ...traced(deps, failure) };
  }

  let known: Pick<CopyReview, 'unsettled' | 'unidentified'>;
  let unfinished: readonly UnfinishedDeletion[];
  try {
    known = await settleCopies(deps);
    ({ unfinished } = await reviewDeletions(deps));
  } catch (failure) {
    return { status: 'blocked', reason: 'recovery-unreadable', ...traced(deps, failure) };
  }
  if (isBeingDeleted(unfinished, sourceId)) return blocked(deps, 'unfinished-deletion');
  // Any of these files might be about this very Project.
  if (known.unidentified.length > 0) return blocked(deps, 'unidentified-record');
  if (known.unsettled.some(({ copy }) => copy.copy === sourceId)) {
    return blocked(deps, 'unsettled-source');
  }
  if (seenUpTo === null) return blocked(deps, 'stale-page');

  const mayExist = known.unsettled.filter(({ copy }) => copy.source === sourceId);
  const unseen = deps.ledger.copiesOf(sourceId, seenUpTo);
  return {
    source,
    languages,
    snapshot: describeSource(contents),
    mayExist,
    unseen,
    mustAsk: mayExist.length > 0 || unseen.length > 0,
    asked: describeQuestion(mayExist, unseen),
    name,
    seenUpTo,
  };
}

/** Asks, and keeps what was asked. Only the operation's id goes to the browser. */
async function ask(
  deps: ProjectWorkspaceDeps,
  { source, name, seenUpTo, asked, snapshot, mayExist, unseen }: PreparedCopy,
  sourceChanged: boolean,
): Promise<DuplicateProjectResult> {
  const operation = newOperationId(deps.ids);
  deps.ledger.wait(operation, { source: source.id, name, seenUpTo, asked, snapshot });
  return {
    status: 'confirm',
    operationId: operation,
    mayExist: mayExist.map(({ copy }) => ({ name: copy.record?.name ?? null })),
    copies: unseen.map(({ name: copied }) => ({ name: copied })),
    sourceChanged,
    // Without an attempt, nothing was written that could be left.
    leftovers: (await reviewLeftovers(deps, source.id)) ?? 'none',
  };
}

/** The exact operations a question is about, in an order that doesn't vary. */
function describeQuestion(
  mayExist: readonly UnsettledCopy[],
  unseen: readonly { operation: OperationId }[],
): string {
  return JSON.stringify([
    mayExist.map(({ copy, state }) => `${copy.operation} ${state}`).sort(),
    unseen.map(({ operation }) => operation).sort(),
  ]);
}

/** Everything a source consists of, by content. Equal text means nothing changed. */
function describeSource({ project, languages, others }: StoredContents): string {
  return JSON.stringify([project, languages, others]);
}

async function makeCopy(
  deps: ProjectWorkspaceDeps,
  { source, languages, snapshot }: PreparedCopy,
  name: string,
  operation: OperationId,
): Promise<DuplicateProjectResult | { readonly status: 'source-changed' }> {
  const project = createProject(
    { name, schemaVersion: CURRENT_PROJECT_SCHEMA_VERSION, tags: source.metadata.tags },
    { ids: deps.ids, clock: deps.clock },
  );
  const made = {
    project,
    languages: languages.map((language) => copyLanguage(language, project.id, deps)),
  };
  const record: CopyRecord = {
    operation,
    source: source.id,
    copy: project.id,
    name: project.name,
    contents: deps.publisher.inventoryOf(made),
  };
  const copy: JournalledCopy = {
    ...record,
    record,
    begun: true,
    outcomes: [],
    dismissed: false,
  };

  try {
    await deps.journal.begin(record);
  } catch (failure) {
    const where = traced(deps, failure);
    // The record may be there although writing it failed. No copy was begun.
    await conclude(deps, copy, 'not-published');
    return writeFailed(deps, copy, where);
  }

  const attempt = await deps.publisher.publish(operation, made, () =>
    isUnchanged(deps, source.id, snapshot),
  );
  const failure = 'failure' in attempt ? attempt.failure : null;
  const wasNotPublished = attempt.status === 'failed-before' || attempt.status === 'withdrawn';
  let state = wasNotPublished ? 'not-published' : 'unresolved';
  let contents: StoredContents | null = null;
  try {
    contents = await deps.contents.inspect(project.id);
    if (state !== 'not-published') state = classifyCopy(copy, contents);
  } catch (unreadable) {
    if (!(unreadable instanceof ProjectFileFailure)) throw unreadable;
  }

  if (state === 'published') {
    confirmCopy(deps, copy);
    await conclude(deps, copy, 'published');
    return { status: 'duplicated', project: toProjectView(project) };
  }
  if (state === 'not-published') {
    const concluded = await conclude(deps, copy, 'not-published');
    if (concluded && contents) await clearPrepared(deps, copy, contents);
    if (failure) return writeFailed(deps, copy, traced(deps, failure));
    deps.ledger.rememberUnpublished(copy);
    return { status: 'source-changed' };
  }
  deps.ledger.rememberUnsettled([...deps.ledger.unsettled, copy]);
  return uncertain(deps, failure);
}

/** Nothing was published. Whether anything is left is looked up at once, and said with it. */
async function writeFailed(
  deps: ProjectWorkspaceDeps,
  copy: JournalledCopy,
  failure: TracedFailure,
): Promise<DuplicateProjectResult> {
  deps.ledger.rememberUnpublished(copy);
  const leftovers = (await reviewLeftovers(deps, copy.source)) ?? 'none';
  return { status: 'write-failed', ...failure, leftovers };
}

/** Asked at the last moment. A source that can't be read any more did change. */
async function isUnchanged(
  deps: ProjectWorkspaceDeps,
  source: ProjectId,
  snapshot: string,
): Promise<boolean> {
  try {
    return describeSource(await deps.contents.inspect(source)) === snapshot;
  } catch (failure) {
    if (!(failure instanceof ProjectFileFailure)) throw failure;
    return false;
  }
}

/** Writes an outcome down. Failing to is not the copy's failure: it is settled later. */
async function conclude(
  deps: ProjectWorkspaceDeps,
  copy: JournalledCopy,
  outcome: 'published' | 'not-published',
): Promise<boolean> {
  try {
    await deps.journal.conclude(copy, outcome);
    return true;
  } catch (failure) {
    traced(deps, failure);
    return false;
  }
}

function uncertain(
  { tracer }: ProjectWorkspaceDeps,
  failure: ProjectFileFailure | null,
): DuplicateProjectResult {
  return {
    status: 'uncertain',
    traceId: tracer.trace(failure ?? new Error('The copy could not be confirmed.')),
    location: failure?.location ?? null,
  };
}

export function blocked(
  { tracer }: Pick<ProjectWorkspaceDeps, 'tracer'>,
  reason: DuplicateBlockedReason,
): Extract<DuplicateProjectResult, { status: 'blocked' }> {
  const traceId = tracer.trace(new Error(`Duplicate was refused: ${reason}.`));
  return { status: 'blocked', reason, traceId, location: null };
}
