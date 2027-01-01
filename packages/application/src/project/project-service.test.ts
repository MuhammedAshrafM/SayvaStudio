import { beforeEach, describe, expect, it } from 'vitest';
import { ProjectFileFailure, toProjectId, WorkspaceUnavailable } from '@sayva/domain';
import {
  inMemoryWorkspace,
  language,
  project,
  SOURCE,
  uuid,
} from '../../test-support/in-memory-workspace.js';
import { createLanguageService } from '../language/language-service.js';
import { createWorkspaceQueue } from '../workspace/workspace-queue.js';
import type { ProjectWorkspaces } from '../workspace/turns.js';
import { createProjectService } from './project-service.js';

let workspace: ReturnType<typeof inMemoryWorkspace>;
let opened: ({ create: boolean } | undefined)[];

beforeEach(() => {
  workspace = inMemoryWorkspace();
  opened = [];
});

/** Both services over one workspace, as the app has them. */
function services(open?: ProjectWorkspaces['open']) {
  const queue = createWorkspaceQueue({ assertStillOwned: () => Promise.resolve() });
  const { ids, clock, tracer } = workspace.deps;
  const workspaces: ProjectWorkspaces = {
    open: (options) => {
      opened.push(options);
      return open ? open(options) : Promise.resolve({ queue, deps: workspace.deps });
    },
    protection: () => Promise.resolve(workspace.state.protection),
  };
  return {
    projects: createProjectService({ workspaces, ids, clock, tracer }),
    languages: createLanguageService({ workspaces, tracer }),
  };
}
const service = (open?: ProjectWorkspaces['open']) => services(open).projects;
const duplicateRequest = (copyToken: string, name = 'Copy') => ({
  id: SOURCE,
  name,
  copyToken,
  operationId: workspace.newOperation(),
});

const everything = (projects: ReturnType<typeof service>) => ({
  picker: () => projects.viewProjectPicker(),
  open: () => projects.openProject({ id: SOURCE }),
  duplicate: () => projects.duplicateProject(duplicateRequest('')),
  confirm: () => projects.confirmDuplicate({ operationId: SOURCE }),
  keep: () => projects.keepCopy({ operationId: SOURCE }),
  dismiss: () => projects.dismissCopy({ operationId: SOURCE }),
  preview: () => projects.previewDeletion({ id: SOURCE }),
  delete: () => projects.deleteProject({ id: SOURCE, confirmation: '' }),
  review: () => projects.reviewDeletion({ operationId: SOURCE }),
  resume: () => projects.resumeDeletion({ operationId: SOURCE, confirmation: '' }),
  create: () => projects.createProject({ name: 'New' }),
});

const ofLanguages = (languages: ReturnType<typeof services>['languages']) => {
  const one = { projectId: SOURCE, languageId: uuid(1) };
  const operationId = workspace.newOperation();
  return {
    list: () => languages.listLanguages(one),
    get: () => languages.getLanguage(one),
    create: () =>
      languages.createLanguage({
        projectId: SOURCE,
        operationId,
        code: 'new',
        name: 'New',
        baseLocale: 'en',
        otherLocales: [],
      }),
    update: () => languages.updateLanguage({ ...one, code: { from: 'lang-1', to: 'other' } }),
    activate: () => languages.activateLanguage(one),
    archive: () => languages.archiveLanguage(one),
    restore: () => languages.restoreLanguage(one),
  };
};

describe('every request is one turn — WL-05', () => {
  it('never lets two requests overlap, whatever they are', async () => {
    let running = 0;
    let most = 0;
    const { findById, findAll, save } = workspace.deps.projects;
    const counted = <A extends unknown[], R>(work: (...args: A) => Promise<R>) => {
      return async (...args: A) => {
        most = Math.max(most, ++running);
        await new Promise((resolve) => setTimeout(resolve, 1));
        try {
          return await work(...args);
        } finally {
          running -= 1;
        }
      };
    };
    workspace.deps.projects = {
      findById: counted(findById),
      findAll: counted(findAll),
      save: counted(save),
    };
    const { findAllByProject, save: saveLanguage } = workspace.deps.languages;
    workspace.deps.languages.findAllByProject = counted(findAllByProject);
    workspace.deps.languages.save = counted(saveLanguage);
    workspace.storeLanguage(language(1));
    const both = services();
    const requests = [
      ...Object.values(ofLanguages(both.languages)),
      ...Object.values(everything(both.projects)),
    ];
    await Promise.all([...requests, ...requests].map((run) => run()));
    expect(most).toBe(1);
  });

  it('gives two Duplicates of one page one copy and one question', async () => {
    const projects = service();
    const { copyToken } = await projects.viewProjectPicker();
    const results = await Promise.all([
      projects.duplicateProject(duplicateRequest(copyToken!)),
      projects.duplicateProject(duplicateRequest(copyToken!)),
    ]);
    expect(results.map(({ status }) => status)).toEqual(['duplicated', 'confirm']);
    expect(workspace.copies()).toHaveLength(1);
  });

  it('gives one attempt that is sent twice at once one copy, and both the same answer', async () => {
    const projects = service();
    const { copyToken } = await projects.viewProjectPicker();
    const request = duplicateRequest(copyToken!);
    const [first, second] = await Promise.all([
      projects.duplicateProject(request),
      projects.duplicateProject({ ...request, name: 'Another name' }),
    ]);
    expect(first).toMatchObject({ status: 'duplicated' });
    expect(second).toEqual(first);
    expect(workspace.copies()).toHaveLength(1);
  });

  it('gives a new Language one file when it is sent twice at once — N4', async () => {
    const { create } = ofLanguages(services().languages);
    const [first, second] = await Promise.all([create(), create()]);
    expect(first).toMatchObject({ status: 'created' });
    expect(second).toEqual(first);
    expect(workspace.languages.size).toBe(1);
  });

  it('makes one copy when the same answer is sent twice at once', async () => {
    const projects = service();
    const { copyToken } = await projects.viewProjectPicker();
    await projects.duplicateProject(duplicateRequest(copyToken!));
    const asked = await projects.duplicateProject(duplicateRequest(copyToken!));
    if (asked.status !== 'confirm') throw new Error(asked.status);
    const [first, second] = await Promise.all([
      projects.confirmDuplicate(asked),
      projects.confirmDuplicate(asked),
    ]);
    expect(first).toMatchObject({ status: 'duplicated' });
    expect(second).toEqual(first);
    expect(workspace.copies()).toHaveLength(2);
  });
});

describe('the Picker, read in one turn', () => {
  it('carries the list, the findings, the token and whether deleting is possible', async () => {
    workspace.state.links = ['shortcut'];
    workspace.state.protection = 'platform';
    const view = await service().viewProjectPicker();
    expect(view).toEqual({
      list: { status: 'listed', projects: [expect.objectContaining({ id: SOURCE })] },
      findings: [{ kind: 'linked-entry', entry: { displayText: 'shortcut' } }],
      copyToken: workspace.token(),
      deletionUnavailable: 'platform',
      notDuplicable: [],
      writingUnavailable: 'platform',
    });
    expect(JSON.parse(JSON.stringify(view))).toEqual(view);
  });

  it('names the Projects that can not be duplicated, before anybody tries — WL-17', async () => {
    const [without, damaged] = [uuid(50), uuid(51)];
    workspace.store(project(without, 'Without Languages'));
    workspace.store(project(damaged, 'With one that can not be read'));
    workspace.storeLanguage(language(1));
    workspace.storeLanguage(language(2, { projectId: toProjectId(damaged) }));
    workspace.languages.set(uuid(2), { ...workspace.languages.get(uuid(2))!, language: null });
    expect((await service().viewProjectPicker()).notDuplicable).toEqual([]);
    workspace.state.protection = 'platform';
    const { list, notDuplicable } = await service().viewProjectPicker();
    expect(list).toMatchObject({ projects: { length: 3 } });
    expect(notDuplicable).toEqual([SOURCE]);
  });

  it('says what keeps a Project from being made, before anybody tries', async () => {
    const inUse = () => Promise.reject(new WorkspaceUnavailable('in-use', 'w'));
    const damaged = () => Promise.reject(new ProjectFileFailure('no', 'w'));
    const missing = () => Promise.resolve(null);
    const why = async (open?: ProjectWorkspaces['open']) => {
      const { list, writingUnavailable } = await service(open).viewProjectPicker();
      return [list.status, writingUnavailable];
    };
    expect(await why()).toEqual(['listed', null]);
    expect(await why(missing)).toEqual(['first-run', null]);
    expect(await why(inUse)).toEqual(['unavailable', 'workspace']);
    expect(await why(damaged)).toEqual(['error', 'workspace']);

    workspace.state.protection = 'blocked';
    expect(await why()).toEqual(['listed', 'component']);
    expect(await why(missing)).toEqual(['first-run', 'component']);
    expect(await why(inUse)).toEqual(['unavailable', 'component']);

    // What is wrong with the folder comes first here: it has to be put right anyway.
    workspace.state.protection = 'platform';
    expect(await why()).toEqual(['listed', 'platform']);
    expect(await why(missing)).toEqual(['first-run', 'platform']);
    expect(await why(inUse)).toEqual(['unavailable', 'workspace']);
    expect(await why(damaged)).toEqual(['error', 'workspace']);
  });

  it('still says what needs attention when the list can not be read', async () => {
    workspace.deps.projects.findAll = () => Promise.reject(new ProjectFileFailure('no', '/w/x'));
    workspace.state.unidentified = ['notes.txt'];
    const view = await service().viewProjectPicker();
    expect(view.list).toMatchObject({ status: 'error', location: '/w/x' });
    expect(view.writingUnavailable).toBe('workspace');
    expect(view.findings).toHaveLength(1);
  });
});

describe('a new Project whose name is taken by another file — T21', () => {
  it('is refused, and what is there stays as it is', async () => {
    const taken = uuid(60);
    const theirs = { content: 'theirs', project: null };
    workspace.deps.ids.newId = () => taken;
    const { save } = workspace.deps.projects;
    // It comes in the last moment, when nothing could look for it any more.
    workspace.deps.projects.save = (saved, previous) => {
      workspace.files.set(taken, theirs);
      return save(saved, previous);
    };
    expect(await service().createProject({ name: 'New' })).toEqual({
      status: 'write-failed',
      traceId: 'trace-1',
      location: `/w/${taken}.sayva`,
    });
    expect(workspace.files.get(taken)).toBe(theirs);
  });
});

describe('a system that can not keep another program’s file safe — T21', () => {
  /** Everything that is stored, to the last character. */
  const stored = () =>
    JSON.stringify(
      [workspace.files, workspace.languages, workspace.records, workspace.deletions].map((map) => [
        ...map,
      ]),
    );

  beforeEach(() => {
    workspace.storeLanguage(language(1));
    workspace.state.protection = 'platform';
  });

  it('refuses whatever would store something, before it even asks for the folder', async () => {
    const projects = service();
    const { copyToken } = await projects.viewProjectPicker();
    opened = [];
    workspace.events.length = 0;
    const before = stored();

    const refused = { status: 'unsafe-here', traceId: expect.any(String) };
    const blocked = { status: 'blocked', reason: 'unsafe-here', location: null };
    expect(await projects.createProject({ name: 'New' })).toEqual(refused);
    expect(await projects.duplicateProject(duplicateRequest(copyToken!))).toMatchObject(blocked);
    expect(await projects.confirmDuplicate({ operationId: SOURCE })).toMatchObject(blocked);
    expect(await projects.keepCopy({ operationId: SOURCE })).toEqual(refused);
    expect(await projects.dismissCopy({ operationId: SOURCE })).toEqual(refused);

    expect(opened).toEqual([]);
    expect(workspace.events).toEqual([]);
    expect(stored()).toBe(before);
    expect(workspace.traced).toHaveLength(5);
  });

  it('adds to no record that is open, whatever is asked, and still shows them', async () => {
    workspace.state.protection = null;
    const [vanished, changed, unnoted, stopped] = [50, 51, 52, 53].map(uuid);
    for (const id of [vanished!, changed!, unnoted!, stopped!]) workspace.store(project(id, id));
    workspace.storeLanguage(language(2, { projectId: toProjectId(stopped!) }));
    const earlier = service();
    const duplicate = async (id: string) => {
      const { copyToken } = await earlier.viewProjectPicker();
      await earlier.duplicateProject({ ...duplicateRequest(copyToken!), id });
      return workspace.copies().at(-1)!;
    };
    // A deletion stopped part of the way.
    workspace.state.removalStopsAfter = 1;
    const preview = await earlier.previewDeletion({ id: stopped! });
    if (preview.status !== 'ready') throw new Error(preview.status);
    await earlier.deleteProject({ id: stopped!, ...preview });
    // Nobody can say what became of the first copy. Something changed the second. The third
    // is there, which isn't written down yet.
    workspace.state.publishFault = 'reported-and-vanished';
    await duplicate(vanished!);
    workspace.state.publishFault = null;
    workspace.state.failing.add('journal.conclude');
    workspace.store(project(await duplicate(changed!), 'Changed by hand'));
    await duplicate(unnoted!);
    workspace.state.failing.clear();

    workspace.state.protection = 'platform';
    workspace.restart();
    workspace.events.length = 0;
    const before = stored();
    const { projects, languages } = services();

    const { findings } = await projects.viewProjectPicker();
    expect(findings.map(({ kind }) => kind)).toEqual([
      'unfinished-deletion',
      'uncertain-copy',
      'changed-copy',
    ]);
    const [deletion, uncertain, keepable] = findings.map(
      (finding) => (finding as { operationId: string }).operationId,
    );
    const review = await projects.reviewDeletion({ operationId: deletion! });
    if (review.status !== 'ready') throw new Error(review.status);

    const unsafe = { status: 'unsafe-here' };
    expect(await projects.keepCopy({ operationId: keepable! })).toMatchObject(unsafe);
    expect(await projects.dismissCopy({ operationId: uncertain! })).toMatchObject(unsafe);
    const refusal = { status: 'refused', reason: 'unavailable' };
    expect(await projects.resumeDeletion({ operationId: deletion!, ...review })).toMatchObject(
      refusal,
    );
    expect(await projects.deleteProject({ id: SOURCE, confirmation: '' })).toMatchObject(refusal);
    const { list, get, ...commands } = ofLanguages(languages);
    expect(await list()).toMatchObject({ status: 'listed' });
    expect(await get()).toMatchObject({ status: 'found' });
    for (const command of Object.values(commands)) {
      expect(await command()).toMatchObject({ status: 'write-failed', location: SOURCE });
    }

    expect(new Set(workspace.events)).toEqual(new Set(['read']));
    expect(stored()).toBe(before);
    expect((await projects.viewProjectPicker()).findings).toEqual(findings);
  });

  it('still says first what is wrong with the name, and still opens a Project', async () => {
    const projects = service();
    expect(await projects.createProject({ name: ' ' })).toEqual({ status: 'invalid-name' });
    expect(await projects.duplicateProject(duplicateRequest('', ' '))).toEqual({
      status: 'invalid-name',
    });
    expect(await projects.openProject({ id: SOURCE })).toMatchObject({ status: 'opened' });
  });
});

describe('a Project file that can not be read — T29', () => {
  const damaged = uuid(70);
  beforeEach(() => {
    workspace.files.set(damaged, { content: '{', project: null });
  });

  it('is a notice of its own, beside the other Projects and every other finding', async () => {
    workspace.state.links = ['shortcut'];
    const view = await service().viewProjectPicker();
    expect(view.list).toMatchObject({ status: 'listed', projects: [{ id: SOURCE }] });
    expect(view.findings).toEqual([
      {
        kind: 'unreadable-project',
        entry: { displayText: `${damaged}.sayva` },
        projectId: damaged,
        traceId: 'trace-1',
      },
      { kind: 'linked-entry', entry: { displayText: 'shortcut' } },
    ]);
    expect(JSON.parse(JSON.stringify(view))).toEqual(view);
  });

  it('is changed and removed by nobody, and keeps nobody else from working', async () => {
    const projects = service();
    await projects.viewProjectPicker();
    expect(await projects.openProject({ id: damaged })).toMatchObject({ status: 'cant-read' });
    expect(await projects.previewDeletion({ id: damaged })).toMatchObject({ status: 'cant-read' });
    const { copyToken } = await projects.viewProjectPicker();
    expect(await projects.duplicateProject(duplicateRequest(copyToken!))).toMatchObject({
      status: 'duplicated',
    });
    expect(workspace.files.get(damaged)).toEqual({ content: '{', project: null });
  });
});

describe('a Project that is partly deleted — WL-21', () => {
  beforeEach(async () => {
    workspace.storeLanguage(language(1));
    workspace.state.removalStopsAfter = 1;
    const projects = service();
    const preview = await projects.previewDeletion({ id: SOURCE });
    if (preview.status !== 'ready') throw new Error(preview.status);
    expect(await projects.deleteProject({ id: SOURCE, ...preview })).toMatchObject({
      status: 'unfinished',
    });
  });

  it('is not opened, and its Languages are neither shown nor changed', async () => {
    const both = services();
    const unfinished = { status: 'unfinished-deletion', traceId: expect.any(String) };
    expect(await both.projects.openProject({ id: SOURCE })).toEqual(unfinished);
    for (const request of Object.values(ofLanguages(both.languages))) {
      expect(await request()).toEqual(unfinished);
    }
    expect(workspace.events).not.toContain('write-language');
  });

  it('opens when the records can not be read, because opening changes nothing', async () => {
    workspace.state.failing.add('deletions.read');
    const both = services();
    expect(await both.projects.openProject({ id: SOURCE })).toMatchObject({ status: 'opened' });
    expect(await ofLanguages(both.languages).list()).toMatchObject({
      status: 'cant-read',
      location: '/w/recovery',
    });
  });
});

describe('a workspace that is not there', () => {
  it('is the first run, holds nothing, and is made only by Create', async () => {
    const none = services(() => Promise.resolve(null));
    const requests = everything(none.projects);
    expect((await requests.picker()).list).toEqual({ status: 'first-run' });
    expect(await requests.open()).toEqual({ status: 'not-here' });
    expect(await requests.duplicate()).toEqual({ status: 'not-here' });
    expect(await requests.delete()).toEqual({ status: 'not-here' });
    expect(await requests.keep()).toEqual({ status: 'nothing-to-keep' });
    expect(await requests.dismiss()).toEqual({ status: 'nothing-to-dismiss' });
    expect(await requests.preview()).toEqual({ status: 'not-here' });
    expect(await requests.review()).toEqual({ status: 'nothing-to-review' });
    expect(await requests.resume()).toEqual({ status: 'nothing-to-review' });
    for (const request of Object.values(ofLanguages(none.languages))) {
      expect(await request()).toEqual({ status: 'not-here', missing: 'project' });
    }
    expect(opened).toEqual(Array.from({ length: 16 }, () => undefined));
  });

  it('is asked for by Create only once the name is accepted', async () => {
    const projects = service();
    expect(await projects.createProject({ name: ' ' })).toEqual({ status: 'invalid-name' });
    expect(await projects.duplicateProject(duplicateRequest('', ' '))).toEqual({
      status: 'invalid-name',
    });
    expect(opened).toEqual([]);
    expect(await projects.createProject({ name: 'New' })).toMatchObject({ status: 'created' });
    expect(opened).toEqual([{ create: true }]);
  });
});

describe('a workspace Studio can not use', () => {
  it.each(['in-use', 'unsupported-place', 'synced', 'replaced'] as const)(
    'answers every request with the reason %s, and reads nothing',
    async (reason) => {
      const refuse = () => Promise.reject(new WorkspaceUnavailable(reason, '/w'));
      const both = services(refuse);
      const { picker, ...requests } = everything(both.projects);
      const unavailable = { status: 'unavailable', reason, location: '/w' };
      expect(await picker()).toMatchObject({
        list: unavailable,
        findings: [],
        deletionUnavailable: null,
        notDuplicable: [],
      });
      const others = [...Object.values(requests), ...Object.values(ofLanguages(both.languages))];
      for (const request of others) {
        expect(await request()).toMatchObject({ ...unavailable, traceId: expect.any(String) });
      }
      expect(workspace.events).toEqual([]);
      expect(workspace.traced).toHaveLength(1 + others.length);
    },
  );

  it("reports a folder that can't be read as each request's own failure", async () => {
    const both = services(() => Promise.reject(new ProjectFileFailure('is not a directory', '/w')));
    const requests = everything(both.projects);
    for (const request of Object.values(ofLanguages(both.languages))) {
      expect(await request()).toMatchObject({ status: 'cant-read', location: '/w' });
    }
    expect((await requests.picker()).list).toMatchObject({ status: 'error', location: '/w' });
    expect(await requests.open()).toMatchObject({ status: 'cant-read', location: '/w' });
    expect(await requests.create()).toMatchObject({ status: 'write-failed', location: '/w' });
    expect(await requests.keep()).toMatchObject({ status: 'keep-failed', location: '/w' });
  });

  it('rethrows a defect, untraced', async () => {
    const projects = service(() => Promise.reject(new Error('bug')));
    await expect(projects.openProject({ id: SOURCE })).rejects.toThrow('bug');
    expect(workspace.traced).toEqual([]);
  });
});
