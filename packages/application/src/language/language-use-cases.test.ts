import { beforeEach, describe, expect, it } from 'vitest';
import { ProjectFileFailure, toLocaleCode, toOperationId, type LocaleCode } from '@sayva/domain';
import {
  inMemoryWorkspace,
  language,
  project,
  SOURCE,
  uuid,
} from '../../test-support/in-memory-workspace.js';
import { duplicateProjectUseCase } from '../project/duplicate-project.js';
import {
  activateLanguageUseCase,
  archiveLanguageUseCase,
  restoreLanguageUseCase,
} from './change-language-state.js';
import { createLanguageUseCase, type CreateLanguageRequest } from './create-language.js';
import { getLanguageUseCase, listLanguagesUseCase } from './language-queries.js';
import { updateLanguageUseCase, type UpdateLanguageRequest } from './update-language.js';

let workspace: ReturnType<typeof inMemoryWorkspace>;
beforeEach(() => {
  workspace = inMemoryWorkspace();
});

const owner = { id: SOURCE, name: 'ArSL Curriculum' };
const list = (projectId: string = SOURCE) => listLanguagesUseCase(workspace.deps, { projectId });
const get = (languageId: string, projectId: string = SOURCE) =>
  getLanguageUseCase(workspace.deps, { projectId, languageId });
const create = (over: Partial<CreateLanguageRequest> = {}) =>
  createLanguageUseCase(workspace.deps, {
    projectId: SOURCE,
    operationId: workspace.newOperation(),
    code: 'arsl',
    name: 'Arabic Sign Language',
    baseLocale: 'ar',
    otherLocales: ['en-US'],
    ...over,
  });
const update = (over: Partial<UpdateLanguageRequest>) =>
  updateLanguageUseCase(workspace.deps, { projectId: SOURCE, languageId: uuid(1), ...over });
const stored = (n = 1) => workspace.languages.get(uuid(n))?.language;

const damage = (n: number) => {
  const file = workspace.languages.get(uuid(n))!;
  workspace.languages.set(uuid(n), { ...file, language: null });
};

describe('ListLanguages and GetLanguage', () => {
  it('answers a Project without Languages with an empty list, and makes none', async () => {
    expect(await list()).toEqual({
      status: 'listed',
      project: owner,
      languages: [],
      changesUnavailable: null,
    });
    expect(workspace.languages.size).toBe(0);
    expect(workspace.events).toEqual(['read']);
  });

  it('lists every state in the order of the Codes, as plain data', async () => {
    workspace.storeLanguage(language(2, { state: 'Archived' }));
    workspace.storeLanguage(language(1, { state: 'Draft' }));
    const listed = await list();
    if (listed.status !== 'listed') throw new Error(listed.status);
    expect(listed.languages.map(({ code, state }) => [code, state])).toEqual([
      ['lang-1', 'Draft'],
      ['lang-2', 'Archived'],
    ]);
    expect(listed.languages[0]).toEqual({
      id: uuid(1),
      code: 'lang-1',
      name: 'Language 1',
      baseLocale: { code: 'en', name: 'English' },
      supportedLocales: [
        { code: 'en', name: 'English' },
        { code: 'ar', name: 'Arabic' },
      ],
      // Spanish was removed earlier, and its translation is kept (P3).
      translations: [
        { locale: 'ar', text: 'لغة', inUse: true },
        { locale: 'es', text: 'L', inUse: false },
      ],
      state: 'Draft',
      createdAgo: expect.any(String),
      updatedAgo: expect.any(String),
      createdAt: '2026-10-01T10:00:00.000Z',
      updatedAt: '2026-10-02T10:00:00.000Z',
    });
    expect(JSON.parse(JSON.stringify(listed))).toEqual(listed);
    expect(await get(uuid(1))).toEqual({
      status: 'found',
      project: owner,
      language: listed.languages[0],
      changesUnavailable: null,
    });
  });

  it.each(['platform', 'blocked'] as const)(
    'says when Languages can not be stored here (%s), neither changed nor new — WL-17',
    async (reason) => {
      workspace.storeLanguage(language(1));
      workspace.state.protection = reason;
      expect(await get(uuid(1))).toMatchObject({ status: 'found', changesUnavailable: reason });
      expect(await list()).toMatchObject({ status: 'listed', changesUnavailable: reason });
      expect(
        await archiveLanguageUseCase(workspace.deps, {
          projectId: SOURCE,
          languageId: uuid(1),
        }),
      ).toMatchObject({ status: 'write-failed' });
      expect(workspace.languages.get(uuid(1))?.language?.state).toBe('Active');
      expect(await create()).toMatchObject({ status: 'write-failed' });
      expect(workspace.languages.size).toBe(1);
    },
  );

  it('says how long ago each was made and changed, by the clock', async () => {
    workspace.storeLanguage(language(1));
    const now = new Date('2026-10-02T13:00:00.000Z');
    workspace.deps.clock.now = () => now;
    expect(await get(uuid(1))).toMatchObject({
      language: { createdAgo: 'yesterday', updatedAgo: '3 hours ago' },
    });
  });

  it('fails the whole list for one Language that can not be read, and no other Project — T4', async () => {
    const other = uuid(50);
    workspace.store(project(other, 'Other'));
    workspace.storeLanguage(language(1));
    workspace.storeLanguage(language(2));
    damage(2);
    const problem = {
      status: 'cant-read',
      traceId: 'trace-1',
      location: `/w/${SOURCE}/languages/${uuid(2)}.json`,
    };
    expect(await list()).toEqual(problem);
    expect(await get(uuid(1))).toMatchObject({ status: 'cant-read' });
    expect(await list(other)).toMatchObject({ status: 'listed' });
  });

  it.each(['', 'not-a-uuid', '../x', uuid(99)])(
    'says that the Project %j is not here',
    async (id) => {
      const missing = { status: 'not-here', missing: 'project' };
      expect(await list(id)).toEqual(missing);
      expect(await get(uuid(1), id)).toEqual(missing);
      expect(workspace.traced).toEqual([]);
    },
  );

  it("names the Project when only the Language isn't there — P11", async () => {
    workspace.store(project(uuid(50), 'Other'));
    workspace.storeLanguage(language(1));
    const missing = { status: 'not-here', missing: 'language', project: owner };
    for (const id of ['', 'not-a-uuid', uuid(99)]) expect(await get(id)).toEqual(missing);
    expect(await get(uuid(1), uuid(50))).toMatchObject({ missing: 'language' });
  });
});

describe('CreateLanguage', () => {
  it('stores a Draft with its Code in lowercase', async () => {
    const created = await create({ code: '  ArSL ', name: ' Arabic Sign Language ' });
    expect(created).toMatchObject({
      status: 'created',
      language: {
        code: 'arsl',
        name: 'Arabic Sign Language',
        state: 'Draft',
        baseLocale: { code: 'ar' },
        supportedLocales: [{ code: 'ar' }, { code: 'en-US' }],
        translations: [],
      },
    });
    expect(workspace.languagesOf(SOURCE)).toHaveLength(1);
  });

  it('answers a repeat with the same Language, whatever was typed since — N4', async () => {
    const operationId = workspace.newOperation();
    const first = await create({ operationId });
    expect(await create({ operationId, code: 'other', name: '' })).toEqual(first);
    workspace.restart();
    expect(await create({ operationId })).toEqual(first);

    // Later edits don't make it another Language.
    const [made] = workspace.languagesOf(SOURCE);
    workspace.storeLanguage({ ...made!, state: 'Active' });
    expect(await create({ operationId })).toMatchObject({
      status: 'created',
      language: { id: made!.id, state: 'Active' },
    });
    expect(workspace.languages.size).toBe(1);
  });

  it('finds the Language that was stored although saving it reported an error', async () => {
    const operationId = workspace.newOperation();
    const { save } = workspace.deps.languages;
    workspace.deps.languages.save = async (...args) => {
      await save(...args);
      throw new ProjectFileFailure('the reply was lost', '/w');
    };
    expect(await create({ operationId })).toMatchObject({ status: 'write-failed' });
    workspace.deps.languages.save = save;
    expect(await create({ operationId })).toMatchObject({ status: 'created' });
    expect(workspace.languages.size).toBe(1);
  });

  it('reports every problem at once, and writes nothing', async () => {
    workspace.storeLanguage(language(1, { state: 'Archived' }));
    expect(
      await create({
        code: ' LANG-1 ',
        name: '  ',
        baseLocale: 'in English',
        otherLocales: ['iw', 'he', 'x y', 'en-x-1', ''],
      }),
    ).toEqual({
      status: 'invalid',
      problems: [
        // An archived Language keeps its Code (P5b).
        { field: 'code', problem: 'taken', value: 'lang-1' },
        { field: 'name', problem: 'required' },
        { field: 'baseLocale', problem: 'malformed', value: 'in English' },
        { field: 'supportedLocales', problem: 'repeated', value: 'he' },
        { field: 'supportedLocales', problem: 'malformed', value: 'x y' },
        { field: 'supportedLocales', problem: 'malformed', value: 'en-x-1' },
        { field: 'supportedLocales', problem: 'required' },
      ],
    });
    expect(workspace.events).not.toContain('write-language');
  });

  it.each([
    [{ code: '' }, { field: 'code', problem: 'required' }],
    [{ code: 'a b' }, { field: 'code', problem: 'malformed' }],
    [{ baseLocale: ' ' }, { field: 'baseLocale', problem: 'required' }],
    [{ otherLocales: ['AR'] }, { field: 'supportedLocales', problem: 'repeated', value: 'AR' }],
    [{ operationId: 'x' }, { field: 'operationId', problem: 'malformed' }],
  ])('refuses %j', async (over, problem) => {
    expect(await create(over)).toEqual({ status: 'invalid', problems: [problem] });
  });

  it('accepts a locale nobody knows, and says so — P4b', async () => {
    const created = await create({ baseLocale: 'zzz', otherLocales: ['en-ZZ', 'en-Zzzz', 'jos'] });
    expect(created).toMatchObject({
      status: 'created',
      language: {
        baseLocale: { code: 'zzz', name: null },
        supportedLocales: Array.from({ length: 4 }, () => ({ name: null })),
      },
    });
  });

  it('stores what was typed in its usual spelling', async () => {
    const otherLocales = [' en-gb ', 'zh-hant-tw', 'iw', 'QAA'];
    expect(await create({ baseLocale: 'AR', otherLocales })).toMatchObject({ status: 'created' });
    expect([...workspace.languages.values()][0]?.language).toMatchObject({
      baseLocale: 'ar',
      supportedLocales: ['ar', 'en-GB', 'zh-Hant-TW', 'he', 'qaa'],
      displayName: { base: { locale: 'ar' } },
    });
  });

  it('gives a Code to one Language in each Project', async () => {
    const other = uuid(50);
    workspace.store(project(other, 'Other'));
    expect(await create()).toMatchObject({ status: 'created' });
    expect(await create()).toMatchObject({ status: 'invalid' });
    expect(await create({ projectId: other })).toMatchObject({ status: 'created' });
  });

  it('writes nothing for a Project that is not there, or can not be read', async () => {
    expect(await create({ projectId: uuid(99) })).toMatchObject({ status: 'not-here' });
    workspace.storeLanguage(language(1));
    damage(1);
    expect(await create()).toMatchObject({ status: 'cant-read' });
    expect(workspace.languages.size).toBe(1);
  });

  it('reports a write that failed, traced once', async () => {
    workspace.state.failing.add('languages.save');
    expect(await create()).toMatchObject({ status: 'write-failed', traceId: 'trace-1' });
  });
});

describe('UpdateLanguage — P17a', () => {
  beforeEach(() => {
    workspace.storeLanguage(language(1));
    workspace.storeLanguage(language(2));
  });

  it('saves only the fields that were changed', async () => {
    const saved = await update({
      code: { from: 'lang-1', to: 'ArSL' },
      names: [{ locale: 'ar', from: 'لغة', to: ' لغة الإشارة ' }],
    });
    expect(saved).toMatchObject({
      status: 'saved',
      language: {
        code: 'arsl',
        name: 'Language 1',
        translations: [
          { locale: 'es', text: 'L' },
          { locale: 'ar', text: 'لغة الإشارة' },
        ],
        updatedAt: '2026-12-27T12:00:00.000Z',
      },
    });
    expect(stored()).toMatchObject({ code: 'arsl', metadata: { notes: 'Reviewed.' } });
  });

  it('keeps a translation when its locale goes, and shows it when it is back — P3', async () => {
    const without = await update({ supportedLocales: { from: ['en', 'ar'], to: ['en'] } });
    expect(without).toMatchObject({
      language: { translations: [{ locale: 'ar', inUse: false }, { inUse: false }] },
    });
    const back = await update({ supportedLocales: { from: ['en'], to: ['en', 'ar'] } });
    expect(back).toMatchObject({
      language: { translations: [{ locale: 'ar', text: 'لغة', inUse: true }, { inUse: false }] },
    });
  });

  it('stores an added locale and its name in its usual spelling', async () => {
    await update({
      supportedLocales: { from: ['en', 'ar'], to: ['en', 'ar', 'en-gb', 'iw'] },
      names: [
        { locale: 'en-gb', from: null, to: 'British' },
        { locale: 'iw', from: null, to: 'Hebrew' },
      ],
    });
    expect(stored()?.supportedLocales).toEqual(['en', 'ar', 'en-GB', 'he']);
    expect(stored()?.displayName.others.slice(-2)).toEqual([
      { locale: 'en-GB', text: 'British' },
      { locale: 'he', text: 'Hebrew' },
    ]);
  });

  it('keeps the spelling that a file has, also that of a locale that is back', async () => {
    const [en, gb, iw] = ['en', 'en-gb', 'iw'].map(toLocaleCode) as [
      LocaleCode,
      LocaleCode,
      LocaleCode,
    ];
    const others = [{ locale: iw, text: 'Kept' }];
    workspace.storeLanguage(
      language(1, {
        supportedLocales: [en, gb],
        displayName: { base: { locale: en, text: 'Language 1' }, others },
      }),
    );
    await update({
      supportedLocales: { from: ['en', 'en-gb'], to: ['en', 'en-GB', 'he'] },
      names: [{ locale: 'en-GB', from: null, to: 'British' }],
    });
    expect(stored()?.supportedLocales).toEqual(['en', 'en-gb', 'iw']);
    expect(stored()?.displayName.others).toEqual([
      { locale: 'iw', text: 'Kept' },
      { locale: 'en-gb', text: 'British' },
    ]);
  });

  it('writes nothing when nothing is different', async () => {
    expect(
      await update({
        code: { from: 'lang-1', to: ' LANG-1 ' },
        supportedLocales: { from: ['en', 'ar'], to: ['ar', 'EN'] },
        names: [{ locale: 'en', from: 'Language 1', to: 'Language 1 ' }],
      }),
    ).toMatchObject({ status: 'saved', language: { updatedAt: '2026-10-02T10:00:00.000Z' } });
    expect(workspace.events).not.toContain('write-language');
  });

  it('reports every problem at once, and writes nothing', async () => {
    expect(
      await update({
        code: { from: 'lang-1', to: 'lang-2' },
        supportedLocales: { from: ['en', 'ar'], to: ['ar', 'ar'] },
        names: [
          { locale: 'en', from: 'Language 1', to: null },
          { locale: 'ar', from: 'لغة', to: ' ' },
          { locale: 'es', from: 'L', to: 'Lengua' },
          { locale: '??', from: null, to: 'x' },
        ],
      }),
    ).toEqual({
      status: 'invalid',
      problems: [
        { field: 'code', problem: 'taken', value: 'lang-2' },
        { field: 'supportedLocales', problem: 'repeated', value: 'ar' },
        // The base locale can't be removed (P12).
        { field: 'supportedLocales', problem: 'required', value: 'en' },
        { field: 'name', problem: 'unsupported', value: 'en' },
        { field: 'name', problem: 'required', value: 'ar' },
        { field: 'name', problem: 'unsupported', value: 'es' },
        { field: 'name', problem: 'unsupported', value: '??' },
      ],
    });
    expect(stored()).toEqual(language(1));
  });

  it('refuses to leave a Language without its base name', async () => {
    for (const to of [null, ' ']) {
      expect(await update({ names: [{ locale: 'en', from: 'Language 1', to }] })).toEqual({
        status: 'invalid',
        problems: [{ field: 'name', problem: 'required', value: 'en' }],
      });
    }
  });

  it('is refused for an archived Language — P15', async () => {
    workspace.storeLanguage(language(1, { state: 'Archived' }));
    expect(await update({ code: { from: 'lang-1', to: 'new' } })).toEqual({
      status: 'not-allowed',
      state: 'Archived',
    });
    expect(stored()?.code).toBe('lang-1');
  });

  it('answers for a missing Language, and for a write that failed', async () => {
    expect(await update({ languageId: uuid(99) })).toMatchObject({ missing: 'language' });
    workspace.state.failing.add('languages.save');
    expect(await update({ code: { from: 'lang-1', to: 'new' } })).toMatchObject({
      status: 'write-failed',
      location: `/w/${SOURCE}/languages/${uuid(1)}.json`,
    });
  });
});

describe('a Language that was also changed elsewhere — P18', () => {
  const edit: Partial<UpdateLanguageRequest> = {
    code: { from: 'lang-1', to: 'mine' },
    supportedLocales: { from: ['en', 'ar'], to: ['en'] },
    names: [{ locale: 'en', from: 'Language 1', to: 'Mine' }],
  };
  beforeEach(() => workspace.storeLanguage(language(1)));

  it('shows both values of every such field, and writes nothing', async () => {
    const elsewhere = language(1, {
      code: 'theirs' as never,
      supportedLocales: ['en', 'ar', 'fr'] as never,
      displayName: { base: { locale: 'en', text: 'Theirs' }, others: [] } as never,
    });
    workspace.storeLanguage(elsewhere);
    const names = [...edit.names!, { locale: 'ar', from: 'لغة', to: null }];
    expect(await update({ ...edit, names })).toMatchObject({
      status: 'conflict',
      conflicts: [
        { field: 'code', yours: 'mine', stored: 'theirs' },
        { field: 'supportedLocales', yours: ['en'], stored: ['en', 'ar', 'fr'] },
        { field: 'name', locale: 'en', yours: 'Mine', stored: 'Theirs' },
        // The translation is gone there too, which is what the author wanted.
      ],
      language: { code: 'theirs', name: 'Theirs' },
    });
    expect(stored()).toEqual(elsewhere);
  });

  it('keeps what only the other one changed', async () => {
    workspace.storeLanguage(language(1, { code: 'theirs' as never }));
    expect(
      await update({ names: [{ locale: 'en', from: 'Language 1', to: 'Mine' }] }),
    ).toMatchObject({ status: 'saved', language: { code: 'theirs', name: 'Mine' } });
  });

  it('is saved once the author has chosen, field by field', async () => {
    workspace.storeLanguage(language(1, { code: 'theirs' as never }));
    // "Mine" for the Code, now knowing what is stored.
    const chosen = { ...edit, code: { from: 'theirs', to: 'mine' } };
    expect(await update({ ...edit })).toMatchObject({ status: 'conflict' });
    expect(await update(chosen)).toMatchObject({
      status: 'saved',
      language: { code: 'mine', name: 'Mine' },
    });
  });

  it('never overwrites a change made at the last moment', async () => {
    const { findAllByProject } = workspace.deps.languages;
    workspace.deps.languages.findAllByProject = async (id) => {
      const read = await findAllByProject(id);
      workspace.storeLanguage(language(1, { state: 'Archived' }));
      return read;
    };
    expect(await update({ code: { from: 'lang-1', to: 'mine' } })).toMatchObject({
      status: 'write-failed',
    });
    expect(stored()).toMatchObject({ code: 'lang-1', state: 'Archived' });
  });
});

describe('the lifecycle — P14, P15', () => {
  const commands = {
    activate: activateLanguageUseCase,
    archive: archiveLanguageUseCase,
    restore: restoreLanguageUseCase,
  };
  const run = (command: keyof typeof commands) =>
    commands[command](workspace.deps, { projectId: SOURCE, languageId: uuid(1) });

  it.each([
    ['Draft', 'activate', 'Active'],
    ['Active', 'archive', 'Archived'],
    ['Archived', 'restore', 'Active'],
  ] as const)('%s: %s makes it %s, and a repeat changes nothing', async (state, command, to) => {
    workspace.storeLanguage(language(1, { state }));
    const moved = await run(command);
    expect(moved).toMatchObject({ status: 'saved', language: { state: to } });
    expect(await run(command)).toEqual(moved);
    expect(workspace.events.filter((event) => event === 'write-language')).toHaveLength(1);
  });

  it.each([
    ['Draft', 'archive'],
    ['Draft', 'restore'],
    ['Archived', 'activate'],
  ] as const)('%s: %s is not allowed', async (state, command) => {
    workspace.storeLanguage(language(1, { state }));
    expect(await run(command)).toEqual({ status: 'not-allowed', state });
    expect(stored()?.state).toBe(state);
  });

  it('answers for a missing Language, and for a write that failed', async () => {
    expect(await run('archive')).toMatchObject({ status: 'not-here', missing: 'language' });
    workspace.storeLanguage(language(1));
    workspace.state.failing.add('languages.save');
    expect(await run('archive')).toMatchObject({ status: 'write-failed' });
  });
});

describe('a Project whose Duplicate is not settled — WL-16', () => {
  const duplicate = () =>
    duplicateProjectUseCase(workspace.deps, {
      id: SOURCE,
      name: 'Copy',
      copyToken: workspace.token(),
      operationId: workspace.newOperation(),
    });

  it('takes no changes, and can still be read', async () => {
    workspace.state.publishFault = 'changed-at-once';
    await duplicate();
    const [copy] = workspace.copies();
    workspace.store(project(copy!, 'Edited by hand'));
    expect(await create({ projectId: copy! })).toEqual({ status: 'unsettled-copy' });
    expect(await list(copy!)).toMatchObject({ status: 'listed' });
  });

  it('is settled first, so that a change does not look like damage', async () => {
    workspace.state.failing.add('journal.conclude');
    await duplicate();
    workspace.state.failing.clear();
    workspace.restart();
    const [copy] = workspace.copies();
    expect(await create({ projectId: copy! })).toMatchObject({ status: 'created' });
    expect([...workspace.records.values()][0]?.outcomes).toEqual(['published']);
  });

  it('takes no changes while the records can not be read', async () => {
    workspace.state.failing.add('journal.read');
    expect(await create()).toMatchObject({ status: 'cant-read', location: '/w/recovery' });
    expect(workspace.languages.size).toBe(0);
  });
});

it('shows no list while the deletion records can not be read: it could be what a deletion left', async () => {
  await create();
  workspace.state.failing.add('deletions.read');
  expect(await list()).toMatchObject({ status: 'cant-read', location: '/w/recovery' });
});

it('rethrows a defect, untraced', async () => {
  workspace.deps.languages.findAllByProject = () => Promise.reject(new TypeError('bug'));
  await expect(list()).rejects.toThrow(TypeError);
  await expect(create()).rejects.toThrow(TypeError);
  expect(workspace.traced).toEqual([]);
});

it('keeps the request in the Language it created', async () => {
  await create({ operationId: uuid(70) });
  expect(workspace.languagesOf(SOURCE)[0]?.createdIn).toBe(toOperationId(uuid(70)));
});
