import { constants } from 'node:fs';
import { open, readFile, stat, type FileHandle } from 'node:fs/promises';
import {
  identityOf,
  isSameFolder,
  type FolderIdentity,
  type WorkspaceFolder,
} from './folder-identity.js';
import { entryName, FolderNotContained } from './folder-not-contained.js';

/**
 * A folder that is open, and the path that leads to it while it is, whatever its
 * own path has come to mean: `/proc/self/fd/<n>`. It is only ever read from.
 */
export type OpenFolder = { readonly handle: FileHandle; at(name: string): string };

/** Holds the claimed workspace for as long as `work` takes. */
export async function withWorkspaceOpen<T>(
  { path, identity }: WorkspaceFolder,
  work: (root: OpenFolder) => Promise<T>,
): Promise<T> {
  const handle = await open(path, constants.O_RDONLY | constants.O_DIRECTORY);
  return holding(handle, async (root, found) => {
    if (!isSameFolder(identity, found)) {
      throw new FolderNotContained('The folder is not the one Studio claimed.');
    }
    return work(root);
  });
}

/** Holds an ordinary folder directly inside an open one. A link or a mount is refused. */
export async function withFolderOpen<T>(
  parent: OpenFolder,
  name: string,
  work: (folder: OpenFolder) => Promise<T>,
): Promise<T> {
  const flags = constants.O_RDONLY | constants.O_DIRECTORY | constants.O_NOFOLLOW;
  const handle = await open(parent.at(name), flags);
  return holding(handle, async (folder) => {
    if ((await mountOf(parent.handle)) !== (await mountOf(handle))) {
      throw new FolderNotContained('The folder is a mount.');
    }
    return work(folder);
  });
}

/** Closes the folder again, whatever becomes of `work`. */
async function holding<T>(
  handle: FileHandle,
  work: (folder: OpenFolder, identity: FolderIdentity) => Promise<T>,
): Promise<T> {
  try {
    const identity = identityOf(await handle.stat({ bigint: true }));
    const held = `/proc/self/fd/${handle.fd}`;
    const reached = await stat(held, { bigint: true }).catch((cause: unknown) => {
      throw new FolderNotContained("/proc isn't available, so the folder can't be held.", {
        cause,
      });
    });
    if (!isSameFolder(identityOf(reached), identity)) {
      throw new FolderNotContained("/proc doesn't lead to the held folder.");
    }
    return await work({ handle, at: (name) => `${held}/${entryName(name)}` }, identity);
  } finally {
    await handle.close();
  }
}

/** The mount a handle is on. A bind mount changes this and nothing else. */
async function mountOf(handle: FileHandle): Promise<string> {
  let details: string;
  try {
    details = await readFile(`/proc/self/fdinfo/${handle.fd}`, 'utf8');
  } catch (cause) {
    throw new FolderNotContained("/proc isn't available, so mounts can't be checked.", { cause });
  }
  const mount = /^mnt_id:\s*(\d+)$/m.exec(details)?.[1];
  if (mount === undefined) throw new FolderNotContained("The folder's mount can't be read.");
  return mount;
}
