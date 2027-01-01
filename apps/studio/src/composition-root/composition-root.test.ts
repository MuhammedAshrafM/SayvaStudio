// @vitest-environment node
import { constants } from 'node:fs';
import {
  mkdir,
  mkdtemp,
  open,
  readFile,
  readdir,
  realpath,
  rename,
  rm,
  writeFile,
} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ProjectService } from '@sayva/application';
import { claimWorkspace, locateWorkspace } from '@sayva/infrastructure';
import { WORKSPACE_ROOT_ENV, languageService, projectService, resetCompositionRoot } from './index';
import { putLanguage } from './test-stored-language';
import { putProject } from './test-stored-project';

/**
 * The Composition Root against the real adapters and a temporary workspace.
 *
 * `server-only` is a marker: outside the `react-server` condition its entry
 * throws, which is how it keeps this module out of client bundles. A unit
 * test is neither a client bundle nor a React server, so the marker is
 * stubbed here — and only the marker (Vitest hoists this above the imports).
 */
vi.mock('server-only', () => ({}));

const ON_WINDOWS = process.platform === 'win32';
const CORRUPT_ID = '7c9e6679-7425-40de-944b-e07fc1f90ae7';
const LANGUAGE = {
  operationId: '0b0c7a52-1c55-4e0f-9d0a-5f2f0b7c1a11',
  code: 'ESL',
  name: 'Emirati Sign Language',
  baseLocale: 'en',
  otherLocales: ['ar'],
};
const FINE = {
  isVerified: () => Promise.resolve(true),
  isSynced: () => Promise.resolve(false),
};
/** The folder, once this Studio has given it up, as another Studio would own it. */
async function claimed() {
  resetCompositionRoot();
  const located = await locateWorkspace(root, { create: false });
  if (!located) throw new Error('expected the folder');
  // Giving it up takes a moment.
  return vi.waitFor(() => claimWorkspace(located, FINE));
}
/** What New Project and Duplicate say where no Project's file can be stored safely (T21). */
const NOT_MADE = { status: 'unsafe-here' };
const NOT_COPIED = { status: 'blocked', reason: 'unsafe-here' };
/** An attempt at a Duplicate, as the browser numbers it. */
const attempt = (last: number) => `11111111-1111-4111-8111-11111111111${last}`;

/** Removing a file starts a Windows program, which can be slow on a busy machine. */
const SLOW = 60_000;

let root: string;
let diagnostics: ReturnType<typeof vi.spyOn>;

beforeEach(async () => {
  root = await mkdtemp(path.join(os.tmpdir(), 'sayva-composition-root-'));
  vi.stubEnv(WORKSPACE_ROOT_ENV, root);
  diagnostics = vi.spyOn(console, 'error').mockImplementation(() => {});
  resetCompositionRoot();
});

afterEach(async () => {
  resetCompositionRoot();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  await rm(root, { recursive: true, force: true });
  await rm(`${root}-moved`, { recursive: true, force: true });
});

/** A Project, made by Studio itself where it makes any. */
async function create(service: ProjectService, name: string) {
  if (!ON_WINDOWS) return putProject(root, name);
  const result = await service.createProject({ name });
  if (result.status !== 'created') throw new Error(`expected created, got ${result.status}`);
  return result.project;
}

const listedNames = async (service: ProjectService) => {
  const { list } = await service.viewProjectPicker();
  return list.status === 'listed' ? list.projects.map(({ name }) => name).sort() : list.status;
};

const projectFiles = async (folder: string) =>
  (await readdir(folder)).filter((name) => name.endsWith('.sayva'));

describe('one service per process — ADR-006 WL-04', () => {
  it('is the same service every time, until the test seam resets it', () => {
    const first = projectService();
    const languages = languageService();
    expect(projectService()).toBe(first);
    expect(languageService()).toBe(languages);
    resetCompositionRoot();
    expect(projectService()).not.toBe(first);
    expect(languageService()).not.toBe(languages);
  });

  it('is shared by a second copy of this module, as Next.js loads one for actions', async () => {
    const first = projectService();
    vi.resetModules();
    const again = await import('./index');
    expect(again.projectService).not.toBe(projectService);
    expect(again.projectService()).toBe(first);
  });

  it('claims the folder once for requests that arrive together', async () => {
    const { id } = await putProject(root, 'One');
    const service = projectService();
    const results = await Promise.all([
      service.createProject({ name: 'Two' }),
      service.openProject({ id }),
      service.openProject({ id: CORRUPT_ID }),
    ]);
    expect(results.map(({ status }) => status)).toEqual([
      ON_WINDOWS ? 'created' : 'unsafe-here',
      'opened',
      'not-here',
    ]);
  });
});

describe('every use case, end to end', () => {
  it.runIf(ON_WINDOWS)(
    'creates, lists, opens, duplicates and deletes',
    async () => {
      const service = projectService();
      const project = await create(service, 'ArSL Curriculum');
      const { copyToken, deletionUnavailable } = await service.viewProjectPicker();
      if (copyToken === null) throw new Error('expected a token');

      expect(await service.openProject({ id: project.id })).toEqual({ status: 'opened', project });

      const languages = languageService();
      const made = await languages.createLanguage({ projectId: project.id, ...LANGUAGE });
      expect(await service.viewProjectPicker()).toMatchObject({
        list: { status: 'listed' },
        writingUnavailable: null,
      });
      expect(made).toMatchObject({
        status: 'created',
        language: { code: 'esl', state: 'Draft' },
      });

      const copied = await service.duplicateProject({
        id: project.id,
        name: 'Spring',
        copyToken,
        operationId: attempt(1),
      });
      if (copied.status !== 'duplicated') throw new Error(`expected a copy, got ${copied.status}`);
      expect(await listedNames(service)).toEqual(['ArSL Curriculum', 'Spring']);
      const ofTheCopy = await languages.listLanguages({ projectId: copied.project.id });
      expect(ofTheCopy).toMatchObject({
        languages: [{ name: 'Emirati Sign Language' }],
        changesUnavailable: null,
      });

      const preview = await service.previewDeletion({ id: project.id });
      expect(deletionUnavailable).toBeNull();
      if (preview.status !== 'ready') throw new Error(`expected ready, got ${preview.status}`);
      expect(preview.languages).toEqual(['Emirati Sign Language']);
      expect(await service.deleteProject({ id: project.id, ...preview })).toEqual({
        status: 'deleted',
      });
      expect(await listedNames(service)).toEqual(['Spring']);
      // The Project's folder went with it, and the copy's is whole.
      expect(await readdir(root)).not.toContain(project.id);
      expect(await languages.listLanguages({ projectId: copied.project.id })).toEqual(ofTheCopy);
      expect((await service.viewProjectPicker()).findings).toEqual([]);
    },
    SLOW,
  );

  it.skipIf(ON_WINDOWS)(
    'reads everything elsewhere, and makes, copies and deletes nothing — T21',
    async () => {
      const project = await putProject(root, 'ArSL Curriculum');
      const service = projectService();
      const view = await service.viewProjectPicker();
      expect(view).toMatchObject({
        list: { status: 'listed', projects: [{ id: project.id }] },
        deletionUnavailable: 'platform',
        writingUnavailable: 'platform',
        notDuplicable: [],
      });
      expect(await service.openProject({ id: project.id })).toEqual({ status: 'opened', project });
      const before = await readdir(root, { recursive: true });

      expect(await service.createProject({ name: 'Mine' })).toMatchObject(NOT_MADE);
      const copy = { id: project.id, name: 'x', copyToken: view.copyToken! };
      expect(await service.duplicateProject({ ...copy, operationId: attempt(1) })).toMatchObject(
        NOT_COPIED,
      );
      expect(await service.confirmDuplicate({ operationId: attempt(1) })).toMatchObject(NOT_COPIED);
      const at = { projectId: project.id, ...LANGUAGE };
      expect(await languageService().createLanguage(at)).toMatchObject({ status: 'write-failed' });
      const refused = { status: 'refused', reason: 'unavailable' };
      expect(await service.previewDeletion({ id: project.id })).toMatchObject(refused);
      expect(await service.deleteProject({ id: project.id, confirmation: '' })).toMatchObject(
        refused,
      );
      expect(await readdir(root, { recursive: true })).toEqual(before);

      // The folder that New Project would make isn't made either.
      vi.stubEnv(WORKSPACE_ROOT_ENV, path.join(root, 'Projects'));
      resetCompositionRoot();
      expect(await projectService().createProject({ name: 'Mine' })).toMatchObject(NOT_MADE);
      expect(await readdir(root)).not.toContain('Projects');
    },
  );

  it('traces an unreadable file once, and only the server’s output says where it is', async () => {
    const file = path.join(root, `${CORRUPT_ID}.sayva`);
    await writeFile(file, '{ not json', 'utf8');

    const result = await projectService().openProject({ id: CORRUPT_ID });
    if (result.status !== 'cant-read') throw new Error(`expected cant-read, got ${result.status}`);
    expect(result.location).toBe(path.basename(file));
    expect(diagnostics).toHaveBeenCalledTimes(1);
    const [trace, failure] = diagnostics.mock.calls[0]!;
    expect(trace).toBe(`Trace ID ${result.traceId}`);
    // Studio works on the folder's real path (WL-01). A temporary folder can have
    // another name besides, such as the short one that Windows makes.
    expect((failure as Error).message).toContain(await realpath(file));
  });

  it(
    'tells nobody where the workspace is on this computer — SR-10',
    async () => {
      const service = projectService();
      const { id } = await create(service, 'ArSL Curriculum');
      const one = await putLanguage(root, id);
      await writeFile(one.file, '{ not json');
      await writeFile(path.join(root, `${CORRUPT_ID}.sayva`), '{ not json');
      await writeFile(path.join(root, 'recovery'), 'a file, where a folder belongs');
      const { copyToken } = await service.viewProjectPicker();
      const languages = languageService();
      const at = { projectId: id, languageId: one.id };

      const answers = [
        await service.viewProjectPicker(),
        await service.openProject({ id: CORRUPT_ID }),
        await languages.listLanguages(at),
        await languages.getLanguage(at),
        await languages.createLanguage({ projectId: id, ...LANGUAGE }),
        await languages.activateLanguage(at),
      ];
      // Elsewhere these are refused before anything is looked at.
      if (ON_WINDOWS) {
        answers.push(await service.keepCopy({ operationId: attempt(1) }));
        const copy = { id, name: 'x', copyToken: copyToken!, operationId: id };
        answers.push(await service.duplicateProject(copy));
        answers.push(await service.previewDeletion({ id: CORRUPT_ID }));
      }
      const other = await claimed();
      resetCompositionRoot();
      answers.push(await projectService().viewProjectPicker());
      await rename(root, `${root}-moved`);
      await writeFile(root, 'a file, where the folder was');
      answers.push(await projectService().viewProjectPicker());
      if (ON_WINDOWS) answers.push(await projectService().createProject({ name: 'x' }));
      await other?.release();

      const elsewhere = [path.dirname(root), path.dirname(root).replaceAll('\\', '/')];
      for (const answer of answers.map((one) => JSON.stringify(one))) {
        // Each of them is a failure that names something, and that is all it names.
        expect(answer).toMatch(/"location":"[^"]/);
        for (const place of elsewhere)
          expect(answer).not.toContain(JSON.stringify(place).slice(1, -1));
      }
    },
    SLOW,
  );
});

describe('what needs attention, whatever else fails — ADR-006 WL-22, T12, T29', () => {
  /** A Project with a Language and an unknown file, and another unknown file beside it. */
  async function workspaceWithUnknownFiles() {
    const service = projectService();
    const project = await create(service, 'ArSL Curriculum');
    const { file } = await putLanguage(root, project.id);
    await writeFile(path.join(root, 'notes.txt'), 'x');
    await writeFile(path.join(root, project.id, 'old.txt'), 'x');
    return { service, project, file };
  }
  const unknown = (id: string) => ({
    kind: 'unclassified-files',
    entries: expect.arrayContaining([
      { displayText: 'notes.txt' },
      { displayText: `${id}/old.txt` },
    ]),
    blocks: ['ArSL Curriculum'],
  });

  it('is shown beside the readable Projects and a notice for each unreadable one', async () => {
    const { service, project } = await workspaceWithUnknownFiles();
    const damaged = [`${CORRUPT_ID}.sayva`, 'budget.sayva'];
    for (const name of damaged) await writeFile(path.join(root, name), '{ not json', 'utf8');

    const { list, findings } = await service.viewProjectPicker();
    expect(list).toMatchObject({ status: 'listed', projects: [{ id: project.id }] });
    expect(findings).toEqual([
      ...damaged.map((displayText) =>
        expect.objectContaining({ kind: 'unreadable-project', entry: { displayText } }),
      ),
      expect.objectContaining(unknown(project.id)),
    ]);
    expect(await service.openProject({ id: project.id })).toMatchObject({ status: 'opened' });
    // Looking changes nothing: every damaged file is still there, as it was.
    for (const name of damaged) {
      expect(await readFile(path.join(root, name), 'utf8')).toBe('{ not json');
    }
  });

  it('is shown when the recovery records can not be read either', async () => {
    const { service, project } = await workspaceWithUnknownFiles();
    await writeFile(path.join(root, `${CORRUPT_ID}.sayva`), '{ not json', 'utf8');
    await writeFile(path.join(root, 'recovery'), 'a file, where a folder belongs');

    const { list, findings } = await service.viewProjectPicker();
    expect(list.status).toBe('listed');
    expect(findings).toEqual([
      expect.objectContaining({ kind: 'unreadable-project', projectId: CORRUPT_ID }),
      expect.objectContaining({ kind: 'recovery-unreadable' }),
      expect.objectContaining(unknown(project.id)),
    ]);
  });

  it.runIf(ON_WINDOWS)('is shown while another program holds a Language file', async () => {
    const { service, project, file } = await workspaceWithUnknownFiles();
    // The flag of Windows' own exclusive open, which Node passes through.
    const other = await open(file, constants.O_RDWR | 0x10000000);
    try {
      const { list, findings } = await service.viewProjectPicker();
      expect(list.status).toBe('listed');
      expect(findings).toEqual([expect.objectContaining(unknown(project.id))]);
    } finally {
      await other.close();
    }
  });
});

describe('a folder another Studio owns — ADR-006 WL-03', () => {
  it('refuses every use case, touches nothing, and works once the other has gone', async () => {
    const located = await locateWorkspace(root, { create: false });
    if (!located) throw new Error('expected the folder');
    const other = await claimWorkspace(located, FINE);
    const service = projectService();
    const refused = { status: 'unavailable', reason: 'in-use' };

    const view = await service.viewProjectPicker();
    expect(view.list).toMatchObject(refused);
    expect(view.writingUnavailable).toBe('workspace');
    expect(view.copyToken).toBeNull();
    expect(await service.createProject({ name: 'Mine' })).toMatchObject(
      ON_WINDOWS ? refused : NOT_MADE,
    );
    expect(await service.openProject({ id: CORRUPT_ID })).toMatchObject(refused);
    expect(
      await service.duplicateProject({
        id: CORRUPT_ID,
        name: 'Mine',
        copyToken: 'x',
        operationId: attempt(1),
      }),
    ).toMatchObject(ON_WINDOWS ? refused : NOT_COPIED);
    expect(await service.previewDeletion({ id: CORRUPT_ID })).toMatchObject(refused);
    expect(await service.deleteProject({ id: CORRUPT_ID, confirmation: 'x' })).toMatchObject(
      refused,
    );
    expect(
      await languageService().createLanguage({ projectId: CORRUPT_ID, ...LANGUAGE }),
    ).toMatchObject(refused);
    expect(await readdir(root)).toEqual([]);

    await other.release();
    await create(service, 'Mine');
    expect(await projectFiles(root)).toHaveLength(1);
  });
});

describe('a folder that is kept in sync — ADR-006 WL-03', () => {
  it('refuses every use case, and nothing is written to it', async () => {
    vi.stubEnv('OneDrive', root);
    const refused = { status: 'unavailable', reason: 'synced', location: path.basename(root) };
    expect((await projectService().viewProjectPicker()).list).toMatchObject(refused);
    expect(await projectService().createProject({ name: 'Mine' })).toMatchObject(
      ON_WINDOWS ? refused : NOT_MADE,
    );
    expect(await projectService().openProject({ id: CORRUPT_ID })).toMatchObject(refused);
    expect(await projectService().previewDeletion({ id: CORRUPT_ID })).toMatchObject(refused);
    expect(
      await languageService().createLanguage({ projectId: CORRUPT_ID, ...LANGUAGE }),
    ).toMatchObject(refused);
    expect(await readdir(root)).toEqual([]);
  });

  it('isn’t even made there, and that is known before anybody tries', async () => {
    vi.stubEnv('OneDrive', root);
    vi.stubEnv(WORKSPACE_ROOT_ENV, path.join(root, 'Projects'));
    resetCompositionRoot();
    const refused = { status: 'unavailable', reason: 'synced', location: 'Projects' };
    expect(await projectService().viewProjectPicker()).toMatchObject({
      list: refused,
      writingUnavailable: 'workspace',
    });
    expect(await projectService().createProject({ name: 'Mine' })).toMatchObject(
      ON_WINDOWS ? refused : NOT_MADE,
    );
    expect(await readdir(root)).toEqual([]);
  });
});

describe('a filesystem that nothing was tested on — ADR-006 WL-03', () => {
  it.runIf(process.platform === 'linux')('is refused, here one in memory', async () => {
    const inMemory = await mkdtemp('/dev/shm/sayva-composition-root-');
    try {
      vi.stubEnv(WORKSPACE_ROOT_ENV, inMemory);
      resetCompositionRoot();
      const refused = { status: 'unavailable', reason: 'unsupported-place' };
      expect((await projectService().viewProjectPicker()).list).toMatchObject(refused);
      expect(await projectService().createProject({ name: 'Mine' })).toMatchObject(NOT_MADE);
      expect(await readdir(inMemory)).toEqual([]);
    } finally {
      await rm(inMemory, { recursive: true });
    }
  });
});

describe('storing a Language, new or changed — ADR-006 WL-17', () => {
  async function aLanguage() {
    const project = await create(projectService(), 'ArSL Curriculum');
    const { id, file } = await putLanguage(root, project.id);
    const one = { projectId: project.id, languageId: id };
    return { one, contents: () => readFile(file, 'utf8') };
  }

  it.runIf(ON_WINDOWS)('is possible on Windows', async () => {
    const { one } = await aLanguage();
    expect(await languageService().getLanguage(one)).toMatchObject({ changesUnavailable: null });
    expect(await languageService().activateLanguage(one)).toMatchObject({ status: 'saved' });
  });

  it.skipIf(ON_WINDOWS)('is said to be unavailable elsewhere, and is refused', async () => {
    const { one, contents } = await aLanguage();
    const before = await contents();
    const languages = languageService();
    expect(await languages.getLanguage(one)).toMatchObject({ changesUnavailable: 'platform' });
    const edit = { ...one, code: { from: 'esl', to: 'other' } };
    for (const attempted of [languages.activateLanguage(one), languages.updateLanguage(edit)]) {
      expect(await attempted).toMatchObject({ status: 'write-failed' });
    }
    expect(await contents()).toBe(before);
    const everything = await readdir(root, { recursive: true });
    const another = { projectId: one.projectId, ...LANGUAGE, code: 'ssl' };
    expect(await languages.createLanguage(another)).toMatchObject({ status: 'write-failed' });

    // A copy would store it again. The Picker knows that before anybody tries.
    const service = projectService();
    const { copyToken, notDuplicable } = await service.viewProjectPicker();
    expect(notDuplicable).toEqual([one.projectId]);
    const copy = { id: one.projectId, name: 'x', copyToken: copyToken!, operationId: attempt(1) };
    expect(await service.duplicateProject(copy)).toMatchObject(NOT_COPIED);
    expect(await readdir(root, { recursive: true })).toEqual(everything);
  });
});

describe('a computer that doesn’t let the Windows helper run — ADR-006 WL-09', () => {
  it.runIf(ON_WINDOWS)('reads, says what is turned off, and writes nothing', async () => {
    vi.stubEnv('SystemRoot', undefined);
    const service = projectService();
    expect(await service.viewProjectPicker()).toMatchObject({
      list: { status: 'first-run' },
      deletionUnavailable: 'blocked',
      writingUnavailable: 'component',
    });
    expect(await service.createProject({ name: 'Mine' })).toMatchObject({
      status: 'write-failed',
    });
    expect(await readdir(root)).toEqual([]);

    await writeFile(
      path.join(root, `${CORRUPT_ID}.sayva`),
      JSON.stringify({
        schemaVersion: 1,
        id: CORRUPT_ID,
        name: 'ArSL Curriculum',
        state: 'Created',
        createdAt: '2026-09-01T10:00:00.000Z',
        updatedAt: '2026-09-02T10:00:00.000Z',
        tags: [],
      }),
    );
    expect(await languageService().listLanguages({ projectId: CORRUPT_ID })).toMatchObject({
      status: 'listed',
      changesUnavailable: 'blocked',
    });
    expect(
      await languageService().createLanguage({ projectId: CORRUPT_ID, ...LANGUAGE }),
    ).toMatchObject({ status: 'write-failed' });
    expect(await readdir(root)).toEqual([`${CORRUPT_ID}.sayva`]);
  });
});

describe('a folder that was replaced — ADR-006 WL-01', () => {
  it(
    'is another workspace: nothing is written to the old one, and an old page is stale',
    async () => {
      const service = projectService();
      const project = await create(service, 'Before');
      const { copyToken } = await service.viewProjectPicker();
      if (copyToken === null) throw new Error('expected a token');

      await rename(root, `${root}-moved`);
      await mkdir(root);
      expect(await listedNames(service)).toBe('first-run');

      const file = `${project.id}.sayva`;
      await writeFile(path.join(root, file), await readFile(path.join(`${root}-moved`, file)));
      expect(
        await service.duplicateProject({
          id: project.id,
          name: 'Copy',
          copyToken,
          operationId: attempt(1),
        }),
      ).toMatchObject(ON_WINDOWS ? { status: 'blocked', reason: 'stale-page' } : NOT_COPIED);

      await create(service, 'After');
      expect(await projectFiles(root)).toHaveLength(2);
      expect(await projectFiles(`${root}-moved`)).toEqual([file]);
    },
    SLOW,
  );
});
