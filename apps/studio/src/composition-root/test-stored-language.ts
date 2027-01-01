import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

/**
 * For tests only: a Language's file, put in place as if it had been copied here.
 * Studio itself stores Languages on Windows alone (ADR-006 WL-17), and reads them
 * everywhere.
 */
export async function putLanguage(
  root: string,
  projectId: string,
  { code = 'esl', name = 'Emirati Sign Language', id = randomUUID() as string } = {},
) {
  const location = `${projectId}/languages/${id}.json`;
  const file = path.join(root, location);
  await mkdir(path.dirname(file), { recursive: true });
  const at = '2026-12-01T10:00:00.000Z';
  const stored = {
    schemaVersion: 1,
    id,
    projectId,
    code,
    state: 'Draft',
    baseLocale: 'en',
    supportedLocales: ['en', 'ar'],
    displayName: { en: name },
    createdAt: at,
    updatedAt: at,
    tags: [],
  };
  await writeFile(file, `${JSON.stringify(stored, null, 2)}\n`);
  return { id, code, name, file, location };
}
