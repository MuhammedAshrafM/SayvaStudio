import { mkdir, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  toOperationId,
  toProjectId,
  type CopyRecord,
  type DeletionRecord,
  type Project,
} from '@sayva/domain';
import { claimedFolder, language, uuid } from '../../test-support/fixtures.js';
import { createFilesystemLanguageRepository } from '../language/filesystem-language-repository.js';
import { createFilesystemCopyJournal } from '../project/filesystem-copy-journal.js';
import { createFilesystemDeletionJournal } from '../project/filesystem-deletion-journal.js';
import { createFilesystemProjectRepository } from '../project/filesystem-project-repository.js';
import { createProjectCopyPublisher } from '../project/project-copy-publisher.js';
import { deserializeProject } from '../project/project-file.js';
import { createStoredContentsRemover, stampOfContents } from '../project/stored-contents.js';

/**
 * T21: what Studio asks a system to do that can't keep another program's file safe.
 *
 * Every way to change something is tried, and Node's own calls are watched. None of
 * them may be one that makes, writes, flushes, names or removes anything. What is
 * asked of Windows, and in which order, is in
 * `filesystem-project-repository.atomic-write.test.ts` (WL-11).
 */
const seen = vi.hoisted(() => ({ watching: false, calls: [] as string[] }));
vi.mock('node:fs/promises', async (importOriginal) => {
  const real = await importOriginal<typeof import('node:fs/promises')>();
  const changing = ['appendFile', 'chmod', 'copyFile', 'cp', 'link', 'mkdir', 'mkdtemp'] as const;
  const more = ['rename', 'rm', 'rmdir', 'symlink', 'truncate', 'unlink', 'utimes'] as const;
  const watched = [...changing, ...more, 'writeFile' as const].map((name) => [
    name,
    (...args: unknown[]) => {
      if (seen.watching) seen.calls.push(name);
      return (real[name] as (...args: unknown[]) => unknown)(...args);
    },
  ]);
  return {
    ...real,
    ...(Object.fromEntries(watched) as object),
    open(...args: Parameters<typeof real.open>) {
      const flags = args[1] ?? 'r';
      const { O_WRONLY, O_RDWR, O_CREAT, O_TRUNC, O_APPEND } = real.constants;
      const writes = O_WRONLY | O_RDWR | O_CREAT | O_TRUNC | O_APPEND;
      const onlyReads = typeof flags === 'number' ? (flags & writes) === 0 : flags === 'r';
      if (seen.watching && !onlyReads) seen.calls.push(`open for writing: ${flags}`);
      return real.open(...args);
    },
  };
});

const OPERATION = toOperationId(uuid(90));
const PROJECT = toProjectId(uuid(1));
const STORED = {
  schemaVersion: 1,
  id: PROJECT,
  name: 'Stored',
  state: 'Created',
  createdAt: '2026-12-31T10:00:00.000Z',
  updatedAt: '2026-12-31T10:00:00.000Z',
  tags: [],
};
const project: Project = deserializeProject(JSON.stringify(STORED));

let root: string;
beforeEach(async () => {
  root = await mkdtemp(path.join(os.tmpdir(), 'sayva-asked-'));
  await mkdir(path.join(root, 'recovery'));
  await writeFile(path.join(root, `${PROJECT}.sayva`), JSON.stringify(STORED));
  seen.calls.length = 0;
});
afterEach(async () => {
  seen.watching = false;
  await rm(root, { recursive: true, force: true });
});

describe.skipIf(process.platform === 'win32')('where no file can be stored safely', () => {
  it('nothing is asked for that would change the drive, whatever is to be stored', async () => {
    const workspace = await claimedFolder(root);
    const projects = createFilesystemProjectRepository(workspace);
    const languages = createFilesystemLanguageRepository(workspace);
    const copies = createFilesystemCopyJournal(workspace);
    const deletions = createFilesystemDeletionJournal(workspace);
    const inventory = { stamp: stampOfContents('x'), languages: [] };
    const copy: CopyRecord = {
      operation: OPERATION,
      source: PROJECT,
      copy: toProjectId(uuid(2)),
      name: 'Copy',
      contents: inventory,
    };
    const deletion: DeletionRecord = {
      operation: OPERATION,
      project: PROJECT,
      name: 'Stored',
      ...inventory,
    };
    const before = await readdir(root, { recursive: true });

    seen.watching = true;
    const attempts = await Promise.allSettled([
      projects.save({ ...project, id: toProjectId(uuid(3)) }, null),
      projects.save(project, project),
      languages.save(language(10, 1), null),
      languages.save(language(10, 1), language(10, 1)),
      copies.begin(copy),
      copies.conclude(copy, 'kept'),
      copies.dismiss(copy),
      deletions.begin(deletion),
      deletions.conclude(deletion, 'finished'),
    ]);
    const remover = createStoredContentsRemover(workspace);
    const answers = [
      (
        await createProjectCopyPublisher(workspace).publish(
          OPERATION,
          { project: { ...project, id: copy.copy }, languages: [language(11, 2)] },
          () => Promise.resolve(true),
        )
      ).status,
      await remover.removePublished(PROJECT, inventory),
      await remover.clearUnpublished(copy.copy, OPERATION, { prepared: null, languages: [] }),
    ];
    seen.watching = false;

    expect(attempts.map(({ status }) => status)).toEqual(attempts.map(() => 'rejected'));
    expect(answers).toEqual(['failed-before', 'unavailable', 'unavailable']);
    expect(seen.calls).toEqual([]);
    expect(await readdir(root, { recursive: true })).toEqual(before);
  });
});
