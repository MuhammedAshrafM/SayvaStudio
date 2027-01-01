import { WorkspaceUnavailable, type WorkspaceUnavailableReason } from '@sayva/domain';
import { shownName } from './shown-name.js';

/**
 * The workspace's folder can't be used. A person is told its name. `path` says
 * where it is, for whoever reads the server's output.
 */
export class WorkspaceFolderUnavailable extends WorkspaceUnavailable {
  readonly path: string;

  constructor(reason: WorkspaceUnavailableReason, folder: string, options?: { cause?: unknown }) {
    super(reason, shownName(folder), options);
    this.name = 'WorkspaceFolderUnavailable';
    this.path = folder;
  }
}
