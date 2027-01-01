import { beforeEach, describe, expect, it } from 'vitest';
import {
  CURRENT_PROJECT_SCHEMA_VERSION,
  DomainError,
  ProjectFileFailure,
  type CopyOutcome,
  type OperationId,
} from '@sayva/domain';
import {
  inMemoryWorkspace,
  language,
  project,
  SOURCE,
  uuid,
  type PublishFault,
} from '../../test-support/in-memory-workspace.js';
import { deleteProjectUseCase, previewDeletionUseCase } from './delete-project.js';
import { confirmDuplicateUseCase, duplicateProjectUseCase } from './duplicate-project.js';
import type { DuplicateProjectResult } from './project-models.js';

let workspace: ReturnType<typeof inMemoryWorkspace>;
beforeEach(() => {
  workspace = inMemoryWorkspace();
});

const duplicate = (
  over: { id?: string; name?: string; copyToken?: string; operationId?: string } = {},
): Promise<DuplicateProjectResult> =>
  duplicateProjectUseCase(workspace.deps, {
    id: SOURCE,
    name: 'Spring',
    copyToken: workspace.token(),
    operationId: workspace.newOperation(),
    ...over,
  });
/** Deletes a Project as the dialog does: it looks first, then confirms. */
const remove = async (id: string) => {
  const preview = await previewDeletionUseCase(workspace.deps, { id });
  if (preview.status !== 'ready') throw new Error(preview.status);
  return deleteProjectUseCase(workspace.deps, { id, ...preview });
};
const confirm = (operationId: string) => confirmDuplicateUseCase(workspace.deps, { operationId });

/** Narrows a result, and shows the whole of it when it is another one. */
function expectStatus<S extends DuplicateProjectResult['status']>(
  result: DuplicateProjectResult,
  status: S,
) {
  expect(result).toMatchObject({ status });
  return result as Extract<DuplicateProjectResult, { status: S }>;
}

const outcomes = () => [...workspace.records.values()].map((record) => record.outcomes);
const onlyOperation = () => [...workspace.records.keys()][0]!;

describe('Duplicate, as the Phase 2 closure defines it (D1–D10)', () => {
  it.each(['', '   '])('refuses the name %j before anything is read', async (name) => {
    expect(await duplicate({ name })).toEqual({ status: 'invalid-name' });
    expect(await duplicate({ name, id: 'not-a-uuid' })).toEqual({ status: 'invalid-name' });
    expect(workspace.events).toEqual([]);
    expect(workspace.traced).toEqual([]);
  });

  it.each(['not-a-uuid', '', '../../etc/passwd'])(
    'answers not-here for the id %j, before any read',
    async (id) => {
      expect(await duplicate({ id })).toEqual({ status: 'not-here' });
      expect(workspace.events).toEqual([]);
      expect(workspace.traced).toEqual([]);
    },
  );

  it('answers not-here for a source no file holds, untraced', async () => {
    workspace = inMemoryWorkspace([]);
    expect(await duplicate()).toEqual({ status: 'not-here' });
    expect(workspace.traced).toEqual([]);
  });

  it('answers cant-read for a damaged source, traced each time', async () => {
    workspace.files.set(SOURCE, { content: '{', project: null });
    expect(await duplicate()).toEqual({
      status: 'cant-read',
      traceId: 'trace-1',
      location: `/w/${SOURCE}.sayva`,
    });
    expect(await duplicate()).toMatchObject({ traceId: 'trace-2' });
  });

  it('makes a new Project with the tags, without the notes, at the current version', async () => {
    const before = workspace.files.get(SOURCE);
    const { project: copy } = expectStatus(await duplicate({ name: '  Spring  ' }), 'duplicated');

    expect(copy).toEqual({
      id: workspace.copies()[0],
      name: 'Spring',
      schemaVersion: CURRENT_PROJECT_SCHEMA_VERSION,
      state: 'Created',
      createdAt: '2026-12-27T12:00:00.000Z',
      updatedAt: '2026-12-27T12:00:00.000Z',
      tags: ['arsl', 'pilot'],
    });
    expect(copy.id).not.toBe(SOURCE);
    expect(workspace.files.get(SOURCE)).toBe(before);
    expect(workspace.copies()).toHaveLength(1);
  });

  it('rethrows a defect untraced', async () => {
    const broken = {
      ...workspace.deps,
      projects: { ...workspace.deps.projects, findById: () => Promise.reject(new Error('bug')) },
    };
    const request = {
      id: SOURCE,
      name: 'Spring',
      copyToken: workspace.token(),
      operationId: uuid(1),
    };
    await expect(duplicateProjectUseCase(broken, request)).rejects.toThrow('bug');
    const badIds = { ...workspace.deps, ids: { newId: () => 'not-a-uuid' } };
    await expect(duplicateProjectUseCase(badIds, request)).rejects.toBeInstanceOf(DomainError);
    expect(workspace.traced).toEqual([]);
  });
});

describe('the record comes first — WL-11', () => {
  it('writes the record, publishes, then writes the outcome', async () => {
    await duplicate();
    expect(workspace.events).toEqual(['read', 'record', 'publish', 'published']);
    const [record] = workspace.records.values();
    expect(record).toMatchObject({ source: SOURCE, copy: workspace.copies()[0] });
  });

  it('copies nothing when the record can not be written', async () => {
    workspace.state.failing.add('journal.begin');
    expect(await duplicate()).toMatchObject({ status: 'write-failed', location: '/w/recovery' });
    expect(workspace.events).not.toContain('publish');
    expect(workspace.copies()).toEqual([]);
  });

  it('still made the copy when only its outcome could not be written', async () => {
    workspace.state.failing.add('journal.conclude');
    expectStatus(await duplicate(), 'duplicated');
    expect(workspace.traced).toEqual([expect.any(ProjectFileFailure)]);

    // The next command writes it, and the copy is still one event.
    workspace.state.failing.clear();
    expectStatus(await duplicate(), 'duplicated');
    expect(outcomes()).toEqual([['published'], ['published']]);
    expect(workspace.deps.ledger.lastEvent).toBe(2);
  });
});

describe('what an error leaves behind — WL-12', () => {
  it.each<[PublishFault, DuplicateProjectResult['status'], string[]]>([
    ['before-preparing', 'write-failed', ['not-published']],
    ['before-publishing', 'write-failed', ['not-published']],
    ['reported-and-not-published', 'write-failed', ['not-published']],
    // The rename took effect although it reported an error.
    ['reported-but-published', 'duplicated', ['published']],
    // No file is there. That proves nothing.
    ['reported-and-vanished', 'uncertain', []],
    ['changed-at-once', 'uncertain', []],
  ])('%s is %s', async (fault, status, written) => {
    workspace.state.publishFault = fault;
    const result = expectStatus(await duplicate(), status);
    expect(outcomes()).toEqual([written]);
    expect(workspace.prepared.size).toBe(0);
    // Only where it is known that there is no copy, is anything said about what is left.
    if (status === 'write-failed') expect(result).toMatchObject({ leftovers: 'none' });
    else expect(result).not.toHaveProperty('leftovers');
  });

  it('clears a prepared copy only after its outcome is written', async () => {
    workspace.state.publishFault = 'before-publishing';
    await duplicate();
    expect(workspace.events.slice(-2)).toEqual(['not-published', 'clear']);
  });

  it('keeps a prepared copy while it is the only evidence', async () => {
    workspace.state.publishFault = 'before-publishing';
    workspace.state.failing.add('journal.conclude');
    expectStatus(await duplicate(), 'write-failed');
    expect(workspace.prepared.size).toBe(1);

    // After a restart that evidence settles it, and then it is cleared.
    workspace.restart();
    workspace.state.publishFault = null;
    workspace.state.failing.clear();
    expectStatus(await duplicate(), 'duplicated');
    expect(outcomes()).toEqual([['not-published'], ['published']]);
    expect(workspace.prepared.size).toBe(0);
  });

  it('leaves a prepared copy where nothing can be removed safely', async () => {
    workspace.state.publishFault = 'before-publishing';
    workspace.state.protection = 'platform';
    expectStatus(await duplicate(), 'write-failed');
    expect(workspace.prepared.size).toBe(1);
    expect(outcomes()).toEqual([['not-published']]);
  });
});

describe('what a failed attempt left behind, said at once — WL-25', () => {
  /** Fails once, with its prepared file still there. */
  async function failedWithAFile() {
    workspace.state.publishFault = 'before-publishing';
    workspace.state.protection = 'platform';
    const failed = expectStatus(await duplicate(), 'write-failed');
    workspace.state.publishFault = null;
    workspace.state.protection = null;
    return { failed, left: [...workspace.prepared] };
  }
  /** Cleans up after itself, so what is said next is about the attempt before it. */
  const failCleanly = async () => {
    workspace.state.publishFault = 'before-publishing';
    const failed = expectStatus(await duplicate(), 'write-failed');
    workspace.state.publishFault = null;
    return failed;
  };

  it('its files, where they could not be cleared', async () => {
    const { failed, left } = await failedWithAFile();
    expect(failed.leftovers).toBe('some');
    expect(left).toHaveLength(1);
  });

  it('that Studio can not tell, where it can not look, which is traced', async () => {
    workspace.state.failing.add('leftovers');
    expect((await failCleanly()).leftovers).toBe('unknown');
    expect(workspace.traced).toHaveLength(2);
  });

  it('a record that could not be written is a failed attempt, too', async () => {
    workspace.state.failing.add('journal.begin');
    expect(await duplicate()).toMatchObject({ status: 'write-failed', leftovers: 'none' });
    workspace.state.failing.add('leftovers');
    expect(await duplicate()).toMatchObject({ status: 'write-failed', leftovers: 'unknown' });
  });

  it('files of the attempt before it as well, when Retry fails and clears its own', async () => {
    const { left } = await failedWithAFile();
    expect((await failCleanly()).leftovers).toBe('some');
    expect([...workspace.prepared]).toEqual(left);

    // Somebody took them away. Now nothing is left of either.
    workspace.prepared.clear();
    expect((await failCleanly()).leftovers).toBe('none');
  });

  it.each([
    ['its own', 1],
    ['the one before it', 2],
  ])('that Studio can not tell, where it can not look for %s only', async (_which, failing) => {
    await failedWithAFile();
    workspace.prepared.clear();
    const { contents } = workspace.deps;
    const look = contents.holdsAnythingOf.bind(contents);
    let looks = 0;
    // The newest is looked at first. Nothing is left of either.
    contents.holdsAnythingOf = async (...which) => {
      looks += 1;
      if (looks === failing) throw new ProjectFileFailure('can not look', '/w');
      return look(...which);
    };
    expect((await failCleanly()).leftovers).toBe('unknown');
    expect(looks).toBe(2);
  });

  it('nothing about another Project', async () => {
    await failedWithAFile();
    const other = '7c9e6679-7425-40de-944b-e07fc1f90ae7';
    workspace.store(project(other, 'Other'));
    workspace.state.publishFault = 'before-publishing';
    expect(await duplicate({ id: other })).toMatchObject({ leftovers: 'none' });
  });

  it('Retry makes one copy, under names of its own, and leaves those files as they are', async () => {
    const { left } = await failedWithAFile();
    const { project: copy } = expectStatus(await duplicate(), 'duplicated');
    expect(workspace.copies()).toEqual([copy.id]);
    expect([...workspace.prepared]).toEqual(left);
    expect(left[0]![1].copy).not.toBe(copy.id);
    expect(outcomes()).toEqual([['not-published'], ['published']]);
  });

  describe('and again when Retry is refused, which replaces what was said', () => {
    it.each<[string, () => void, object]>([
      [
        'the Project can not be read',
        () => workspace.files.set(SOURCE, { content: '{', project: null }),
        { status: 'cant-read' },
      ],
      [
        'the records can not be read',
        () => workspace.state.failing.add('journal.read'),
        { status: 'blocked', reason: 'recovery-unreadable' },
      ],
      [
        'it has something Studio does not know',
        () => workspace.state.others.set(SOURCE, ['a folder']),
        { status: 'blocked', reason: 'owns-more' },
      ],
    ])('because %s', async (_why, change, refusal) => {
      change();
      // Nothing was tried yet, so there is nothing to say.
      const first = await duplicate();
      expect(first).toMatchObject(refusal);
      expect(first).not.toHaveProperty('leftovers');

      workspace = inMemoryWorkspace();
      await failedWithAFile();
      change();
      expect(await duplicate()).toMatchObject({ ...refusal, leftovers: 'some' });
    });

    it('but not when the Project is gone: then nothing was tried', async () => {
      await failedWithAFile();
      workspace.files.delete(SOURCE);
      expect(await duplicate()).toEqual({ status: 'not-here' });
    });
  });
});

describe('Copy Events — WL-13', () => {
  /** A copy that was published, and whose Studio stopped before it noted that. */
  async function interrupted() {
    workspace.state.failing.add('journal.conclude');
    await duplicate();
    workspace.state.failing.clear();
    workspace.restart();
  }

  it('counts a copy once, however often it is confirmed', async () => {
    await interrupted();
    const copyToken = workspace.token();
    for (let i = 0; i < 3; i++) expectStatus(await duplicate({ copyToken }), 'confirm');
    expect(workspace.deps.ledger.lastEvent).toBe(1);
    expect(outcomes()).toEqual([['published']]);
  });

  it('keeps the event when the copy is deleted', async () => {
    const copyToken = workspace.token();
    await duplicate();
    const [copy] = workspace.copies();
    await remove(copy!);
    expect(workspace.copies()).toEqual([]);

    // The page never saw that copy, so its deletion doesn't hide it.
    const asked = expectStatus(await duplicate({ copyToken }), 'confirm');
    expect(asked.copies).toEqual([{ name: 'Spring' }]);
    expect(outcomes()).toEqual([['published']]);
  });

  it('confirms a copy before deleting it, so that it stays confirmed', async () => {
    await interrupted();
    const [copy] = workspace.copies();
    expect(await remove(copy!)).toEqual({ status: 'deleted' });
    expect(outcomes()).toEqual([['published']]);
    expect(workspace.deps.ledger.lastEvent).toBe(1);
  });

  it('counts nothing for an operation that is unresolved', async () => {
    workspace.state.publishFault = 'reported-and-vanished';
    await duplicate();
    expect(workspace.deps.ledger.lastEvent).toBe(0);
  });
});

describe('a missing file never proves that nothing was published', () => {
  it('stays unresolved through a restart and every later check', async () => {
    workspace.state.publishFault = 'reported-and-vanished';
    await duplicate();
    workspace.state.publishFault = null;
    for (let i = 0; i < 2; i++) {
      workspace.restart();
      const asked = expectStatus(await duplicate(), 'confirm');
      expect(asked.mayExist).toEqual([{ name: 'Spring' }]);
      expect(outcomes()).toEqual([[]]);
    }
  });

  it('stays unresolved when its record says two opposite things', async () => {
    expectStatus(await duplicate(), 'duplicated');
    const operation = onlyOperation();
    const record = workspace.records.get(operation)!;
    workspace.records.set(operation, { ...record, outcomes: ['published', 'not-published'] });
    workspace.files.delete(record.copy);
    workspace.restart();
    expect(expectStatus(await duplicate(), 'confirm').mayExist).toEqual([{ name: 'Spring' }]);
  });

  it('is remembered when its record disappears while Studio runs', async () => {
    workspace.state.publishFault = 'reported-and-vanished';
    await duplicate();
    workspace.records.clear();
    workspace.state.publishFault = null;
    expect(expectStatus(await duplicate(), 'confirm').mayExist).toEqual([{ name: 'Spring' }]);
  });

  it('is remembered by its content when its record is damaged while Studio runs', async () => {
    workspace.state.publishFault = 'reported-and-vanished';
    await duplicate();
    const operation = onlyOperation();
    workspace.records.set(operation, { ...workspace.records.get(operation)!, record: null });
    workspace.state.publishFault = null;
    expect(expectStatus(await duplicate(), 'confirm').mayExist).toEqual([{ name: 'Spring' }]);
  });

  it('asks about a damaged record for its own source only', async () => {
    workspace.state.publishFault = 'reported-and-vanished';
    await duplicate();
    const operation = onlyOperation();
    workspace.records.set(operation, { ...workspace.records.get(operation)!, record: null });
    workspace.state.publishFault = null;
    workspace.restart();
    const other = '7c9e6679-7425-40de-944b-e07fc1f90ae7';
    workspace.store(project(other, 'Other'));

    expectStatus(await duplicate({ id: other }), 'duplicated');
    expect(expectStatus(await duplicate(), 'confirm').mayExist).toEqual([{ name: null }]);
  });
});

describe('the freshness token — WL-14', () => {
  it('asks nothing when the page has seen every copy', async () => {
    for (let i = 0; i < 3; i++) expectStatus(await duplicate(), 'duplicated');
  });

  it('asks when the reply to the first request was lost', async () => {
    const copyToken = workspace.token();
    expectStatus(await duplicate({ copyToken }), 'duplicated');
    const asked = expectStatus(await duplicate({ copyToken }), 'confirm');
    expect(asked).toMatchObject({ mayExist: [], copies: [{ name: 'Spring' }] });
    expect(workspace.copies()).toHaveLength(1);
  });

  it('asks nothing about copies of another Project', async () => {
    const other = '7c9e6679-7425-40de-944b-e07fc1f90ae7';
    workspace.store(project(other, 'Other'));
    const copyToken = workspace.token();
    await duplicate({ copyToken });
    expectStatus(await duplicate({ copyToken, id: other }), 'duplicated');
  });

  it.each([
    ['invented', () => '99'],
    ['empty', () => ''],
    ['with a raised number', () => workspace.token().replace('0', '9') + '~forged'],
    [
      'from an earlier run',
      () => {
        const old = workspace.token();
        workspace.restart();
        return old;
      },
    ],
  ])('refuses a token that is %s, and copies nothing', async (_, make) => {
    expect(await duplicate({ copyToken: make() })).toMatchObject({
      status: 'blocked',
      reason: 'stale-page',
      traceId: 'trace-1',
    });
    expect(workspace.copies()).toEqual([]);
  });
});

describe('the one-time confirmation — WL-15', () => {
  async function askedAbout(name = 'Second') {
    const copyToken = workspace.token();
    await duplicate({ copyToken });
    return expectStatus(await duplicate({ copyToken, name }), 'confirm');
  }

  it('makes the copy that was asked about, and answers a repeat with the same result', async () => {
    const { operationId } = await askedAbout();
    const first = await confirm(operationId);
    expect(expectStatus(first, 'duplicated').project.name).toBe('Second');
    for (let i = 0; i < 3; i++) expect(await confirm(operationId)).toEqual(first);
    expect(workspace.copies()).toHaveLength(2);
    expect(workspace.records.has(operationId as OperationId)).toBe(true);
  });

  it('answers a repeat after a restart from the record, without copying', async () => {
    const { operationId } = await askedAbout();
    const first = expectStatus(await confirm(operationId), 'duplicated');
    workspace.restart();
    expect(await confirm(operationId)).toEqual({ ...first, project: expect.anything() });
    expect(workspace.copies()).toHaveLength(2);
  });

  it('is used up although Studio failed while it was being answered', async () => {
    const { operationId } = await askedAbout();
    const { inspect } = workspace.deps.contents;
    const { publish } = workspace.deps.publisher;
    // A defect strikes after the copy is in place and before it is confirmed.
    workspace.deps.publisher.publish = async (...args) => {
      const attempt = await publish(...args);
      workspace.deps.contents.inspect = () => Promise.reject(new TypeError('a defect'));
      return attempt;
    };
    await expect(confirm(operationId)).rejects.toThrow(TypeError);
    workspace.deps.contents.inspect = inspect;
    workspace.deps.publisher.publish = publish;

    // The same operation gives the copy it had made, and never another (N1).
    const made = workspace.copies();
    const { project: found } = expectStatus(await confirm(operationId), 'duplicated');
    expect(made).toContain(found.id);
    expect(workspace.copies()).toEqual(made);
  });

  it('is dropped by a restart when it was not answered', async () => {
    const { operationId } = await askedAbout();
    workspace.restart();
    expect(await confirm(operationId)).toMatchObject({ reason: 'stale-question' });
    expect(workspace.copies()).toHaveLength(1);
  });

  it.each(['', 'not-a-uuid', '9c858901-8a57-4791-81fe-4c455b099bc9'])(
    'refuses the invented operation %j',
    async (operationId) => {
      expect(await confirm(operationId)).toMatchObject({
        status: 'blocked',
        reason: 'stale-question',
      });
      expect(workspace.copies()).toEqual([]);
    },
  );

  it('asks again when another copy was made since, and the old answer stays used', async () => {
    const { operationId } = await askedAbout();
    await duplicate({ name: 'Made meanwhile' });
    const again = expectStatus(await confirm(operationId), 'confirm');
    expect(again.copies).toEqual([{ name: 'Spring' }, { name: 'Made meanwhile' }]);
    expect(again.operationId).not.toBe(operationId);
    expect(workspace.copies()).toHaveLength(2);

    expect(await confirm(operationId)).toEqual(again);
    expectStatus(await confirm(again.operationId), 'duplicated');
    expect(workspace.copies()).toHaveLength(3);
  });

  it('settles nothing about the operation it was asked about', async () => {
    workspace.state.publishFault = 'reported-and-vanished';
    await duplicate();
    const uncertain = onlyOperation();
    workspace.state.publishFault = null;

    const { operationId } = expectStatus(await duplicate(), 'confirm');
    expectStatus(await confirm(operationId), 'duplicated');
    expect(workspace.records.get(uncertain)?.outcomes).toEqual([]);
    // So the next copy of the same source is asked about again.
    expectStatus(await duplicate(), 'confirm');
  });

  it('checks the source again', async () => {
    const { operationId } = await askedAbout();
    workspace.files.delete(SOURCE);
    expect(await confirm(operationId)).toEqual({ status: 'not-here' });
  });
});

describe('what blocks a Duplicate', () => {
  const blockedBy = async (reason: string) => {
    const before = workspace.files.size;
    expect(await duplicate()).toMatchObject({ status: 'blocked', reason, traceId: 'trace-1' });
    expect(workspace.files.size).toBe(before);
    expect(workspace.events).not.toContain('publish');
  };

  it('records that can not be read', async () => {
    workspace.state.failing.add('journal.read');
    await blockedBy('recovery-unreadable');
  });

  it('a record that can not be identified, for every Project', async () => {
    workspace.state.unidentified = ['notes.txt'];
    await blockedBy('unidentified-record');
  });

  it('anything the Project owns that this build can not copy', async () => {
    workspace.state.others.set(SOURCE, ['a folder']);
    await blockedBy('owns-more');
  });

  it.each(['platform', 'blocked'] as const)(
    'Languages, where none can be stored: %s — WL-17',
    async (reason) => {
      workspace.state.protection = reason;
      workspace.storeLanguage(language(1));
      await blockedBy('has-languages');
      workspace.languages.clear();
      expectStatus(await duplicate(), 'duplicated');
    },
  );

  it('a source that is partly deleted — WL-21', async () => {
    workspace.storeLanguage(language(1));
    workspace.state.removalStopsAfter = 1;
    expect(await remove(SOURCE)).toMatchObject({ status: 'unfinished' });
    expect(await duplicate()).toMatchObject({ status: 'blocked', reason: 'unfinished-deletion' });
    expect(workspace.copies()).toEqual([]);
  });

  it('deletion records that can not be read', async () => {
    workspace.state.failing.add('deletions.read');
    await blockedBy('recovery-unreadable');
  });

  it('a source that is itself a copy with an open question', async () => {
    workspace.state.publishFault = 'changed-at-once';
    await duplicate();
    workspace.state.publishFault = null;
    const [copy] = workspace.copies();
    // It opens as a Project again, but it isn't what was recorded.
    workspace.store(project(copy!, 'Edited by hand'));
    expect(await duplicate({ id: copy! })).toMatchObject({ reason: 'unsettled-source' });
  });
});

describe('one attempt, one copy — N1, WL-19', () => {
  const again = { name: 'Another name', copyToken: 'anything' };

  it('answers a repeat with the same copy, whatever else was sent', async () => {
    const operationId = workspace.newOperation();
    const first = await duplicate({ operationId });
    expect(expectStatus(first, 'duplicated').project.name).toBe('Spring');
    expect(await duplicate({ operationId, ...again })).toEqual(first);
    expect(workspace.copies()).toHaveLength(1);
  });

  it('still does after a restart, from the record', async () => {
    const operationId = workspace.newOperation();
    workspace.state.failing.add('journal.conclude');
    const first = expectStatus(await duplicate({ operationId }), 'duplicated');
    workspace.state.failing.clear();
    workspace.restart();
    const second = expectStatus(await duplicate({ operationId, ...again }), 'duplicated');
    expect(second.project).toEqual(first.project);
    expect(workspace.copies()).toHaveLength(1);
  });

  it('asks the same question again when its answer was lost', async () => {
    const copyToken = workspace.token();
    await duplicate({ copyToken });
    const operationId = workspace.newOperation();
    const asked = expectStatus(await duplicate({ copyToken, operationId }), 'confirm');
    expect(await duplicate({ copyToken, operationId })).toEqual(asked);
    expectStatus(await confirm(asked.operationId), 'duplicated');
    // The question was answered. Repeating the first request makes nothing more.
    expect(await duplicate({ copyToken, operationId })).toEqual(asked);
    expectStatus(await confirm(asked.operationId), 'duplicated');
    expect(workspace.copies()).toHaveLength(2);
  });

  it('stays uncertain, and never copies again to find out', async () => {
    const operationId = workspace.newOperation();
    workspace.state.publishFault = 'reported-and-vanished';
    expectStatus(await duplicate({ operationId }), 'uncertain');
    workspace.state.publishFault = null;
    workspace.restart();
    expectStatus(await duplicate({ operationId }), 'uncertain');
    expect(workspace.copies()).toEqual([]);
  });

  describe('after a restart, says no more than there is evidence for', () => {
    /** Duplicates, does something with it, restarts, and sends the same request again. */
    async function repeated(between: (operationId: OperationId) => unknown) {
      const operationId = workspace.newOperation();
      await duplicate({ operationId });
      workspace.state.publishFault = null;
      await between(onlyOperation());
      workspace.restart();
      const before = workspace.copies();
      const result = await duplicate({ operationId });
      // Whatever it says, it made nothing more.
      expect(workspace.copies()).toEqual(before);
      return result;
    }
    const outcomesAre = (...now: CopyOutcome[]) => {
      const [operation, record] = [...workspace.records][0]!;
      workspace.records.set(operation, { ...record, outcomes: now });
    };

    it('that nothing was copied, where that is recorded and no copy is there', async () => {
      workspace.state.publishFault = 'before-publishing';
      expect(await repeated(() => undefined)).toMatchObject({
        status: 'blocked',
        reason: 'made-nothing',
      });
      expect(outcomes()).toEqual([['not-published']]);
      expectStatus(await duplicate(), 'duplicated');
    });

    it.each<[string, string, (operation: OperationId) => unknown]>([
      ['the prepared file', 'left-files', () => undefined],
      [
        'a Language that was never finished',
        'left-files',
        (operation) => {
          workspace.prepared.clear();
          workspace.state.unfinished.add(operation);
        },
      ],
      [
        'something Studio can not look for',
        'may-have-left-files',
        () => workspace.state.failing.add('leftovers'),
      ],
    ])(
      'and not that nothing is left, where there may be %s — WL-25',
      async (_what, reason, left) => {
        workspace.state.publishFault = 'before-publishing';
        workspace.state.protection = 'platform';
        expect(await repeated(left)).toMatchObject({ status: 'blocked', reason });
      },
    );

    it.each<[string, () => unknown]>([
      ['was deleted since', () => remove(workspace.copies()[0]!)],
      ['was taken away by hand', () => workspace.files.delete(workspace.copies()[0]!)],
      [
        'was kept by its author, and is gone',
        () => {
          outcomesAre('kept');
          workspace.files.delete(workspace.copies()[0]!);
        },
      ],
      ['is there although the records say it was not made', () => outcomesAre('not-published')],
    ])('and claims neither, for a copy that %s', async (_what, between) => {
      expect(await repeated(between)).toMatchObject({
        status: 'blocked',
        reason: 'outcome-unknown',
      });
    });

    it('and stays uncertain while its records contradict each other', async () => {
      const contradicting = () => {
        outcomesAre('not-published', 'published');
        workspace.files.delete(workspace.copies()[0]!);
      };
      expectStatus(await repeated(contradicting), 'uncertain');
    });
  });

  it('is about one Project, and can be tried again when nothing was begun', async () => {
    const other = '7c9e6679-7425-40de-944b-e07fc1f90ae7';
    workspace.store(project(other, 'Other'));
    const operationId = workspace.newOperation();
    workspace.state.others.set(SOURCE, ['a folder']);
    expectStatus(await duplicate({ operationId }), 'blocked');
    workspace.state.others.clear();
    expectStatus(await duplicate({ operationId }), 'duplicated');

    for (const restart of [() => undefined, workspace.restart]) {
      restart();
      expect(await duplicate({ operationId, id: other })).toMatchObject({
        reason: 'outcome-unknown',
      });
    }
    expect(workspace.copies().filter((id) => id !== other)).toHaveLength(1);
  });

  it.each(['', 'not-a-uuid'])('refuses the invented attempt %j', async (operationId) => {
    expect(await duplicate({ operationId })).toMatchObject({ reason: 'stale-page' });
    expect(workspace.events).toEqual([]);
  });
});

describe('a Project with Languages — P8a, P8b, WL-18', () => {
  const drafted = language(1, { state: 'Draft' });
  const active = language(2);
  const archived = language(3, { state: 'Archived' });
  beforeEach(() => {
    for (const each of [drafted, active, archived]) workspace.storeLanguage(each);
  });

  it('copies every one, with new identities and everything else as it was', async () => {
    const before = [...workspace.languages.values()];
    const { project: copy } = expectStatus(await duplicate(), 'duplicated');
    const made = workspace.languagesOf(copy.id);

    expect(made).toHaveLength(3);
    for (const [index, original] of [drafted, active, archived].entries()) {
      const { id, projectId, metadata, createdIn, ...content } = made[index]!;
      expect(original).toMatchObject(content);
      expect(id).not.toBe(original.id);
      expect(projectId).toBe(copy.id);
      expect(createdIn).toBeNull();
      expect(metadata).toMatchObject({ tags: ['pilot'], notes: 'Reviewed.' });
      expect(metadata.createdAt).toEqual(new Date('2026-12-27T12:00:00.000Z'));
    }
    expect([...workspace.languages.values()].slice(0, 3)).toEqual(before);
    expect([...workspace.records.values()][0]?.record?.contents.languages).toHaveLength(3);
  });

  it('copies none when one can not be read — T4', async () => {
    const file = workspace.languages.get(active.id)!;
    workspace.languages.set(active.id, { ...file, language: null });
    expect(await duplicate()).toMatchObject({
      status: 'cant-read',
      location: `/w/${SOURCE}/languages/${active.id}.json`,
    });
    expect(workspace.records.size).toBe(0);
  });

  it('is not confirmed while a Language is missing', async () => {
    workspace.state.publishFault = 'published-without-languages';
    expectStatus(await duplicate(), 'uncertain');
    expect(outcomes()).toEqual([[]]);
    expect(workspace.deps.ledger.lastEvent).toBe(0);
  });

  it('is cleared as a whole when it was not published', async () => {
    workspace.state.publishFault = 'before-publishing';
    expectStatus(await duplicate(), 'write-failed');
    expect(workspace.languages.size).toBe(3);
    expect(workspace.prepared.size).toBe(0);
  });

  it('is cleared after a crash too, once that is known', async () => {
    workspace.state.publishFault = 'before-publishing';
    workspace.state.failing.add('journal.conclude');
    await duplicate();
    expect(workspace.languages.size).toBe(6);
    workspace.state.failing.clear();
    workspace.state.publishFault = null;
    workspace.restart();
    expectStatus(await duplicate(), 'duplicated');
    // The source's three and the new copy's. The first copy's are gone.
    expect(workspace.languages.size).toBe(6);
    expect(workspace.prepared.size).toBe(0);
  });
});

describe('a source that changes meanwhile — N3, WL-20', () => {
  const edited = () => workspace.storeLanguage(language(1, { state: 'Archived' }));
  beforeEach(() => workspace.storeLanguage(language(1)));

  it.each<[string, () => void]>([
    ['a Language changed', edited],
    ['a Language was added', () => workspace.storeLanguage(language(2))],
    ['a Language is gone', () => workspace.languages.delete(uuid(1))],
    ['the Project changed', () => workspace.store(project(SOURCE, 'Renamed'))],
  ])('stops and asks before copying the new content: %s', async (_what, change) => {
    workspace.state.whilePublishing = () => {
      workspace.state.whilePublishing = null;
      change();
    };
    const asked = expectStatus(await duplicate(), 'confirm');
    expect(asked).toMatchObject({
      sourceChanged: true,
      leftovers: 'none',
      mayExist: [],
      copies: [],
    });
    expect(workspace.copies()).toEqual([]);
    expect(outcomes()).toEqual([['not-published']]);
    expect(workspace.prepared.size).toBe(0);

    const { project: copy } = expectStatus(await confirm(asked.operationId), 'duplicated');
    const states = (id: string) => workspace.languagesOf(id).map(({ state }) => state);
    expect(states(copy.id)).toEqual(states(SOURCE));
    expect(workspace.copies()).toHaveLength(1);
  });

  it('asks again when it changed between the question and the answer', async () => {
    const copyToken = workspace.token();
    await duplicate({ copyToken });
    const asked = expectStatus(await duplicate({ copyToken }), 'confirm');
    expect(asked.sourceChanged).toBe(false);
    edited();
    const again = expectStatus(await confirm(asked.operationId), 'confirm');
    expect(again).toMatchObject({ sourceChanged: true, copies: [{ name: 'Spring' }] });
    expectStatus(await confirm(again.operationId), 'duplicated');
    expect(workspace.copies()).toHaveLength(2);
  });

  describe('and what the attempt left behind — WL-25', () => {
    const changesOnce = () => {
      workspace.state.whilePublishing = () => {
        workspace.state.whilePublishing = null;
        edited();
      };
    };
    const attempt = async () => {
      changesOnce();
      return expectStatus(await duplicate(), 'confirm');
    };

    it('is there where nothing could be cleared', async () => {
      workspace.languages.clear();
      workspace.state.whilePublishing = () => workspace.store(project(SOURCE, 'Renamed'));
      workspace.state.protection = 'platform';
      expect(await duplicate()).toMatchObject({ sourceChanged: true, leftovers: 'some' });
      expect(workspace.prepared.size).toBe(1);
    });

    it('may be there where Studio can not look, and that is traced', async () => {
      workspace.state.failing.add('leftovers');
      expect(await attempt()).toMatchObject({ leftovers: 'unknown' });
      expect(workspace.traced).toEqual([expect.any(ProjectFileFailure)]);
    });

    it('is looked for after the last clearing, which may still help', async () => {
      const { journal } = workspace.deps;
      const conclude = journal.conclude.bind(journal);
      // Writing the outcome down fails once, so the first clearing is left out.
      journal.conclude = async () => {
        journal.conclude = conclude;
        throw new ProjectFileFailure('failed once', '/w/recovery');
      };
      expect(await attempt()).toMatchObject({ leftovers: 'none' });
      expect(workspace.prepared.size).toBe(0);
    });

    it('isn’t forgotten when the project changes once more', async () => {
      const { remover } = workspace.deps;
      const clear = remover.clearUnpublished.bind(remover);
      // Another program holds the first attempt's files.
      remover.clearUnpublished = () => Promise.resolve('in-use');
      const first = await attempt();
      expect(first.leftovers).toBe('some');
      remover.clearUnpublished = clear;
      // Nothing was written for this answer. The first attempt's files are still there.
      workspace.store(project(SOURCE, 'Renamed'));
      const second = expectStatus(await confirm(first.operationId), 'confirm');
      expect(second).toMatchObject({ sourceChanged: true, leftovers: 'some' });
      // This one is cleared, and says nothing about the first.
      workspace.state.whilePublishing = () => {
        workspace.state.whilePublishing = null;
        workspace.store(project(SOURCE, 'Again'));
      };
      const third = expectStatus(await confirm(second.operationId), 'confirm');
      expect(third).toMatchObject({ sourceChanged: true, leftovers: 'some' });
      expectStatus(await confirm(third.operationId), 'duplicated');
    });
  });

  it('says so when it can not be read any more, and what is left', async () => {
    workspace.state.whilePublishing = () => {
      workspace.files.set(SOURCE, { content: '{', project: null });
    };
    const cantRead = { status: 'cant-read', location: `/w/${SOURCE}.sayva` };
    expect(await duplicate()).toMatchObject({ ...cantRead, leftovers: 'none' });
    expect(workspace.copies()).toEqual([]);
  });

  describe('and is gone', () => {
    beforeEach(() => {
      workspace.state.whilePublishing = () => {
        workspace.state.whilePublishing = null;
        workspace.files.delete(SOURCE);
      };
    });

    it('is not here, when nothing of the attempt is left', async () => {
      expect(await duplicate()).toEqual({ status: 'not-here' });
    });

    it.each([
      ['left-files', () => (workspace.deps.remover.clearUnpublished = async () => 'in-use')],
      ['may-have-left-files', () => workspace.state.failing.add('leftovers')],
    ] as const)('says %s first, before the drawer closes for that', async (reason, leave) => {
      leave();
      expect(await duplicate()).toMatchObject({ status: 'blocked', reason });
      workspace.state.failing.clear();
      expect(await duplicate()).toEqual({ status: 'not-here' });
    });
  });
});
