import type { Dirent } from 'node:fs';
import { readdir } from 'node:fs/promises';
import path from 'node:path';
import type { WorkspaceFolder } from './folder-identity.js';
import { entryName, FolderNotContained } from './folder-not-contained.js';
import { withFolderOpen, withWorkspaceOpen, type OpenFolder } from './held-on-linux.js';

/** What a folder holds, and where to read it. */
export type FolderContents = {
  readonly entries: readonly Dirent[];
  at(name: string): string;
};

/**
 * Reads a folder inside a workspace, or passes `null` when it isn't there.
 *
 * `names` leads to it from the workspace, each in lowercase. A link or a mount
 * on the way is refused (ADR-006 WL-07). Nothing is written, so on Windows the
 * folder isn't held: a page may use this, and a read destroys nothing.
 *
 * Decided from each folder's listing. On Windows that marks every reparse point,
 * whatever its type; asking about the entry itself reports a mounted volume, and
 * any type Node doesn't know, as an ordinary folder.
 */
export async function readNestedFolder<T>(
  workspace: WorkspaceFolder,
  names: readonly string[],
  read: (contents: FolderContents | null) => Promise<T>,
): Promise<T> {
  const found: string[] = [];
  for (const name of names) {
    const parent = path.join(workspace.path, ...found);
    const entries = await readdir(parent, { withFileTypes: true });
    const entry = entries.find((candidate) => candidate.name.toLowerCase() === name);
    if (!entry) return read(null);
    if (!entry.isDirectory()) throw new FolderNotContained(`"${name}" isn't an ordinary folder.`);
    found.push(entry.name);
  }

  if (process.platform !== 'linux') {
    const folder = path.join(workspace.path, ...found);
    const entries = await readdir(folder, { withFileTypes: true });
    return read({ entries, at: (name) => path.join(folder, entryName(name)) });
  }
  // Only a held folder's mount can be compared with its parent's.
  const descend = (parent: OpenFolder, [name = '', ...deeper]: readonly string[]): Promise<T> =>
    withFolderOpen(parent, name, async (folder) => {
      if (deeper.length > 0) return descend(folder, deeper);
      const entries = await readdir(parent.at(name), { withFileTypes: true });
      return read({ entries, at: folder.at });
    });
  return withWorkspaceOpen(workspace, (root) => descend(root, found));
}
