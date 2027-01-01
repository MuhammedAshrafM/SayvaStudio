// @vitest-environment node
import { mkdtemp, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
// Relative, not `@/`: tsconfig.json excludes test files, and the alias is
// resolved for the files it includes.
import {
  WORKSPACE_ROOT_ENV,
  languageService,
  projectService,
  resetCompositionRoot,
} from '../composition-root';
import { putLanguage } from '../composition-root/test-stored-language';
import { newOperationId } from '../operation-id';
import { confirmDuplicateAction } from './confirm-duplicate-action';
import { duplicateProjectAction } from './duplicate-project-action';

/**
 * The Duplicate command's action — D1–D10 — against the real Composition
 * Root, the real adapters and a temporary workspace.
 *
 * `server-only` is stubbed, exactly as the Composition Root's own test does.
 * Nothing else is replaced. The source is written by hand, as a `.sayva`
 * file another build or an earlier session could have left, so what the copy
 * keeps and drops is read from disk rather than from a Response Model.
 */
vi.mock('server-only', () => ({}));
// Every write here is really flushed, which is slow while other suites run too.
vi.setConfig({ testTimeout: 30_000 });

const ON_WINDOWS = process.platform === 'win32';
let root: string;

beforeEach(async () => {
  root = await mkdtemp(path.join(os.tmpdir(), 'sayva-duplicate-action-'));
  vi.stubEnv(WORKSPACE_ROOT_ENV, root);
  resetCompositionRoot();
});

afterEach(async () => {
  resetCompositionRoot();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  await rm(root, { recursive: true, force: true });
});

/**
 * This build's `CURRENT_PROJECT_SCHEMA_VERSION` (ADR-003 SR-07). Stated here
 * rather than imported: the app reaches Domain only through Application.
 */
const SCHEMA_VERSION = 1;

const SOURCE_ID = '3f2504e0-4f89-41d3-9a0c-0305e82c3301';
const CORRUPT_ID = '7c9e6679-7425-40de-944b-e07fc1f90ae7';
const sourceFile = () => path.join(root, `${SOURCE_ID}.sayva`);
const traces = () => vi.spyOn(console, 'error').mockImplementation(() => {});

/** What the page the author is looking at sends back with a Duplicate. */
async function pageToken(): Promise<string> {
  const { copyToken } = await projectService().viewProjectPicker();
  if (copyToken === null) throw new Error('expected a token');
  return copyToken;
}
const duplicate = async (id: string, name: string) =>
  duplicateProjectAction(id, name, await pageToken(), newOperationId());

const projectFiles = async () =>
  (await readdir(root)).filter((name) => name.endsWith('.sayva')).sort();

/** A source with tags and notes, in the `.sayva` format ADR-003 SR-03 fixes. */
async function aSource() {
  const contents = `${JSON.stringify(
    {
      schemaVersion: SCHEMA_VERSION,
      id: SOURCE_ID,
      name: 'BSL Pilot',
      state: 'Created',
      createdAt: '2026-09-01T10:00:00.000Z',
      updatedAt: '2026-09-02T10:00:00.000Z',
      tags: ['bsl', 'pilot'],
      notes: 'Reviewed by the deaf advisory group.',
    },
    null,
    2,
  )}\n`;
  await writeFile(sourceFile(), contents, 'utf8');
  return contents;
}

/** Every Project file with its bytes and modification time. */
async function snapshot(): Promise<string> {
  const names = await projectFiles();
  const files = await Promise.all(
    names.map(async (name) => {
      const file = path.join(root, name);
      return `${name}|${(await stat(file)).mtimeMs}|${await readFile(file, 'utf8')}`;
    }),
  );
  return files.join('\n');
}

describe('on every system', () => {
  it.each([[''], ['   ']])(
    'answers invalid-name for %j, writing nothing and tracing nothing',
    async (name) => {
      await aSource();
      const diagnostics = traces();
      const before = await snapshot();

      expect(await duplicate(SOURCE_ID, name)).toEqual({ status: 'invalid-name' });
      expect(await snapshot()).toBe(before);
      expect(diagnostics).not.toHaveBeenCalled();
    },
  );

  it('checks the name before the source: an empty name for an unreadable source is invalid-name, untraced', async () => {
    // Taken first: listing an unreadable file is traced too.
    const token = await pageToken();
    await writeFile(path.join(root, `${CORRUPT_ID}.sayva`), '{ not json', 'utf8');
    const diagnostics = traces();

    expect(await duplicateProjectAction(CORRUPT_ID, '', token, newOperationId())).toEqual({
      status: 'invalid-name',
    });
    expect(diagnostics).not.toHaveBeenCalled();
  });

  it.each([
    [undefined, 'Copy', 'token', 'attempt'],
    [SOURCE_ID, undefined, 'token', 'attempt'],
    [42, 'Copy', 'token', 'attempt'],
    [SOURCE_ID, { name: 'x' }, 'token', 'attempt'],
    [SOURCE_ID, 'Copy', undefined, 'attempt'],
    [SOURCE_ID, 'Copy', 'token', undefined],
  ])('rejects a non-string argument (%j, %j, %j, %j)', async (id, name, token, attempt) => {
    await expect(duplicateProjectAction(id, name, token, attempt)).rejects.toThrow(TypeError);
  });
});

describe.skipIf(ON_WINDOWS)('where no Project’s file can be stored safely — T21', () => {
  it('copies nothing, with or without Languages, and leaves the folder as it is', async () => {
    traces();
    await aSource();
    const token = await pageToken();
    const refused = { status: 'blocked', reason: 'unsafe-here', location: null };
    for (const change of [() => undefined, () => putLanguage(root, SOURCE_ID)]) {
      await change();
      const before = await readdir(root, { recursive: true });
      const source = await readFile(sourceFile(), 'utf8');
      const attempt = newOperationId();
      expect(await duplicateProjectAction(SOURCE_ID, 'Mine', token, attempt)).toMatchObject(
        refused,
      );
      expect(await confirmDuplicateAction(attempt)).toMatchObject(refused);
      expect(await readdir(root, { recursive: true })).toEqual(before);
      expect(await readFile(sourceFile(), 'utf8')).toBe(source);
    }
  });
});

describe.runIf(ON_WINDOWS)(
  'duplicateProjectAction — the Duplicate command, delivered to the Picker',
  () => {
    it('writes exactly one new .sayva file, and leaves the source byte-identical', async () => {
      const original = await aSource();
      const before = (await stat(sourceFile())).mtimeMs;

      const result = await duplicate(SOURCE_ID, 'BSL Pilot — Spring');
      if (result.status !== 'duplicated')
        throw new Error(`expected duplicated, got ${result.status}`);

      expect(await projectFiles()).toEqual(
        [`${SOURCE_ID}.sayva`, `${result.project.id}.sayva`].sort(),
      );
      expect(await readFile(sourceFile(), 'utf8')).toBe(original);
      expect((await stat(sourceFile())).mtimeMs).toBe(before);
    });

    it('writes the copy the closure’s copy table describes', async () => {
      await aSource();
      const result = await duplicate(SOURCE_ID, '  BSL Pilot — Spring  ');
      if (result.status !== 'duplicated')
        throw new Error(`expected duplicated, got ${result.status}`);

      const written = JSON.parse(
        await readFile(path.join(root, `${result.project.id}.sayva`), 'utf8'),
      ) as Record<string, unknown>;

      expect(written.id).not.toBe(SOURCE_ID);
      expect(written.name).toBe('BSL Pilot — Spring');
      expect(written.schemaVersion).toBe(SCHEMA_VERSION);
      expect(written.state).toBe('Created');
      expect(written.createdAt).not.toBe('2026-09-01T10:00:00.000Z');
      expect(written.updatedAt).toBe(written.createdAt);
      expect(written.tags).toEqual(['bsl', 'pilot']);
      expect('notes' in written).toBe(false);
      // Nothing else crosses into the Project's own file.
      expect(Object.keys(written).sort()).toEqual(
        ['createdAt', 'id', 'name', 'schemaVersion', 'state', 'tags', 'updatedAt'].sort(),
      );
      expect(result.project).toMatchObject({
        id: written.id,
        name: 'BSL Pilot — Spring',
        tags: ['bsl', 'pilot'],
      });
    });

    it.each([['00000000-0000-4000-8000-000000000000'], ['not-a-uuid'], ['../../etc/passwd']])(
      'answers not-here for a source no file holds (%j), untraced, writing nothing',
      async (id) => {
        await aSource();
        const diagnostics = traces();
        const before = await snapshot();

        expect(await duplicate(id, 'Copy')).toEqual({ status: 'not-here' });
        expect(await snapshot()).toBe(before);
        expect(diagnostics).not.toHaveBeenCalled();
      },
    );

    it('answers cant-read with the location and one trace ID for an unreadable source', async () => {
      const file = path.join(root, `${CORRUPT_ID}.sayva`);
      const token = await pageToken();
      await writeFile(file, '{ not json', 'utf8');
      const diagnostics = traces();
      const before = await snapshot();

      const result = await duplicateProjectAction(CORRUPT_ID, 'Copy', token, newOperationId());

      if (result.status !== 'cant-read')
        throw new Error(`expected cant-read, got ${result.status}`);
      expect(result.location).toBe(path.basename(file));
      expect(diagnostics).toHaveBeenCalledTimes(1);
      expect(diagnostics.mock.calls[0]?.[0]).toBe(`Trace ID ${result.traceId}`);
      expect(await snapshot()).toBe(before);
    });

    it('gives each failed attempt its own trace ID', async () => {
      await writeFile(path.join(root, `${CORRUPT_ID}.sayva`), '{ not json', 'utf8');
      traces();

      const first = await duplicate(CORRUPT_ID, 'Copy');
      const second = await duplicate(CORRUPT_ID, 'Copy');

      if (first.status !== 'cant-read' || second.status !== 'cant-read')
        throw new Error('expected cant-read');
      expect(first.traceId).not.toBe(second.traceId);
    });

    it.each([[''], ['not a token'], ['bm90IGEgdG9rZW4.c2VhbA']])(
      'copies nothing for a page token this Studio did not issue (%j)',
      async (token) => {
        await aSource();
        traces();
        const before = await snapshot();
        expect(
          await duplicateProjectAction(SOURCE_ID, 'Copy', token, newOperationId()),
        ).toMatchObject({
          status: 'blocked',
          reason: 'stale-page',
        });
        expect(await snapshot()).toBe(before);
      },
    );

    it('asks when another tab has copied since, and the answer works once', async () => {
      await aSource();
      traces();
      const oldPage = await pageToken();
      expect((await duplicate(SOURCE_ID, 'From another tab')).status).toBe('duplicated');

      const question = await duplicateProjectAction(SOURCE_ID, 'Mine', oldPage, newOperationId());
      if (question.status !== 'confirm')
        throw new Error(`expected confirm, got ${question.status}`);
      expect(question.copies).toEqual([{ name: 'From another tab' }]);
      expect(await projectFiles()).toHaveLength(2);

      const { operationId } = question;
      const first = await confirmDuplicateAction(operationId);
      expect(first.status).toBe('duplicated');
      // The same answer again is the same copy, not another one.
      expect(await confirmDuplicateAction(operationId)).toEqual(first);
      expect(await projectFiles()).toHaveLength(3);
    });

    it('answers a repeated attempt with the copy it made, whatever its name is now (N1)', async () => {
      await aSource();
      const token = await pageToken();
      const attempt = newOperationId();
      const first = await duplicateProjectAction(SOURCE_ID, 'Spring', token, attempt);
      expect(first.status).toBe('duplicated');
      expect(await duplicateProjectAction(SOURCE_ID, 'Renamed', token, attempt)).toEqual(first);

      // After a restart the records answer, and still make no second copy.
      resetCompositionRoot();
      expect(await duplicateProjectAction(SOURCE_ID, 'Renamed', token, attempt)).toEqual(first);
      expect(await projectFiles()).toHaveLength(2);
    });

    it('names the Languages as the reason, where none can be stored', async () => {
      await aSource();
      await putLanguage(root, SOURCE_ID);
      vi.stubEnv('SystemRoot', undefined);
      vi.spyOn(console, 'error').mockImplementation(() => {});
      resetCompositionRoot();
      expect(await duplicate(SOURCE_ID, 'Spring')).toMatchObject({
        status: 'blocked',
        reason: 'has-languages',
      });
      expect(await projectFiles()).toHaveLength(1);
    });

    it('copies the Languages, as they are, under new ids', async () => {
      await aSource();
      const languages = languageService();
      const { id, file } = await putLanguage(root, SOURCE_ID);
      // Another state than a new one has.
      await languages.activateLanguage({ projectId: SOURCE_ID, languageId: id });
      const original = await readFile(file, 'utf8');

      const copied = await duplicate(SOURCE_ID, 'Spring');
      if (copied.status !== 'duplicated') throw new Error(`expected a copy, got ${copied.status}`);
      const listed = await languages.listLanguages({ projectId: copied.project.id });
      if (listed.status !== 'listed') throw new Error(`expected a list, got ${listed.status}`);
      expect(listed.languages).toHaveLength(1);
      expect(listed.languages[0]).toMatchObject({
        code: 'esl',
        name: 'Emirati Sign Language',
        state: 'Active',
      });
      expect(listed.languages[0]!.id).not.toBe(id);
      expect(await readFile(file, 'utf8')).toBe(original);
    });

    it('returns only serializable values', async () => {
      await aSource();
      const result = await duplicate(SOURCE_ID, 'Copy');
      expect(JSON.parse(JSON.stringify(result))).toEqual(result);
    });
  },
);
