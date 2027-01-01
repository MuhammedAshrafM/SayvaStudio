import {
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  rm,
  rmdir,
  symlink,
  unlink,
  writeFile,
} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  ProjectFileFailure,
  restoreProject,
  toLanguageId,
  toOperationId,
  toProjectId,
  type CopyRecord,
} from '@sayva/domain';
import { canWrite, claimedFolder, language, uuid } from '../../test-support/fixtures.js';
import { serializeLanguage } from '../language/language-file.js';
import type { WorkspaceFolder } from '../workspace/folder-identity.js';
import { createFilesystemCopyJournal } from './filesystem-copy-journal.js';
import { createProjectCopyPublisher } from './project-copy-publisher.js';
import {
  createStoredContentsReader,
  preparedCopyName,
  stampOfContents,
} from './stored-contents.js';

/** ADR-006 WL-11 and WL-12: the records, and the copy they describe. */

const SOURCE = toProjectId('3f2504e0-4f89-41d3-9a0c-0305e82c3301');
const COPY = toProjectId('6ba7b810-9dad-41d1-80b4-00c04fd430c8');
const OPERATION = toOperationId('9c858901-8a57-4791-81fe-4c455b099bc9');
const RECORD: CopyRecord = {
  operation: OPERATION,
  source: SOURCE,
  copy: COPY,
  name: 'Café, copy',
  contents: {
    stamp: stampOfContents('x'),
    languages: [{ id: toLanguageId(uuid(10)), stamp: stampOfContents('y') }],
  },
};
/** The same record as this version of Studio writes it. */
const { contents: CONTENTS, ...IDS } = RECORD;
const STORED = { formatVersion: 2, ...IDS, ...CONTENTS };
const NAME = `duplicate-${OPERATION}--${SOURCE}--${COPY}`;

let root: string;
let workspace: WorkspaceFolder;
const recovery = (...rest: string[]) => path.join(root, 'recovery', ...rest);

beforeEach(async () => {
  root = await mkdtemp(path.join(os.tmpdir(), 'sayva-journal-'));
  workspace = await claimedFolder(root);
});
afterEach(async () => {
  await rm(root, { recursive: true, force: true, maxRetries: 5 });
});

const journal = () => createFilesystemCopyJournal(workspace);
/** Puts a file among the records, as an earlier run of Studio left it. */
async function put(name: string, contents: object | string = {}) {
  await mkdir(recovery(), { recursive: true });
  const text = typeof contents === 'string' ? contents : JSON.stringify(contents);
  await writeFile(recovery(name), text);
}
const temporary = (name: string) => `${name}.7c9e6679-7425-40de-944b-e07fc1f90ae7.tmp`;

describe('reading the journal', () => {
  it('is empty, and creates nothing, before the first copy', async () => {
    expect(await journal().read()).toEqual({ copies: [], unidentified: [] });
    expect(await readdir(root)).toEqual([]);
  });

  it('gives back what a record says, from a file that names its source', async () => {
    await put(`${NAME}.json`, STORED);
    expect((await journal().read()).copies).toEqual([
      {
        operation: OPERATION,
        source: SOURCE,
        copy: COPY,
        record: RECORD,
        begun: true,
        outcomes: [],
        dismissed: false,
      },
    ]);
  });

  it('still reads a record from before there were Languages', async () => {
    await put(`${NAME}.json`, { formatVersion: 1, ...IDS, stamp: CONTENTS.stamp });
    expect((await journal().read()).copies[0]?.record).toEqual({
      ...IDS,
      contents: { stamp: CONTENTS.stamp, languages: [] },
    });
  });

  it('finds outcomes and a dismissal beside the record, each as what it is — WL-24', async () => {
    await put(`${NAME}.json`, STORED);
    await put(`${NAME}.dismissed.json`);
    const dismissed = { record: RECORD, begun: true, outcomes: [], dismissed: true };
    expect(await journal().read()).toMatchObject({ copies: [dismissed], unidentified: [] });
    await put(`${NAME}.published.json`);
    expect((await journal().read()).copies).toMatchObject([
      { outcomes: ['published'], dismissed: true },
    ]);
  });

  it.each([
    '',
    '{',
    'null',
    '[]',
    '{"formatVersion":2}',
    JSON.stringify({ ...STORED, copy: SOURCE }),
    JSON.stringify({ ...STORED, formatVersion: 3 }),
    JSON.stringify({ ...STORED, languages: undefined }),
    JSON.stringify({ ...STORED, languages: [{ id: uuid(10) }] }),
  ])('keeps a damaged record as evidence about its own source: %j', async (contents) => {
    await put(`${NAME}.json`, contents);
    const { copies, unidentified } = await journal().read();
    expect(copies).toMatchObject([
      { operation: OPERATION, source: SOURCE, copy: COPY, record: null, begun: true, outcomes: [] },
    ]);
    expect(unidentified).toEqual([]);
  });

  it('knows that a record which was never completed began no copy', async () => {
    await put(temporary(`${NAME}.json`), '{"form');
    expect((await journal().read()).copies).toMatchObject([{ begun: false, record: null }]);
  });

  it('ignores an outcome that was never completed', async () => {
    await put(`${NAME}.json`, STORED);
    await put(temporary(`${NAME}.published.json`), '');
    expect((await journal().read()).copies).toMatchObject([{ begun: true, outcomes: [] }]);
  });

  it('ignores a dismissal that was never completed, so the notice stays', async () => {
    await put(`${NAME}.json`, STORED);
    await put(temporary(`${NAME}.dismissed.json`), '');
    expect((await journal().read()).copies).toMatchObject([{ begun: true, dismissed: false }]);
  });

  it('does not take a dismissal without its record for a copy that never began', async () => {
    await put(`${NAME}.dismissed.json`);
    expect((await journal().read()).copies).toMatchObject([
      { record: null, begun: true, outcomes: [], dismissed: true },
    ]);
  });

  it('names every entry it can not identify, and leaves it there', async () => {
    await mkdir(recovery('a-folder'), { recursive: true });
    await writeFile(recovery('notes.txt'), 'mine');
    await writeFile(recovery(`${NAME}.lost.json`), '{}');
    expect([...(await journal().read()).unidentified].sort()).toEqual([
      'a-folder',
      `${NAME}.lost.json`,
      'notes.txt',
    ]);
    expect(await readFile(recovery('notes.txt'), 'utf8')).toBe('mine');
  });

  it('fails when the folder is a link or a file, instead of reading as empty', async () => {
    const elsewhere = path.join(root, 'elsewhere');
    await mkdir(elsewhere);
    await symlink(elsewhere, recovery(), 'junction');
    for (const attempt of [() => journal().read(), () => journal().begin(RECORD)]) {
      await expect(attempt()).rejects.toBeInstanceOf(ProjectFileFailure);
    }
    expect(await readdir(elsewhere)).toEqual([]);
    await (process.platform === 'win32' ? rmdir : unlink)(recovery());

    await writeFile(recovery(), '');
    const failure = await journal()
      .read()
      .catch((error: unknown) => error);
    expect((failure as ProjectFileFailure).location).toBe('recovery');
  });
});

describe.runIf(canWrite)('writing in the journal', () => {
  it('keeps a record in a file of its own, and leaves nothing beside it', async () => {
    await journal().begin(RECORD);
    expect(await readdir(recovery())).toEqual([`${NAME}.json`]);
    expect(JSON.parse(await readFile(recovery(`${NAME}.json`), 'utf8'))).toEqual(STORED);
    expect((await journal().read()).copies).toMatchObject([{ record: RECORD }]);
  });

  it.each([
    ['an outcome', 'published', () => journal().conclude(RECORD, 'published')],
    ['a dismissal', 'dismissed', () => journal().dismiss(RECORD)],
  ])('adds %s beside the record, once, and never changes the record', async (_, note, add) => {
    await journal().begin(RECORD);
    const before = await readFile(recovery(`${NAME}.json`));
    await add();
    await add();
    expect(await readFile(recovery(`${NAME}.json`))).toEqual(before);
    expect(new Set(await readdir(recovery()))).toEqual(
      new Set([`${NAME}.json`, `${NAME}.${note}.json`]),
    );
    expect((await journal().read()).copies).toMatchObject([
      { outcomes: note === 'published' ? [note] : [], dismissed: note === 'dismissed' },
    ]);
  });
});

describe.runIf(canWrite)('a name in the journal that something else has', () => {
  const WRITES: [string, string, () => Promise<void>][] = [
    ['a record', `${NAME}.json`, () => journal().begin(RECORD)],
    ['an outcome', `${NAME}.published.json`, () => journal().conclude(RECORD, 'published')],
    ['a dismissal', `${NAME}.dismissed.json`, () => journal().dismiss(RECORD)],
  ];

  it.each(WRITES)('is no place for %s: that is said, and nothing changes', async (_, name, add) => {
    for (const put of [mkdir, (at: string) => symlink(root, at, 'junction')]) {
      await mkdir(recovery(), { recursive: true });
      await put(recovery(name));
      await expect(add()).rejects.toThrow(ProjectFileFailure);
      expect(await readdir(recovery())).toEqual([name]);
      await rmdir(recovery(name));
    }
  });

  it('never begins an operation with a record that somebody else wrote', async () => {
    await put(`${NAME}.json`, 'theirs');
    await expect(journal().begin(RECORD)).rejects.toThrow(ProjectFileFailure);
    expect(await readFile(recovery(`${NAME}.json`), 'utf8')).toBe('theirs');
    expect(await readdir(recovery())).toEqual([`${NAME}.json`]);
  });
});

describe.skipIf(canWrite)('where no file can be stored safely — T21', () => {
  it('no record and no note is added, and what is there can still be read', async () => {
    const attempts = [
      () => journal().begin(RECORD),
      () => journal().conclude(RECORD, 'published'),
      () => journal().dismiss(RECORD),
    ];
    const allRefused = async () => {
      for (const attempt of attempts) await expect(attempt()).rejects.toThrow(ProjectFileFailure);
    };
    await allRefused();
    expect(await readdir(root)).toEqual([]);

    await put(`${NAME}.json`, STORED);
    const before = await readFile(recovery(`${NAME}.json`));
    await allRefused();
    expect(await readdir(recovery())).toEqual([`${NAME}.json`]);
    expect(await readFile(recovery(`${NAME}.json`))).toEqual(before);
    expect((await journal().read()).copies).toMatchObject([{ record: RECORD, outcomes: [] }]);
  });
});

describe('publishing a copy', () => {
  const project = restoreProject({
    id: COPY,
    name: 'Café, copy',
    schemaVersion: 1,
    state: 'Created',
    createdAt: new Date('2026-12-27T10:00:00.000Z'),
    updatedAt: new Date('2026-12-27T10:00:00.000Z'),
  });
  const publisher = () => createProjectCopyPublisher(workspace);
  const alone = { project, languages: [] };
  const languages = [language(10, 1), language(11, 1)].map((each) => ({
    ...each,
    projectId: COPY,
  }));
  const copy = { project, languages };
  const wanted = () => Promise.resolve(true);
  const inspect = () => createStoredContentsReader(workspace).inspect(COPY);
  const all = async () => (await readdir(root, { recursive: true })).sort();

  it.skipIf(canWrite)('begins nothing where no file can be stored safely — T21', async () => {
    for (const made of [copy, alone]) {
      expect(await publisher().publish(OPERATION, made, wanted)).toMatchObject({
        status: 'failed-before',
      });
    }
    expect(await all()).toEqual([]);
  });

  describe.runIf(canWrite)('where files can be stored', () => {
    it('stores exactly what its record promised', async () => {
      expect(await publisher().publish(OPERATION, copy, wanted)).toEqual({ status: 'completed' });
      const { stamp, languages: stored } = publisher().inventoryOf(copy);
      expect(await inspect()).toEqual({
        project: { state: 'present', stamp },
        prepared: [],
        languages: stored,
        others: [],
      });
      expect(await readFile(path.join(root, COPY, 'languages', `${uuid(11)}.json`), 'utf8')).toBe(
        serializeLanguage(languages[1]!),
      );
      expect((await readdir(root)).sort()).toEqual([COPY, `${COPY}.sayva`]);
    });

    it('makes no folder for a Project without Languages', async () => {
      expect(await publisher().publish(OPERATION, alone, wanted)).toEqual({ status: 'completed' });
      expect(await all()).toEqual([`${COPY}.sayva`]);
    });

    it('has all in place, and evidence, before the step that publishes it', async () => {
      let before: Awaited<ReturnType<typeof inspect>> | undefined;
      const attempt = await publisher().publish(OPERATION, copy, async () => {
        before = await inspect();
        return false;
      });
      expect(attempt).toEqual({ status: 'withdrawn' });
      expect(before).toMatchObject({
        project: { state: 'absent' },
        prepared: [{ operation: OPERATION }],
        languages: publisher().inventoryOf(copy).languages,
      });
      expect(await inspect()).toEqual(before);
    });

    it('knows the copy was not published when a Language could not be written', async () => {
      await mkdir(path.join(root, COPY, 'languages', `${uuid(11)}.json`), { recursive: true });
      expect(await publisher().publish(OPERATION, copy, wanted)).toMatchObject({
        status: 'failed-before',
      });
      expect((await inspect()).prepared).toHaveLength(1);
    });

    it('never replaces a file, and knows the copy was not published', async () => {
      await writeFile(path.join(root, `${COPY}.sayva`), 'theirs');
      expect(await publisher().publish(OPERATION, copy, wanted)).toMatchObject({
        status: 'failed-before',
      });
      expect(await readFile(path.join(root, `${COPY}.sayva`), 'utf8')).toBe('theirs');
      expect(await all()).toEqual([`${COPY}.sayva`]);
    });

    it('knows the copy was not published when it could not even be prepared', async () => {
      await mkdir(path.join(root, preparedCopyName(COPY, OPERATION)));
      expect(await publisher().publish(OPERATION, copy, wanted)).toMatchObject({
        status: 'failed-before',
      });
      expect(await all()).toEqual([preparedCopyName(COPY, OPERATION)]);
    });
  });
});
