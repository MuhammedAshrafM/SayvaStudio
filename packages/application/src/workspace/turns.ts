import {
  ProjectFileFailure,
  WorkspaceUnavailable,
  type FailureTracer,
  type ProtectionAvailability,
} from '@sayva/domain';
import type { ProjectWorkspace, ProjectWorkspaceDeps } from '../project/project-workspace.js';
import { traced, type TracedFailure } from './traced.js';
import type { UnavailableResult } from './unavailable.js';

/** Finds the workspace this process works in, and owns it. */
export type ProjectWorkspaces = {
  /**
   * `null` when its folder doesn't exist but could be made, unless `create` makes
   * it. Fails with `WorkspaceUnavailable` or `ProjectFileFailure`.
   */
  open(options?: { create: boolean }): Promise<ProjectWorkspace | null>;
  /**
   * Whether this computer keeps other programs' files safe while Studio stores a
   * new one, whether or not the folder exists.
   */
  protection(): Promise<ProtectionAvailability>;
};

export type InTurn = <T>(
  turn: (deps: ProjectWorkspaceDeps) => Promise<T>,
  otherwise: {
    /** There is no workspace folder yet. */
    missing: () => T;
    /** The workspace itself couldn't be read or made. */
    failed: (failure: TracedFailure) => T;
  },
  options?: { create: boolean },
) => Promise<T | UnavailableResult>;

/**
 * Runs a whole request as one turn in the workspace's queue, from its first
 * read to its last write (ADR-006 WL-05). Every service goes through here.
 */
export function createTurns(service: {
  workspaces: ProjectWorkspaces;
  tracer: FailureTracer;
}): InTurn {
  return async (turn, otherwise, options) => {
    try {
      const workspace = await service.workspaces.open(options);
      if (!workspace) return otherwise.missing();
      return await workspace.queue.run(() => turn(workspace.deps));
    } catch (failure) {
      if (failure instanceof WorkspaceUnavailable) {
        const { reason, location } = failure;
        return { status: 'unavailable', reason, traceId: service.tracer.trace(failure), location };
      }
      if (!(failure instanceof ProjectFileFailure)) throw failure;
      return otherwise.failed(traced(service, failure));
    }
  };
}
