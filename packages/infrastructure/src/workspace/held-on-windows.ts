import type { ContainedFolder, EntryKind, Work } from './held-folder.js';
import type { FolderIdentity, WorkspaceFolder } from './folder-identity.js';
import { entryName, FolderNotContained } from './folder-not-contained.js';
import { encoded, HelperRefusal, type HelperConnection } from './windows-helper.js';

/**
 * Holds the claimed workspace through the Windows helper, for as long as `work`
 * takes. Without the helper nothing is written: there is no other way that a
 * name can't redirect, and none is tried (T21).
 */
export async function holdOnWindows<T>(workspace: WorkspaceFolder, work: Work<T>): Promise<T> {
  return withWorkspaceOpen(workspace, (connection, root) =>
    work(heldFolder(connection, root, root)),
  );
}

/** Opens the workspace in the helper, and closes it again. `root` is its number there. */
export async function withWorkspaceOpen<T>(
  { path, identity, helper }: WorkspaceFolder,
  work: (connection: HelperConnection, root: string) => Promise<T>,
): Promise<T> {
  if (!helper) throw new FolderNotContained('The helper that changes files is not available.');
  const connection = await helper.connect();
  const opening = connection.ask('open', encoded(path), volumeOf(identity), identity.file);
  return holding(connection, opening, ([root = '']) => work(connection, root));
}

/** Windows reports a volume's number in 32 bits here, and Node in 64. */
function volumeOf({ device }: FolderIdentity): string {
  return BigInt.asUintN(32, BigInt(device)).toString();
}

/** Closes what was opened, whatever becomes of `work`. */
async function holding<T>(
  connection: HelperConnection,
  opening: Promise<readonly string[]>,
  work: (opened: readonly string[]) => Promise<T>,
): Promise<T> {
  const opened = await opening.catch(contained);
  try {
    return await work(opened);
  } finally {
    // A helper that ended has closed everything already.
    await connection.ask('close', opened[0] ?? '').catch(() => undefined);
  }
}

/** Tells a place that must not be entered from everything else that can go wrong. */
function contained(error: unknown): never {
  const reasons = ['not-ordinary', 'replaced', 'synced', 'unverified'];
  if (error instanceof HelperRefusal && reasons.includes(error.reason)) {
    throw new FolderNotContained(error.message, { cause: error });
  }
  throw error;
}

function heldFolder(connection: HelperConnection, root: string, self: string): ContainedFolder {
  const { ask } = connection;
  // Async, so that a name which isn't one is a failure like any other.
  const named = async (name: string) => encoded(entryName(name));

  return {
    kindOf: async (name) => (await ask('kind', self, await named(name)))[0] as EntryKind,

    async within(name, { create }, work) {
      const opening = ask('enter', self, await named(name), create ? 'create' : 'existing');
      return holding(connection, opening, ([child = '']) =>
        work(heldFolder(connection, root, child)),
      );
    },

    async write(file, beforePublishing) {
      const place = file.temporaryIn === 'workspace' ? root : self;
      const name = await named(file.name);
      const creating = ask(
        'create',
        place,
        await named(file.temporaryName),
        encoded(file.contents),
      );
      await holding(connection, creating, async ([written = '']) => {
        await beforePublishing?.();
        await ask('publish', written, self, name);
      });
    },

    async replace(file, isExpected) {
      const opening = ask('stored', self, await named(file.name));
      await holding(connection, opening, async ([stored = '', contents = '']) => {
        if (!isExpected(Buffer.from(contents, 'base64').toString('utf8'))) {
          throw new Error('Another program changed it since it was read.');
        }
        const spare = await named(file.temporaryName);
        await ask('overwrite', stored, root, spare, encoded(file.contents));
      });
    },
  };
}
