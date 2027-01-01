import { spawnSync } from 'node:child_process';
import {
  lstat,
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
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { claimedFolder, SYSTEM_ROOT } from '../../test-support/fixtures.js';
import { withContainedFolder } from './contained-folder.js';
import { FolderNotContained } from './folder-not-contained.js';
import type { Work } from './held-folder.js';
import { readNestedFolder } from './read-nested-folder.js';
import { createWindowsHelper } from './windows-helper.js';

/** ADR-006 WL-07, WL-09 and T21, against real folders, links and mounts. */

const windows = process.platform === 'win32';
const linux = process.platform === 'linux';

let base: string;
let root: string;
let outside: string;

beforeEach(async () => {
  base = await mkdtemp(path.join(os.tmpdir(), 'sayva-contained-'));
  root = path.join(base, 'parent', 'root');
  outside = path.join(base, 'outside');
  await mkdir(root, { recursive: true });
  await mkdir(outside);
  await writeFile(path.join(outside, 'note'), 'theirs');
});

afterEach(async () => {
  await rm(base, { recursive: true, force: true, maxRetries: 5 });
});

const unlinkFolder = (at: string) => (windows ? rmdir(at) : unlink(at));
const note = { name: 'note', temporaryName: 'note.tmp', contents: 'ours' };
/** Claims whatever stands at the path now, and holds it. */
const holding = async <T>(work: Work<T>) => withContainedFolder(await claimedFolder(root), work);

describe.runIf(windows)('a held folder', () => {
  it('writes a complete file and leaves nothing else behind', async () => {
    await holding((folder) => folder.write(note));
    expect(await readdir(root)).toEqual(['note']);
    expect(await readFile(path.join(root, 'note'), 'utf8')).toBe('ours');
  });

  it("refuses a folder that isn't the claimed one, before anything is written", async () => {
    const claimed = await claimedFolder(root);
    await rename(root, `${root}-moved`);
    await symlink(outside, root, 'junction');

    await expect(
      withContainedFolder(claimed, (folder) => folder.write(note)),
    ).rejects.toBeInstanceOf(FolderNotContained);
    expect(await readFile(path.join(outside, 'note'), 'utf8')).toBe('theirs');
    expect(await readdir(outside)).toEqual(['note']);
    await unlinkFolder(root);
  });

  it('can not be moved away while it is held, so nothing can take its place', async () => {
    await holding(async (folder) => {
      await expect(rename(root, `${root}-moved`)).rejects.toThrow();
      await folder.write(note);
    });
    expect(await readFile(path.join(root, 'note'), 'utf8')).toBe('ours');
  });

  it('stops the folders above it from being renamed, too', async () => {
    await holding(async () => {
      await expect(rename(path.dirname(root), path.join(base, 'renamed'))).rejects.toThrow();
    });
    await rename(path.dirname(root), path.join(base, 'renamed'));
  });

  it.each(['..', '.', '', 'a/b', 'a\\b', 'C:x', 'a\0b'])('refuses %j as a name', async (name) => {
    await holding(async (folder) => {
      await expect(folder.kindOf(name)).rejects.toBeInstanceOf(FolderNotContained);
      await expect(folder.write({ ...note, name })).rejects.toBeInstanceOf(FolderNotContained);
      await expect(folder.within(name, { create: true }, async () => {})).rejects.toBeInstanceOf(
        FolderNotContained,
      );
    });
  });

  it('has the file complete under its temporary name before it is published', async () => {
    await holding(async (folder) => {
      await folder.write(note, async () => {
        expect(await readdir(root)).toEqual(['note.tmp']);
        expect(await readFile(path.join(root, 'note.tmp'), 'utf8')).toBe('ours');
      });
    });
  });

  it.each([
    ['a file', (at: string) => writeFile(at, 'theirs')],
    ['an empty file', (at: string) => writeFile(at, '')],
    ['a folder', (at: string) => mkdir(at)],
    ['a link', (at: string) => symlink(outside, at, 'junction')],
  ])('puts a new file over nothing, not even %s — T21', async (_what, put) => {
    const at = path.join(root, 'note');
    await put(at);
    const before = await lstat(at, { bigint: true });
    await expect(holding((folder) => folder.write(note))).rejects.toThrow(/already there/);
    const { ino, size, mtimeNs } = await lstat(at, { bigint: true });
    expect({ ino, size, mtimeNs }).toEqual({
      ino: before.ino,
      size: before.size,
      mtimeNs: before.mtimeNs,
    });
    expect(await readdir(outside)).toEqual(['note']);
    // Ours stays beside it, whole. Nothing reads a file with that name.
    expect(await readFile(path.join(root, 'note.tmp'), 'utf8')).toBe('ours');
    if (before.isSymbolicLink()) await unlinkFolder(at);
  });

  it('says what stands at a name, and follows no link', async () => {
    await writeFile(path.join(root, 'file'), '');
    await mkdir(path.join(root, 'folder'));
    await symlink(outside, path.join(root, 'link'), 'junction');
    await holding(async (folder) => {
      for (const kind of ['file', 'folder', 'link'] as const) {
        expect(await folder.kindOf(kind)).toBe(kind);
      }
      expect(await folder.kindOf('nothing')).toBe('none');
    });
    await unlinkFolder(path.join(root, 'link'));
  });
});

describe.runIf(windows)('without its helper, Windows', () => {
  it.each([
    ['there is none', null],
    ['the Windows folder is unknown', createWindowsHelper(null)],
    ['it can not be started', createWindowsHelper(path.join(SYSTEM_ROOT, 'not-there'))],
    ['it does not compile', createWindowsHelper(SYSTEM_ROOT, 'this is no program')],
  ])('changes nothing when %s, and tries no other way', async (_why, helper) => {
    const workspace = { ...(await claimedFolder(root)), helper };
    await expect(withContainedFolder(workspace, (folder) => folder.write(note))).rejects.toThrow();
    expect(await readdir(root)).toEqual([]);
  });
});

describe.skipIf(windows)('anywhere but on Windows — T21', () => {
  it('nothing is even begun, whatever was to be written', async () => {
    await mkdir(path.join(root, 'recovery'));
    const work = vi.fn();
    const attempt = holding(work);
    await expect(attempt).rejects.toBeInstanceOf(FolderNotContained);
    await expect(attempt).rejects.toThrow(/No file can be stored safely on/);
    expect(work).not.toHaveBeenCalled();
    expect(await readdir(root, { recursive: true })).toEqual(['recovery']);
  });
});

describe.runIf(windows)('a folder inside a held one', () => {
  const inside = (create: boolean) =>
    holding((folder) => folder.within('recovery', { create }, (recovery) => recovery.write(note)));

  it('is created when asked, and used when it is there', async () => {
    await inside(true);
    await rm(path.join(root, 'recovery', 'note'));
    await inside(true);
    expect(await readdir(path.join(root, 'recovery'))).toEqual(['note']);
  });

  it('is refused when it is a link', async () => {
    const link = path.join(root, 'recovery');
    await symlink(outside, link, 'junction');
    await expect(inside(true)).rejects.toThrow();
    expect(await readdir(outside)).toEqual(['note']);
    expect(await readFile(path.join(outside, 'note'), 'utf8')).toBe('theirs');
    await unlinkFolder(link);
  });

  it('is refused when it leads to a mounted volume', async () => {
    // The same reparse point `mountvol` writes, aimed at this drive's own volume.
    // `lstat` calls it an ordinary folder; only the parent's listing marks it.
    const link = path.join(root, 'recovery');
    const volume = spawnSync('cmd.exe', ['/c', 'mountvol', `${root.slice(0, 2)}\\`, '/L'], {
      encoding: 'utf8',
    }).stdout.trim();
    expect(volume).toMatch(/^\\\\\?\\Volume\{/);
    spawnSync('cmd.exe', ['/c', 'mklink', '/J', link, volume]);
    const listed = (await readdir(root, { withFileTypes: true }))[0];
    expect(listed?.isSymbolicLink()).toBe(true);

    await expect(inside(false)).rejects.toThrow();
    await rmdir(link);
  });
});

describe.runIf(linux)('a folder that Linux holds to read it', () => {
  /** What the note in `recovery` says, once `meanwhile` happened to the held folder. */
  const read = async (meanwhile: () => Promise<void> = async () => {}) =>
    readNestedFolder(await claimedFolder(root), ['recovery'], async (folder) => {
      await meanwhile();
      return folder && readFile(folder.at('note'), 'utf8');
    });

  beforeEach(async () => {
    await mkdir(path.join(root, 'recovery'));
    await writeFile(path.join(root, 'recovery', 'note'), 'ours');
  });

  it('is still the one that is read when its path is redirected meanwhile', async () => {
    const redirect = async () => {
      await rename(root, `${root}-moved`);
      await mkdir(root);
      await symlink(outside, path.join(root, 'recovery'));
    };
    expect(await read(redirect)).toBe('ours');
    expect(await readFile(path.join(root, 'recovery', 'note'), 'utf8')).toBe('theirs');
  });

  it("is refused when the workspace isn't the claimed one", async () => {
    const claimed = await claimedFolder(root);
    await rename(root, `${root}-moved`);
    await mkdir(path.join(root, 'recovery'), { recursive: true });
    await expect(readNestedFolder(claimed, ['recovery'], async () => {})).rejects.toThrow(
      /not the one Studio claimed/,
    );
  });

  it('is refused when it is a bind mount', async (context) => {
    const recovery = path.join(root, 'recovery');
    // A private mount namespace needs no privileges where the system allows it.
    const script = `mount --bind '${outside}' '${recovery}' && exec '${process.execPath}' --no-warnings --import '${path.resolve(import.meta.dirname, '../../test-support/typescript-hooks.mjs')}' --input-type=module -e "
      const { readNestedFolder } = await import('${path.resolve(import.meta.dirname, 'read-nested-folder.ts')}');
      const { claimedFolder } = await import('${path.resolve(import.meta.dirname, '../../test-support/fixtures.ts')}');
      await readNestedFolder(await claimedFolder('${root}'), ['recovery'], async () => {})
        .then(() => console.log('read'), (error) => console.log(error.message));"`;
    const run = spawnSync('unshare', ['--user', '--map-root-user', '--mount', 'sh', '-c', script], {
      encoding: 'utf8',
    });
    if (run.status !== 0) return context.skip(`bind mounts are not available: ${run.stderr}`);
    expect(run.stdout.trim()).toBe('The folder is a mount.');
  });
});
