// @vitest-environment node
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WORKSPACE_ROOT_ENV, languageService, resetCompositionRoot } from '../composition-root';
import { deleteProjectAction } from './delete-project-action';
import { previewDeletionAction } from './preview-deletion-action';

vi.mock('server-only', () => ({}));

let root: string;

beforeEach(async () => {
  root = await mkdtemp(path.join(os.tmpdir(), 'sayva-delete-action-'));
  vi.stubEnv(WORKSPACE_ROOT_ENV, root);
  resetCompositionRoot();
});

afterEach(async () => {
  resetCompositionRoot();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  await rm(root, { recursive: true, force: true });
});

/** Removing a file starts a Windows program, which can be slow on a busy machine. */
const SLOW = 60_000;

const PROJECT_ID = '3f2504e0-4f89-41d3-9a0c-0305e82c3301';
const CORRUPT_ID = '7c9e6679-7425-40de-944b-e07fc1f90ae7';
const projectFile = () => path.join(root, `${PROJECT_ID}.sayva`);

async function writeProject() {
  await writeFile(
    projectFile(),
    `${JSON.stringify({
      schemaVersion: 1,
      id: PROJECT_ID,
      name: 'ArSL Curriculum',
      state: 'Created',
      createdAt: '2026-09-01T10:00:00.000Z',
      updatedAt: '2026-09-02T10:00:00.000Z',
      tags: [],
    })}\n`,
    'utf8',
  );
}

/** What the dialog does: looks first, and sends back what it was given. */
async function confirmed(projectId = PROJECT_ID): Promise<string> {
  const preview = await previewDeletionAction(projectId);
  if (preview.status !== 'ready') throw new Error(`expected ready, got ${preview.status}`);
  return preview.confirmation;
}

async function addLanguage(name: string, code: string, last: number) {
  const created = await languageService().createLanguage({
    projectId: PROJECT_ID,
    operationId: `11111111-1111-4111-8111-11111111111${last}`,
    code,
    name,
    baseLocale: 'en',
    otherLocales: [],
  });
  if (created.status !== 'created') throw new Error(`expected created, got ${created.status}`);
}

describe('previewDeletionAction', () => {
  it('rejects a non-string ID at the Server Action boundary', async () => {
    await expect(previewDeletionAction(undefined)).rejects.toThrow(TypeError);
  });

  it.runIf(process.platform === 'win32')(
    'names every Language of exactly that Project, and changes nothing',
    async () => {
      await writeProject();
      await addLanguage('Emirati Sign Language', 'esl', 1);
      await addLanguage('Saudi Sign Language', 'ssl', 2);
      const before = await readdir(root, { recursive: true });
      expect(await previewDeletionAction(PROJECT_ID)).toEqual({
        status: 'ready',
        languages: expect.arrayContaining(['Emirati Sign Language', 'Saudi Sign Language']),
        confirmation: expect.any(String),
      });
      expect(await readdir(root, { recursive: true })).toEqual(before);
    },
    SLOW,
  );
});

describe('deleteProjectAction', () => {
  it.each([
    [null, 'x'],
    [PROJECT_ID, undefined],
  ])('rejects a non-string argument (%j, %j)', async (id, confirmation) => {
    await expect(deleteProjectAction(id, confirmation)).rejects.toThrow(TypeError);
  });

  it.runIf(process.platform === 'win32')(
    'deletes nothing on a confirmation that Studio did not give for exactly this',
    async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      await writeProject();
      const old = await confirmed();
      await addLanguage('Emirati Sign Language', 'esl', 1);
      const before = await readdir(root, { recursive: true });
      for (const confirmation of ['', 'invented', old]) {
        await expect(deleteProjectAction(PROJECT_ID, confirmation)).resolves.toMatchObject({
          status: 'review-again',
        });
      }
      expect(await readdir(root, { recursive: true })).toEqual(before);

      // Shown again, it is deleted with its Language, and nothing is left of it.
      await expect(deleteProjectAction(PROJECT_ID, await confirmed())).resolves.toEqual({
        status: 'deleted',
      });
      expect(await readdir(root)).toEqual(['recovery']);
    },
    SLOW,
  );

  it.runIf(process.platform === 'win32')(
    'deletes nothing when the deletion can not be recorded, because its name is taken (WL-21)',
    async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      await writeProject();
      await addLanguage('Emirati Sign Language', 'esl', 1);
      const confirmation = await confirmed();
      // A confirmation names its operation, and the operation names the record.
      const [operation] = JSON.parse(confirmation.slice(0, confirmation.lastIndexOf('.'))) as [
        string,
      ];
      const record = `delete-${PROJECT_ID}--${operation}`;
      await mkdir(path.join(root, 'recovery', `${record}.json`), { recursive: true });
      const before = (await readdir(root, { recursive: true })).sort();

      await expect(deleteProjectAction(PROJECT_ID, confirmation)).resolves.toMatchObject({
        status: 'delete-failed',
        location: `recovery/${record}.json`,
      });
      const after = (await readdir(root, { recursive: true })).sort();
      // Only the note that this operation removed nothing.
      const note = path.join('recovery', `${record}.withdrawn.json`);
      expect(after.filter((name) => name !== note)).toEqual(before);

      // Confirmed again, it is another operation, with a name of its own.
      await expect(deleteProjectAction(PROJECT_ID, await confirmed())).resolves.toEqual({
        status: 'deleted',
      });
      expect(await readdir(root)).toEqual(['recovery']);
    },
    SLOW,
  );

  it('returns not-here for malformed and missing string IDs without tracing', async () => {
    const diagnostics = vi.spyOn(console, 'error').mockImplementation(() => {});
    await writeProject();

    await expect(deleteProjectAction('not-a-uuid', '')).resolves.toEqual({ status: 'not-here' });
    await expect(deleteProjectAction('00000000-0000-4000-8000-000000000000', '')).resolves.toEqual({
      status: 'not-here',
    });
    expect(diagnostics).not.toHaveBeenCalled();
    expect((await readdir(root)).sort()).toEqual([`${PROJECT_ID}.sayva`]);
  });

  it.runIf(process.platform === 'win32')(
    'deletes only the selected Project and forwards deleted',
    async () => {
      await writeProject();
      const unrelated = path.join(root, 'language-assets.bin');
      await writeFile(unrelated, 'keep', 'utf8');
      await expect(deleteProjectAction(PROJECT_ID, await confirmed())).resolves.toEqual({
        status: 'deleted',
      });
      // Its record stays: which operation it was, and that it finished (WL-21).
      expect((await readdir(root)).sort()).toEqual(['language-assets.bin', 'recovery']);
      await expect(readFile(unrelated, 'utf8')).resolves.toBe('keep');
    },
    SLOW,
  );

  it('forwards refused, and keeps the file, where nothing can be removed safely', async () => {
    // Without PowerShell this Studio has no safe way to delete (ADR-006 WL-08).
    vi.stubEnv('SystemRoot', path.join(root, 'no-windows'));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await writeProject();
    await expect(deleteProjectAction(PROJECT_ID, '')).resolves.toEqual({
      status: 'refused',
      reason: 'unavailable',
      traceId: expect.any(String),
    });
    expect(await readdir(root)).toEqual([`${PROJECT_ID}.sayva`]);
  });

  it('forwards cant-read with the location and traced occurrence', async () => {
    const corruptFile = path.join(root, `${CORRUPT_ID}.sayva`);
    await writeFile(corruptFile, '{ not json', 'utf8');
    const diagnostics = vi.spyOn(console, 'error').mockImplementation(() => {});

    const result = await deleteProjectAction(CORRUPT_ID, '');

    if (result.status !== 'cant-read') throw new Error(`expected cant-read, got ${result.status}`);
    expect(result.location).toBe(path.basename(corruptFile));
    expect(result.traceId).not.toBe('');
    expect(diagnostics).toHaveBeenCalledTimes(1);
    expect(diagnostics.mock.calls[0]?.[0]).toBe(`Trace ID ${result.traceId}`);
  });
});
