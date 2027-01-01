import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import type { Language, LanguageRepository, ProjectId } from '@sayva/domain';
import { messageOf, underlying } from '../project/file-fields.js';
import { ProjectFileError } from '../project/project-file-error.js';
import { withContainedFolder } from '../workspace/contained-folder.js';
import type { WorkspaceFolder } from '../workspace/folder-identity.js';
import { readNestedFolder, type FolderContents } from '../workspace/read-nested-folder.js';
import { availabilityOf } from '../workspace/windows-helper.js';
import { deserializeLanguage, serializeLanguage } from './language-file.js';
import {
  languageFileName,
  languageOf,
  languagesPath,
  looksLikeLanguage,
  LANGUAGES_FOLDER,
  withLanguagesFolder,
} from './language-folder.js';

/**
 * `LanguageRepository` over the workspace folder — ADR-006 WL-17.
 *
 * One file for each Language, in its Project's own folder. A Language's name,
 * folder and content must agree on which Language it is and whose, or it isn't
 * read: a copied or moved file would otherwise answer to the wrong id.
 */
export function createFilesystemLanguageRepository(workspace: WorkspaceFolder): LanguageRepository {
  /** Reads a Project's Languages folder, or passes `null` when it has none. */
  async function inFolder<T>(
    projectId: ProjectId,
    read: (folder: FolderContents | null) => Promise<T>,
  ): Promise<T> {
    try {
      return await readNestedFolder(workspace, [projectId, LANGUAGES_FOLDER], read);
    } catch (error) {
      if (error instanceof ProjectFileError) throw error;
      const folder = languagesPath(workspace.path, projectId);
      throw new ProjectFileError(workspace.path, folder, 'could not be listed.', { cause: error });
    }
  }

  async function readLanguage(
    folder: FolderContents,
    entry: FolderContents['entries'][number],
    projectId: ProjectId,
  ): Promise<Language> {
    const file = path.join(languagesPath(workspace.path, projectId), entry.name);
    if (!entry.isFile())
      throw new ProjectFileError(workspace.path, file, "isn't an ordinary file.");
    const id = languageOf(entry.name);
    if (id === null)
      throw new ProjectFileError(workspace.path, file, "isn't named after a Language.");

    let contents: string;
    try {
      contents = await readFile(folder.at(entry.name), 'utf8');
    } catch (error) {
      throw new ProjectFileError(workspace.path, file, 'could not be read.', { cause: error });
    }
    let language: Language;
    try {
      language = deserializeLanguage(contents);
    } catch (error) {
      throw new ProjectFileError(workspace.path, file, messageOf(error), {
        cause: underlying(error),
      });
    }
    if (language.id !== id) {
      throw new ProjectFileError(workspace.path, file, `contains the Language "${language.id}".`);
    }
    if (language.projectId !== projectId) {
      throw new ProjectFileError(
        workspace.path,
        file,
        `belongs to the Project "${language.projectId}".`,
      );
    }
    return language;
  }

  return {
    findById: (projectId, id) =>
      inFolder(projectId, async (folder) => {
        const entry = folder?.entries.find(({ name }) => languageOf(name) === id);
        return folder && entry ? readLanguage(folder, entry, projectId) : null;
      }),

    /** Every `.json` file counts. One that isn't a readable Language fails the call (T4). */
    findAllByProject: (projectId) =>
      inFolder(projectId, async (folder) => {
        if (!folder) return [];
        const files = folder.entries.filter(({ name }) => looksLikeLanguage(name));
        return Promise.all(files.map((entry) => readLanguage(folder, entry, projectId)));
      }),

    /**
     * A new Language is written beside the Projects, then renamed into place. A
     * stored one is replaced only while it still holds `previous`, and no other
     * program can change it in between.
     *
     * An interrupted write leaves nothing in the Project's own folder, where a
     * file that nobody listed would stop the Project from being deleted (T12).
     */
    async save(language, previous) {
      const name = languageFileName(language.id);
      const file = path.join(languagesPath(workspace.path, language.projectId), name);
      try {
        await withContainedFolder(workspace, (root) =>
          withLanguagesFolder(workspace, root, language.projectId, (languages) => {
            const file = {
              name,
              temporaryName: `${name}.${randomUUID()}.tmp`,
              contents: serializeLanguage(language),
            };
            return previous
              ? languages.replace(file, (stored) => holds(stored, previous))
              : languages.write({ ...file, temporaryIn: 'workspace' });
          }),
        );
      } catch (error) {
        throw new ProjectFileError(workspace.path, file, 'could not be written.', { cause: error });
      }
    },

    availability: () => availabilityOf(workspace.helper),
  };
}

/** Whether a file's contents are exactly this Language, however they are laid out. */
function holds(contents: string, language: Language): boolean {
  return serializeLanguage(deserializeLanguage(contents)) === serializeLanguage(language);
}
