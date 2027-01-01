import { mkdir, mkdtemp, readdir, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { claimedFolder, FINE, helper, SYSTEM_ROOT } from '../../test-support/fixtures.js';
import { withContainedFolder } from './contained-folder.js';
import { FolderNotContained } from './folder-not-contained.js';
import { createFilesystemCheck } from './verified-filesystem.js';
import { WINDOWS_HELPER_SOURCE } from './windows-helper-source.js';
import { createWindowsHelper } from './windows-helper.js';
import { claimWorkspace, locateWorkspace } from './workspace-ownership.js';

/** ADR-006 WL-03: only the filesystems that the protections were tested on. */

const windows = process.platform === 'win32';
const linux = process.platform === 'linux';

let base: string;
beforeEach(async () => {
  base = await mkdtemp(path.join(os.tmpdir(), 'sayva-filesystem-é-'));
});
afterEach(() => rm(base, { recursive: true, force: true, maxRetries: 5 }));

/** Claiming one that is there, and making one that isn't. */
async function expectRefused(folder: string, checks: typeof FINE) {
  const refused = { reason: 'unsupported-place', location: path.basename(folder) };
  const located = (await locateWorkspace(folder))!;
  await expect(claimWorkspace(located, checks)).rejects.toMatchObject(refused);
  const missing = path.join(folder, 'new', 'one');
  await expect(locateWorkspace(missing, { create: true, checks })).rejects.toMatchObject({
    ...refused,
    location: 'one',
  });
  expect(await readdir(folder)).toEqual([]);
}

it.runIf(windows || linux)('is one of them where Studio is developed and tested', async () => {
  expect(await createFilesystemCheck(helper)(base)).toBe(true);
});

it('is none where it can not be asked', async () => {
  expect(await createFilesystemCheck(helper)(path.join(base, 'not-there'))).toBe(false);
});

describe.runIf(linux)('on Linux', () => {
  it('refuses a folder in memory, one of the system, and what other machines share', async () => {
    const inMemory = await mkdtemp('/dev/shm/sayva-filesystem-');
    try {
      const isVerified = createFilesystemCheck(null);
      expect(await isVerified('/proc')).toBe(false);
      await expectRefused(inMemory, { ...FINE, isVerified });
    } finally {
      await rm(inMemory, { recursive: true });
    }
  });
});

describe.runIf(windows)('on Windows', () => {
  // This computer only has NTFS. So the helper is told to expect another name, and
  // sees NTFS as it would see any other.
  const expected = 'Windows.Filesystem(folder) == "NTFS"';
  const other = createWindowsHelper(
    SYSTEM_ROOT,
    WINDOWS_HELPER_SOURCE.replace(expected, 'Windows.Filesystem(folder) == "ReFS"'),
  );
  afterAll(() => other.close());

  it('refuses any other name than NTFS', async () => {
    expect(WINDOWS_HELPER_SOURCE).toContain(expected);
    await expectRefused(base, { ...FINE, isVerified: createFilesystemCheck(other) });
  });

  it('is refused by the helper itself, for every change', async () => {
    const claimed = { ...(await claimedFolder(base)), helper: other };
    await expect(
      withContainedFolder(claimed, (folder) =>
        folder.write({ name: 'a', temporaryName: 'a.tmp', contents: '' }),
      ),
    ).rejects.toBeInstanceOf(FolderNotContained);
    expect(await readdir(base)).toEqual([]);
  });

  it('lets a workspace be read without the helper, which can not write in it', async () => {
    const none = createWindowsHelper(path.join(base, 'no Windows here'));
    expect(await createFilesystemCheck(none)(base)).toBe(true);
    const claimed = { ...(await claimedFolder(base)), helper: none };
    await mkdir(path.join(base, 'there'));
    await expect(
      withContainedFolder(claimed, (folder) =>
        folder.write({ name: 'a', temporaryName: 'a.tmp', contents: '' }),
      ),
    ).rejects.toThrow();
    expect(await readdir(base)).toEqual(['there']);
  });
});
