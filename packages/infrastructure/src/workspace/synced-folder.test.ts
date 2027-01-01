import { mkdir, mkdtemp, readdir, rm, rmdir, symlink, unlink, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { toProjectId, WorkspaceUnavailable } from '@sayva/domain';
import { claimedFolder, FINE, helper, SYSTEM_ROOT } from '../../test-support/fixtures.js';
import { createStoredContentsRemover, stampOfContents } from '../project/stored-contents.js';
import { withContainedFolder } from './contained-folder.js';
import { FolderNotContained } from './folder-not-contained.js';
import { createSyncDetection, type SyncPlaces } from './synced-folder.js';
import { WINDOWS_HELPER_SOURCE } from './windows-helper-source.js';
import { createWindowsHelper } from './windows-helper.js';
import { claimWorkspace, locateWorkspace } from './workspace-ownership.js';

/** ADR-006 WL-03: folders that another program is known to keep in sync. */

const windows = process.platform === 'win32';

let base: string;
let synced: string;
let workspace: string;
beforeEach(async () => {
  base = await mkdtemp(path.join(os.tmpdir(), 'sayva-synced-é-'));
  synced = path.join(base, 'Synced');
  workspace = path.join(synced, 'Work', 'Studio');
  await mkdir(workspace, { recursive: true });
});
afterEach(() => rm(base, { recursive: true, force: true, maxRetries: 5 }));

const detection = (places: Partial<SyncPlaces> = {}) =>
  createSyncDetection({ folders: [], dropboxSettings: [], helper, ...places });

describe('a folder that a program is known to keep in sync', () => {
  it('is none of them, where nothing says so', async () => {
    await mkdir(path.join(base, 'Other'));
    const isSynced = detection({ folders: [path.join(base, 'Other'), path.join(base, 'gone')] });
    expect(await isSynced(workspace)).toBe(false);
    expect(await isSynced(path.join(workspace, 'not', 'there', 'yet'))).toBe(false);
  });

  it('is the named one and all in it, in whatever way they are reached', async () => {
    const isSynced = detection({ folders: [synced] });
    const link = path.join(base, 'link');
    await symlink(workspace, link, 'junction');
    for (const folder of [
      synced,
      workspace,
      `${workspace}${path.sep}`,
      path.relative(process.cwd(), workspace),
      link,
      // Not there yet: it would be made in a synced one.
      path.join(workspace, 'new', 'one'),
      ...(windows ? [workspace.toUpperCase()] : []),
    ]) {
      expect(await isSynced(folder), folder).toBe(true);
    }
    // What contains a synced folder isn't synced itself.
    expect(await isSynced(base)).toBe(false);
    await (windows ? rmdir(link) : unlink(link));
  });

  it.each(['personal', 'business'])("is the %s folder in Dropbox's settings", async (account) => {
    const settings = path.join(base, 'info.json');
    await writeFile(settings, JSON.stringify({ [account]: { path: synced, host: 1 } }));
    const isSynced = detection({ dropboxSettings: [path.join(base, 'gone.json'), settings] });
    expect(await isSynced(workspace)).toBe(true);
    expect(await isSynced(base)).toBe(false);
  });

  it.each(['', '{', 'null', '[]', '{"personal":null}', '{"personal":{"path":7}}'])(
    'is none, for settings that say nothing: %j',
    async (contents) => {
      const settings = path.join(base, 'info.json');
      await writeFile(settings, contents);
      expect(await detection({ dropboxSettings: [settings] })(workspace)).toBe(false);
    },
  );

  it.each([
    ['Syncthing', '.stfolder'],
    ['Nextcloud', '.sync_0a1b2c3d4e5f.db'],
    ['ownCloud', '._sync_0a1b2c3d4e5f.db'],
    // Google documents neither. Seen by others, and never here with the real program.
    ['Google Drive, sending', '.tmp.driveupload'],
    ['Google Drive, fetching', '.tmp.drivedownload'],
  ])('is one with the mark of %s, in it or above it', async (_program, mark) => {
    expect(await detection()(workspace)).toBe(false);
    await writeFile(path.join(synced, mark), '');
    expect(await detection()(workspace)).toBe(true);
    expect(await detection()(synced)).toBe(true);
    expect(await detection()(base)).toBe(false);
  });

  it('is none for a name that only looks similar', async () => {
    for (const name of [
      'stfolder',
      '.stignore',
      'sync_1.db',
      '.sync_notes.txt',
      'my.sync_1.db',
      'my.tmp.driveupload',
      '.tmp.drive',
    ]) {
      await writeFile(path.join(workspace, name), '');
    }
    expect(await detection()(workspace)).toBe(false);
  });

  it.runIf(windows)('is one that Windows says is, here OneDrive', async (context) => {
    // The real one of this computer, which is only asked about.
    const folder = process.env.OneDrive;
    if (!folder) return context.skip('OneDrive is not set up here');
    expect(await detection()(folder)).toBe(true);
    // Without the helper Windows can't be asked, and then nothing can be written, either.
    expect(await detection({ helper: null })(folder)).toBe(false);
  });
});

describe('a synced workspace', () => {
  const synced = { ...FINE, isSynced: async () => true };

  it('is refused before anyone owns it, and is not even made', async () => {
    const located = (await locateWorkspace(workspace))!;
    const refusal = await claimWorkspace(located, synced).catch((error: unknown) => error);
    expect(refusal).toBeInstanceOf(WorkspaceUnavailable);
    expect(refusal).toMatchObject({ reason: 'synced', location: 'Studio', path: workspace });

    const missing = path.join(base, 'not-there');
    // Nor offered: a look that is given the checks says it, too.
    for (const create of [true, false]) {
      await expect(locateWorkspace(missing, { create, checks: synced })).rejects.toMatchObject({
        reason: 'synced',
      });
    }
    expect(await readdir(base)).toEqual(['Synced']);
    // It can be claimed as soon as it isn't synced: nothing was left behind.
    const claimed = await claimWorkspace(located, FINE);
    await claimed.release();
  });

  it('is refused from the moment on that somebody begins to sync it', async () => {
    let begun = false;
    const located = (await locateWorkspace(workspace))!;
    const claimed = await claimWorkspace(located, { ...FINE, isSynced: async () => begun });
    await expect(claimed.assertStillOwned()).resolves.toBeUndefined();
    begun = true;
    await expect(claimed.assertStillOwned()).rejects.toMatchObject({ reason: 'synced' });
    await claimed.release();
  });

  it.runIf(windows)('is refused by the helper itself, for every change', async () => {
    const asked = 'CfGetSyncRootInfoByHandle(folder, 0, new byte[8], 8, out length) == 0';
    expect(WINDOWS_HELPER_SOURCE).toContain(asked);
    // As Windows answers for a synced folder, without making one of a folder here.
    const answering = createWindowsHelper(
      SYSTEM_ROOT,
      WINDOWS_HELPER_SOURCE.replace(asked, `${asked} || true`),
    );
    const claimed = { ...(await claimedFolder(workspace)), helper: answering };
    const id = toProjectId('3f2504e0-4f89-41d3-9a0c-0305e82c3301');
    await writeFile(path.join(workspace, `${id}.sayva`), 'mine');

    await expect(
      withContainedFolder(claimed, (folder) =>
        folder.write({ name: 'a', temporaryName: 'a.tmp', contents: '' }),
      ),
    ).rejects.toBeInstanceOf(FolderNotContained);
    const inventory = { stamp: stampOfContents('mine'), languages: [] };
    expect(await createStoredContentsRemover(claimed).removePublished(id, inventory)).toBe(
      'refused',
    );
    expect(await readdir(workspace)).toEqual([`${id}.sayva`]);
    answering.close();
  });
});
