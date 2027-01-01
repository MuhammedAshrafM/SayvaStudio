/**
 * The workspace's contracts — ADR-006 WL-02, WL-03 and WL-14.
 *
 * Declared here for the reason ADR-003 SR-11 gives: Infrastructure implements
 * them and Application calls them, and Domain is the only layer both can see.
 * Domain itself calls none of them, and they name no path.
 */

/** Whether this process still owns the workspace it claimed. */
export interface WorkspaceOwnership {
  /**
   * Resolves when the folder at the workspace's location is still the one that
   * was claimed. Rejects with `WorkspaceUnavailable` otherwise.
   */
  assertStillOwned(): Promise<void>;
}

/**
 * Why a workspace can't be used:
 * - `in-use` — another Studio owns it;
 * - `unsupported-place` — ownership can't be established there;
 * - `synced` — another program is known to keep the folder in sync;
 * - `replaced` — the folder is no longer the one that was claimed.
 */
export type WorkspaceUnavailableReason = 'in-use' | 'unsupported-place' | 'synced' | 'replaced';

/**
 * The workspace can't be used by this process. `location` is its own name, as a
 * person is told, and not where it is on this computer.
 *
 * Not a `ProjectFileFailure`: no file failed. Studio looked at nothing, so it
 * can say nothing about any Project (ADR-005 OP-12).
 */
export class WorkspaceUnavailable extends Error {
  readonly reason: WorkspaceUnavailableReason;
  readonly location: string;

  constructor(reason: WorkspaceUnavailableReason, location: string, options?: { cause?: unknown }) {
    super(`The workspace "${location}" can't be used (${reason}).`, options);
    this.name = 'WorkspaceUnavailable';
    this.reason = reason;
    this.location = location;
  }
}

/**
 * Why files can't be protected here as T21 asks. The `platform` has no verified
 * way to keep other programs out of exactly the file that was checked, or its way
 * is `blocked` on this computer.
 */
export type ProtectionUnavailableReason = 'platform' | 'blocked';

/** `null` when it is possible. */
export type ProtectionAvailability = ProtectionUnavailableReason | null;

/**
 * Signs a short value so that a client can carry it but not change it.
 *
 * The key belongs to one run of Studio, so a value sealed by an earlier run
 * doesn't open.
 */
export interface TokenSealer {
  seal(value: string): string;
  /** The sealed value, or `null` when it wasn't sealed by this run. */
  open(token: string): string | null;
}
