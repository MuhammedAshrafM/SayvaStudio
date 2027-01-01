import type { FailureTracer } from '@sayva/domain';
import type { TracedFailure } from '../workspace/traced.js';
import { createTurns, type ProjectWorkspaces } from '../workspace/turns.js';
import {
  activateLanguageUseCase,
  archiveLanguageUseCase,
  restoreLanguageUseCase,
  type ChangeLanguageStateRequest,
} from './change-language-state.js';
import { createLanguageUseCase, type CreateLanguageRequest } from './create-language.js';
import type {
  ChangeLanguageStateResult,
  CreateLanguageResult,
  GetLanguageResult,
  ListLanguagesResult,
  UpdateLanguageResult,
} from './language-models.js';
import {
  getLanguageUseCase,
  listLanguagesUseCase,
  type GetLanguageRequest,
  type ListLanguagesRequest,
} from './language-queries.js';
import { updateLanguageUseCase, type UpdateLanguageRequest } from './update-language.js';

/**
 * The Language use cases, ready to run: each one takes a single turn in the
 * same queue as the Project's (ADR-006 WL-05), and this is all the UI is given.
 */
export type LanguageService = {
  listLanguages(request: ListLanguagesRequest): Promise<ListLanguagesResult>;
  getLanguage(request: GetLanguageRequest): Promise<GetLanguageResult>;
  createLanguage(request: CreateLanguageRequest): Promise<CreateLanguageResult>;
  updateLanguage(request: UpdateLanguageRequest): Promise<UpdateLanguageResult>;
  activateLanguage(request: ChangeLanguageStateRequest): Promise<ChangeLanguageStateResult>;
  archiveLanguage(request: ChangeLanguageStateRequest): Promise<ChangeLanguageStateResult>;
  restoreLanguage(request: ChangeLanguageStateRequest): Promise<ChangeLanguageStateResult>;
};

export function createLanguageService(service: {
  workspaces: ProjectWorkspaces;
  tracer: FailureTracer;
}): LanguageService {
  const inTurn = createTurns(service);
  // Without a workspace there is no Project, and nothing here makes one.
  const otherwise = {
    missing: () => ({ status: 'not-here', missing: 'project' }) as const,
    failed: (failure: TracedFailure) => ({ status: 'cant-read', ...failure }) as const,
  };

  return {
    listLanguages: (request) =>
      inTurn<ListLanguagesResult>((deps) => listLanguagesUseCase(deps, request), otherwise),
    getLanguage: (request) =>
      inTurn<GetLanguageResult>((deps) => getLanguageUseCase(deps, request), otherwise),
    createLanguage: (request) =>
      inTurn<CreateLanguageResult>((deps) => createLanguageUseCase(deps, request), otherwise),
    updateLanguage: (request) =>
      inTurn<UpdateLanguageResult>((deps) => updateLanguageUseCase(deps, request), otherwise),
    activateLanguage: (request) =>
      inTurn<ChangeLanguageStateResult>(
        (deps) => activateLanguageUseCase(deps, request),
        otherwise,
      ),
    archiveLanguage: (request) =>
      inTurn<ChangeLanguageStateResult>((deps) => archiveLanguageUseCase(deps, request), otherwise),
    restoreLanguage: (request) =>
      inTurn<ChangeLanguageStateResult>((deps) => restoreLanguageUseCase(deps, request), otherwise),
  };
}
