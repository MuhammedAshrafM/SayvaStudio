import path from 'node:path';
import {
  DELETION_OUTCOMES,
  isContentStamp,
  toOperationId,
  toProjectId,
  type DeletionJournal,
  type DeletionOutcome,
  type DeletionRecord,
  type OpenDeletion,
  type OperationId,
} from '@sayva/domain';
import type { WorkspaceFolder } from '../workspace/folder-identity.js';
import { ProjectFileError } from './project-file-error.js';
import {
  parseLanguages,
  parseRecord,
  recoveryFolder,
  RECOVERY_FOLDER,
  UNFINISHED,
  UUID,
} from './recovery-folder.js';

const FORMAT_VERSION = 1;

/** `delete-<project>--<operation>[.<outcome>].json[.<random>.tmp]` */
export const DELETION_NAME = new RegExp(
  `^delete-(${UUID})--(${UUID})(?:\\.(${DELETION_OUTCOMES.join('|')}))?\\.json(${UNFINISHED})?$`,
);

type Ids = Pick<DeletionRecord, 'operation' | 'project'>;

const nameOf = ({ operation, project }: Ids, outcome?: DeletionOutcome): string =>
  `delete-${project}--${operation}${outcome ? `.${outcome}` : ''}.json`;

/**
 * `DeletionJournal` in the recovery folder — ADR-006 WL-21.
 *
 * An outcome is a small file of its own that stays for good. Its name alone says
 * which operation ended and how, even if the full record beside it is lost.
 *
 * The Project's id is in the name, so a damaged record still blocks its own
 * Project, and only that one.
 */
export function createFilesystemDeletionJournal(workspace: WorkspaceFolder): DeletionJournal {
  const records = recoveryFolder(workspace);

  /** What the names say about an operation. They are enough, whatever is in the files. */
  const known = (operation: OperationId) =>
    records.read(async (entries) => {
      const of = entries.flatMap((entry) => {
        const match = entry.isFile() ? DELETION_NAME.exec(entry.name) : null;
        return match && match[2] === operation && !match[4] ? [match[3] ?? null] : [];
      });
      const outcome = DELETION_OUTCOMES.find((each) => of.includes(each)) ?? null;
      return { begun: of.length > 0, outcome };
    });

  return {
    readOpen: () =>
      records.read(async (entries, read) => {
        const open = new Map<string, OpenDeletion>();
        const ended = new Set<string>();
        for (const entry of entries) {
          const match = entry.isFile() ? DELETION_NAME.exec(entry.name) : null;
          // Nothing is removed before its record is in place, and an outcome
          // that was never finished says nothing.
          if (!match || match[4]) continue;
          const ids: Ids = { project: toProjectId(match[1]!), operation: toOperationId(match[2]!) };
          if (match[3]) ended.add(nameOf(ids));
          else open.set(nameOf(ids), { ...ids, record: parse(await read(entry.name), ids) });
        }
        return [...open].filter(([name]) => !ended.has(name)).map(([, deletion]) => deletion);
      }),

    outcomeOf: async (operation) => (await known(operation)).outcome,

    async begin(record) {
      if ((await known(record.operation)).begun) {
        const name = path.join(workspace.path, RECOVERY_FOLDER, nameOf(record));
        throw new ProjectFileError(
          workspace.path,
          name,
          'belongs to a deletion that was begun before.',
        );
      }
      await records.addRecord(nameOf(record), { formatVersion: FORMAT_VERSION, ...record });
    },

    async conclude({ operation, project }, outcome) {
      if ((await known(operation)).outcome !== null) return;
      await records.addNote(nameOf({ operation, project }, outcome), {
        formatVersion: FORMAT_VERSION,
        operation,
        project,
        outcome,
      });
    },
  };
}

/** The record, or `null` when its content is damaged or disagrees with its name. */
function parse(contents: string | null, ids: Ids): DeletionRecord | null {
  return parseRecord(contents, (fields) => {
    const { formatVersion, operation, project, name, stamp } = fields;
    const languages = parseLanguages(fields.languages, ({ name: named }) =>
      typeof named === 'string' ? { name: named } : null,
    );
    return formatVersion === FORMAT_VERSION &&
      operation === ids.operation &&
      project === ids.project &&
      typeof name === 'string' &&
      isContentStamp(stamp) &&
      languages
      ? { ...ids, name, stamp, languages }
      : null;
  });
}
