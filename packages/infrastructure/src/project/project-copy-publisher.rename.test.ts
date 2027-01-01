import { mkdtemp, readdir, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { restoreProject, toOperationId } from '@sayva/domain';
import { claimedFolder } from '../../test-support/fixtures.js';
import { createWatchedHelper } from '../../test-support/watched-helper.js';
import { createProjectCopyPublisher } from './project-copy-publisher.js';
import { preparedCopyName } from './stored-contents.js';

/**
 * ADR-006 WL-12: once the rename was issued, its error is not evidence that the
 * copy doesn't exist. The error is injected into the helper on Windows, the only
 * system where a copy is published. The rest of the filesystem is real.
 */

const OPERATION = toOperationId('9c858901-8a57-4791-81fe-4c455b099bc9');
let root: string;
beforeEach(async () => {
  root = await mkdtemp(path.join(os.tmpdir(), 'sayva-publish-'));
});
afterEach(() => rm(root, { recursive: true, force: true }));

const project = restoreProject({
  id: '6ba7b810-9dad-41d1-80b4-00c04fd430c8',
  name: 'Copy',
  schemaVersion: 1,
  state: 'Created',
  createdAt: new Date('2026-12-27T10:00:00.000Z'),
  updatedAt: new Date('2026-12-27T10:00:00.000Z'),
});

const CASES: [boolean, string][] = [
  [false, preparedCopyName(project.id, OPERATION)],
  [true, `${project.id}.sayva`],
];
const publishing = (workspace: Awaited<ReturnType<typeof claimedFolder>>) =>
  createProjectCopyPublisher(workspace).publish(OPERATION, { project, languages: [] }, () =>
    Promise.resolve(true),
  );

it.runIf(process.platform === 'win32').each(CASES)(
  'reports the same doubt whether the rename took effect or not (%s)',
  async (took, file) => {
    const helper = createWatchedHelper();
    const steps = ['create', 'write', 'flush', 'rename', 'flush folder'];
    await helper.before(steps.indexOf(took ? 'flush folder' : 'rename'), { do: 'end' });
    const workspace = { ...(await claimedFolder(root)), helper };
    expect((await publishing(workspace)).status).toBe('failed-during');
    expect(await readdir(root)).toEqual([file]);
    helper.close();
  },
);
