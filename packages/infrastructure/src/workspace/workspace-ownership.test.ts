import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import {
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  rename,
  rm,
  rmdir,
  symlink,
  unlink,
  writeFile,
} from 'node:fs/promises';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ProjectFileFailure, WorkspaceUnavailable } from '@sayva/domain';
import { FINE } from '../../test-support/fixtures.js';
import { claimWorkspace, locateWorkspace, type ClaimedWorkspace } from './workspace-ownership.js';

/**
 * ADR-006 WL-01 to WL-03, with real folders and, where it matters, real
 * processes: "one process owns a workspace" can't be shown inside one.
 */

const SUPPORT = path.resolve(import.meta.dirname, '../../test-support');
const supported = process.platform === 'win32' || process.platform === 'linux';

let base: string;
let root: string;
const claims: ClaimedWorkspace[] = [];
const others: ChildProcess[] = [];

beforeEach(async () => {
  base = await mkdtemp(path.join(os.tmpdir(), 'sayva-ownership-'));
  root = path.join(base, 'workspace');
  await mkdir(root);
});

afterEach(async () => {
  await Promise.all(claims.splice(0).map((claim) => claim.release()));
  await Promise.all(others.splice(0).map(ended));
  await rm(base, { recursive: true, force: true, maxRetries: 5 });
});

/** Its claim is the system's to end, which it has done once the process is gone. */
function ended(other: ChildProcess): Promise<unknown> {
  if (other.exitCode !== null || other.signalCode !== null) return Promise.resolve();
  const gone = new Promise((resolve) => other.once('close', resolve));
  other.kill('SIGKILL');
  return gone;
}

async function claim(folder: string): Promise<ClaimedWorkspace> {
  const located = await locateWorkspace(folder);
  if (!located) throw new Error('expected a folder');
  const claimed = await claimWorkspace(located, FINE);
  claims.push(claimed);
  return claimed;
}

const reasonOf = (folder: string) =>
  claim(folder).then(
    () => 'owned',
    (error: unknown) => (error instanceof WorkspaceUnavailable ? error.reason : error),
  );

/** Starts another process that claims the folder, and waits for its answer. */
function another(folder: string): Promise<{ answer: string; process: ChildProcess }> {
  const hooks = new URL(
    `file:///${path.join(SUPPORT, 'typescript-hooks.mjs').replace(/\\/g, '/')}`,
  );
  const child = spawn(process.execPath, [
    '--no-warnings',
    '--import',
    hooks.href,
    path.join(SUPPORT, 'own-workspace.mjs'),
    folder,
  ]);
  others.push(child);
  return new Promise((resolve, reject) => {
    let errors = '';
    child.stderr.on('data', (data) => (errors += String(data)));
    child.stdout.once('data', (data) => resolve({ answer: String(data).trim(), process: child }));
    child.once('close', () => reject(new Error(`ended without an answer: ${errors}`)));
  });
}

const link = (target: string, at: string) => symlink(target, at, 'junction');

describe.skipIf(!supported)('a workspace is its folder — WL-01', () => {
  it('is the same workspace through a link, a relative path and other spellings', async () => {
    const linked = path.join(base, 'linked');
    await link(root, linked);
    await claim(root);

    expect(await reasonOf(linked)).toBe('in-use');
    expect(await reasonOf(path.relative(process.cwd(), root))).toBe('in-use');
    expect(await reasonOf(`${root}${path.sep}`)).toBe('in-use');
    if (process.platform === 'win32') expect(await reasonOf(root.toUpperCase())).toBe('in-use');

    await (process.platform === 'win32' ? rmdir(linked) : unlink(linked));
  });

  it('works on the resolved folder, so moving the link later changes nothing', async () => {
    const linked = path.join(base, 'linked');
    await link(root, linked);
    const throughLink = await claim(linked);
    expect(path.basename(throughLink.realPath)).toBe('workspace');
    await (process.platform === 'win32' ? rmdir(linked) : unlink(linked));
  });

  it('is another workspace when another folder stands at the path', async () => {
    const claimed = await claim(root);
    await expect(claimed.assertStillOwned()).resolves.toBeUndefined();

    await rename(root, path.join(base, 'moved'));
    await expect(claimed.assertStillOwned()).rejects.toMatchObject({ reason: 'replaced' });
    await mkdir(root);
    await expect(claimed.assertStillOwned()).rejects.toMatchObject({ reason: 'replaced' });
    // The very folder that was claimed, reached through the configured path again.
    await rmdir(root);
    await link(path.join(base, 'moved'), root);
    await expect(claimed.assertStillOwned()).rejects.toMatchObject({ reason: 'replaced' });
    await (process.platform === 'win32' ? rmdir(root) : unlink(root));
  });

  it('has nothing to own where no folder is, and fails where a file is', async () => {
    const missing = path.join(base, 'not-there');
    expect(await locateWorkspace(missing)).toBeNull();
    expect(await locateWorkspace(missing, { create: true, checks: FINE })).toMatchObject({
      root: missing,
    });

    const file = path.join(base, 'file');
    await writeFile(file, '');
    for (const options of [{ create: false }, { create: true, checks: FINE }] as const) {
      const failure = await locateWorkspace(file, options).catch((error: unknown) => error);
      expect(failure).toBeInstanceOf(ProjectFileFailure);
      expect((failure as ProjectFileFailure).location).toBe('file');
    }
  });

  it('is made where it is missing, with the folders above it — SR-05', async () => {
    const nested = path.join(base, 'workspaces', 'author-one');
    const relative = path.relative(process.cwd(), nested);
    expect(await locateWorkspace(relative, { create: true, checks: FINE })).toMatchObject({
      root: nested,
    });
    expect(await readdir(path.dirname(nested))).toEqual(['author-one']);
  });

  it('is never the folder that Studio was started from, for want of a path', async () => {
    for (const nothing of ['', '   ']) {
      await expect(locateWorkspace(nothing)).rejects.toThrow(/needs a folder/);
    }
  });

  it('fails at the root when it can not be made, and writes nothing — SR-10, B11', async () => {
    // As with a mistyped SAYVA_WORKSPACE_ROOT: the path is a file's already.
    const file = path.join(base, 'not-a-folder');
    await writeFile(file, 'x');
    const failure = (await locateWorkspace(file, { create: true, checks: FINE }).catch(
      (error: unknown) => error,
    )) as ProjectFileFailure;
    expect(failure).toBeInstanceOf(ProjectFileFailure);
    expect(failure.location).toBe('not-a-folder');
    expect(failure.message).toMatch(/could not be created/);
    // The system's own error stays here. Nothing else carries it.
    expect((failure.cause as NodeJS.ErrnoException).code).toMatch(/^(ENOTDIR|EEXIST)$/);
    expect(Object.keys(failure).sort()).toEqual(['location', 'name', 'path']);
    expect((await readdir(base)).sort()).toEqual(['not-a-folder', 'workspace']);
    expect(await readFile(file, 'utf8')).toBe('x');
  });
});

describe.skipIf(!supported)('one process owns a workspace — WL-02, two real processes', () => {
  it('refuses the second process while the first runs, and owns nothing twice', async () => {
    expect((await another(root)).answer).toBe('owned');
    expect((await another(root)).answer).toBe('in-use');
    expect(await reasonOf(root)).toBe('in-use');
  });

  it('gives exactly one of several simultaneous starts the workspace', async () => {
    const answers = await Promise.all(Array.from({ length: 5 }, () => another(root)));
    expect(answers.map(({ answer }) => answer).sort()).toEqual([
      'in-use',
      'in-use',
      'in-use',
      'in-use',
      'owned',
    ]);
  });

  it('is free again as soon as the owner is killed, with nothing left to clean up', async () => {
    const owner = await another(root);
    expect(owner.answer).toBe('owned');
    owner.process.kill('SIGKILL');
    await new Promise((resolve) => owner.process.once('close', resolve));

    expect((await another(root)).answer).toBe('owned');
  });

  it('leaves two different workspaces to two processes', async () => {
    const second = path.join(base, 'second');
    await mkdir(second);
    const answers = await Promise.all([another(root), another(second)]);
    expect(answers.map(({ answer }) => answer)).toEqual(['owned', 'owned']);
  });
});

describe('places where ownership can not be established — WL-03', () => {
  it.runIf(process.platform === 'win32')('refuses a network path on Windows', async (context) => {
    // This computer's own administrative share: a real network path to a real folder.
    const share = `\\\\localhost\\${root[0]}$${root.slice(2)}`;
    const reachable = spawnSync('cmd.exe', ['/c', 'dir', share]).status === 0;
    if (!reachable) return context.skip('the administrative share is not reachable');
    expect(await reasonOf(share)).toBe('unsupported-place');
  });

  it.skipIf(supported)('refuses a platform that has not been verified', async () => {
    expect(await reasonOf(root)).toBe('unsupported-place');
  });

  it.skipIf(!supported)('answers a connection by closing it, and carries no data', async () => {
    const claimed = await claim(root);
    const { createHash } = await import('node:crypto');
    const id = createHash('sha256')
      .update(`${claimed.identity.device}:${claimed.identity.file}`)
      .digest('hex')
      .slice(0, 40);
    const endpoint =
      process.platform === 'win32' ? `\\\\.\\pipe\\sayva-studio-${id}` : `\0sayva-studio-${id}`;
    const received = await new Promise<number>((resolve, reject) => {
      let bytes = 0;
      net
        .connect(endpoint)
        .on('data', (data) => (bytes += data.length))
        .on('error', reject)
        .on('close', () => resolve(bytes));
    });
    expect(received).toBe(0);
  });
});
