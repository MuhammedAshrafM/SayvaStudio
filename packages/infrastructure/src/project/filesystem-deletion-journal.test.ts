import { mkdir, readFile, readdir, rmdir, symlink, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  ProjectFileFailure,
  toLanguageId,
  toOperationId,
  toProjectId,
  type DeletionRecord,
} from '@sayva/domain';
import { canWrite, temporaryWorkspace, uuid } from '../../test-support/fixtures.js';
import { createFilesystemCopyJournal } from './filesystem-copy-journal.js';
import { createFilesystemDeletionJournal } from './filesystem-deletion-journal.js';
import { stampOfContents } from './stored-contents.js';

/** ADR-006 WL-21: the records of deletions, beside the records of copies. */

const RECORD: DeletionRecord = {
  operation: toOperationId(uuid(9)),
  project: toProjectId(uuid(1)),
  name: 'Café',
  stamp: stampOfContents('project'),
  languages: [{ id: toLanguageId(uuid(10)), name: 'لغة', stamp: stampOfContents('language') }],
};
const NAME = `delete-${uuid(1)}--${uuid(9)}`;
const OPEN = { operation: RECORD.operation, project: RECORD.project, record: RECORD };

let workspace: Awaited<ReturnType<typeof temporaryWorkspace>>;
beforeEach(async () => {
  workspace = await temporaryWorkspace();
});
afterEach(() => workspace.remove());
const journal = () => createFilesystemDeletionJournal(workspace);
const recovery = (...rest: string[]) => path.join(workspace.path, 'recovery', ...rest);

/** Puts a file among the records, as an earlier run of Studio left it. */
async function put(name: string, contents: object | string = {}) {
  await mkdir(recovery(), { recursive: true });
  const text = typeof contents === 'string' ? contents : JSON.stringify(contents);
  await writeFile(recovery(name), text);
}
const STORED = { formatVersion: 1, ...RECORD };

describe('reading the deletion records', () => {
  it('finds none, and makes no folder, before the first', async () => {
    expect(await journal().readOpen()).toEqual([]);
    expect(await readdir(workspace.path)).toEqual([]);
  });

  it('gives back what was agreed to, until it has an outcome', async () => {
    await put(`${NAME}.json`, STORED);
    expect(await journal().readOpen()).toEqual([OPEN]);
    await put(`${NAME}.finished.json`);
    expect(await journal().readOpen()).toEqual([]);
  });

  it('knows for good how an operation ended, by the name of a file alone', async () => {
    expect(await journal().outcomeOf(RECORD.operation)).toBeNull();
    await put(`${NAME}.json`, STORED);
    expect(await journal().outcomeOf(RECORD.operation)).toBeNull();
    await put(`${NAME}.finished.json`);
    expect(await journal().outcomeOf(RECORD.operation)).toBe('finished');

    // The minimal record is enough, without the full one and whatever is in it.
    await unlink(recovery(`${NAME}.json`));
    await put(`${NAME}.finished.json`, '');
    expect(await journal().outcomeOf(RECORD.operation)).toBe('finished');
    expect(await journal().readOpen()).toEqual([]);
    expect(await journal().outcomeOf(toOperationId(uuid(8)))).toBeNull();
  });

  it('is no obstacle to a Duplicate', async () => {
    await put(`${NAME}.json`, STORED);
    await put(`${NAME}.withdrawn.json`);
    expect(await createFilesystemCopyJournal(workspace).read()).toEqual({
      copies: [],
      unidentified: [],
    });
  });

  it.each([
    '',
    '{',
    'null',
    JSON.stringify({ ...RECORD, formatVersion: 2 }),
    JSON.stringify({ ...RECORD, formatVersion: 1, project: uuid(2) }),
    JSON.stringify({ ...RECORD, formatVersion: 1, languages: null }),
    JSON.stringify({ ...RECORD, formatVersion: 1, languages: [null] }),
    JSON.stringify({ ...RECORD, formatVersion: 1, languages: [{ ...RECORD.languages[0], id: 1 }] }),
    JSON.stringify({
      ...RECORD,
      formatVersion: 1,
      languages: [{ ...RECORD.languages[0], name: 1 }],
    }),
  ])('still knows the Project of a damaged one: %j', async (contents) => {
    await put(`${NAME}.json`, contents);
    expect(await journal().readOpen()).toEqual([{ ...OPEN, record: null }]);
  });

  it('counts one only once it is complete, and an outcome, too', async () => {
    await put(`${NAME}.json.${uuid(7)}.tmp`, '{');
    expect(await journal().readOpen()).toEqual([]);
    await put(`${NAME}.json`, STORED);
    await put(`${NAME}.finished.json.${uuid(7)}.tmp`, '{');
    expect(await journal().readOpen()).toEqual([OPEN]);
  });

  it('fails as a whole when the folder can not be read', async () => {
    await writeFile(recovery(), 'a file');
    const failure = await journal()
      .readOpen()
      .catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(ProjectFileFailure);
    expect((failure as ProjectFileFailure).location).toBe('recovery');
  });
});

describe.runIf(canWrite)('writing the deletion records', () => {
  it('gives back what it wrote, and keeps both files as evidence', async () => {
    await journal().begin(RECORD);
    expect(JSON.parse(await readFile(recovery(`${NAME}.json`), 'utf8'))).toEqual(STORED);
    expect(await journal().readOpen()).toEqual([OPEN]);
    await journal().conclude(RECORD, 'finished');
    expect(await journal().readOpen()).toEqual([]);
    expect((await readdir(recovery())).sort()).toEqual([`${NAME}.finished.json`, `${NAME}.json`]);
  });

  it('holds the operation and its outcome in the minimal record', async () => {
    await journal().begin(RECORD);
    await journal().conclude(RECORD, 'finished');
    expect(JSON.parse(await readFile(recovery(`${NAME}.finished.json`), 'utf8'))).toEqual({
      formatVersion: 1,
      operation: RECORD.operation,
      project: RECORD.project,
      outcome: 'finished',
    });
  });

  it('never begins the same operation twice, however it ended', async () => {
    const again = () =>
      journal()
        .begin(RECORD)
        .catch((error: unknown) => error);
    await journal().begin(RECORD);
    const before = await readFile(recovery(`${NAME}.json`), 'utf8');
    expect(await again()).toBeInstanceOf(ProjectFileFailure);
    await journal().conclude(RECORD, 'finished');
    expect(await again()).toBeInstanceOf(ProjectFileFailure);
    // Not even once only the minimal record is left.
    await unlink(recovery(`${NAME}.json`));
    expect(await again()).toBeInstanceOf(ProjectFileFailure);
    expect(await readdir(recovery())).toEqual([`${NAME}.finished.json`]);
    expect(JSON.parse(before)).toMatchObject({ operation: RECORD.operation });
  });

  it.each([
    ['a folder', (at: string) => mkdir(at)],
    ['a link', (at: string) => symlink(workspace.path, at, 'junction')],
  ])('says so when %s has the name of a record, and leaves it', async (_what, put) => {
    await mkdir(recovery());
    await put(recovery(`${NAME}.json`));
    await expect(journal().begin(RECORD)).rejects.toThrow(ProjectFileFailure);
    expect(await readdir(recovery())).toEqual([`${NAME}.json`]);
    // An outcome that isn't written down isn't one, either.
    await put(recovery(`${NAME}.finished.json`));
    await expect(journal().conclude(RECORD, 'finished')).rejects.toThrow(ProjectFileFailure);
    expect(await journal().outcomeOf(RECORD.operation)).toBeNull();
    for (const name of await readdir(recovery())) await rmdir(recovery(name));
  });

  it('keeps the first outcome', async () => {
    await journal().begin(RECORD);
    await journal().conclude(RECORD, 'finished');
    await journal().conclude(RECORD, 'withdrawn');
    await journal().conclude(RECORD, 'finished');
    expect(await journal().outcomeOf(RECORD.operation)).toBe('finished');
    expect((await readdir(recovery())).sort()).toEqual([`${NAME}.finished.json`, `${NAME}.json`]);
  });
});

describe.skipIf(canWrite)('where no file can be stored safely — T21', () => {
  it('no deletion is recorded, and what is recorded can still be read', async () => {
    const allRefused = async () => {
      await expect(journal().begin(RECORD)).rejects.toThrow(ProjectFileFailure);
      await expect(journal().conclude(RECORD, 'finished')).rejects.toThrow(ProjectFileFailure);
    };
    await allRefused();
    expect(await readdir(workspace.path)).toEqual([]);

    await put(`${NAME}.json`, STORED);
    const before = await readFile(recovery(`${NAME}.json`));
    await allRefused();
    expect(await readdir(recovery())).toEqual([`${NAME}.json`]);
    expect(await readFile(recovery(`${NAME}.json`))).toEqual(before);
    expect(await journal().readOpen()).toEqual([OPEN]);
  });
});
