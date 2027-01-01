import {
  isOperationId,
  ProjectFileFailure,
  toOperationId,
  type Project,
  type ProjectId,
  type UnclaimedEntry,
} from '@sayva/domain';
import { traced } from '../workspace/traced.js';
import { confirmCopy, reviewCopies, settleCopies, type CopyReview } from './copy-state.js';
import { languagesLeft, reviewDeletions, type UnfinishedDeletion } from './deletion-state.js';
import { toEntryLabel } from './entry-label.js';
import type { DismissCopyResult, KeepCopyResult, ProjectFinding } from './project-models.js';
import type { ProjectWorkspaceDeps } from './project-workspace.js';

/**
 * Query. What the author should know about the workspace, apart from the list.
 *
 * It doesn't depend on the list: a workspace whose list can't be read may be
 * the one with something to say. It writes nothing (AD-07).
 */
export async function viewFindingsUseCase(
  deps: ProjectWorkspaceDeps,
): Promise<readonly ProjectFinding[]> {
  try {
    const deletions = await reviewDeletions(deps);
    const copies = await reviewCopies(deps);
    // What belongs to an open operation is part of that, and isn't said twice.
    const explained = new Set<ProjectId>([
      ...deletions.unfinished.map(({ deletion }) => deletion.project),
      ...[...copies.unsettled, ...copies.decided].map(({ copy }) => copy.copy),
    ]);
    return [
      ...deletions.unfinished.map(deletionFinding),
      ...(await copyFindings(deps, copies)),
      ...(await entryFindings(deps, explained)),
    ];
  } catch (failure) {
    const unreadable = { kind: 'recovery-unreadable' as const, ...traced(deps, failure) };
    return [unreadable, ...(await entryFindings(deps, new Set()))];
  }
}

function deletionFinding({ deletion, contents }: UnfinishedDeletion): ProjectFinding {
  const { operation, project, record } = deletion;
  const left = record && contents ? languagesLeft(record, contents).length : null;
  return {
    kind: 'unfinished-deletion',
    operationId: operation,
    name: record?.name ?? null,
    projectId: project,
    languages:
      record && left !== null
        ? { gone: record.languages.length - left, of: record.languages.length }
        : null,
  };
}

async function copyFindings(
  deps: ProjectWorkspaceDeps,
  { unsettled, unidentified }: Pick<CopyReview, 'unsettled' | 'unidentified'>,
): Promise<ProjectFinding[]> {
  const findings: ProjectFinding[] = [];
  for (const { copy, state } of unsettled) {
    const { operation: operationId, record, dismissed } = copy;
    if (state === 'unresolved') {
      findings.push({ kind: 'uncertain-copy', operationId, name: record?.name ?? null, dismissed });
    } else {
      const project = await readable(deps, copy.copy);
      findings.push({
        kind: 'changed-copy',
        operationId,
        name: project?.name ?? record?.name ?? null,
        canKeep: project !== null,
      });
    }
  }
  for (const entry of unidentified) {
    findings.push({ kind: 'unidentified-record', entry: toEntryLabel(entry) });
  }
  return findings;
}

/** Beyond this, unclassified files are only counted: a folder can hold any number. */
const MOST_LISTED = 20;

/** Links, and what Studio doesn't recognise (T12). `explained` is said elsewhere. */
async function entryFindings(
  deps: ProjectWorkspaceDeps,
  explained: ReadonlySet<ProjectId>,
): Promise<ProjectFinding[]> {
  try {
    const links = await deps.contents.findLinks();
    const found = await deps.contents.findUnclaimed();
    const unclaimed = found.filter(({ project }) => project === null || !explained.has(project));
    const findings: ProjectFinding[] = links.map((entry) => ({
      kind: 'linked-entry',
      entry: toEntryLabel(entry),
    }));
    if (unclaimed.length > 0) {
      findings.push({
        kind: 'unclassified-files',
        entries: unclaimed.slice(0, MOST_LISTED).map(({ entry }) => toEntryLabel(entry)),
        more: Math.max(0, unclaimed.length - MOST_LISTED),
        blocks: await blockedBy(deps, unclaimed),
      });
    }
    return findings;
  } catch (failure) {
    if (!(failure instanceof ProjectFileFailure)) throw failure;
    // The workspace itself can't be listed, which the list says too.
    return [];
  }
}

/** The Projects in whose folders these are, as far as they can be read. */
async function blockedBy(
  deps: ProjectWorkspaceDeps,
  unclaimed: readonly UnclaimedEntry[],
): Promise<string[]> {
  const ids = [...new Set(unclaimed.flatMap(({ project }) => project ?? []))].slice(0, MOST_LISTED);
  const projects = await Promise.all(ids.map((id) => readable(deps, id)));
  return projects.flatMap((project) => project?.name ?? []);
}

export type KeepCopyRequest = { operationId: string };

/**
 * Command. Accepts a copy that isn't what its record describes — ADR-006 WL-16.
 *
 * Only a file that opens as a valid Project with the recorded id can be kept.
 */
export async function keepCopyUseCase(
  deps: ProjectWorkspaceDeps,
  request: KeepCopyRequest,
): Promise<KeepCopyResult> {
  if (!isOperationId(request.operationId)) return { status: 'nothing-to-keep' };
  const operation = toOperationId(request.operationId);
  try {
    const { unsettled } = await settleCopies(deps);
    const finding = unsettled.find(({ copy }) => copy.operation === operation);
    if (finding?.state !== 'finding' || !(await readable(deps, finding.copy.copy))) {
      return { status: 'nothing-to-keep' };
    }
    await deps.journal.conclude(finding.copy, 'kept');
    confirmCopy(deps, finding.copy);
    return { status: 'kept' };
  } catch (failure) {
    return { status: 'keep-failed', ...traced(deps, failure) };
  }
}

export type DismissCopyRequest = { operationId: string };

/**
 * Command. Notes that the author doesn't want the notice of an uncertain copy
 * any more — ADR-006 WL-24.
 *
 * It decides nothing about the copy, which stays as uncertain as it was: Studio
 * goes on asking before that Project is copied again.
 */
export async function dismissCopyUseCase(
  deps: ProjectWorkspaceDeps,
  request: DismissCopyRequest,
): Promise<DismissCopyResult> {
  if (!isOperationId(request.operationId)) return { status: 'nothing-to-dismiss' };
  const operation = toOperationId(request.operationId);
  try {
    const { unsettled } = await settleCopies(deps);
    const uncertain = unsettled.find(({ copy }) => copy.operation === operation);
    if (uncertain?.state !== 'unresolved') return { status: 'nothing-to-dismiss' };
    await deps.journal.dismiss(uncertain.copy);
    return { status: 'dismissed' };
  } catch (failure) {
    return { status: 'dismiss-failed', ...traced(deps, failure) };
  }
}

async function readable(deps: ProjectWorkspaceDeps, id: ProjectId): Promise<Project | null> {
  try {
    return await deps.projects.findById(id);
  } catch (failure) {
    if (!(failure instanceof ProjectFileFailure)) throw failure;
    return null;
  }
}
