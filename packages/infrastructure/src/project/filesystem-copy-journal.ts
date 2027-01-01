import {
  COPY_OUTCOMES,
  isContentStamp,
  toOperationId,
  toProjectId,
  type CopyJournal,
  type CopyOutcome,
  type CopyRecord,
  type JournalledCopy,
} from '@sayva/domain';
import type { WorkspaceFolder } from '../workspace/folder-identity.js';
import { DELETION_NAME } from './filesystem-deletion-journal.js';
import {
  parseLanguages,
  parseRecord,
  recoveryFolder,
  UNFINISHED,
  UUID,
} from './recovery-folder.js';

/** Version 1 is from before a Project could have Languages, so it lists none. */
const FORMAT_VERSION = 2;

/** Beside an outcome's place in the name, and never one of them (WL-24). */
const DISMISSED = 'dismissed';

/** `duplicate-<operation>--<source>--<copy>[.<outcome or dismissed>].json[.<random>.tmp]` */
const COPY_NAME = new RegExp(
  `^duplicate-(${UUID})--(${UUID})--(${UUID})(?:\\.(${[...COPY_OUTCOMES, DISMISSED].join('|')}))?\\.json(${UNFINISHED})?$`,
);

type Ids = Pick<CopyRecord, 'operation' | 'source' | 'copy'>;

type Note = CopyOutcome | typeof DISMISSED;

const nameOf = ({ operation, source, copy }: Ids, note?: Note): string =>
  `duplicate-${operation}--${source}--${copy}${note ? `.${note}` : ''}.json`;

/**
 * `CopyJournal` in the recovery folder — ADR-006 WL-11.
 *
 * The ids and the outcome are in the names: damaged content still says which
 * Project it is about and how it ended.
 */
export function createFilesystemCopyJournal(workspace: WorkspaceFolder): CopyJournal {
  const records = recoveryFolder(workspace);

  return {
    read: () =>
      records.read(async (entries, read) => {
        const copies = new Map<string, JournalledCopy>();
        const unidentified: string[] = [];
        for (const entry of entries) {
          const match = entry.isFile() ? COPY_NAME.exec(entry.name) : null;
          if (!match) {
            if (!entry.isFile() || !DELETION_NAME.test(entry.name)) unidentified.push(entry.name);
            continue;
          }
          const ids: Ids = {
            operation: toOperationId(match[1]!),
            source: toProjectId(match[2]!),
            copy: toProjectId(match[3]!),
          };
          const note = match[4] as Note | undefined;
          const unfinished = match[5] !== undefined;
          const key = nameOf(ids);
          const known = copies.get(key) ?? {
            ...ids,
            record: null,
            begun: false,
            outcomes: [],
            dismissed: false,
          };

          // No record and no note counts until it was finished.
          if (unfinished) {
            copies.set(key, known);
          } else if (note === DISMISSED) {
            // Only a copy that was begun has a notice to dismiss, even if its record is lost.
            copies.set(key, { ...known, begun: true, dismissed: true });
          } else if (note) {
            copies.set(key, { ...known, begun: true, outcomes: [...known.outcomes, note] });
          } else {
            copies.set(key, { ...known, begun: true, record: parse(await read(entry.name), ids) });
          }
        }
        return { copies: [...copies.values()], unidentified };
      }),

    begin: ({ contents, ...record }) =>
      records.addRecord(nameOf(record), { formatVersion: FORMAT_VERSION, ...record, ...contents }),
    conclude: (copy, outcome) =>
      records.addNote(nameOf(copy, outcome), {
        formatVersion: FORMAT_VERSION,
        operation: copy.operation,
        outcome,
      }),
    dismiss: (copy) =>
      records.addNote(nameOf(copy, DISMISSED), {
        formatVersion: FORMAT_VERSION,
        operation: copy.operation,
        noticeDismissedBy: 'author',
      }),
  };
}

/** The record, or `null` when its content is damaged or disagrees with its name. */
function parse(contents: string | null, ids: Ids): CopyRecord | null {
  return parseRecord(contents, (fields) => {
    const { formatVersion, operation, source, copy, name, stamp } = fields;
    const languages = formatVersion === 1 ? [] : parseLanguages(fields.languages);
    return (formatVersion === 1 || formatVersion === FORMAT_VERSION) &&
      operation === ids.operation &&
      source === ids.source &&
      copy === ids.copy &&
      typeof name === 'string' &&
      isContentStamp(stamp) &&
      languages
      ? { ...ids, name, contents: { stamp, languages } }
      : null;
  });
}
