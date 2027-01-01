import fs from 'node:fs';
import { rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  createProject,
  CURRENT_PROJECT_SCHEMA_VERSION,
  toLanguageId,
  toOperationId,
  toProjectId,
} from '@sayva/domain';
import { claimedFolder, language, uuid } from '../../test-support/fixtures.js';
import { createWatchedHelper, type WatchedHelper } from '../../test-support/watched-helper.js';
import { createFilesystemLanguageRepository } from '../language/filesystem-language-repository.js';
import { serializeLanguage } from '../language/language-file.js';
import { createFilesystemDeletionJournal } from '../project/filesystem-deletion-journal.js';
import { createFilesystemProjectRepository } from '../project/filesystem-project-repository.js';
import { createProjectCopyPublisher } from '../project/project-copy-publisher.js';
import {
  createStoredContentsRemover,
  preparedCopyName,
  stampOfContents,
} from '../project/stored-contents.js';
import type { WorkspaceFolder } from './folder-identity.js';

/**
 * T21 and ADR-006 WL-09, as an attack: a program in the same Windows session
 * gives every name of the drive another meaning — its letter, its permanent
 * `Volume{…}` name, and `GLOBALROOT`, which avoids both.
 *
 * The other place is a whole tree with the same folders, the same files and the
 * same contents, so that nothing but knowing the folder itself can tell them
 * apart. Every way that Studio changes something is attacked: before each single
 * step, and by a thread that redirects the names and restores them without a
 * pause.
 */
const P1 = toProjectId(uuid(1));
const OPERATION = toOperationId(uuid(90));
const stored = language(10, 1);
const project = createProject(
  { name: 'New', schemaVersion: CURRENT_PROJECT_SCHEMA_VERSION },
  { ids: { newId: () => uuid(5) }, clock: { now: () => new Date('2026-12-29T10:00:00.000Z') } },
);
const LANGUAGES = [
  { id: toLanguageId(uuid(10)), stamp: stampOfContents(serializeLanguage(stored)) },
];
/** A copy that was never published, with one Language. */
const COPY = toProjectId(uuid(6));
const ofTheCopy = language(13, 6);

const CHANGES: Record<string, (workspace: WorkspaceFolder) => Promise<unknown>> = {
  'creating a Project': (w) => createFilesystemProjectRepository(w).save(project, null),
  'creating a Language': (w) => createFilesystemLanguageRepository(w).save(language(11, 1), null),
  'saving a Language': (w) =>
    createFilesystemLanguageRepository(w).save(language(10, 1, { state: 'Archived' }), stored),
  'publishing a copy': (w) =>
    createProjectCopyPublisher(w)
      .publish(OPERATION, { project, languages: [language(12, 5)] }, () => Promise.resolve(true))
      .then((result) => {
        if (result.status !== 'completed') throw new Error(result.status, { cause: result });
      }),
  'adding a recovery record': (w) =>
    createFilesystemDeletionJournal(w).begin({
      operation: toOperationId(uuid(91)),
      project: P1,
      name: 'One',
      stamp: stampOfContents('mine'),
      languages: [],
    }),
  'deleting a Project': async (w) => {
    const inventory = { stamp: stampOfContents('mine'), languages: LANGUAGES };
    const did = await createStoredContentsRemover(w).removePublished(P1, inventory);
    if (did !== 'removed') throw new Error(did);
  },
  'clearing an unpublished copy': async (w) => {
    const stamp = stampOfContents(serializeLanguage(ofTheCopy));
    const did = await createStoredContentsRemover(w).clearUnpublished(COPY, OPERATION, {
      prepared: stampOfContents('mine'),
      languages: [{ id: ofTheCopy.id, stamp }],
    });
    if (did !== 'removed') throw new Error(did);
  },
};

let base: string;
let helper: WatchedHelper;
let workspace: WorkspaceFolder;
/** Stands in for the whole drive, and holds the same path as the workspace. */
let drive: string;
let watcher: fs.FSWatcher;
let asked = 0;
const changes: string[] = [];

const mine = () => workspace.path;
const theirs = () => path.join(drive, workspace.path.slice(3));

/** `rmSync` does nothing, and says nothing, where a path has an "é" (Node 24 on Windows). */
const remove = (at: string) => rm(at, { recursive: true, force: true, maxRetries: 5 });

async function reset(root: string) {
  for (const name of fs.readdirSync(root)) await remove(path.join(root, name));
  const languages = path.join(root, P1, 'languages');
  fs.mkdirSync(languages, { recursive: true });
  fs.writeFileSync(path.join(languages, `${uuid(10)}.json`), serializeLanguage(stored));
  fs.writeFileSync(path.join(root, `${P1}.sayva`), 'mine');
  const copied = path.join(root, COPY, 'languages');
  fs.mkdirSync(copied, { recursive: true });
  fs.writeFileSync(path.join(copied, `${ofTheCopy.id}.json`), serializeLanguage(ofTheCopy));
  fs.writeFileSync(path.join(root, preparedCopyName(COPY, OPERATION)), 'mine');
}

const snapshot = (root: string) =>
  fs
    .readdirSync(root, { recursive: true, withFileTypes: true })
    .map((entry) => {
      const at = path.join(entry.parentPath, entry.name);
      const contents = entry.isFile() ? fs.readFileSync(at, 'utf8') : '';
      return `${path.relative(root, at)}: ${contents}`;
    })
    .sort();

/**
 * Everything that changed on the stand-in drive since the last call, even what
 * was undone again: a file that is made there and then moved here leaves no trace.
 * Windows reports changes in order, so none is missing once a last one is seen.
 */
async function touched(): Promise<readonly string[]> {
  const last = `asked-${++asked}`;
  fs.writeFileSync(path.join(drive, last), '');
  await vi.waitFor(() => expect(changes).toContain(last), { timeout: 5000, interval: 2 });
  return changes.splice(0).filter((name) => !name.startsWith('asked-'));
}

const attempt = (change: (workspace: WorkspaceFolder) => Promise<unknown>) =>
  change(workspace).then(
    () => null,
    (error: unknown) => error as Error,
  );

const SLOW = 60_000;

describe.runIf(process.platform === 'win32')('names that lead elsewhere', () => {
  beforeAll(async () => {
    base = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'sayva-names-é-')));
    const root = path.join(base, 'workspace');
    fs.mkdirSync(root);
    helper = createWatchedHelper();
    workspace = { ...(await claimedFolder(root)), helper };
    drive = path.join(base, 'drive');
    fs.mkdirSync(theirs(), { recursive: true });
    watcher = fs.watch(drive, { recursive: true }, (kind, name) => {
      // A folder's own times, which Windows brings up to date when anyone opens it.
      // What happens in a folder is reported for the entry.
      const at = path.join(drive, String(name));
      const isFolder = fs.statSync(at, { throwIfNoEntry: false })?.isDirectory();
      if (kind !== 'change' || !isFolder) changes.push(String(name));
    });
    // Once undisturbed, so that Windows has loaded all it needs before its names change.
    for (const change of Object.values(CHANGES)) {
      await reset(mine());
      expect(await attempt(change)).toBeNull();
    }
  }, SLOW);
  afterEach(async () => {
    await helper.before(-1, { do: 'nothing' });
    await helper.redirect(null);
  });
  afterAll(async () => {
    helper.close();
    watcher.close();
    await remove(base);
  });

  it('really do lead there, for anyone who uses them', async () => {
    await reset(theirs());
    // What the other cases rely on: nothing that happens there goes unnoticed.
    expect(await touched()).toContain(path.join(theirs(), `${P1}.sayva`).slice(drive.length + 1));
    expect(await touched()).toEqual([]);
    const { ask } = await helper.connect();
    const answer = async () =>
      (await ask('open', Buffer.from(mine()).toString('base64'), ...identity())).length;
    const identity = () => [
      BigInt.asUintN(32, BigInt(workspace.identity.device)).toString(),
      workspace.identity.file,
    ];
    expect(await answer()).toBe(1);
    await helper.redirect({ of: mine(), to: drive });
    // The same path now opens the other folder, which is why a path proves nothing.
    await expect(answer()).rejects.toThrow(/not the one Studio claimed/);
  });

  it.each(Object.entries(CHANGES))(
    'never redirect %s, whenever they change',
    async (name, change) => {
      await reset(theirs());
      await touched();
      await reset(mine());
      await change(workspace);
      const finished = snapshot(mine()).map(withoutRandom);

      const seen: string[] = [];
      for (let at = 0; ; at++) {
        await reset(mine());
        await helper.before(at, { do: 'redirect', of: mine(), to: drive });
        const failure = await attempt(change);
        const { steps, outcome } = await helper.report();
        await helper.redirect(null);
        expect.soft(await touched(), `redirected before step ${at}`).toEqual([]);
        // What was done was done here. A deletion that stops says that it did.
        if (!failure) expect.soft(snapshot(mine()).map(withoutRandom)).toEqual(finished);
        if (outcome === 'not reached') break;
        seen.push(`${steps[at]}: ${failure ? 'refused' : 'done here'}`);
      }
      if (process.env.SHOW_ATTACK) console.log(name, seen);
      expect(seen.length).toBeGreaterThan(name === 'deleting a Project' ? 3 : 4);
      expect(seen.filter((each) => each.endsWith('done here')).length).toBeGreaterThan(1);
    },
    SLOW,
  );

  it.each(Object.entries(CHANGES))(
    'never redirect %s while they change all the time',
    async (name, change) => {
      await reset(theirs());
      await touched();
      const results: string[] = [];
      await helper.keepRedirecting({ of: mine(), to: drive });
      for (let i = 0; i < 60; i++) {
        await reset(mine());
        const failure = await attempt(change);
        results.push(failure ? 'refused' : 'done here');
      }
      expect(await touched()).toEqual([]);
      const count = await helper.redirections();
      await helper.redirect(null);
      if (process.env.SHOW_ATTACK) console.log(name, count, results.join(' '));
      // Both have to have happened, or the attack was never close.
      expect(count).toBeGreaterThan(1000);
      expect(new Set(results)).toEqual(new Set(['done here', 'refused']));
    },
    SLOW,
  );

  it.each(Object.entries(CHANGES))(
    'are not needed for %s when they lead elsewhere from the start',
    async (_name, change) => {
      await reset(theirs());
      await reset(mine());
      const before = snapshot(mine());
      await touched();
      await helper.redirect({ of: mine(), to: drive });
      expect(await attempt(change)).toBeInstanceOf(Error);
      expect(snapshot(mine())).toEqual(before);
      expect(await touched()).toEqual([]);
    },
  );
});

/** A temporary or spare file has a random name. None is left, except after a refusal. */
const withoutRandom = (line: string) => line.replace(/\.[0-9a-f-]{36}\.tmp/, '.random.tmp');
