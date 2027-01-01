import { readdir, rm } from 'node:fs/promises';
import path from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createProject, CURRENT_PROJECT_SCHEMA_VERSION, type Project } from '@sayva/domain';
import { putProject, temporaryWorkspace } from '../../test-support/fixtures.js';
import { createWatchedHelper, type WatchedHelper } from '../../test-support/watched-helper.js';
import { createFilesystemProjectRepository } from './filesystem-project-repository.js';

/**
 * SR-06's mechanism, not just its consequence.
 *
 * The sibling test file proves the *filter* half of the guarantee — that a
 * temporary file left by an interrupted write is invisible to `findById` and
 * `findAll`. That half passes whether or not `save` ever uses a temporary
 * file at all, so on its own it would let a regression to a plain in-place
 * write through unnoticed.
 *
 * This file closes that gap by watching what `save` actually does: the steps of the
 * helper on Windows, which is stopped before each of them in turn. The filesystem is
 * real and untouched. Only the observation is added. Nothing is saved anywhere else
 * (T21).
 */

const UUID_A = '3f2504e0-4f89-41d3-9a0c-0305e82c3301';
const AT = '2026-09-11T10:00:00.000Z';

const aProject = (name = 'ArSL Curriculum'): Project =>
  createProject(
    { name, schemaVersion: CURRENT_PROJECT_SCHEMA_VERSION },
    { ids: { newId: () => UUID_A }, clock: { now: () => new Date(AT) } },
  );

let workspace: Awaited<ReturnType<typeof temporaryWorkspace>>;
let root: string;

beforeEach(async () => {
  workspace = await temporaryWorkspace();
  root = workspace.path;
});

afterEach(() => workspace.remove());

describe.runIf(process.platform === 'win32')('save on Windows — SR-06 and SR-12', () => {
  let helper: WatchedHelper;
  beforeAll(() => {
    helper = createWatchedHelper();
  });
  afterAll(() => helper.close());

  it('writes and flushes a temporary file, then renames it, then flushes the folder', async () => {
    const repository = createFilesystemProjectRepository({ ...workspace, helper });
    await helper.before(-1, { do: 'nothing' });
    await repository.save(aProject(), null);
    const { steps } = await helper.report();
    expect(steps).toEqual(['create', 'write', 'flush', 'rename', 'flush folder']);
    expect(await readdir(root)).toEqual([`${UUID_A}.sayva`]);
  });

  it.each([
    ['nothing or the whole new Project', null, [undefined, 'New']],
    ['the whole old Project or the whole new one', aProject('Old'), ['Old', 'New']],
  ] as const)(
    'leaves %s, before whichever step it ends',
    async (_what, stored, [before, after]) => {
      const repository = createFilesystemProjectRepository({ ...workspace, helper });
      const left: (string | undefined)[] = [];
      for (let at = 0; ; at++) {
        await rm(path.join(root, `${UUID_A}.sayva`), { force: true });
        if (stored) await putProject(root, stored);
        await helper.before(at, { do: 'end' });
        const failure = await repository.save(aProject('New'), stored).catch((e: unknown) => e);
        left.push((await repository.findById(aProject().id))?.name);
        // What an ended save leaves is a file that nothing reads.
        const others = (await readdir(root)).filter((name) => name !== `${UUID_A}.sayva`);
        expect(others.every((name) => name.endsWith('.tmp'))).toBe(true);
        expect((await repository.findAll()).unreadable).toEqual([]);
        if (!failure) break;
      }
      // Once it is the new one, it stays the new one.
      const turn = left.indexOf(after);
      expect(turn).toBeGreaterThan(0);
      expect(left).toEqual(left.map((_name, at) => (at < turn ? before : after)));
    },
    60_000,
  );
});
