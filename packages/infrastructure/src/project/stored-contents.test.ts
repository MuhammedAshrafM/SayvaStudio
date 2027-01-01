import { spawnSync } from 'node:child_process';
import { chmodSync } from 'node:fs';
import {
  link,
  mkdir,
  mkdtemp,
  open,
  readFile,
  readdir,
  rename,
  rm,
  rmdir,
  symlink,
  unlink,
  writeFile,
} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { ProjectFileFailure, toLanguageId, toOperationId, toProjectId } from '@sayva/domain';
import { claimedFolder, SYSTEM_ROOT } from '../../test-support/fixtures.js';
import type { WorkspaceFolder } from '../workspace/folder-identity.js';
import { createWindowsHelper } from '../workspace/windows-helper.js';
import {
  createStoredContentsReader,
  createStoredContentsRemover,
  preparedCopyName,
  stampOfContents,
} from './stored-contents.js';

/** ADR-003 SR-13 and SR-14, against real files in a temporary workspace. */

const windows = process.platform === 'win32';

const ID = toProjectId('3f2504e0-4f89-41d3-9a0c-0305e82c3301');
const OPERATION = toOperationId('9c858901-8a57-4791-81fe-4c455b099bc9');
const FILE = `${ID}.sayva`;
const STAMP = stampOfContents('mine');
/** A Project without Languages, and what is left of an unpublished copy without any. */
const ALONE = { stamp: STAMP, languages: [] };
const PREPARED = { prepared: STAMP, languages: [] };

const [FIRST, SECOND] = [
  '10000000-0000-4000-8000-000000000001',
  '20000000-0000-4000-8000-000000000002',
].map((id) => toLanguageId(id)) as [never, never];
const languageFile = (id: string) => path.join(ID, 'languages', `${id}.json`);
const NOTHING = { project: { state: 'absent' }, prepared: [], languages: [], others: [] };

let base: string;
let root: string;
let workspace: WorkspaceFolder;

/** Every folder made here. Removed at the end, whether or not a case passed. */
const made: string[] = [];
async function temporaryFolder(): Promise<string> {
  const folder = await mkdtemp(path.join(os.tmpdir(), 'sayva-contents-é-'));
  made.push(folder);
  return folder;
}

beforeEach(async () => {
  // Set together at the end: the concurrent cases below run this at the same time.
  const parent = await temporaryFolder();
  const folder = path.join(parent, 'workspace');
  await mkdir(folder);
  const claimed = await claimedFolder(folder);
  base = parent;
  root = folder;
  workspace = claimed;
});

afterAll(async () => {
  await Promise.all(
    made.map((folder) => rm(folder, { recursive: true, force: true, maxRetries: 5 })),
  );
});

const put = (name: string, contents = 'mine') => writeFile(path.join(root, name), contents);
const read = (name: string) => readFile(path.join(root, name), 'utf8');
const inspect = () => createStoredContentsReader(workspace).inspect(ID);

describe('what is stored for a Project', () => {
  it('is nothing in an empty workspace', async () => {
    expect(await inspect()).toEqual(NOTHING);
  });

  it('is the file, by the SHA-256 of its exact bytes', async () => {
    await put(FILE);
    const { project } = await inspect();
    expect(project).toEqual({ state: 'present', stamp: STAMP });
    // One space is other content, even where it is the same JSON.
    expect(stampOfContents('mine ')).not.toBe(STAMP);
  });

  it('separates a prepared copy from a published Project', async () => {
    await put(preparedCopyName(ID, OPERATION));
    expect(await inspect()).toEqual({
      ...NOTHING,
      prepared: [{ operation: OPERATION, stamp: STAMP }],
    });
  });

  it("leaves out another Project's files and what an interrupted save left", async () => {
    await put('9c858901-8a57-4791-81fe-4c455b099bc9.sayva');
    await put(`${FILE}.7c9e6679-7425-40de-944b-e07fc1f90ae7.tmp`);
    expect(await inspect()).toEqual(NOTHING);
  });

  it('lists its Languages by id, each by the SHA-256 of its bytes', async () => {
    await mkdir(path.join(root, ID, 'languages'), { recursive: true });
    await put(languageFile(SECOND), 'two');
    await put(languageFile(FIRST), 'not even JSON');
    expect(await inspect()).toEqual({
      ...NOTHING,
      languages: [
        { id: FIRST, stamp: stampOfContents('not even JSON') },
        { id: SECOND, stamp: stampOfContents('two') },
      ],
    });
  });

  it('names whatever else is in its folder, wherever it is', async () => {
    await mkdir(path.join(root, ID, 'languages', 'nested'), { recursive: true });
    await put(path.join(ID, 'notes.txt'));
    await put(path.join(ID, 'languages', 'asl.json'));
    await put(path.join(ID, 'languages', `${FIRST}.json.bak`));
    expect([...(await inspect()).others].sort()).toEqual([
      `${ID}/languages/${FIRST}.json.bak`,
      `${ID}/languages/asl.json`,
      `${ID}/languages/nested`,
      `${ID}/notes.txt`,
    ]);
  });

  it('accepts an empty folder, which holds nothing to lose', async () => {
    await mkdir(path.join(root, ID, 'languages'), { recursive: true });
    expect(await inspect()).toEqual(NOTHING);
  });

  it.each([
    ['its folder', ID],
    ['its Languages folder', path.join(ID, 'languages')],
  ])('never enters a link or a file in place of %s', async (_what, place) => {
    const target = path.join(base, 'elsewhere');
    await mkdir(path.join(target, 'languages'), { recursive: true });
    await writeFile(path.join(target, 'languages', `${FIRST}.json`), 'mine');
    await mkdir(path.dirname(path.join(root, place)), { recursive: true });

    await symlink(target, path.join(root, place), 'junction');
    const linked = await inspect();
    await (windows ? rmdir : unlink)(path.join(root, place));
    await put(place, 'a file');
    const file = await inspect();

    for (const { languages, others } of [linked, file]) {
      expect(languages).toEqual([]);
      expect(others).toContain(ID);
    }
  });

  it('never follows a link, and names it', async () => {
    const target = path.join(base, 'elsewhere');
    await mkdir(target);
    await symlink(target, path.join(root, FILE), 'junction');
    expect((await inspect()).project).toEqual({ state: 'link' });
    expect(await createStoredContentsReader(workspace).findLinks()).toEqual([FILE]);
    await (windows ? rmdir : unlink)(path.join(root, FILE));
  });

  it('finds what belongs to nothing, and leaves out what it knows — T12', async () => {
    const gone = '9c858901-8a57-4791-81fe-4c455b099bc9';
    await put(FILE);
    await mkdir(path.join(root, ID, 'languages'), { recursive: true });
    await put(languageFile(FIRST));
    await put(path.join(ID, 'notes.txt'));
    await mkdir(path.join(root, gone, 'languages'), { recursive: true });
    await put(preparedCopyName(toProjectId(gone), OPERATION));
    await put('budget.xlsx');
    await put(`${FIRST}.json.${OPERATION}.tmp`);
    for (const known of ['recovery', 'Assets']) await mkdir(path.join(root, known));
    for (const system of ['desktop.ini', 'Thumbs.db', '.DS_Store']) await put(system);

    const unclaimed = await createStoredContentsReader(workspace).findUnclaimed();
    expect([...unclaimed].sort((one, other) => (one.entry < other.entry ? -1 : 1))).toEqual([
      { entry: `${FIRST}.json.${OPERATION}.tmp`, project: null },
      { entry: `${ID}/notes.txt`, project: ID },
      { entry: gone, project: gone },
      { entry: preparedCopyName(toProjectId(gone), OPERATION), project: gone },
      { entry: 'budget.xlsx', project: null },
    ]);
  });

  describe('what a copy left behind — ADR-006 WL-25', () => {
    const OTHER = '9c858901-8a57-4791-81fe-4c455b099bc8';
    const leaves = () => createStoredContentsReader(workspace).holdsAnythingOf(ID, OPERATION);
    const record = `duplicate-${OPERATION}--${OTHER}--${ID}`;

    it('is nothing, whatever else is stored', async () => {
      expect(await leaves()).toBe(false);
      await put(`${OTHER}.sayva`);
      await put(preparedCopyName(toProjectId(OTHER), toOperationId(OTHER)));
      await put(`${FIRST}.json.${OTHER}.tmp`);
      await mkdir(path.join(root, OTHER, 'languages'), { recursive: true });
      // Its records are kept for good, and aren't a part of the copy.
      await mkdir(path.join(root, 'recovery'));
      await put(path.join('recovery', `${record}.json`));
      await put(path.join('recovery', `${record}.not-published.json`));
      await put(path.join('recovery', `${record.replace(OPERATION, OTHER)}.json.${OTHER}.tmp`));
      expect(await leaves()).toBe(false);
    });

    it.each<[string, string]>([
      ['its Project', FILE],
      ['its prepared file', preparedCopyName(ID, OPERATION)],
      ['a Language', languageFile(FIRST)],
      ['a Language that was never finished', `${FIRST}.json.${OPERATION}.tmp`],
      ['the same in capitals', `${FIRST}.json.${OPERATION}.tmp`.toUpperCase()],
      ['a record that was never finished', path.join('recovery', `${record}.json.${OTHER}.tmp`)],
    ])('is %s', async (_what, file) => {
      await mkdir(path.dirname(path.join(root, file)), { recursive: true });
      await put(file);
      expect(await leaves()).toBe(true);
    });

    it('is a folder, even an empty one', async () => {
      await mkdir(path.join(root, ID));
      expect(await leaves()).toBe(true);
    });

    it.each<[string, () => Promise<unknown>]>([
      ['the workspace', () => rm(root, { recursive: true })],
      ['the records', () => put('recovery')],
    ])('is not known when Studio can not look at %s', async (_what, happens) => {
      await happens();
      await expect(leaves()).rejects.toBeInstanceOf(ProjectFileFailure);
    });
  });

  // Nothing is closed to the superuser, so there is nothing to show as one.
  const isSuperuser = !windows && process.getuid?.() === 0;
  it.skipIf(isSuperuser)(
    'names a folder that it may not look into, and the rest — T12',
    async () => {
      const folder = path.join(root, ID);
      const allow = (allowed: boolean) => {
        if (!windows) return chmodSync(folder, allowed ? 0o755 : 0o000);
        const icacls = path.join(SYSTEM_ROOT, 'System32', 'icacls.exe');
        const change = allowed ? ['/remove:d', '*S-1-1-0'] : ['/deny', '*S-1-1-0:(RD)'];
        expect(spawnSync(icacls, [folder, ...change]).status).toBe(0);
      };
      await put(FILE);
      await mkdir(folder);
      await put('budget.xlsx');
      allow(false);
      try {
        const unclaimed = await createStoredContentsReader(workspace).findUnclaimed();
        expect(unclaimed).toHaveLength(2);
        expect(unclaimed).toContainEqual({ entry: ID, project: ID });
        expect(unclaimed).toContainEqual({ entry: 'budget.xlsx', project: null });
        // Nothing is guessed about that Project: it can't be deleted or copied.
        await expect(inspect()).rejects.toMatchObject({ location: ID });
      } finally {
        allow(true);
      }
    },
  );

  it('fails at the workspace when it can not be listed', async () => {
    await rm(root, { recursive: true });
    const failure = await inspect().catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(ProjectFileFailure);
    expect((failure as ProjectFileFailure).location).toBe('workspace');
  });
});

describe('where no safe removal exists — T21', () => {
  it('says so and removes nothing', async () => {
    await put(FILE);
    await put(preparedCopyName(ID, OPERATION));
    const none = createStoredContentsRemover({ ...workspace, helper: null });
    expect(await none.availability()).toBe('platform');
    expect(await none.removePublished(ID, ALONE)).toBe('unavailable');
    await rm(path.join(root, FILE));
    expect(await none.clearUnpublished(ID, OPERATION, PREPARED)).toBe('unavailable');
    expect(await readdir(root)).toEqual([preparedCopyName(ID, OPERATION)]);
  });

  it('is blocked, not attempted another way, when the helper can not run', async () => {
    await put(FILE);
    const helper = createWindowsHelper(path.join(base, 'no-windows'));
    const blocked = createStoredContentsRemover({ ...workspace, helper });
    expect(await blocked.availability()).toBe('blocked');
    expect(await blocked.removePublished(ID, ALONE)).toBe('unavailable');
    expect(await read(FILE)).toBe('mine');
  });
});

// Starting Windows PowerShell can take seconds on a busy computer.
describe
  .runIf(windows)
  .concurrent('removing through the checked handle — Windows', { timeout: 30_000 }, () => {
    /** Each case has its own workspace, because these run together. */
    async function own() {
      const folder = path.join(await temporaryFolder(), 'w');
      await mkdir(folder);
      const space = await claimedFolder(folder);
      const file = path.join(folder, FILE);
      await writeFile(file, 'mine');
      return { folder, space, file, remover: createStoredContentsRemover(space) };
    }

    it('removes the file that has the expected content, and no other', async () => {
      const { folder, remover: it_ } = await own();
      await writeFile(path.join(folder, 'other.sayva'), 'mine');
      expect(await it_.availability()).toBeNull();
      expect(await it_.removePublished(ID, ALONE)).toBe('removed');
      expect(await readdir(folder)).toEqual(['other.sayva']);
      expect(await it_.removePublished(ID, ALONE)).toBe('already-gone');
    });

    it('keeps a file whose content changed', async () => {
      const { file, remover: it_ } = await own();
      await writeFile(file, 'edited by someone else');
      expect(await it_.removePublished(ID, ALONE)).toBe('changed');
      expect(await readFile(file, 'utf8')).toBe('edited by someone else');
    });

    it('keeps a file another program is writing', async () => {
      const { file, remover: it_ } = await own();
      const writer = await open(file, 'r+');
      expect(await it_.removePublished(ID, ALONE)).toBe('in-use');
      await writer.close();
      expect(await readFile(file, 'utf8')).toBe('mine');
    });

    it('refuses a link, and leaves what it leads to', async () => {
      const { folder, file, remover: it_ } = await own();
      const target = path.join(path.dirname(folder), 'target');
      await writeFile(target, 'mine');
      await rm(file);
      await symlink(target, file, 'file');
      expect(await it_.removePublished(ID, ALONE)).toBe('refused');
      expect(await readFile(target, 'utf8')).toBe('mine');
    });

    it('refuses a folder at the name', async () => {
      const { folder, file, remover: it_ } = await own();
      await rm(file);
      await mkdir(file);
      expect(await it_.removePublished(ID, ALONE)).toBe('refused');
      expect(await readdir(folder)).toEqual([FILE]);
    });

    it('refuses when another folder stands at the workspace path', async () => {
      const { folder, remover: it_ } = await own();
      await rename(folder, `${folder}-moved`);
      await mkdir(folder);
      await writeFile(path.join(folder, FILE), 'mine');
      expect(await it_.removePublished(ID, ALONE)).toBe('refused');
      await rm(folder, { recursive: true });
      await symlink(`${folder}-moved`, folder, 'junction');
      expect(await it_.removePublished(ID, ALONE)).toBe('refused');
      await rmdir(folder);
      expect(await readdir(`${folder}-moved`)).toEqual([FILE]);
    });

    it('removes one name of a file with two, and keeps the other', async () => {
      const { folder, file, remover: it_ } = await own();
      const second = path.join(path.dirname(folder), 'second-name');
      await link(file, second);
      expect(await it_.removePublished(ID, ALONE)).toBe('removed');
      expect(await readdir(folder)).toEqual([]);
      expect(await readFile(second, 'utf8')).toBe('mine');
    });

    /** A workspace whose Project has two Languages. */
    async function withLanguages() {
      const made = await own();
      const languages = path.join(made.folder, ID, 'languages');
      await mkdir(languages, { recursive: true });
      await writeFile(path.join(languages, `${FIRST}.json`), 'one');
      await writeFile(path.join(languages, `${SECOND}.json`), 'two');
      const inventory = {
        stamp: STAMP,
        languages: [
          { id: FIRST, stamp: stampOfContents('one') },
          { id: SECOND, stamp: stampOfContents('two') },
        ],
      };
      /** Everything in the workspace, to show that a refusal removed nothing. */
      const all = async () => (await readdir(made.folder, { recursive: true })).sort();
      return { ...made, languages, inventory, all };
    }

    it('removes a Project with its Languages and their folders, and nothing else', async () => {
      const { folder, inventory, remover: it_, all } = await withLanguages();
      await writeFile(path.join(folder, 'other.sayva'), 'mine');
      expect(await it_.removePublished(ID, inventory)).toBe('removed');
      expect(await all()).toEqual(['other.sayva']);
    });

    it.each([
      ['a Language changed', (at: string) => writeFile(path.join(at, `${SECOND}.json`), 'new')],
      ['a Language is gone', (at: string) => rm(path.join(at, `${SECOND}.json`))],
      ['another file appeared', (at: string) => writeFile(path.join(at, 'notes.txt'), 'x')],
      [
        'a file appeared in its folder',
        (at: string) => writeFile(path.join(at, '..', 'notes.txt'), 'x'),
      ],
    ])('removes nothing at all when %s', async (_what, change) => {
      const { languages, inventory, remover: it_, all } = await withLanguages();
      await change(languages);
      const before = await all();
      expect(await it_.removePublished(ID, inventory)).toBe('changed');
      expect(await all()).toEqual(before);
    });

    it('removes nothing at all while another program has one of them open', async () => {
      const { languages, inventory, remover: it_, all } = await withLanguages();
      const before = await all();
      const writer = await open(path.join(languages, `${SECOND}.json`), 'r+');
      expect(await it_.removePublished(ID, inventory)).toBe('in-use');
      await writer.close();
      expect(await all()).toEqual(before);
    });

    it.each([
      ['its folder', ID],
      ['its Languages folder', path.join(ID, 'languages')],
    ])('refuses a link in place of %s, and leaves what it leads to', async (_what, place) => {
      const { folder, inventory, remover: it_, all } = await withLanguages();
      const target = path.join(path.dirname(folder), 'target');
      await rename(path.join(folder, place), target);
      await symlink(target, path.join(folder, place), 'junction');
      const before = await readdir(target, { recursive: true });
      expect(await it_.removePublished(ID, inventory)).toBe('refused');
      expect(await readdir(target, { recursive: true })).toEqual(before);
      expect(await all()).toContain(FILE);
      await rmdir(path.join(folder, place));
    });

    it('finishes a removal that was interrupted, from what is left — T5', async () => {
      const { languages, inventory, remover: it_, all } = await withLanguages();
      await rm(path.join(languages, `${FIRST}.json`));
      expect(await it_.removePublished(ID, inventory, { resuming: true })).toBe('removed');
      expect(await all()).toEqual([]);
      expect(await it_.removePublished(ID, inventory, { resuming: true })).toBe('already-gone');
    });

    it('keeps a file that changed since, even when it is finishing one', async () => {
      const { languages, inventory, remover: it_, all } = await withLanguages();
      await rm(path.join(languages, `${FIRST}.json`));
      await writeFile(path.join(languages, `${SECOND}.json`), 'restored from a backup');
      const before = await all();
      expect(await it_.removePublished(ID, inventory, { resuming: true })).toBe('changed');
      expect(await all()).toEqual(before);
    });

    it('clears the Languages of a copy that was never published', async () => {
      const { file, folder, inventory, remover: it_, all } = await withLanguages();
      await rename(file, path.join(folder, preparedCopyName(ID, OPERATION)));
      const { languages } = inventory;
      expect(await it_.clearUnpublished(ID, OPERATION, { prepared: STAMP, languages })).toBe(
        'removed',
      );
      expect(await all()).toEqual([]);
    });

    it('clears a prepared copy only while no Project was published', async () => {
      const { folder, file, remover: it_ } = await own();
      const prepared = path.join(folder, preparedCopyName(ID, OPERATION));
      await writeFile(prepared, 'mine');
      expect(await it_.clearUnpublished(ID, OPERATION, PREPARED)).toBe('published');
      expect((await readdir(folder)).length).toBe(2);
      await rm(file);
      expect(await it_.clearUnpublished(ID, OPERATION, PREPARED)).toBe('removed');
      expect(await readdir(folder)).toEqual([]);
    });
  });
