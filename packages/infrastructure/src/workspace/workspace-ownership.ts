import { createHash } from 'node:crypto';
import { mkdir } from 'node:fs/promises';
import net from 'node:net';
import path from 'node:path';
import type { WorkspaceOwnership } from '@sayva/domain';
import { ProjectFileError } from '../project/project-file-error.js';
import { isSameFolder, locateFolder, type FolderIdentity } from './folder-identity.js';
import { FolderNotContained } from './folder-not-contained.js';
import { withWorkspaceOpen } from './held-on-linux.js';
import { WorkspaceFolderUnavailable } from './workspace-folder-unavailable.js';
import { assertNotSynced, assertUsablePlace, type PlaceChecks } from './workspace-place.js';

/** A workspace's folder, before anyone owns it. */
export type LocatedWorkspace = {
  /** The path as it is configured. */
  readonly root: string;
  readonly identity: FolderIdentity;
  /** The path to the folder, with every link resolved. */
  readonly realPath: string;
};

/** A workspace this process owns. */
export type ClaimedWorkspace = LocatedWorkspace &
  WorkspaceOwnership & {
    /** Gives the workspace up. The system does the same when the process ends. */
    release(): Promise<void>;
  };

/**
 * Finds the workspace's folder — ADR-006 WL-01. `null` when it doesn't exist,
 * unless `create` makes it. It isn't made where it couldn't be used (WL-03), and
 * with `checks` that is known before anybody asks for it.
 *
 * An empty path is refused rather than resolved to the folder that Studio
 * happened to be started from (ADR-003 SR-05).
 */
export async function locateWorkspace(
  configured: string,
  options: { create: false; checks?: PlaceChecks } | { create: true; checks: PlaceChecks } = {
    create: false,
  },
): Promise<LocatedWorkspace | null> {
  if (configured.trim() === '') throw new Error('A workspace needs a folder; received none.');
  const root = path.resolve(configured);
  if (options.create) {
    await assertUsablePlace(root, root, options.checks);
    await mkdir(root, { recursive: true }).catch((cause: unknown) => {
      throw new ProjectFileError(root, root, 'could not be created.', { cause });
    });
  }
  const located = await locateFolder(root);
  if (located) return { root, ...located };
  if (options.checks) await assertUsablePlace(root, root, options.checks);
  return null;
}

/**
 * Claims a workspace for this process — ADR-006 WL-02 and WL-03.
 *
 * The claim is a named endpoint that the system gives to one listener and takes
 * back when the process ends, however it ends. There is no lock file to become
 * stale and no process id to be reused.
 *
 * Rejects with `WorkspaceUnavailable` when another Studio owns the workspace or
 * when ownership can't be established there.
 */
export async function claimWorkspace(
  located: LocatedWorkspace,
  checks: PlaceChecks,
): Promise<ClaimedWorkspace> {
  const { root, identity, realPath } = located;
  // Without a file number, two folders on one drive would look the same.
  if (identity.file === '0') throw new WorkspaceFolderUnavailable('unsupported-place', root);
  await assertUsablePlace(root, realPath, checks);
  await assertCanBeHeld(located);
  const server = await listenOn(endpointFor(identity), root);

  return {
    ...located,
    async assertStillOwned() {
      const now = await locateFolder(root);
      // The same folder at another place is refused, too: files are reached
      // through the place it was claimed at.
      if (!now || !isSameFolder(now.identity, identity) || now.realPath !== realPath) {
        throw new WorkspaceFolderUnavailable('replaced', root);
      }
      // The author may have begun to sync it since.
      await assertNotSynced(root, realPath, checks.isSynced);
    },
    release: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}

/**
 * Linux holds a folder through `/proc` (WL-09). Without it a Project's folders can't be
 * read safely, so the place is refused before anything is offered there. On Windows the
 * helper holds it, and says itself whether it runs.
 */
async function assertCanBeHeld({ root, realPath, identity }: LocatedWorkspace): Promise<void> {
  if (process.platform !== 'linux') return;
  const folder = { path: realPath, identity, helper: null };
  await withWorkspaceOpen(folder, () => Promise.resolve()).catch((cause: unknown) => {
    if (cause instanceof FolderNotContained) {
      throw new WorkspaceFolderUnavailable('unsupported-place', root, { cause });
    }
    throw new ProjectFileError(root, root, 'could not be opened.', { cause });
  });
}

/** Fixed length, whatever the path: a Linux socket name holds 107 bytes. */
function endpointFor({ device, file }: FolderIdentity): string {
  const id = createHash('sha256').update(`${device}:${file}`).digest('hex').slice(0, 40);
  return process.platform === 'win32' ? `\\\\.\\pipe\\sayva-studio-${id}` : `\0sayva-studio-${id}`;
}

function listenOn(endpoint: string, root: string): Promise<net.Server> {
  return new Promise((resolve, reject) => {
    // Carries no data: the endpoint's existence is the whole message.
    const server = net.createServer((connection) => connection.destroy());
    server.once('error', (cause: NodeJS.ErrnoException) => {
      const reason = cause.code === 'EADDRINUSE' ? 'in-use' : 'unsupported-place';
      reject(new WorkspaceFolderUnavailable(reason, root, { cause }));
    });
    // `exclusive`, so that a cluster's workers can't share one listener.
    server.listen({ path: endpoint, exclusive: true }, () => {
      // Owning a workspace is no reason to keep the process running.
      server.unref();
      resolve(server);
    });
  });
}
