import {
  isLanguageId,
  isProjectId,
  ProjectFileFailure,
  toLanguageId,
  toProjectId,
  type Language,
  type Project,
} from '@sayva/domain';
import { settleCopies } from '../project/copy-state.js';
import {
  isBeingDeleted,
  partlyDeleted,
  reviewDeletions,
  settleDeletions,
} from '../project/deletion-state.js';
import type { ProjectWorkspaceDeps } from '../project/project-workspace.js';
import { traced, type TracedFailure } from '../workspace/traced.js';
import { toLanguageOwner, type LanguageAccessProblem } from './language-models.js';

/** A Project whose Languages could all be read. */
export type OpenedLanguages = {
  readonly project: Project;
  readonly languages: readonly Language[];
};

/**
 * Reads a Project with all its Languages, for a query. It writes nothing, and
 * one Language that can't be read fails it (T4).
 */
export async function openLanguages(
  deps: ProjectWorkspaceDeps,
  projectId: string,
): Promise<OpenedLanguages | LanguageAccessProblem> {
  if (!isProjectId(projectId)) return { status: 'not-here', missing: 'project' };
  const id = toProjectId(projectId);
  try {
    const project = await deps.projects.findById(id);
    if (!project) return { status: 'not-here', missing: 'project' };
    const { unfinished } = await reviewDeletions(deps);
    if (isBeingDeleted(unfinished, id)) return partlyDeleted(deps);
    return { project, languages: await deps.languages.findAllByProject(id) };
  } catch (failure) {
    return { status: 'cant-read', ...traced(deps, failure) };
  }
}

/**
 * The same, for a command. Open Duplicates and deletions are settled first: a
 * change to a copy whose outcome is open would later look like damage (WL-16).
 *
 * Settling writes records. So where no Language can be stored, the command ends
 * before it, and the workspace stays exactly as it is (T21).
 */
export async function openLanguagesForChange(
  deps: ProjectWorkspaceDeps,
  projectId: string,
): Promise<
  | OpenedLanguages
  | LanguageAccessProblem
  | { readonly status: 'unsettled-copy' }
  | ({ readonly status: 'write-failed' } & TracedFailure)
> {
  const opened = await openLanguages(deps, projectId);
  if ('status' in opened) return opened;
  if ((await deps.languages.availability()) !== null) {
    const failure = new ProjectFileFailure('No Language can be stored here.', opened.project.id);
    return { status: 'write-failed', ...traced(deps, failure) };
  }
  try {
    const { unsettled } = await settleCopies(deps);
    await settleDeletions(deps);
    const isUnsettled = unsettled.some(({ copy }) => copy.copy === opened.project.id);
    return isUnsettled ? { status: 'unsettled-copy' } : opened;
  } catch (failure) {
    return { status: 'cant-read', ...traced(deps, failure) };
  }
}

/** The Language with this id among those that were read. */
export function pick(
  { project, languages }: OpenedLanguages,
  languageId: string,
): Language | LanguageAccessProblem {
  const id = isLanguageId(languageId) ? toLanguageId(languageId) : null;
  return (
    languages.find((language) => language.id === id) ?? {
      status: 'not-here',
      missing: 'language',
      project: toLanguageOwner(project),
    }
  );
}
