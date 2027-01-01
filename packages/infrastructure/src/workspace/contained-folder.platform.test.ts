import { mkdtemp, readdir, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { claimedFolder, FINE } from '../../test-support/fixtures.js';
import { withContainedFolder } from './contained-folder.js';
import type { WorkspaceFolder } from './folder-identity.js';
import { claimWorkspace, locateWorkspace } from './workspace-ownership.js';

/**
 * Failing closed where nothing can be written safely, or a folder can't be held —
 * ADR-006 WL-07, WL-09, T21 and T34. The platform is injected, so these run on any
 * host. They show the refusal, not how the other platform behaves.
 */

const missing = vi.hoisted(() => ({ proc: false }));

vi.mock('node:fs/promises', async (importOriginal) => {
  const real = await importOriginal<typeof import('node:fs/promises')>();
  const gone = (target: unknown) => missing.proc && String(target).startsWith('/proc/');
  const absent = () => Promise.reject(Object.assign(new Error('gone'), { code: 'ENOENT' }));
  return {
    ...real,
    stat: (...args: Parameters<typeof real.stat>) =>
      gone(args[0]) ? absent() : real.stat(...args),
    readFile: (...args: Parameters<typeof real.readFile>) =>
      gone(args[0]) ? absent() : real.readFile(...args),
    // Windows has no O_DIRECTORY, so the injected Linux path opens plainly there.
    open: (...args: Parameters<typeof real.open>) =>
      missing.proc && process.platform === 'linux' && typeof args[1] === 'number'
        ? real.open(args[0], 'r')
        : real.open(...args),
  };
});

let root: string;
let workspace: WorkspaceFolder;
beforeEach(async () => {
  root = await mkdtemp(path.join(os.tmpdir(), 'sayva-contained-platform-'));
  workspace = await claimedFolder(root);
});
afterEach(async () => {
  missing.proc = false;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  await rm(root, { recursive: true, force: true });
});

const write = () =>
  withContainedFolder(workspace, (folder) =>
    folder.write({ name: 'a', temporaryName: 'a.tmp', contents: 'x' }),
  );

describe('a platform that is not verified', () => {
  it.each(['linux', 'darwin', 'freebsd'] as const)('writes nothing on %s', async (platform) => {
    vi.spyOn(process, 'platform', 'get').mockReturnValue(platform);
    await expect(write()).rejects.toThrow(`No file can be stored safely on ${platform}.`);
    expect(await readdir(root)).toEqual([]);
  });

  it('isn’t owned on Linux without /proc, so nothing is offered there', async () => {
    vi.spyOn(process, 'platform', 'get').mockReturnValue('linux');
    missing.proc = true;
    const located = (await locateWorkspace(root))!;
    await expect(claimWorkspace(located, FINE)).rejects.toMatchObject({
      reason: 'unsupported-place',
      location: path.basename(root),
      // For this reason, and not because the claim itself failed.
      cause: { message: expect.stringMatching(/\/proc isn't available/) },
    });
  });
});
