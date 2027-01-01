import type { WorkspaceUnavailableReason } from '@sayva/domain';

/**
 * Studio can't use the workspace, so it looked at nothing in it — ADR-005
 * OP-12. Part of every result, because any request can find it so.
 */
export type UnavailableResult = {
  readonly status: 'unavailable';
  readonly reason: WorkspaceUnavailableReason;
  readonly traceId: string;
  readonly location: string;
};
