import { statfs } from 'node:fs/promises';
import { encoded, type WindowsHelper } from './windows-helper.js';

/** Whether a folder is on a filesystem that Studio's protections were tested on. */
export type IsVerified = (folder: string) => Promise<boolean>;

/** What ext4 calls itself. ext2 and ext3 do, too, and were tested as well. */
const EXT = 0xef53;

/**
 * Lets Studio work only where its protections were tested — ADR-006 WL-03.
 *
 * They rely on what a filesystem does and not every one does: a number that stays
 * with a file, a rename that is one step, a file that can be kept to oneself. So
 * this names what was tested, NTFS on Windows and ext on Linux, and refuses the
 * rest. That includes shared folders, and drives that a program only pretends to
 * have, such as the one Google Drive shows its files on.
 *
 * It asks the filesystem, which can say anything. A pretended drive that calls
 * itself NTFS isn't noticed.
 */
export function createFilesystemCheck(helper: WindowsHelper | null): IsVerified {
  return async (folder) => {
    if (process.platform === 'win32') return isNtfs(helper, folder);
    if (process.platform !== 'linux') return false;
    return statfs(folder).then(
      ({ type }) => type >>> 0 === EXT,
      () => false,
    );
  };
}

/** Without the helper nothing is written, so there is nothing to protect. */
async function isNtfs(helper: WindowsHelper | null, folder: string): Promise<boolean> {
  const connection = await helper?.connect().catch(() => null);
  if (!connection) return true;
  return connection.ask('verified', encoded(folder)).then(
    ([answer]) => answer === 'yes',
    () => false,
  );
}
