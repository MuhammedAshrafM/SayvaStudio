// @vitest-environment node
import { constants } from 'node:fs';
import { mkdtemp, open, readFile, readdir, rm, type FileHandle } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as Infrastructure from '@sayva/infrastructure';
import { WORKSPACE_ROOT_ENV, projectService, resetCompositionRoot } from '../composition-root';
import { putLanguage } from '../composition-root/test-stored-language';
import { putProject } from '../composition-root/test-stored-project';
import { newOperationId } from '../operation-id';
import { duplicateProjectAction } from './duplicate-project-action';

/**
 * Retry after a Duplicate that failed and could not clear up — ADR-006 WL-25.
 *
 * The real Composition Root and real files. The test only chooses two moments: just
 * before the copy is published, when all of its files are written, and just after the
 * attempt has ended, before Studio clears anything.
 */
const moment = vi.hoisted(() => ({
  beforePublishing: async () => {},
  onceEnded: async () => {},
}));
vi.mock('server-only', () => ({}));
vi.mock('@sayva/infrastructure', async (importOriginal) => {
  const real = await importOriginal<typeof Infrastructure>();
  const createProjectCopyPublisher: typeof real.createProjectCopyPublisher = (workspace) => {
    const publisher = real.createProjectCopyPublisher(workspace);
    return {
      ...publisher,
      async publish(operation, copy, isStillWanted) {
        const attempt = await publisher.publish(operation, copy, async () => {
          await moment.beforePublishing();
          return isStillWanted();
        });
        await moment.onceEnded();
        return attempt;
      },
    };
  };
  return { ...real, createProjectCopyPublisher };
});
// Every write here is really flushed, which is slow while other suites run too.
vi.setConfig({ testTimeout: 60_000 });

/** The flag of Windows' own exclusive open, which Node passes through. */
const EXCLUSIVELY = constants.O_RDWR | 0x10000000;
const SOURCE = '3f2504e0-4f89-41d3-9a0c-0305e82c3301';

let root: string;
let held: FileHandle[];

beforeEach(async () => {
  root = await mkdtemp(path.join(os.tmpdir(), 'sayva-leftovers-'));
  held = [];
  vi.stubEnv(WORKSPACE_ROOT_ENV, root);
  vi.spyOn(console, 'error').mockImplementation(() => {});
  resetCompositionRoot();
  await putProject(root, 'Autumn', SOURCE);
  await putLanguage(root, SOURCE, { code: 'esl' });
  await putLanguage(root, SOURCE, { code: 'ssl' });
});

const nothingHappens = () => {
  moment.beforePublishing = async () => {};
  moment.onceEnded = async () => {};
};

afterEach(async () => {
  nothingHappens();
  await letGo();
  resetCompositionRoot();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  await rm(root, { recursive: true, force: true });
});

const letGo = () => Promise.all(held.splice(0).map((file) => file.close()));
const isRecord = (name: string) => name.startsWith('recovery');

/** Every file of the workspace, except the recovery records. */
async function files(): Promise<string[]> {
  const entries = await readdir(root, { recursive: true, withFileTypes: true });
  return entries
    .filter((entry) => entry.isFile())
    .map((entry) => path.relative(root, path.join(entry.parentPath, entry.name)))
    .filter((name) => !isRecord(name))
    .sort();
}
const contentsOf = (names: string[]) =>
  Promise.all(names.map((name) => readFile(path.join(root, name), 'utf8')));

/** What the drawer sends, for the submission and for every Retry. */
async function duplicate() {
  const { copyToken } = await projectService().viewProjectPicker();
  return duplicateProjectAction(SOURCE, 'Copy', copyToken!, newOperationId());
}

const driveIsFull = () => Promise.reject(new Error('The drive is full.'));
/** Another program opens the copy's prepared file, and lets nobody else near it. */
async function anotherProgramHoldsIt() {
  const [prepared] = (await readdir(root)).filter((name) => name.includes('.copy-'));
  held.push(await open(path.join(root, prepared!), EXCLUSIVELY));
}

describe.runIf(process.platform === 'win32')('Retry, with files of the first attempt left', () => {
  /** What the first attempt left: its prepared file, and its two Languages. */
  async function failed() {
    const original = await files();
    moment.beforePublishing = driveIsFull;
    moment.onceEnded = anotherProgramHoldsIt;
    expect(await duplicate()).toMatchObject({ status: 'write-failed', leftovers: 'some' });
    nothingHappens();
    const left = (await files()).filter((name) => !original.includes(name));
    expect(left).toHaveLength(3);
    return { original, left };
  }

  it('makes one whole copy beside them, while the other program still holds one', async () => {
    const { original, left } = await failed();
    const retried = await duplicate();
    if (retried.status !== 'duplicated') throw new Error(`expected a copy, got ${retried.status}`);

    const { id } = retried.project;
    const made = (await files()).filter((name) => ![...original, ...left].includes(name));
    // Its own file and two Languages, all under its own new id.
    expect(made).toHaveLength(3);
    expect(made.every((name) => name.startsWith(id))).toBe(true);
    expect(left.some((name) => name.includes(id))).toBe(false);
    expect((await projectService().viewProjectPicker()).list).toMatchObject({
      projects: { length: 2 },
    });
  });

  it('changes no byte of them, and none of them is gone', async () => {
    const { original, left } = await failed();
    await letGo();
    const kept = [...original, ...left];
    const before = await contentsOf(kept);
    expect(await duplicate()).toMatchObject({ status: 'duplicated' });
    expect(await contentsOf(kept)).toEqual(before);
  });

  it('that fails as well and clears its own files, still says that some remain', async () => {
    const { original, left } = await failed();
    moment.beforePublishing = driveIsFull;
    expect(await duplicate()).toMatchObject({ status: 'write-failed', leftovers: 'some' });
    expect(await files()).toEqual([...original, ...left].sort());

    // Once somebody has taken them away, there is nothing left to speak of.
    await letGo();
    for (const name of left) await rm(path.join(root, name));
    for (const name of await readdir(root)) {
      const isEmptyFolderOfTheCopy = left.some((one) => one.startsWith(`${name}${path.sep}`));
      if (isEmptyFolderOfTheCopy) await rm(path.join(root, name), { recursive: true });
    }
    expect(await duplicate()).toMatchObject({ status: 'write-failed', leftovers: 'none' });
    expect(await files()).toEqual(original);
  });

  it('says that nothing was created only when nothing is there', async () => {
    const original = await files();
    moment.beforePublishing = driveIsFull;
    expect(await duplicate()).toMatchObject({ status: 'write-failed', leftovers: 'none' });
    expect(await files()).toEqual(original);
    // Not even an empty folder.
    expect((await readdir(root)).filter((name) => !isRecord(name)).sort()).toEqual(
      [SOURCE, `${SOURCE}.sayva`].sort(),
    );
  });

  it('and the Project that is gone meanwhile doesn’t hide them', async () => {
    moment.beforePublishing = () => rm(path.join(root, `${SOURCE}.sayva`));
    moment.onceEnded = anotherProgramHoldsIt;
    expect(await duplicate()).toMatchObject({ status: 'blocked', reason: 'left-files' });
    nothingHappens();
    expect(await duplicate()).toEqual({ status: 'not-here' });
  });
});
