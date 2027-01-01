// @vitest-environment node
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WORKSPACE_ROOT_ENV, projectService, resetCompositionRoot } from '../composition-root';
import { putLanguage } from '../composition-root/test-stored-language';
import { putProject } from '../composition-root/test-stored-project';
import {
  activateLanguageAction,
  createLanguageAction,
  updateLanguageAction,
} from '../language-management/language-actions';
import { confirmDuplicateAction } from './confirm-duplicate-action';
import { createProjectAction } from './create-project-action';
import { deleteProjectAction } from './delete-project-action';
import { dismissCopyAction } from './dismiss-copy-action';
import { duplicateProjectAction } from './duplicate-project-action';
import { keepCopyAction } from './keep-copy-action';
import { previewDeletionAction } from './preview-deletion-action';
import { resumeDeletionAction } from './resume-deletion-action';
import { reviewDeletionAction } from './review-deletion-action';

/** The recovery actions against the real adapters and a temporary workspace. */

vi.mock('server-only', () => ({}));

/** Removing a file starts a Windows program, which can be slow on a busy machine. */
const SLOW = 60_000;
vi.setConfig({ testTimeout: SLOW });
const ON_WINDOWS = process.platform === 'win32';
const OPERATION = '0b0c7a52-1c55-4e0f-9d0a-5f2f0b7c1a11';
const SOURCE = '3f2504e0-4f89-41d3-9a0c-0305e82c3301';
const COPY = '7c9e6679-7425-40de-944b-e07fc1f90ae7';

let root: string;
const recovery = (name = '') => path.join(root, 'recovery', name);

beforeEach(async () => {
  root = await mkdtemp(path.join(os.tmpdir(), 'sayva-recovery-actions-'));
  vi.stubEnv(WORKSPACE_ROOT_ENV, root);
  resetCompositionRoot();
});

afterEach(async () => {
  resetCompositionRoot();
  vi.unstubAllEnvs();
  await rm(root, { recursive: true, force: true });
});

const findings = async () => (await projectService().viewProjectPicker()).findings;

describe('the boundary', () => {
  it('rejects anything that isn’t a string', async () => {
    await expect(reviewDeletionAction(undefined)).rejects.toThrow(TypeError);
    await expect(resumeDeletionAction(OPERATION, undefined)).rejects.toThrow(TypeError);
    await expect(resumeDeletionAction(7, 'a seal')).rejects.toThrow(TypeError);
    await expect(dismissCopyAction({ operationId: OPERATION })).rejects.toThrow(TypeError);
  });

  it.each([OPERATION, '', '../escape'])('answers %j, which names nothing here', async (id) => {
    expect(await reviewDeletionAction(id)).toEqual({ status: 'nothing-to-review' });
    // Where nothing can be deleted or noted down, that is the answer to every operation (T21).
    const isRefused = !ON_WINDOWS && id === OPERATION;
    expect(await resumeDeletionAction(id, 'a seal')).toMatchObject(
      isRefused ? { status: 'refused', reason: 'unavailable' } : { status: 'nothing-to-review' },
    );
    expect(await dismissCopyAction(id)).toMatchObject({
      status: ON_WINDOWS ? 'nothing-to-dismiss' : 'unsafe-here',
    });
  });
});

/** The record of a copy, as an earlier run of Studio left it. */
async function putCopyRecord(ids: { operation: string; copy: string }) {
  await mkdir(recovery(), { recursive: true });
  await writeFile(
    recovery(`duplicate-${ids.operation}--${SOURCE}--${ids.copy}.json`),
    JSON.stringify({
      formatVersion: 2,
      ...ids,
      source: SOURCE,
      name: 'Autumn (copy)',
      stamp: 'a'.repeat(64),
      languages: [],
    }),
  );
}
const UNCERTAIN = { operation: OPERATION, copy: COPY };
const CHANGED = {
  operation: '0b0c7a52-1c55-4e0f-9d0a-5f2f0b7c1a12',
  copy: '7c9e6679-7425-40de-944b-e07fc1f90ae8',
};
/** One copy that nobody can confirm, and one that something changed. */
async function putBothCopies() {
  await putCopyRecord(UNCERTAIN);
  await putCopyRecord(CHANGED);
  await putProject(root, 'Autumn (copy)', CHANGED.copy);
}

describe.runIf(ON_WINDOWS)('dismissCopyAction — ADR-006 WL-24', () => {
  const RECORD = `duplicate-${OPERATION}--${SOURCE}--${COPY}.json`;

  beforeEach(() => putCopyRecord(UNCERTAIN));

  const notice = (dismissed: boolean) => ({
    kind: 'uncertain-copy',
    operationId: OPERATION,
    name: 'Autumn (copy)',
    dismissed,
  });

  it('hides the notice for good, and leaves the copy as uncertain as it was', async () => {
    const before = await readFile(recovery(RECORD), 'utf8');
    expect(await findings()).toEqual([notice(false)]);
    expect(await dismissCopyAction(OPERATION)).toEqual({ status: 'dismissed' });
    expect(await findings()).toEqual([notice(true)]);

    // After a restart it is still there, and still dismissed.
    resetCompositionRoot();
    expect(await findings()).toEqual([notice(true)]);
    expect(await readFile(recovery(RECORD), 'utf8')).toBe(before);
    expect((await readdir(recovery())).sort()).toEqual([
      RECORD.replace('.json', '.dismissed.json'),
      RECORD,
    ]);
  });
});

describe.runIf(ON_WINDOWS)('answering a notice needs the Windows component — WL-09', () => {
  beforeEach(putBothCopies);

  const answers = () =>
    Promise.all([keepCopyAction(CHANGED.operation), dismissCopyAction(UNCERTAIN.operation)]);

  it('with it, both write their note', async () => {
    const before = await readdir(recovery());
    expect(await answers()).toEqual([{ status: 'kept' }, { status: 'dismissed' }]);
    expect((await readdir(recovery())).filter((name) => !before.includes(name))).toEqual([
      expect.stringMatching(/\.dismissed\.json$/),
      expect.stringMatching(/\.kept\.json$/),
    ]);
  });

  it('without it, neither can, and nothing changes', async () => {
    vi.stubEnv('SystemRoot', undefined);
    resetCompositionRoot();
    const before = await readdir(root, { recursive: true });
    expect(await projectService().viewProjectPicker()).toMatchObject({
      findings: [{ kind: 'uncertain-copy' }, { kind: 'changed-copy', canKeep: true }],
      writingUnavailable: 'component',
    });
    expect(await answers()).toMatchObject([
      { status: 'keep-failed' },
      { status: 'dismiss-failed' },
    ]);
    expect(await readdir(root, { recursive: true })).toEqual(before);
  });
});

describe('finishing a deletion — ADR-006 WL-21', () => {
  const DELETION = '0b0c7a52-1c55-4e0f-9d0a-5f2f0b7c1a13';
  const stampOf = async (file: string) =>
    createHash('sha256')
      .update(await readFile(file))
      .digest('hex');

  /** A Project with two Languages, one of which a stopped deletion has removed. */
  async function halfDeleted(operation = OPERATION) {
    const { id } = await putProject(root, 'Winter');
    const languages = [];
    for (const name of ['First', 'Second']) {
      const stored = await putLanguage(root, id, { code: name.toLowerCase(), name });
      languages.push({ ...stored, stamp: await stampOf(stored.file) });
    }
    await mkdir(recovery(), { recursive: true });
    await writeFile(
      recovery(`delete-${id}--${operation}.json`),
      JSON.stringify({
        formatVersion: 1,
        operation,
        project: id,
        name: 'Winter',
        stamp: await stampOf(path.join(root, `${id}.sayva`)),
        languages: languages.map(({ id, name, stamp }) => ({ id, name, stamp })),
      }),
    );
    await rm(languages[0]!.file);
    return { id, left: languages[1]!.file };
  }

  it('says what is gone and what is left, and changes nothing', async () => {
    const { id } = await halfDeleted();
    const before = await readdir(root, { recursive: true });
    expect(await findings()).toMatchObject([
      { kind: 'unfinished-deletion', projectId: id, languages: { gone: 1, of: 2 } },
    ]);
    expect(await reviewDeletionAction(OPERATION)).toMatchObject({
      status: 'ready',
      name: 'Winter',
      gone: ['First'],
      left: ['Second'],
      projectGone: false,
    });
    expect(await readdir(root, { recursive: true })).toEqual(before);
  });

  it('names a file that was changed, and gives nothing to confirm', async () => {
    const { left } = await halfDeleted();
    await writeFile(left, '{"changed":"by hand"}');
    const review = await reviewDeletionAction(OPERATION);
    expect(review).toMatchObject({ status: 'changed', languages: ['Second'], appeared: [] });
    expect(review).not.toHaveProperty('confirmation');
  });

  it('deletes nothing for a confirmation that Studio didn’t give', async () => {
    const { id } = await halfDeleted();
    const before = await readdir(root, { recursive: true });
    const result = await resumeDeletionAction(OPERATION, 'made up');
    expect(result.status).toBe(ON_WINDOWS ? 'review-again' : 'refused');
    expect(await readdir(root, { recursive: true })).toEqual(before);
    expect(before).toContain(`${id}.sayva`);
  });

  it.skipIf(ON_WINDOWS)(
    'where no file can be stored safely, no command changes a byte, and all can be read (T21)',
    async () => {
      const { id } = await halfDeleted(DELETION);
      await putBothCopies();
      const source = await putProject(root, 'Autumn', SOURCE);
      const language = await putLanguage(root, SOURCE);
      /** Every file and folder, with what is in it and when it last changed. */
      const everything = async () => {
        const names = (await readdir(root, { recursive: true })).sort();
        return Promise.all(
          names.map(async (name) => {
            const at = path.join(root, name);
            const found = await stat(at);
            const { ino, mtimeMs, ctimeMs } = found;
            const text = found.isFile() ? await readFile(at, 'utf8') : null;
            return { name, ino, mtimeMs, ctimeMs, text };
          }),
        );
      };
      const before = await everything();

      const { copyToken, ...view } = await projectService().viewProjectPicker();
      const kinds = ['uncertain-copy', 'changed-copy', 'unfinished-deletion'];
      const seen = async () => (await findings()).map(({ kind }) => kind);
      expect(new Set(await seen())).toEqual(new Set(kinds));
      expect(view).toMatchObject({
        list: { status: 'listed' },
        writingUnavailable: 'platform',
        deletionUnavailable: 'platform',
      });
      const review = await reviewDeletionAction(DELETION);
      if (review.status !== 'ready') throw new Error(`expected ready, got ${review.status}`);

      const attempt = '0b0c7a52-1c55-4e0f-9d0a-5f2f0b7c1a14';
      const unsafe = { status: 'unsafe-here' };
      const blocked = { status: 'blocked', reason: 'unsafe-here' };
      const refused = { status: 'refused', reason: 'unavailable' };
      const notStored = { status: 'write-failed' };
      const commands: [() => Promise<unknown>, object][] = [
        [() => keepCopyAction(CHANGED.operation), unsafe],
        [() => dismissCopyAction(UNCERTAIN.operation), unsafe],
        [() => resumeDeletionAction(DELETION, review.confirmation), refused],
        [() => createProjectAction('New'), unsafe],
        [() => duplicateProjectAction(source.id, 'Copy', copyToken, attempt), blocked],
        [() => confirmDuplicateAction(attempt), blocked],
        [() => previewDeletionAction(source.id), refused],
        [() => deleteProjectAction(source.id, 'made up'), refused],
        [() => previewDeletionAction(id), refused],
        [() => activateLanguageAction(SOURCE, language.id), notStored],
        [
          () =>
            updateLanguageAction({
              projectId: SOURCE,
              languageId: language.id,
              code: { from: 'esl', to: 'uae' },
            }),
          notStored,
        ],
        [
          () =>
            createLanguageAction({
              projectId: SOURCE,
              operationId: attempt,
              code: 'ssl',
              name: 'Saudi Sign Language',
              baseLocale: 'en',
              otherLocales: [],
            }),
          notStored,
        ],
      ];
      for (const [command, answer] of commands) {
        expect(await command()).toMatchObject(answer);
        expect(await everything()).toEqual(before);
      }
      expect(new Set(await seen())).toEqual(new Set(kinds));
    },
  );

  it.runIf(ON_WINDOWS)('finishes what was agreed, and the notice goes', async () => {
    const { id } = await halfDeleted();
    const review = await reviewDeletionAction(OPERATION);
    if (review.status !== 'ready') throw new Error(`expected ready, got ${review.status}`);
    expect(await resumeDeletionAction(OPERATION, review.confirmation)).toMatchObject({
      status: 'deleted',
    });
    expect(await findings()).toEqual([]);
    const files = await readdir(root, { recursive: true });
    expect(files.filter((name) => name.includes(id) && !name.startsWith('recovery'))).toEqual([]);
  });
});
