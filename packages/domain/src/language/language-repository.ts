import type { ProjectId } from '../project/project-id.js';
import type { ProtectionAvailability } from '../workspace/workspace.js';
import type { LanguageId } from './language-id.js';
import type { Language } from './language.js';

/**
 * The Language port — Architecture Blueprint §3, ADR-006 WL-17.
 *
 * A Language is found by its Project and its own id, never by its Code. Every
 * method fails with `ProjectFileFailure`, whose `location` is the Language's
 * file or folder.
 *
 * There is no `delete`: deleting one Language is deferred (P19a), and a Project
 * takes its Languages with it through `StoredContentsRemover`.
 */
export interface LanguageRepository {
  findById(projectId: ProjectId, id: LanguageId): Promise<Language | null>;
  /**
   * Every Language of a Project. One that can't be read fails the whole call:
   * a shorter list would look like a deletion (T4).
   */
  findAllByProject(projectId: ProjectId): Promise<readonly Language[]>;
  /**
   * Stores a new Language, or replaces `previous`: exactly what was read before
   * the edit. It fails when something else is stored by then, because another
   * program changed it and that change must not be lost.
   *
   * It always fails where `availability()` isn't `null`, for a new one, too.
   */
  save(language: Language, previous: Language | null): Promise<void>;
  /** Whether Languages can be stored here at all, new or changed. */
  availability(): Promise<ProtectionAvailability>;
}
