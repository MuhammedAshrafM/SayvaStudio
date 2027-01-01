import { beforeEach, describe, expect, it } from 'vitest';
import { toOperationId, toProjectId, type Project } from '@sayva/domain';
import {
  inMemoryWorkspace,
  language,
  project,
  SOURCE,
  uuid,
} from '../../test-support/in-memory-workspace.js';
import { deleteProjectUseCase, previewDeletionUseCase } from './delete-project.js';
import { duplicateProjectUseCase } from './duplicate-project.js';
import { toEntryLabel } from './entry-label.js';
import { dismissCopyUseCase, keepCopyUseCase, viewFindingsUseCase } from './project-findings.js';

let workspace: ReturnType<typeof inMemoryWorkspace>;
beforeEach(() => {
  workspace = inMemoryWorkspace();
});

const findings = () => viewFindingsUseCase(workspace.deps);
const duplicate = (id: string = SOURCE) =>
  duplicateProjectUseCase(workspace.deps, {
    id,
    name: 'Copy',
    copyToken: workspace.token(),
    operationId: workspace.newOperation(),
  });
const operation = () => [...workspace.records.keys()][0]!;

/** A copy that opens as a Project, and isn't what its record describes. */
async function changedCopy() {
  workspace.state.publishFault = 'changed-at-once';
  await duplicate();
  workspace.state.publishFault = null;
  const [copy] = workspace.copies();
  workspace.store(project(copy!, 'Edited by hand'));
  return copy!;
}

describe('what needs attention', () => {
  it('is nothing in an ordinary workspace, or after an ordinary Duplicate', async () => {
    expect(await findings()).toEqual([]);
    await duplicate();
    expect(await findings()).toEqual([]);
  });

  it('is a copy whose outcome is unknown', async () => {
    workspace.state.publishFault = 'reported-and-vanished';
    await duplicate();
    expect(await findings()).toEqual([
      { kind: 'uncertain-copy', operationId: operation(), name: 'Copy', dismissed: false },
    ]);
  });

  it('is a copy that changed, which can be kept only if it opens', async () => {
    const copy = await changedCopy();
    const finding = { kind: 'changed-copy', operationId: operation(), name: 'Edited by hand' };
    expect(await findings()).toEqual([{ ...finding, canKeep: true }]);
    workspace.files.set(copy, { content: '{', project: null });
    expect(await findings()).toEqual([{ ...finding, name: 'Copy', canKeep: false }]);
  });

  it('is every unidentified record and every link, by a label', async () => {
    workspace.state.unidentified = ['notes.txt'];
    workspace.state.links = ['shortcut'];
    expect(await findings()).toEqual([
      { kind: 'unidentified-record', entry: { displayText: 'notes.txt' } },
      { kind: 'linked-entry', entry: { displayText: 'shortcut' } },
    ]);
  });

  it('is a deletion that stopped part of the way, by the name of its Project — P7', async () => {
    workspace.storeLanguage(language(1));
    workspace.storeLanguage(language(2));
    const preview = await previewDeletionUseCase(workspace.deps, { id: SOURCE });
    if (preview.status !== 'ready') throw new Error(preview.status);
    workspace.state.removalStopsAfter = 1;
    await deleteProjectUseCase(workspace.deps, { id: SOURCE, ...preview });
    workspace.restart();

    const [operationId] = workspace.deletions.keys();
    const finding = {
      kind: 'unfinished-deletion',
      operationId,
      name: 'ArSL Curriculum',
      projectId: SOURCE,
      languages: { gone: 1, of: 2 },
    };
    expect(await findings()).toEqual([finding]);
    // What is left can't be read, and then its record is damaged. Neither hides it.
    workspace.state.failing.add('contents');
    expect(await findings()).toEqual([{ ...finding, languages: null }]);
    workspace.state.failing.clear();
    workspace.deletions.get(operationId!)!.record = null;
    expect(await findings()).toEqual([{ ...finding, name: null, languages: null }]);
  });

  it('is what nobody recognises, listed up to a limit — T12', async () => {
    const names = Array.from({ length: 23 }, (_, n) => `file-${n}\u202E`);
    workspace.state.unclaimed = names.map((entry) => ({ entry, project: null }));
    const [finding, ...rest] = await findings();
    expect(rest).toEqual([]);
    expect(finding).toMatchObject({ kind: 'unclassified-files', more: 3, blocks: [] });
    expect(finding).toHaveProperty('entries.length', 20);
    expect(finding).toHaveProperty('entries.0', { displayText: 'file-0\uFFFD' });
  });

  it("leaves out files of an operation that it already names, and no one else's", async () => {
    workspace.state.publishFault = 'reported-and-vanished';
    await duplicate();
    const copy = [...workspace.records.values()][0]!.copy;
    const deleted = toProjectId(uuid(77));
    const operationId = toOperationId(uuid(78));
    workspace.store(project(deleted, 'Half deleted'));
    workspace.deletions.set(operationId, {
      operation: operationId,
      project: deleted,
      record: null,
      outcomes: [],
    });
    workspace.state.unclaimed = [
      { entry: 'of the copy', project: copy },
      { entry: 'of the deletion', project: deleted },
      { entry: 'of the source', project: toProjectId(SOURCE) },
    ];
    expect(await findings()).toEqual([
      { kind: 'unfinished-deletion', operationId, name: null, projectId: deleted, languages: null },
      expect.objectContaining({ kind: 'uncertain-copy' }),
      {
        kind: 'unclassified-files',
        entries: [{ displayText: 'of the source' }],
        more: 0,
        blocks: ['ArSL Curriculum'],
      },
    ]);
  });

  it('is said even when the records can not be read', async () => {
    workspace.state.failing.add('journal.read');
    workspace.state.links = ['recovery'];
    expect(await findings()).toEqual([
      { kind: 'recovery-unreadable', traceId: 'trace-1', location: '/w/recovery' },
      { kind: 'linked-entry', entry: { displayText: 'recovery' } },
    ]);
  });

  it('writes nothing, even when it finds out how a copy ended — AD-07', async () => {
    workspace.state.failing.add('journal.conclude');
    await duplicate();
    workspace.state.failing.clear();
    workspace.restart();
    const before = workspace.events.length;
    expect(await findings()).toEqual([]);
    expect(workspace.events.slice(before)).toEqual([]);
    expect(workspace.deps.ledger.lastEvent).toBe(0);
  });
});

describe('keeping a changed copy — WL-16', () => {
  const keep = (operationId: string) => keepCopyUseCase(workspace.deps, { operationId });

  it('counts it as published, once, and frees it to be copied', async () => {
    const copy = await changedCopy();
    expect(await duplicate(copy)).toMatchObject({ reason: 'unsettled-source' });

    expect(await keep(operation())).toEqual({ status: 'kept' });
    expect(await keep(operation())).toEqual({ status: 'nothing-to-keep' });
    expect(workspace.records.get(operation())?.outcomes).toEqual(['kept']);
    expect(workspace.deps.ledger.lastEvent).toBe(1);
    expect(await findings()).toEqual([]);
    expect(await duplicate(copy)).toMatchObject({ status: 'duplicated' });
  });

  it('refuses a file that does not open, a copy that is only uncertain, and an unknown one', async () => {
    const copy = await changedCopy();
    workspace.files.set(copy, { content: '{', project: null });
    expect(await keep(operation())).toEqual({ status: 'nothing-to-keep' });
    workspace.files.delete(copy);
    expect(await keep(operation())).toEqual({ status: 'nothing-to-keep' });
    expect(await keep('not-a-uuid')).toEqual({ status: 'nothing-to-keep' });
    expect(workspace.records.get(operation())?.outcomes).toEqual([]);
  });

  it('reports a failure to write it down, and counts nothing', async () => {
    await changedCopy();
    workspace.state.failing.add('journal.conclude');
    expect(await keep(operation())).toMatchObject({
      status: 'keep-failed',
      location: '/w/recovery',
    });
    expect(workspace.deps.ledger.lastEvent).toBe(0);
  });
});

describe('dismissing the notice of an uncertain copy — WL-24', () => {
  const dismiss = (operationId: string) => dismissCopyUseCase(workspace.deps, { operationId });
  /** Its record, and the Project that was written and vanished. */
  const uncertainCopy = async () => {
    const written: Project[] = [];
    const { publisher } = workspace.deps;
    const { publish } = publisher;
    publisher.publish = (id, copy, isStillWanted) => {
      written.push(copy.project);
      return publish(id, copy, isStillWanted);
    };
    workspace.state.publishFault = 'reported-and-vanished';
    await duplicate();
    workspace.state.publishFault = null;
    return { ...[...workspace.records.values()][0]!, written: written[0]! };
  };

  it('hides the notice, and decides nothing about the copy — V3', async () => {
    const { record } = await uncertainCopy();
    expect(await dismiss(operation())).toEqual({ status: 'dismissed' });

    for (const restart of [false, true]) {
      if (restart) workspace.restart();
      expect(await findings()).toEqual([
        { kind: 'uncertain-copy', operationId: operation(), name: 'Copy', dismissed: true },
      ]);
      // The record stays, without an outcome, and it is no Copy Event.
      expect(workspace.records.get(operation())).toMatchObject({ record, outcomes: [] });
      expect(workspace.deps.ledger.lastEvent).toBe(0);
      // Studio still asks before that Project is copied again.
      expect(await duplicate()).toMatchObject({
        status: 'confirm',
        mayExist: [{ name: 'Copy' }],
      });
    }
  });

  it('can be repeated', async () => {
    await uncertainCopy();
    await dismiss(operation());
    expect(await dismiss(operation())).toEqual({ status: 'dismissed' });
  });

  it('gives way to evidence that arrives later', async () => {
    const { copy, written } = await uncertainCopy();
    await dismiss(operation());
    // The copy is there after all, and somebody changed it: another notice.
    workspace.store(project(copy, 'Edited by hand'));
    expect(await findings()).toMatchObject([{ kind: 'changed-copy', name: 'Edited by hand' }]);
    expect(await dismiss(operation())).toEqual({ status: 'nothing-to-dismiss' });
    // Or it is exactly what was recorded: it is confirmed, as always.
    workspace.store(written);
    expect(await findings()).toEqual([]);
    expect(await dismiss(operation())).toEqual({ status: 'nothing-to-dismiss' });
    expect(workspace.records.get(operation())?.outcomes).toEqual(['published']);
  });

  it('is only for a copy that is uncertain now', async () => {
    await changedCopy();
    expect(await dismiss(operation())).toEqual({ status: 'nothing-to-dismiss' });
    expect(await dismiss('not-a-uuid')).toEqual({ status: 'nothing-to-dismiss' });
    expect(await dismiss(uuid(99))).toEqual({ status: 'nothing-to-dismiss' });
    expect(workspace.events).not.toContain('dismiss');
  });

  it('reports a failure to write it down, and hides nothing', async () => {
    await uncertainCopy();
    workspace.state.failing.add('journal.dismiss');
    expect(await dismiss(operation())).toMatchObject({
      status: 'dismiss-failed',
      location: '/w/recovery',
    });
    expect(await findings()).toMatchObject([{ kind: 'uncertain-copy', dismissed: false }]);
  });
});

describe('an entry label', () => {
  it('shows what could hide or reorder text, and is short', () => {
    expect(toEntryLabel('a\u202Eb\nc\u0000d').displayText).toBe('a\uFFFDb\uFFFDc\uFFFDd');
    expect([...toEntryLabel('😀'.repeat(500)).displayText]).toHaveLength(120);
    expect(toEntryLabel('مشروع é').displayText).toBe('مشروع é');
  });
});
