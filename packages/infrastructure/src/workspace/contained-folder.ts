import type { WorkspaceFolder } from './folder-identity.js';
import { FolderNotContained } from './folder-not-contained.js';
import type { Work } from './held-folder.js';
import { holdOnWindows } from './held-on-windows.js';

/**
 * Runs `work` in a folder that can't be redirected while it is in use — ADR-006
 * WL-09. Whatever Studio writes in a workspace, it writes in here.
 *
 * A path is only a name: between checking a folder and writing in it, another
 * program could make the same path lead elsewhere. So a change starts from the
 * open folder itself, and names only what is directly inside it. On Windows a small
 * helper opens the folder, and each entry inside what is open already. No drive
 * letter, and no other name of the drive, is used again.
 *
 * `work` starts once the workspace is known to be the claimed one.
 *
 * Everywhere else nothing is written, and nothing is tried (T21). On Linux a folder
 * can be held, and is, for reading. But a rename there replaces a file that got the
 * name in the last moment, and no other way was found that meets T21 as a whole.
 */
export function withContainedFolder<T>(workspace: WorkspaceFolder, work: Work<T>): Promise<T> {
  return process.platform === 'win32'
    ? holdOnWindows(workspace, work)
    : Promise.reject(
        new FolderNotContained(`No file can be stored safely on ${process.platform}.`),
      );
}
