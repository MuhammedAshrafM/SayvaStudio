import { realpath, stat } from 'node:fs/promises';
import type { BigIntStats } from 'node:fs';
import { ProjectFileError } from '../project/project-file-error.js';
import type { WindowsHelper } from './windows-helper.js';

/**
 * Which folder this is, as the operating system knows it — ADR-006 WL-01.
 *
 * Not the text of a path: the same folder reached through a link, or in other
 * capitals, has the same identity, and another folder at the same path does not.
 */
export type FolderIdentity = { readonly device: string; readonly file: string };

/** The folder this process owns, as every storage adapter works on it. */
export type WorkspaceFolder = {
  /** For reading, and for naming a file to the author. */
  readonly path: string;
  readonly identity: FolderIdentity;
  /** What every change on Windows goes through (WL-09). `null` elsewhere. */
  readonly helper: WindowsHelper | null;
};

export function identityOf(stats: Pick<BigIntStats, 'dev' | 'ino'>): FolderIdentity {
  return { device: String(stats.dev), file: String(stats.ino) };
}

export function isSameFolder(a: FolderIdentity, b: FolderIdentity): boolean {
  return a.device === b.device && a.file === b.file;
}

/**
 * The folder at a path, and the path to it with every link resolved. `null`
 * when nothing is there. Anything else that isn't a usable folder is the
 * port's failure contract, located at the path (ADR-003 SR-10).
 */
export async function locateFolder(
  folder: string,
): Promise<{ readonly identity: FolderIdentity; readonly realPath: string } | null> {
  try {
    const realPath = await realpath(folder);
    const stats = await stat(realPath, { bigint: true });
    if (!stats.isDirectory()) throw new ProjectFileError(folder, folder, 'is not a directory.');
    return { identity: identityOf(stats), realPath };
  } catch (error) {
    if (error instanceof ProjectFileError) throw error;
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw new ProjectFileError(folder, folder, 'could not be inspected.', { cause: error });
  }
}
