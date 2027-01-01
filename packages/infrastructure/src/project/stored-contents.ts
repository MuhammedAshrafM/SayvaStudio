import { createHash } from 'node:crypto';
import type { Dirent } from 'node:fs';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import {
  isOperationId,
  isProjectId,
  toContentStamp,
  toOperationId,
  toProjectId,
  type ContentStamp,
  type LanguageId,
  type OperationId,
  type ProjectId,
  type RemovalResult,
  type StoredContents,
  type StoredContentsReader,
  type StoredContentsRemover,
  type StoredLanguage,
  type UnclaimedEntry,
} from '@sayva/domain';
import {
  languageFileName,
  languageOf,
  languagesPath,
  LANGUAGES_FOLDER,
} from '../language/language-folder.js';
import type { WorkspaceFolder } from '../workspace/folder-identity.js';
import { FolderNotContained } from '../workspace/folder-not-contained.js';
import { availabilityOf } from '../workspace/windows-helper.js';
import { readNestedFolder } from '../workspace/read-nested-folder.js';
import { PROJECT_FILE_EXTENSION } from './project-file.js';
import { ProjectFileError } from './project-file-error.js';
import { RECOVERY_FOLDER, recoveryFolder } from './recovery-folder.js';
import {
  removeVerified,
  type RemovalPlan,
  type RemovalStep,
  type VerifiedRemoval,
} from './verified-removal.windows.js';

const PREPARED = '.copy-';
const TEMPORARY = '.tmp';

/** Where a copy waits before it is published: `<id>.sayva.copy-<operation>.tmp`. */
export function preparedCopyName(id: ProjectId, operation: OperationId): string {
  return `${id}${PROJECT_FILE_EXTENSION}${PREPARED}${operation}${TEMPORARY}`;
}

export function stampOfContents(contents: string | Uint8Array): ContentStamp {
  return toContentStamp(createHash('sha256').update(contents).digest('hex'));
}

/** Folders in the workspace that aren't a Project's: Studio's own, and Phase 4's (SR-05). */
const RESERVED_FOLDERS: readonly string[] = [RECOVERY_FOLDER, 'assets'];

/** Files that Windows and macOS make by themselves, which say nothing about Studio. */
const SYSTEM_FILES: readonly string[] = ['desktop.ini', 'thumbs.db', '.ds_store'];

/** `StoredContentsReader` over the workspace folder — ADR-003 SR-14. */
export function createStoredContentsReader(workspace: WorkspaceFolder): StoredContentsReader {
  /**
   * The folder's own listing. On Windows it marks every reparse point as a
   * link, including types that asking about the entry would miss (WL-07).
   */
  async function entries(): Promise<Dirent[]> {
    try {
      return await readdir(workspace.path, { withFileTypes: true });
    } catch (error) {
      throw new ProjectFileError(workspace.path, workspace.path, 'could not be listed.', {
        cause: error,
      });
    }
  }

  async function stampOf(file: string, location = file): Promise<ContentStamp> {
    try {
      return stampOfContents(await readFile(file));
    } catch (error) {
      throw new ProjectFileError(workspace.path, location, 'could not be read.', { cause: error });
    }
  }

  /** What a Project's own folder holds besides Languages. Each of those goes to `onLanguage`. */
  async function lookInto(
    id: ProjectId,
    onLanguage: (language: LanguageId, file: string, location: string) => Promise<void>,
  ): Promise<string[]> {
    const others: string[] = [];
    try {
      await readNestedFolder(workspace, [id], async (folder) => {
        for (const { name } of folder?.entries ?? []) {
          if (name.toLowerCase() !== LANGUAGES_FOLDER) others.push(`${id}/${name}`);
        }
      });
      await readNestedFolder(workspace, [id, LANGUAGES_FOLDER], async (folder) => {
        for (const entry of folder?.entries ?? []) {
          const language = entry.isFile() ? languageOf(entry.name) : null;
          if (!folder || !language) {
            others.push(`${id}/${LANGUAGES_FOLDER}/${entry.name}`);
            continue;
          }
          const location = path.join(languagesPath(workspace.path, id), entry.name);
          await onLanguage(language, folder.at(entry.name), location);
        }
      });
    } catch (error) {
      if (error instanceof ProjectFileError) throw error;
      // A link, a mount, or a file where a folder belongs. It is never entered.
      if (error instanceof FolderNotContained) return [...others, id];
      const folder = path.join(workspace.path, id);
      throw new ProjectFileError(workspace.path, folder, 'could not be listed.', { cause: error });
    }
    return others;
  }

  /**
   * The same, for a look at the whole workspace. It opens no Language file, and a
   * folder that can't be looked into is named itself: neither may hide what was
   * found in the rest (T12).
   */
  async function unclaimedIn(id: ProjectId): Promise<readonly string[]> {
    try {
      return await lookInto(id, () => Promise.resolve());
    } catch (error) {
      if (error instanceof ProjectFileError) return [id];
      throw error;
    }
  }

  return {
    async inspect(id): Promise<StoredContents> {
      const projectName = `${id}${PROJECT_FILE_EXTENSION}`;
      let project: StoredContents['project'] = { state: 'absent' };
      const prepared: { operation: OperationId; stamp: ContentStamp }[] = [];
      const others: string[] = [];

      for (const entry of await entries()) {
        const name = entry.name.toLowerCase();
        const file = path.join(workspace.path, entry.name);
        const operation = operationOf(name, projectName);
        if (name === projectName) {
          if (entry.isFile()) project = { state: 'present', stamp: await stampOf(file) };
          else if (entry.isSymbolicLink()) project = { state: 'link' };
          else others.push(entry.name);
        } else if (operation && entry.isFile()) {
          prepared.push({ operation, stamp: await stampOf(file) });
        }
      }
      const languages: StoredLanguage[] = [];
      const inItsFolder = await lookInto(id, async (language, file, location) => {
        languages.push({ id: language, stamp: await stampOf(file, location) });
      });
      languages.sort((one, other) => (one.id < other.id ? -1 : 1));
      return { project, prepared, languages, others: [...others, ...inItsFolder] };
    },

    async findLinks() {
      return (await entries()).filter((entry) => entry.isSymbolicLink()).map((entry) => entry.name);
    },

    async findUnclaimed() {
      const found = await entries();
      const names = new Set(found.map((entry) => entry.name.toLowerCase()));
      const unclaimed: UnclaimedEntry[] = [];
      for (const entry of found) {
        const name = entry.name.toLowerCase();
        if (entry.isSymbolicLink() || SYSTEM_FILES.includes(name)) continue;
        if (entry.isFile() && name.endsWith(PROJECT_FILE_EXTENSION)) continue;
        if (entry.isDirectory() && RESERVED_FOLDERS.includes(name)) continue;

        const project = projectOf(name);
        const isFolderOfOne = entry.isDirectory() && project === name;
        if (isFolderOfOne && names.has(`${name}${PROJECT_FILE_EXTENSION}`)) {
          const others = await unclaimedIn(project);
          unclaimed.push(...others.map((other) => ({ entry: other, project })));
        } else {
          unclaimed.push({ entry: entry.name, project });
        }
      }
      return unclaimed;
    },

    /**
     * By name, because every file and folder that a copy makes in the workspace
     * carries its own id or its operation's. Nothing is opened, so a file that
     * can't be read is found as well.
     */
    async holdsAnythingOf(copy, operation) {
      const isOfTheCopy = ({ name }: Dirent) =>
        name.toLowerCase().startsWith(copy) || name.toLowerCase().includes(operation);
      if ((await entries()).some(isOfTheCopy)) return true;
      return recoveryFolder(workspace).read(async (records) =>
        records.some((record) => isOfTheCopy(record) && record.name.endsWith(TEMPORARY)),
      );
    },
  };
}

/** The Project that a folder or an unfinished Project file is named after. */
function projectOf(name: string): ProjectId | null {
  const [id = ''] = name.split(PROJECT_FILE_EXTENSION, 1);
  return isProjectId(id) ? toProjectId(id) : null;
}

/** The operation a prepared copy belongs to, or `null` for any other name. */
function operationOf(name: string, projectName: string): OperationId | null {
  const start = `${projectName}${PREPARED}`;
  if (!name.startsWith(start) || !name.endsWith(TEMPORARY)) return null;
  const operation = name.slice(start.length, -TEMPORARY.length);
  return isOperationId(operation) ? toOperationId(operation) : null;
}

const REMOVAL: Record<Exclude<VerifiedRemoval, 'incomplete'>, RemovalResult> = {
  removed: 'removed',
  missing: 'already-gone',
  changed: 'changed',
  'in-use': 'in-use',
  refused: 'refused',
  exists: 'published',
};

/** A Project's Languages, then the folders that held them. The order is the removal's. */
function languageSteps(id: ProjectId, languages: readonly StoredLanguage[]): RemovalStep[] {
  return [
    ...languages.map((language) => ({
      file: [id, LANGUAGES_FOLDER, languageFileName(language.id)],
      expected: language.stamp,
    })),
    { folder: [id, LANGUAGES_FOLDER] },
    { folder: [id] },
  ];
}

/**
 * `StoredContentsRemover` over the workspace folder — ADR-003 SR-13.
 *
 * Only Windows has a helper that removes exactly the file that was checked.
 * Elsewhere nothing can be removed: removing by path instead is what the Owner
 * rejected (T21).
 */
export function createStoredContentsRemover(workspace: WorkspaceFolder): StoredContentsRemover {
  async function remove(id: ProjectId, plan: RemovalPlan): Promise<RemovalResult> {
    if ((await availabilityOf(workspace.helper)) !== null) return 'unavailable';
    try {
      const did = await removeVerified(workspace, plan);
      if (did === 'incomplete') throw new Error('It stopped after it had removed something.');
      return REMOVAL[did];
    } catch (error) {
      const file = path.join(workspace.path, `${id}${PROJECT_FILE_EXTENSION}`);
      throw new ProjectFileError(workspace.path, file, 'could not be deleted.', { cause: error });
    }
  }

  return {
    availability: () => availabilityOf(workspace.helper),
    removePublished: (id, { stamp, languages }, { resuming } = { resuming: false }) =>
      remove(id, {
        steps: [
          ...languageSteps(id, languages),
          { file: [`${id}${PROJECT_FILE_EXTENSION}`], expected: stamp },
        ],
        skipMissing: resuming,
      }),
    /** Whoever publishes a Project here keeps it: until all is removed, nobody can. */
    async clearUnpublished(id, operation, { prepared, languages }) {
      const file = { file: [preparedCopyName(id, operation)] };
      const steps = languageSteps(id, languages);
      if (prepared) steps.push({ ...file, expected: prepared });
      const whileFree = `${id}${PROJECT_FILE_EXTENSION}`;
      return remove(id, { steps, skipMissing: true, whileFree });
    },
  };
}
