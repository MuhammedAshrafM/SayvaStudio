import type { Language } from '@sayva/domain';
import type { ProjectWorkspaceDeps } from '../project/project-workspace.js';
import { openLanguages, pick } from './language-access.js';
import {
  toLanguageOwner,
  toLanguageView,
  type GetLanguageResult,
  type ListLanguagesResult,
} from './language-models.js';

export type ListLanguagesRequest = { projectId: string };
export type GetLanguageRequest = { projectId: string; languageId: string };

/** Query. All of a Project's Languages, in the order of their Codes. */
export async function listLanguagesUseCase(
  deps: ProjectWorkspaceDeps,
  request: ListLanguagesRequest,
): Promise<ListLanguagesResult> {
  const opened = await openLanguages(deps, request.projectId);
  if ('status' in opened) return opened;
  return {
    status: 'listed',
    project: toLanguageOwner(opened.project),
    languages: [...opened.languages].sort(byCode).map((language) => toLanguageView(language, deps)),
    changesUnavailable: await deps.languages.availability(),
  };
}

/** Codes are lowercase ASCII and unique, so this order is complete and never varies. */
function byCode(one: Language, other: Language): number {
  return one.code < other.code ? -1 : 1;
}

/** Query. One Language. */
export async function getLanguageUseCase(
  deps: ProjectWorkspaceDeps,
  request: GetLanguageRequest,
): Promise<GetLanguageResult> {
  const opened = await openLanguages(deps, request.projectId);
  if ('status' in opened) return opened;
  const language = pick(opened, request.languageId);
  if ('status' in language) return language;
  return {
    status: 'found',
    project: toLanguageOwner(opened.project),
    language: toLanguageView(language, deps),
    changesUnavailable: await deps.languages.availability(),
  };
}
