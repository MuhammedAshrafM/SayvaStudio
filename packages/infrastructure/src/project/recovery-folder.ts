import { randomUUID } from 'node:crypto';
import type { Dirent } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { isContentStamp, isLanguageId, toLanguageId, type StoredLanguage } from '@sayva/domain';
import { withContainedFolder } from '../workspace/contained-folder.js';
import type { WorkspaceFolder } from '../workspace/folder-identity.js';
import type { EntryKind } from '../workspace/held-folder.js';
import { readNestedFolder } from '../workspace/read-nested-folder.js';
import { ProjectFileError } from './project-file-error.js';

/** The folder in the workspace that holds the recovery records — ADR-006 WL-11. */
export const RECOVERY_FOLDER = 'recovery';

export const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';

/** What a record's name ends in while it is being written. */
export const UNFINISHED = `\\.${UUID}\\.tmp`;

/** A record's content, or `null` when it can't be read. */
export type ReadRecord = (name: string) => Promise<string | null>;

/**
 * The recovery records as files that are only ever added.
 *
 * An outcome is another file beside its record, never a change to it, so nothing
 * here can lose evidence and nothing here removes a file.
 */
export function recoveryFolder(workspace: WorkspaceFolder) {
  const folderPath = path.join(workspace.path, RECOVERY_FOLDER);

  async function add(
    name: string,
    contents: object,
    isSaidBy: (kind: EntryKind) => boolean,
  ): Promise<void> {
    try {
      await withContainedFolder(workspace, (root) =>
        root.within(RECOVERY_FOLDER, { create: true }, async (recovery) => {
          const kind = await recovery.kindOf(name);
          if (isSaidBy(kind)) return;
          if (kind !== 'none') throw new Error('Something else has its name.');
          await recovery.write({
            name,
            temporaryName: `${name}.${randomUUID()}.tmp`,
            contents: `${JSON.stringify(contents, null, 2)}\n`,
          });
        }),
      );
    } catch (error) {
      const file = path.join(folderPath, name);
      throw new ProjectFileError(workspace.path, file, 'could not be written.', { cause: error });
    }
  }

  return {
    /** Fails with `ProjectFileFailure` when the folder can't be read. */
    async read<T>(from: (entries: readonly Dirent[], read: ReadRecord) => Promise<T>): Promise<T> {
      try {
        return await readNestedFolder(workspace, [RECOVERY_FOLDER], (folder) =>
          from(folder?.entries ?? [], async (name) => {
            try {
              return folder ? await readFile(folder.at(name), 'utf8') : null;
            } catch {
              return null;
            }
          }),
        );
      } catch (error) {
        throw new ProjectFileError(workspace.path, folderPath, 'could not be read.', {
          cause: error,
        });
      }
    },

    /**
     * Adds a record, flushed and in place. It fails when anything has the name: whoever
     * asks goes on to do what the record is about, and that must never be unrecorded.
     */
    addRecord: (name: string, contents: object) => add(name, contents, () => false),

    /**
     * Adds a note, which its name alone says in full. A file that has the name already
     * says the same, and is left alone. A folder or a link says nothing.
     */
    addNote: (name: string, contents: object) => add(name, contents, (kind) => kind === 'file'),
  };
}

/** The parsed record, or `null` when it is damaged or `accept` refuses it. */
export function parseRecord<T>(
  contents: string | null,
  accept: (fields: Record<string, unknown>) => T | null,
): T | null {
  if (contents === null) return null;
  try {
    const value: unknown = JSON.parse(contents);
    return typeof value === 'object' && value !== null
      ? accept(value as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

/**
 * A record's list of Languages, or `null` when any of them is damaged. `more`
 * reads what the record holds besides the id and the stamp.
 */
export function parseLanguages<More extends object = object>(
  value: unknown,
  more: (fields: Record<string, unknown>) => More | null = () => ({}) as More,
): readonly (StoredLanguage & More)[] | null {
  if (!Array.isArray(value)) return null;
  const languages: (StoredLanguage & More)[] = [];
  for (const item of value as (Record<string, unknown> | null)[]) {
    const { id, stamp } = item ?? {};
    const rest = item && more(item);
    if (typeof id !== 'string' || !isLanguageId(id) || !isContentStamp(stamp) || !rest) return null;
    languages.push({ id: toLanguageId(id), stamp, ...rest });
  }
  return languages;
}
