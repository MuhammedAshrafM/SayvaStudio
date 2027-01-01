import {
  createSyncDetection,
  nearestExisting,
  type IsSynced,
  type SyncPlaces,
} from './synced-folder.js';
import { createFilesystemCheck, type IsVerified } from './verified-filesystem.js';
import { WorkspaceFolderUnavailable } from './workspace-folder-unavailable.js';

/** What is asked about a place before Studio works there — ADR-006 WL-03. */
export type PlaceChecks = { readonly isVerified: IsVerified; readonly isSynced: IsSynced };

export function createPlaceChecks(places: SyncPlaces): PlaceChecks {
  return {
    isVerified: createFilesystemCheck(places.helper),
    isSynced: createSyncDetection(places),
  };
}

/**
 * Refuses a place where the workspace couldn't be protected or owned. `folder` is
 * where `root` really is, or is going to be: it needn't exist yet.
 */
export async function assertUsablePlace(
  root: string,
  folder: string,
  { isVerified, isSynced }: PlaceChecks,
): Promise<void> {
  const place = await nearestExisting(folder);
  // Another computer could own a shared folder, and nobody would notice. A mapped
  // network drive resolves to its network path, too.
  const isShared = process.platform === 'win32' && place.startsWith('\\\\');
  if (isShared || !(await isVerified(place))) {
    throw new WorkspaceFolderUnavailable('unsupported-place', root);
  }
  await assertNotSynced(root, place, isSynced);
}

export async function assertNotSynced(
  root: string,
  folder: string,
  isSynced: IsSynced,
): Promise<void> {
  if (await isSynced(folder)) throw new WorkspaceFolderUnavailable('synced', root);
}
