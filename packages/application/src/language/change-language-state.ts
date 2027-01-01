import {
  activateLanguage,
  archiveLanguage,
  restoreLanguage,
  DomainError,
  type Clock,
  type Language,
  type LanguageState,
} from '@sayva/domain';
import type { ProjectWorkspaceDeps } from '../project/project-workspace.js';
import { traced } from '../workspace/traced.js';
import { openLanguagesForChange, pick } from './language-access.js';
import { toLanguageView, type ChangeLanguageStateResult } from './language-models.js';

export type ChangeLanguageStateRequest = { projectId: string; languageId: string };

type Move = (language: Language, clock: Clock) => Language;

/**
 * Builds one lifecycle command — P14, P15. Domain says which moves exist.
 *
 * A Language that is already where the command leads is left alone: the reply to
 * an earlier attempt may have been lost.
 */
function moves(to: LanguageState, move: Move) {
  return async (
    deps: ProjectWorkspaceDeps,
    request: ChangeLanguageStateRequest,
  ): Promise<ChangeLanguageStateResult> => {
    const opened = await openLanguagesForChange(deps, request.projectId);
    if ('status' in opened) return opened;
    const stored = pick(opened, request.languageId);
    if ('status' in stored) return stored;
    if (stored.state === to) return { status: 'saved', language: toLanguageView(stored, deps) };

    let moved: Language;
    try {
      moved = move(stored, deps.clock);
    } catch (error) {
      if (!(error instanceof DomainError)) throw error;
      return { status: 'not-allowed', state: stored.state };
    }
    try {
      await deps.languages.save(moved, stored);
    } catch (failure) {
      return { status: 'write-failed', ...traced(deps, failure) };
    }
    return { status: 'saved', language: toLanguageView(moved, deps) };
  };
}

/** Command. A Draft becomes Active, and only ever because the author asks. */
export const activateLanguageUseCase = moves('Active', activateLanguage);
/** Command. An Active Language becomes read-only. */
export const archiveLanguageUseCase = moves('Archived', archiveLanguage);
/** Command. An archived Language becomes Active again. */
export const restoreLanguageUseCase = moves('Active', restoreLanguage);
