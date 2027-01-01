import type { WorkspaceOwnership } from '@sayva/domain';

/** Runs one piece of work at a time over a workspace — ADR-006 WL-05. */
export type WorkspaceQueue = {
  /**
   * Waits for every earlier turn, checks that the workspace is still owned, and
   * runs `turn`. A turn that fails releases the queue like one that succeeds.
   *
   * There is no time limit: one can't stop a file operation that has started,
   * so the next turn could overlap it.
   */
  run<T>(turn: () => Promise<T>): Promise<T>;
};

/** Asks for the ownership, so that a queue over an unowned workspace can't be made. */
export function createWorkspaceQueue(ownership: WorkspaceOwnership): WorkspaceQueue {
  let last: Promise<unknown> = Promise.resolve();

  return {
    run(turn) {
      const result = last.then(async () => {
        await ownership.assertStillOwned();
        return turn();
      });
      last = result.catch(() => undefined);
      return result;
    },
  };
}
