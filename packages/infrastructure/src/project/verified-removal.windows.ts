import type { ContentStamp } from '@sayva/domain';
import type { WorkspaceFolder } from '../workspace/folder-identity.js';
import { FolderNotContained } from '../workspace/folder-not-contained.js';
import { withWorkspaceOpen } from '../workspace/held-on-windows.js';
import { encoded } from '../workspace/windows-helper.js';

/**
 * Removes files through the handles that checked them — ADR-003 SR-13 and
 * ADR-006 WL-08 and WL-21.
 *
 * Every file is opened from the workspace's own open folder, without following
 * links, and shared with other programs for reading only. While it is open nobody
 * can write, rename, replace or delete it, so what was checked is what is removed.
 * All of them are open before the first is removed: a plan that can't be done
 * starts nothing.
 */

/**
 * `incomplete` is the only answer, besides `removed`, after something was removed.
 * `exists` means that the name which had to be free isn't.
 */
export type VerifiedRemoval =
  'removed' | 'missing' | 'changed' | 'in-use' | 'refused' | 'exists' | 'incomplete';

/**
 * One thing to remove, by the names that lead to it from the workspace. A file
 * must have the expected content. A folder is removed only when it is empty by
 * then, and must hold nothing that isn't one of the steps.
 */
export type RemovalStep =
  | { readonly file: readonly string[]; readonly expected: ContentStamp }
  | { readonly folder: readonly string[] };

export type RemovalPlan = {
  /** Done in order, so a folder comes after everything in it. */
  readonly steps: readonly RemovalStep[];
  /** Whether a file that is gone counts as done. A folder that is gone always does. */
  readonly skipMissing: boolean;
  /**
   * A name in the workspace that nothing may have. It is taken before anything is
   * checked and held until everything is removed, so nobody can get it in between.
   */
  readonly whileFree?: string;
};

export async function removeVerified(
  workspace: WorkspaceFolder,
  { steps, skipMissing, whileFree = '' }: RemovalPlan,
): Promise<VerifiedRemoval> {
  // A folder has no content to compare.
  const plan = steps.flatMap((step) =>
    'file' in step
      ? [encoded(step.file.join('\\')), step.expected]
      : [encoded(step.folder.join('\\')), ''],
  );
  try {
    const [did] = await withWorkspaceOpen(workspace, ({ ask }, root) =>
      ask('remove', root, skipMissing ? 'resuming' : 'whole', encoded(whileFree), ...plan),
    );
    return did as VerifiedRemoval;
  } catch (error) {
    if (error instanceof FolderNotContained) return 'refused';
    throw error;
  }
}
