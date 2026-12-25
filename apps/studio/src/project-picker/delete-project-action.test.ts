// @vitest-environment node
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WORKSPACE_ROOT_ENV, resetCompositionRoot } from '../composition-root';
import { deleteProjectAction } from './delete-project-action';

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

describe('deleteProjectAction', () => {
  it('rejects a non-string ID at the Server Action boundary', async () => {
    await expect(deleteProjectAction(null)).rejects.toThrow(TypeError);
  });

  it('returns not-here for malformed and missing string IDs without tracing', async () => {
    const diagnostics = vi.spyOn(console, 'error').mockImplementation(() => {});
    await writeProject();

    await expect(deleteProjectAction('not-a-uuid')).resolves.toEqual({ status: 'not-here' });
    await expect(deleteProjectAction('00000000-0000-4000-8000-000000000000')).resolves.toEqual({
      status: 'not-here',
    });
    expect(diagnostics).not.toHaveBeenCalled();
    expect((await readdir(root)).sort()).toEqual([`${PROJECT_ID}.sayva`]);
  });

  it('deletes only the selected Project and forwards deleted', async () => {
    await writeProject();
    const unrelated = path.join(root, 'language-assets.bin');
    await writeFile(unrelated, 'keep', 'utf8');
    await expect(deleteProjectAction(PROJECT_ID)).resolves.toEqual({ status: 'deleted' });
    expect(await readdir(root)).toEqual(['language-assets.bin']);
    await expect(readFile(unrelated, 'utf8')).resolves.toBe('keep');
  });

  it('forwards cant-read with the location and traced occurrence', async () => {
    const corruptFile = path.join(root, `${CORRUPT_ID}.sayva`);
    await writeFile(corruptFile, '{ not json', 'utf8');
    const diagnostics = vi.spyOn(console, 'error').mockImplementation(() => {});

    const result = await deleteProjectAction(CORRUPT_ID);

    if (result.status !== 'cant-read') throw new Error(`expected cant-read, got ${result.status}`);
    expect(result.location).toBe(corruptFile);
    expect(result.traceId).not.toBe('');
    expect(diagnostics).toHaveBeenCalledTimes(1);
    expect(diagnostics.mock.calls[0]?.[0]).toBe(`Trace ID ${result.traceId}`);
  });
});
