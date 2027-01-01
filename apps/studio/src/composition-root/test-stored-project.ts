import { randomUUID } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';

/**
 * For tests only: a Project's file, put in place as if it had been copied here, and
 * what Studio says about it. Studio itself makes Projects on Windows alone (T21), and
 * reads them everywhere.
 */
export async function putProject(root: string, name: string, id: string = randomUUID()) {
  const at = '2026-12-01T10:00:00.000Z';
  const project = {
    id,
    name,
    schemaVersion: 1,
    state: 'Created' as const,
    createdAt: at,
    updatedAt: at,
    tags: [],
  };
  await writeFile(path.join(root, `${id}.sayva`), `${JSON.stringify(project, null, 2)}\n`);
  return project;
}
