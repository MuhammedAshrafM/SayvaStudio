import {
  createLanguage,
  isDisplayName,
  isOperationId,
  toOperationId,
  type Language,
} from '@sayva/domain';
import type { ProjectWorkspaceDeps } from '../project/project-workspace.js';
import { traced } from '../workspace/traced.js';
import { openLanguagesForChange } from './language-access.js';
import { LanguageInput } from './language-input.js';
import { toLanguageView, type CreateLanguageResult } from './language-models.js';

export type CreateLanguageRequest = {
  projectId: string;
  /** Which attempt this is. Sending the same one again finds the same Language (N4). */
  operationId: string;
  code: string;
  /** The name in the base locale. */
  name: string;
  baseLocale: string;
  /** Supported besides the base locale. */
  otherLocales: readonly string[];
};

/**
 * Command. Adds a Draft to a Project — P14.
 *
 * The attempt's id is kept in the Language itself, so a repeat finds it however
 * long ago the first one was, and whatever was typed since.
 */
export async function createLanguageUseCase(
  deps: ProjectWorkspaceDeps,
  request: CreateLanguageRequest,
): Promise<CreateLanguageResult> {
  if (!isOperationId(request.operationId)) {
    return { status: 'invalid', problems: [{ field: 'operationId', problem: 'malformed' }] };
  }
  const createdIn = toOperationId(request.operationId);
  const opened = await openLanguagesForChange(deps, request.projectId);
  if ('status' in opened) return opened;
  const { project, languages } = opened;

  const earlier = languages.find((language) => language.createdIn === createdIn);
  if (earlier) return { status: 'created', language: toLanguageView(earlier, deps) };

  const input = new LanguageInput();
  const code = input.code(request.code, languages);
  if (!isDisplayName(request.name)) input.note({ field: 'name', problem: 'required' });
  const baseLocale = input.locale('baseLocale', request.baseLocale);
  const otherLocales = input.locales(request.otherLocales, baseLocale ? [baseLocale] : []);
  if (!code || !baseLocale || input.problems.length > 0) {
    return { status: 'invalid', problems: input.problems };
  }

  const language: Language = createLanguage(
    { projectId: project.id, code, displayName: request.name, baseLocale, otherLocales, createdIn },
    deps,
  );
  try {
    await deps.languages.save(language, null);
  } catch (failure) {
    return { status: 'write-failed', ...traced(deps, failure) };
  }
  return { status: 'created', language: toLanguageView(language, deps) };
}
