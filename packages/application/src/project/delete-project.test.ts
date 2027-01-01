import { beforeEach, describe, expect, it } from 'vitest';
import { ProjectFileFailure, toOperationId, toProjectId } from '@sayva/domain';
import {
  inMemoryWorkspace,
  language,
  project,
  SOURCE,
  uuid,
} from '../../test-support/in-memory-workspace.js';
import { deleteProjectUseCase, previewDeletionUseCase } from './delete-project.js';
import { duplicateProjectUseCase } from './duplicate-project.js';
import { saveProjectUseCase } from './project-use-cases.js';
import { resumeDeletionUseCase, reviewDeletionUseCase } from './resume-deletion.js';

let workspace: ReturnType<typeof inMemoryWorkspace>;
beforeEach(() => {
  workspace = inMemoryWorkspace();
});

const preview = (id: string = SOURCE) => previewDeletionUseCase(workspace.deps, { id });
/** The confirmation of a preview shown now. Nothing is confirmed by a preview that refuses. */
const confirmation = async (id: string = SOURCE) => {
  const shown = await preview(id);
  return shown.status === 'ready' ? shown.confirmation : '';
};
/** Looks first and then deletes, as the dialog does. Only the second is traced and logged. */
async function remove(id: string = SOURCE) {
  const confirmed = await confirmation(id);
  workspace.events.length = 0;
  workspace.traced.length = 0;
  return deleteProjectUseCase(workspace.deps, { id, confirmation: confirmed });
}
const outcomes = () => [...workspace.deletions.values()].map((deletion) => deletion.outcomes);

describe('Delete, as Phase 2 defined it', () => {
  it('reads, then removes, and writes nothing back', async () => {
    expect(await remove()).toEqual({ status: 'deleted' });
    expect(workspace.files.size).toBe(0);
    expect(workspace.events).toEqual(['read', 'record-deletion', 'remove', 'finished']);
  });

  it.each(['not-a-uuid', '', ` ${SOURCE}`, `${SOURCE}.sayva`, `../${SOURCE}`])(
    'answers not-here for the malformed id %j without reading',
    async (id) => {
      expect(await preview(id)).toEqual({ status: 'not-here' });
      expect(await remove(id)).toEqual({ status: 'not-here' });
      expect(workspace.events).toEqual([]);
      expect(workspace.traced).toEqual([]);
    },
  );

  it('answers not-here for an unknown Project, untraced', async () => {
    const unknown = '7c9e6679-7425-40de-944b-e07fc1f90ae7';
    expect(await preview(unknown)).toEqual({ status: 'not-here' });
    expect(await remove(unknown)).toEqual({ status: 'not-here' });
    expect(workspace.traced).toEqual([]);
  });

  it('traces every unreadable Project, and every failed removal', async () => {
    const location = `/w/${SOURCE}.sayva`;
    workspace.state.failing.add('remove');
    expect(await remove()).toEqual({ status: 'delete-failed', traceId: 'trace-1', location });
    workspace.files.set(SOURCE, { content: '{', project: null });
    expect(await remove()).toEqual({ status: 'cant-read', traceId: 'trace-1', location });
    expect(workspace.traced).toEqual([expect.any(ProjectFileFailure)]);
  });

  it('rethrows a defect untraced', async () => {
    const bug = new Error('bug');
    const { deps } = workspace;
    const request = { id: SOURCE, confirmation: await confirmation() };
    const reads = { ...deps, projects: { ...deps.projects, findById: () => Promise.reject(bug) } };
    await expect(deleteProjectUseCase(reads, request)).rejects.toBe(bug);
    const removes = {
      ...deps,
      remover: { ...deps.remover, removePublished: () => Promise.reject(bug) },
    };
    await expect(deleteProjectUseCase(removes, request)).rejects.toBe(bug);
    expect(workspace.traced).toEqual([]);
  });
});

describe('Delete removes exactly what it checked, or nothing — WL-08', () => {
  it.each(['platform', 'blocked'] as const)(
    'refuses, and tries nothing, where removal is unavailable (%s)',
    async (reason) => {
      workspace.storeLanguage(language(1));
      workspace.state.protection = reason;
      expect(await preview()).toMatchObject({ status: 'refused', reason: 'unavailable' });
      expect(await remove()).toEqual({
        status: 'refused',
        reason: 'unavailable',
        traceId: 'trace-1',
      });
      expect(workspace.events).toEqual(['read']);
      expect(workspace.files.size).toBe(1);
      expect(workspace.languages.size).toBe(1);
    },
  );

  it.each([
    ['changed', 'changed'],
    ['in-use', 'in-use'],
    ['refused', 'not-a-file'],
  ] as const)('says why when the removal answers %s', async (sees, reason) => {
    workspace.state.removalSees = sees;
    expect(await remove()).toEqual({ status: 'refused', reason, traceId: 'trace-1' });
    expect(workspace.files.size).toBe(1);
  });

  it('refuses a Project that owns anything else, before removing — gate U2', async () => {
    workspace.state.others.set(SOURCE, ['a folder']);
    expect(await preview()).toMatchObject({ status: 'refused', reason: 'owns-more' });
    expect(await remove()).toEqual({ status: 'refused', reason: 'owns-more', traceId: 'trace-1' });
    expect(workspace.events).toEqual(['read']);
  });

  it('refuses a link', async () => {
    workspace.state.linkedProjects.add(SOURCE);
    expect(await remove()).toEqual({ status: 'refused', reason: 'not-a-file', traceId: 'trace-1' });
    expect(workspace.events).toEqual(['read']);
  });

  it.each(['journal.read', 'deletions.read'] as const)(
    'removes nothing while the recovery records can not be read (%s) — WL-11',
    async (step) => {
      const confirmed = await confirmation();
      workspace.state.failing.add(step);
      expect(
        await deleteProjectUseCase(workspace.deps, { id: SOURCE, confirmation: confirmed }),
      ).toMatchObject({ status: 'delete-failed', location: '/w/recovery' });
      expect(workspace.events).not.toContain('remove');
    },
  );
});

describe('deleting a copy that is not settled — WL-16', () => {
  it('notes that the author removed it, which confirms nothing', async () => {
    workspace.state.publishFault = 'changed-at-once';
    await duplicateProjectUseCase(workspace.deps, {
      id: SOURCE,
      name: 'Copy',
      copyToken: workspace.token(),
      operationId: workspace.newOperation(),
    });
    const [copy] = workspace.copies();
    workspace.store(project(copy!, 'Edited by hand'));

    expect(await remove(copy!)).toEqual({ status: 'deleted' });
    expect([...workspace.records.values()][0]?.outcomes).toEqual(['removed']);
    expect(workspace.deps.ledger.lastEvent).toBe(0);
  });
});

describe('what is shown before deleting — P6b, T7', () => {
  it('is every Language by name, whatever its state, and writes nothing', async () => {
    workspace.storeLanguage(language(1, { state: 'Draft' }));
    workspace.storeLanguage(language(2, { state: 'Archived' }));
    workspace.storeLanguage(language(3, { projectId: toProjectId(uuid(50)) }));
    expect(await preview()).toEqual({
      status: 'ready',
      languages: ['Language 1', 'Language 2'],
      confirmation: expect.any(String),
    });
    expect(workspace.events).toEqual(['read']);
  });

  it('is nothing to confirm when one of them can not be read — T4', async () => {
    workspace.storeLanguage(language(1));
    const file = workspace.languages.get(uuid(1))!;
    workspace.languages.set(uuid(1), { ...file, language: null });
    const problem = { status: 'cant-read', location: `/w/${SOURCE}/languages/${uuid(1)}.json` };
    expect(await preview()).toMatchObject(problem);
    expect(await remove()).toMatchObject(problem);
    expect(workspace.events).not.toContain('remove');
  });

  it.each<[string, () => void]>([
    ['a Language was added', () => workspace.storeLanguage(language(2))],
    ['a Language changed', () => workspace.storeLanguage(language(1, { state: 'Archived' }))],
    ['a Language is gone', () => workspace.languages.delete(uuid(1))],
    ['the Project changed', () => workspace.store(project(SOURCE, 'Renamed'))],
    ['Studio was restarted', () => workspace.restart()],
  ])('has to be shown again once %s', async (_what, change) => {
    workspace.storeLanguage(language(1));
    const old = await confirmation();
    change();
    expect(await deleteProjectUseCase(workspace.deps, { id: SOURCE, confirmation: old })).toEqual({
      status: 'review-again',
      traceId: expect.any(String),
    });
    expect(workspace.events).not.toContain('remove');
    expect(workspace.deletions.size).toBe(0);
    expect(await remove()).toEqual({ status: 'deleted' });
  });

  it("isn't replaced by another Project's confirmation, or by an invented one", async () => {
    const other = uuid(50);
    workspace.store(project(other, 'Other'));
    for (const confirmed of [await confirmation(other), '', 'invented']) {
      expect(
        await deleteProjectUseCase(workspace.deps, { id: SOURCE, confirmation: confirmed }),
      ).toMatchObject({ status: 'review-again' });
    }
    expect(workspace.files.size).toBe(2);
  });
});

describe('what a deletion leaves for good — WL-21', () => {
  it('is its operation and how that ended, for every Project, with or without Languages', async () => {
    expect(await remove()).toEqual({ status: 'deleted' });
    const [[operation, kept]] = [...workspace.deletions] as [
      [string, { project: string; outcomes: string[] }],
    ];
    expect(kept).toMatchObject({ operation, project: SOURCE, outcomes: ['finished'] });
  });

  it('keeps a used confirmation from deleting the Project again once it is back', async () => {
    const used = await confirmation();
    const again = () => deleteProjectUseCase(workspace.deps, { id: SOURCE, confirmation: used });
    expect(await again()).toEqual({ status: 'deleted' });
    expect(await again()).toEqual({ status: 'not-here' });

    // Somebody puts the very same file back, from a backup.
    workspace.store(project(SOURCE, 'ArSL Curriculum'));
    workspace.events.length = 0;
    expect(await again()).toMatchObject({ status: 'review-again' });
    expect(workspace.events).toEqual(['read']);
    expect(workspace.files.size).toBe(1);

    // To delete that one, too, it has to be looked at and confirmed again.
    expect(await remove()).toEqual({ status: 'deleted' });
    expect(workspace.deletions.size).toBe(2);
  });

  it('lets a confirmation that removed nothing be sent again, as another operation', async () => {
    const confirmed = await confirmation();
    const attempt = () =>
      deleteProjectUseCase(workspace.deps, { id: SOURCE, confirmation: confirmed });
    workspace.state.removalSees = 'in-use';
    expect(await attempt()).toMatchObject({ status: 'refused', reason: 'in-use' });
    workspace.state.removalSees = null;
    expect(await attempt()).toEqual({ status: 'deleted' });
    expect(outcomes()).toEqual([['withdrawn'], ['finished']]);
  });

  it('removes nothing while it can not be read', async () => {
    const confirmed = await confirmation();
    workspace.deps.deletions.outcomeOf = () =>
      Promise.reject(new ProjectFileFailure('no', '/w/recovery'));
    expect(
      await deleteProjectUseCase(workspace.deps, { id: SOURCE, confirmation: confirmed }),
    ).toMatchObject({ status: 'delete-failed', location: '/w/recovery' });
    expect(workspace.files.size).toBe(1);
  });
});

describe('a Project with Languages — P6a, WL-21', () => {
  beforeEach(() => {
    workspace.storeLanguage(language(1));
    workspace.storeLanguage(language(2));
  });

  it('is written down, removed as a whole, and noted as finished', async () => {
    workspace.storeLanguage(language(3, { projectId: toProjectId(uuid(50)) }));
    expect(await remove()).toEqual({ status: 'deleted' });
    expect(workspace.events).toEqual(['read', 'record-deletion', 'remove', 'finished']);
    expect(workspace.files.size).toBe(0);
    expect([...workspace.languages.keys()]).toEqual([uuid(3)]);
    expect([...workspace.deletions.values()][0]?.record).toMatchObject({
      project: SOURCE,
      name: 'ArSL Curriculum',
      languages: [{ name: 'Language 1' }, { name: 'Language 2' }],
    });
  });

  it('removes nothing when it can not be written down', async () => {
    workspace.state.failing.add('deletions.begin');
    expect(await remove()).toMatchObject({ status: 'delete-failed', location: '/w/recovery' });
    expect(workspace.events).not.toContain('remove');
    expect(workspace.languages.size).toBe(2);
  });

  it('is withdrawn when the removal refuses, and can be deleted later', async () => {
    workspace.state.removalSees = 'in-use';
    expect(await remove()).toMatchObject({ status: 'refused', reason: 'in-use' });
    expect(outcomes()).toEqual([['withdrawn']]);
    workspace.state.removalSees = null;
    expect(await remove()).toEqual({ status: 'deleted' });
  });

  it('is withdrawn when the removal fails and everything is still there', async () => {
    workspace.state.removalStopsAfter = 0;
    expect(await remove()).toMatchObject({ status: 'delete-failed', location: '/w/stopped' });
    expect(outcomes()).toEqual([['withdrawn']]);
  });

  it('is deleted when the removal fails and nothing is left', async () => {
    const { removePublished } = workspace.deps.remover;
    workspace.deps.remover.removePublished = async (...args) => {
      await removePublished(...args);
      throw new ProjectFileFailure('the reply was lost', '/w');
    };
    expect(await remove()).toEqual({ status: 'deleted' });
    expect(outcomes()).toEqual([['finished']]);
  });

  it('settles a deletion that Studio never got to, before anything else changes', async () => {
    workspace.state.failing.add('remove').add('deletions.conclude');
    await remove();
    expect(outcomes()).toEqual([[]]);
    workspace.state.failing.clear();
    workspace.restart();
    await saveProjectUseCase(workspace.deps, { id: SOURCE, name: 'Renamed' });
    expect(outcomes()).toEqual([['withdrawn']]);
  });
});

describe('a deletion that stopped part of the way — T5, T6', () => {
  const operationId = () => [...workspace.deletions.keys()][0]!;
  const review = () => reviewDeletionUseCase(workspace.deps, { operationId: operationId() });
  const resume = async (confirmed?: string) => {
    const shown = await review();
    const own = shown.status === 'ready' ? shown.confirmation : '';
    return resumeDeletionUseCase(workspace.deps, {
      operationId: operationId(),
      confirmation: confirmed ?? own,
    });
  };

  beforeEach(async () => {
    workspace.storeLanguage(language(1));
    workspace.storeLanguage(language(2));
    workspace.state.removalStopsAfter = 1;
    expect(await remove()).toMatchObject({ status: 'unfinished', location: '/w/stopped' });
    workspace.state.removalStopsAfter = null;
    workspace.restart();
    workspace.events.length = 0;
  });

  it('stays open, and nothing else may touch the Project', async () => {
    expect(outcomes()).toEqual([[]]);
    expect(await preview()).toMatchObject({ status: 'refused', reason: 'unfinished' });
    expect(await remove()).toMatchObject({ status: 'refused', reason: 'unfinished' });
    await expect(
      saveProjectUseCase(workspace.deps, { id: SOURCE, name: 'Renamed' }),
    ).rejects.toThrow(/unfinished/);
    expect(workspace.languages.size).toBe(1);
    expect(workspace.files.size).toBe(1);
  });

  it('shows what was deleted and what is left, and writes nothing', async () => {
    expect(await review()).toEqual({
      status: 'ready',
      name: 'ArSL Curriculum',
      gone: ['Language 1'],
      left: ['Language 2'],
      projectGone: false,
      confirmation: expect.any(String),
    });
    expect(workspace.events).toEqual([]);
  });

  it('is finished only on a confirmation of exactly that', async () => {
    const shown = await review();
    const old = shown.status === 'ready' ? shown.confirmation : '';
    // Somebody removed one more file by hand since that was shown.
    workspace.languages.clear();
    for (const confirmed of ['', 'invented', old]) {
      expect(await resume(confirmed)).toMatchObject({ status: 'review-again' });
    }
    expect(workspace.events).toEqual([]);

    expect(await resume()).toEqual({ status: 'deleted' });
    expect(outcomes()).toEqual([['finished']]);
    expect(workspace.files.size + workspace.languages.size).toBe(0);
    expect(await review()).toEqual({ status: 'nothing-to-review' });
    expect(await resume()).toEqual({ status: 'nothing-to-review' });
  });

  it('is never finished with content that nobody agreed to delete', async () => {
    const shown = await review();
    const old = shown.status === 'ready' ? shown.confirmation : '';
    const nothing = { status: 'changed', name: 'ArSL Curriculum', languages: [], appeared: [] };

    workspace.storeLanguage(language(2, { state: 'Archived' }));
    expect(await review()).toEqual({
      ...nothing,
      languages: ['Language 2'],
      projectChanged: false,
    });
    for (const confirmed of ['', old]) {
      expect(await resume(confirmed)).toMatchObject({ status: 'refused', reason: 'changed' });
    }
    workspace.storeLanguage(language(2));

    workspace.store(project(SOURCE, 'Renamed by hand'));
    expect(await review()).toEqual({ ...nothing, projectChanged: true });
    expect(await resume(old)).toMatchObject({ status: 'refused', reason: 'changed' });
    workspace.store(project(SOURCE, 'ArSL Curriculum'));

    workspace.state.linkedProjects.add(SOURCE);
    expect(await review()).toEqual({ ...nothing, projectChanged: true });
    expect(await resume(old)).toMatchObject({ status: 'refused', reason: 'changed' });
    workspace.state.linkedProjects.clear();

    expect(workspace.events).toEqual([]);
    expect(outcomes()).toEqual([[]]);
    // With the old content back, what was confirmed is true again.
    expect(await resume(old)).toEqual({ status: 'deleted' });
  });

  it('can stop again, and go on from there', async () => {
    workspace.state.removalStopsAfter = 1;
    expect(await resume()).toMatchObject({ status: 'unfinished' });
    expect(await review()).toMatchObject({ gone: ['Language 1', 'Language 2'], left: [] });
    workspace.state.removalStopsAfter = null;
    expect(await resume()).toEqual({ status: 'deleted' });
  });

  it('says when only Languages are left', async () => {
    workspace.files.clear();
    expect(await review()).toMatchObject({ status: 'ready', projectGone: true });
    expect(await resume()).toEqual({ status: 'deleted' });
  });

  it('keeps a file that appeared, names it, and removes nothing', async () => {
    const shown = await review();
    const old = shown.status === 'ready' ? shown.confirmation : '';
    workspace.state.others.set(SOURCE, ['notes.txt']);
    workspace.storeLanguage(language(3));
    expect(await review()).toMatchObject({
      status: 'changed',
      languages: [],
      projectChanged: false,
      appeared: [{ displayText: `${language(3).id}.json` }, { displayText: 'notes.txt' }],
    });
    expect(await resume(old)).toMatchObject({ status: 'refused', reason: 'changed' });
    expect(workspace.languages.size).toBe(2);
    expect(workspace.files.size).toBe(1);
  });

  it('is refused where nothing can be removed safely — T21', async () => {
    workspace.deps.remover.removePublished = () => Promise.resolve('unavailable');
    expect(await resume()).toMatchObject({ status: 'refused', reason: 'unavailable' });
    expect(outcomes()).toEqual([[]]);
  });

  it('can not be finished without its record, and blocks only its own Project', async () => {
    workspace.deletions.get(operationId())!.record = null;
    const unknown = { status: 'unknown', name: null };
    expect(await review()).toEqual(unknown);
    expect(await resume()).toEqual(unknown);
    expect(await preview()).toMatchObject({ status: 'refused', reason: 'unfinished' });
    const other = uuid(50);
    workspace.store(project(other, 'Other'));
    expect(await remove(other)).toEqual({ status: 'deleted' });
  });

  it('is over, by itself, once nothing it named is left', async () => {
    workspace.files.clear();
    workspace.languages.clear();
    expect(await review()).toEqual({ status: 'nothing-to-review' });
    expect(await resume()).toEqual({ status: 'nothing-to-review' });
    expect(outcomes()).toEqual([['finished']]);
  });

  it.each(['', 'not-a-uuid', uuid(1)])('knows nothing about the operation %j', async (id) => {
    const nothing = { status: 'nothing-to-review' };
    expect(await reviewDeletionUseCase(workspace.deps, { operationId: id })).toEqual(nothing);
    expect(
      await resumeDeletionUseCase(workspace.deps, { operationId: id, confirmation: '' }),
    ).toEqual(nothing);
  });

  it('says so when the records can not be read', async () => {
    workspace.state.failing.add('deletions.read');
    const problem = { status: 'cant-read', location: '/w/recovery' };
    expect(await review()).toMatchObject(problem);
    expect(await resume('')).toMatchObject(problem);
  });
});

it('treats an operation id as a UUID, in any capitals', async () => {
  const operation = toOperationId(uuid(1).toUpperCase());
  expect(await reviewDeletionUseCase(workspace.deps, { operationId: operation })).toEqual({
    status: 'nothing-to-review',
  });
});
