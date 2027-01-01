// @vitest-environment node
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { LanguageView } from '@sayva/application';
import { WORKSPACE_ROOT_ENV, languageService, resetCompositionRoot } from '../composition-root';
import { putLanguage } from '../composition-root/test-stored-language';
import { putProject } from '../composition-root/test-stored-project';
import { newOperationId } from '../operation-id';
import {
  activateLanguageAction,
  archiveLanguageAction,
  createLanguageAction,
  restoreLanguageAction,
  updateLanguageAction,
} from './language-actions';
import { draftOf, editsOf, settleConflicts } from './language-draft';

/** The Language commands, with the real Composition Root and a temporary workspace. */
vi.mock('server-only', () => ({}));
// Every write here is really flushed, which is slow while other suites run too.
vi.setConfig({ testTimeout: 30_000 });

let root: string;
let projectId: string;

beforeEach(async () => {
  root = await mkdtemp(path.join(os.tmpdir(), 'sayva-language-actions-'));
  vi.stubEnv(WORKSPACE_ROOT_ENV, root);
  resetCompositionRoot();
  ({ id: projectId } = await putProject(root, 'ArSL Curriculum'));
});

afterEach(async () => {
  resetCompositionRoot();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  await rm(root, { recursive: true, force: true });
});

const request = (changes: Record<string, unknown> = {}) => ({
  projectId,
  operationId: newOperationId(),
  code: 'ESL',
  name: 'Emirati Sign Language',
  baseLocale: 'en',
  otherLocales: ['ar'],
  ...changes,
});
async function create(changes?: Record<string, unknown>): Promise<LanguageView> {
  const created = await createLanguageAction(request(changes));
  if (created.status !== 'created') throw new Error(`expected created, got ${created.status}`);
  return created.language;
}
/** Where Languages can be stored (WL-17). */
const ON_WINDOWS = process.platform === 'win32';
const files = () => readdir(path.join(root, projectId, 'languages'));
const save = (language: LanguageView, edits: object | null) =>
  updateLanguageAction({ projectId, languageId: language.id, ...edits });

describe('creating', () => {
  it.runIf(ON_WINDOWS)(
    'writes one file, and the same attempt never writes a second (N4)',
    async () => {
      const attempt = request();
      const first = await createLanguageAction(attempt);
      expect(first).toMatchObject({ status: 'created', language: { code: 'esl', state: 'Draft' } });
      expect(await createLanguageAction({ ...attempt, name: 'Renamed' })).toEqual(first);
      resetCompositionRoot();
      expect(await createLanguageAction(attempt)).toEqual(first);
      expect(await files()).toHaveLength(1);
    },
  );

  it.runIf(ON_WINDOWS)('answers what is wrong in each field, and writes nothing', async () => {
    expect(
      await createLanguageAction(request({ code: '1x', name: ' ', otherLocales: ['?'] })),
    ).toMatchObject({
      status: 'invalid',
      problems: [
        { field: 'code', problem: 'malformed' },
        { field: 'name', problem: 'required' },
        { field: 'supportedLocales', problem: 'malformed', value: '?' },
      ],
    });
    expect(await readdir(root)).toEqual([`${projectId}.sayva`]);
  });
});

describe.skipIf(ON_WINDOWS)('where storing Languages was not verified — WL-17', () => {
  it('refuses every new one and every change on the server too, and changes no file', async () => {
    const { id: languageId, file: languageFile } = await putLanguage(root, projectId);
    const [file] = await files();
    const stored = () => readFile(languageFile, 'utf8');
    const before = await stored();
    expect(await languageService().getLanguage({ projectId, languageId })).toMatchObject({
      status: 'found',
      changesUnavailable: 'platform',
    });

    for (const attempt of [
      () => createLanguageAction(request({ code: 'ssl' })),
      // It could not be stored either way, so nothing about its fields is asked first.
      () => createLanguageAction(request({ code: '1x' })),
      () => updateLanguageAction({ projectId, languageId, code: { from: 'esl', to: 'uae' } }),
      () => activateLanguageAction(projectId, languageId),
    ]) {
      expect(await attempt()).toMatchObject({ status: 'write-failed' });
      expect(await stored()).toBe(before);
    }
    expect(await files()).toEqual([file]);
  });
});

describe.runIf(ON_WINDOWS)('saving a draft — P17a, P18', () => {
  it('writes only when it is asked to, and then what was typed', async () => {
    const language = await create();
    const [file] = await files();
    const before = await readFile(path.join(root, projectId, 'languages', file!), 'utf8');
    const from = draftOf(language);
    const to = { ...from, code: 'uae' };
    expect(await readFile(path.join(root, projectId, 'languages', file!), 'utf8')).toBe(before);

    expect(await save(language, editsOf(from, to))).toMatchObject({
      status: 'saved',
      language: { code: 'uae' },
    });
  });

  it('shows a conflict with both values, writes nothing, and saves what was chosen', async () => {
    const started = await create();
    await save(started, { code: { from: 'esl', to: 'theirs' } });
    const from = draftOf(started);
    const to = { ...from, code: 'mine' };

    const conflict = await save(started, editsOf(from, to));
    if (conflict.status !== 'conflict')
      throw new Error(`expected conflict, got ${conflict.status}`);
    expect(conflict.conflicts).toEqual([{ field: 'code', yours: 'mine', stored: 'theirs' }]);
    expect(conflict.language.code).toBe('theirs');

    const { conflicts, language: stored } = conflict;
    const settled = settleConflicts({
      from,
      to,
      stored,
      conflicts,
      choices: ['yours'],
    })!;
    expect(await save(stored, editsOf(draftOf(stored), settled))).toMatchObject({
      status: 'saved',
      language: { code: 'mine' },
    });
  });
});

describe.runIf(ON_WINDOWS)('the lifecycle — P14, P15', () => {
  it('goes from Draft to Active, Archived and back, and an archived one is read-only', async () => {
    const language = await create();
    const move = (action: typeof activateLanguageAction) => action(projectId, language.id);
    expect(await move(archiveLanguageAction)).toEqual({ status: 'not-allowed', state: 'Draft' });
    expect(await move(activateLanguageAction)).toMatchObject({ language: { state: 'Active' } });
    expect(await move(archiveLanguageAction)).toMatchObject({ language: { state: 'Archived' } });
    expect(await save(language, { code: { from: 'esl', to: 'uae' } })).toEqual({
      status: 'not-allowed',
      state: 'Archived',
    });
    expect(await move(restoreLanguageAction)).toMatchObject({ language: { state: 'Active' } });
    expect(await files()).toHaveLength(1);
  });
});

describe('a call of another shape fails as one, before anything is read', () => {
  it.each<[string, () => Promise<unknown>]>([
    ['no request', () => createLanguageAction(undefined)],
    ['a missing field', () => createLanguageAction(request({ code: undefined }))],
    ['a list that isn’t one', () => createLanguageAction(request({ otherLocales: 'ar' }))],
    ['a list of something else', () => createLanguageAction(request({ otherLocales: [1] }))],
    ['a number for an id', () => updateLanguageAction({ projectId, languageId: 1 })],
    [
      'half an edit',
      () => updateLanguageAction({ projectId, languageId: 'x', code: { to: 'uae' } }),
    ],
    [
      'a name without its locale',
      () => updateLanguageAction({ projectId, languageId: 'x', names: [{ from: null, to: 'x' }] }),
    ],
    ['no Language', () => activateLanguageAction(projectId, null)],
    ['no Project', () => archiveLanguageAction(undefined, 'x')],
    ['an object for an id', () => restoreLanguageAction({}, 'x')],
  ])('%s', async (_what, call) => {
    const read = vi.spyOn(languageService(), 'updateLanguage');
    await expect(call()).rejects.toThrow(TypeError);
    expect(read).not.toHaveBeenCalled();
  });
});
