import { readdir, readFile, realpath, stat } from 'node:fs/promises';
import path from 'node:path';
import { identityOf, isSameFolder, type FolderIdentity } from './folder-identity.js';
import { encoded, type WindowsHelper } from './windows-helper.js';

/**
 * Whether another program is known to keep a folder in sync — ADR-006 WL-03, T3d.
 *
 * Such a program is a second writer that no ownership can keep out, and its copy
 * on another computer is a second workspace. It can only be recognised by what it
 * tells: this knows the ways below, and no more. **`false` means "not known to
 * be", never "isn't".** ADR-006 lists what goes unnoticed.
 */
export type IsSynced = (folder: string) => Promise<boolean>;

/** Where programs say which folders they keep in sync. The Composition Root knows (SR-05). */
export type SyncPlaces = {
  /** Folders that a program named to this one, such as OneDrive's. */
  readonly folders: readonly string[];
  /** Dropbox's `info.json`, which names its folders. */
  readonly dropboxSettings: readonly string[];
  /** Asks Windows, with which OneDrive and others register their folders. */
  readonly helper: WindowsHelper | null;
};

/**
 * What some programs keep in the folder that they sync: Syncthing its folder
 * marker, Nextcloud and ownCloud their journal, and Google Drive for desktop the
 * files on their way. Google doesn't document its own, and it isn't always there.
 */
const MARKERS = /^(?:\.stfolder|\._?sync_[^/]*\.db|\.tmp\.drive(?:up|down)load)$/i;

export function createSyncDetection(places: SyncPlaces): IsSynced {
  return async (folder) => {
    const existing = await nearestExisting(path.resolve(folder));
    const above = upwards(existing);
    if (await isRegisteredWithWindows(places.helper, existing)) return true;
    if ((await Promise.all(above.map(hasMarker))).includes(true)) return true;

    const named = [...places.folders, ...(await dropboxFolders(places.dropboxSettings))];
    const synced = (await Promise.all(named.map(identityAt))).filter((found) => found !== null);
    if (synced.length === 0) return false;
    const mine = (await Promise.all(above.map(identityAt))).filter((found) => found !== null);
    return mine.some((one) => synced.some((other) => isSameFolder(one, other)));
  };
}

/** The folder without links, or the first one above it that is there. */
export async function nearestExisting(folder: string): Promise<string> {
  try {
    return await realpath(folder);
  } catch {
    const parent = path.dirname(folder);
    return parent === folder ? folder : nearestExisting(parent);
  }
}

/** The folder, and every folder above it. */
function upwards(folder: string): readonly string[] {
  const parent = path.dirname(folder);
  return parent === folder ? [folder] : [folder, ...upwards(parent)];
}

/** What can't be asked isn't known. Without the helper nothing is written, either. */
async function isRegisteredWithWindows(
  helper: WindowsHelper | null,
  folder: string,
): Promise<boolean> {
  if (!helper) return false;
  try {
    const { ask } = await helper.connect();
    return (await ask('synced', encoded(folder)))[0] === 'yes';
  } catch {
    return false;
  }
}

async function hasMarker(folder: string): Promise<boolean> {
  try {
    return (await readdir(folder)).some((name) => MARKERS.test(name));
  } catch {
    return false;
  }
}

async function identityAt(folder: string): Promise<FolderIdentity | null> {
  try {
    return identityOf(await stat(folder, { bigint: true }));
  } catch {
    return null;
  }
}

/** `{ "personal": { "path": … }, "business": { "path": … } }`, with either or both. */
async function dropboxFolders(settings: readonly string[]): Promise<readonly string[]> {
  const read = await Promise.all(
    settings.map(async (file) => {
      try {
        const accounts = JSON.parse(await readFile(file, 'utf8')) as Record<string, unknown> | null;
        return Object.values(accounts ?? {}).flatMap((account) => {
          const folder = (account as { path?: unknown } | null)?.path;
          return typeof folder === 'string' ? [folder] : [];
        });
      } catch {
        return [];
      }
    }),
  );
  return read.flat();
}
