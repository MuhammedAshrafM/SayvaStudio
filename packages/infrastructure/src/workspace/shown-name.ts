import path from 'node:path';

/**
 * How a person is told about a place in the workspace — ADR-003 SR-10: by its name
 * inside the workspace, or by the workspace's own name. Where the workspace is on
 * this computer stays in the server's output, beside the trace ID.
 */
export function shownName(workspace: string, place: string = workspace): string {
  const inside = path.relative(workspace, place).split(path.sep).join('/');
  if (inside) return inside;
  // It may have been configured as a relative path. And a whole drive has no name
  // but its letter.
  const folder = path.resolve(workspace);
  return path.basename(folder) || folder;
}
