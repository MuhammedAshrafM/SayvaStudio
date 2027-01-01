import 'server-only';

import {
  CopyLedger,
  createWorkspaceQueue,
  type ProjectWorkspace,
  type ProjectWorkspaceDeps,
  type ProjectWorkspaces,
} from '@sayva/application';
import {
  availabilityOf,
  claimWorkspace,
  createFilesystemCopyJournal,
  createFilesystemDeletionJournal,
  createFilesystemLanguageRepository,
  createFilesystemProjectRepository,
  createHmacTokenSealer,
  createPlaceChecks,
  createProjectCopyPublisher,
  createStoredContentsReader,
  createStoredContentsRemover,
  locateWorkspace,
  type LocatedWorkspace,
  type SyncPlaces,
} from '@sayva/infrastructure';

type OpenedWorkspace = ProjectWorkspace & { release(): Promise<void> };

/** The workspaces this process owns, and the way to give them up. */
export type OwnedWorkspaces = ProjectWorkspaces & { releaseAll(): void };

/**
 * Opens the configured workspace, and claims it for this process first —
 * ADR-006 WL-01 to WL-04.
 *
 * Every request finds the folder again, so a folder that was replaced is
 * another workspace, with its own claim, queue and memory.
 */
export function createOwnedWorkspaces(
  root: string,
  places: SyncPlaces,
  shared: Pick<ProjectWorkspaceDeps, 'ids' | 'clock' | 'tracer'>,
): OwnedWorkspaces {
  const { helper } = places;
  const checks = createPlaceChecks(places);
  const opened = new Map<string, Promise<OpenedWorkspace>>();

  async function claim(located: LocatedWorkspace): Promise<OpenedWorkspace> {
    const claimed = await claimWorkspace(located, checks);
    const folder = { path: claimed.realPath, identity: claimed.identity, helper };
    return {
      queue: createWorkspaceQueue(claimed),
      deps: {
        ...shared,
        projects: createFilesystemProjectRepository(folder),
        languages: createFilesystemLanguageRepository(folder),
        contents: createStoredContentsReader(folder),
        remover: createStoredContentsRemover(folder),
        journal: createFilesystemCopyJournal(folder),
        deletions: createFilesystemDeletionJournal(folder),
        publisher: createProjectCopyPublisher(folder),
        sealer: createHmacTokenSealer(),
        ledger: new CopyLedger(),
      },
      release: () => claimed.release(),
    };
  }

  return {
    async open({ create } = { create: false }) {
      const located = await locateWorkspace(root, { create, checks });
      if (!located) return null;

      const key = `${located.identity.device}:${located.identity.file}`;
      const known = opened.get(key);
      if (known) return known;
      // Stored before anything is awaited, so two first requests share a claim.
      const claiming = claim(located);
      opened.set(key, claiming);
      // A refusal isn't remembered: the other Studio may be closed by then.
      claiming.catch(() => opened.delete(key));
      return claiming;
    },

    protection: () => availabilityOf(helper),

    releaseAll() {
      for (const workspace of opened.values()) {
        workspace.then(
          ({ release }) => release(),
          () => undefined,
        );
      }
      opened.clear();
      helper?.close();
    },
  };
}
