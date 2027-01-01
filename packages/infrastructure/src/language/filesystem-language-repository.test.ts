import {
  mkdir,
  readFile,
  readdir,
  rename,
  rmdir,
  symlink,
  unlink,
  writeFile,
} from 'node:fs/promises';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  DomainError,
  ProjectFileFailure,
  toLanguageId,
  toOperationId,
  toProjectId,
} from '@sayva/domain';
import {
  canWrite,
  language,
  putLanguage,
  temporaryWorkspace,
  uuid,
} from '../../test-support/fixtures.js';
import { createFilesystemLanguageRepository } from './filesystem-language-repository.js';
import { serializeLanguage } from './language-file.js';

/** ADR-006 WL-17, against real files in a temporary workspace. */

const P1 = toProjectId(uuid(1));
const P2 = toProjectId(uuid(2));
let workspace: Awaited<ReturnType<typeof temporaryWorkspace>>;
beforeEach(async () => {
  workspace = await temporaryWorkspace();
});
afterEach(() => workspace.remove());

const repository = () => createFilesystemLanguageRepository(workspace);
const folder = (project = P1) => path.join(workspace.path, project, 'languages');
const fileOf = (id: number, project = P1) => path.join(folder(project), `${uuid(id)}.json`);
/** How a person is told about a file. */
const shown = (file: string) => path.relative(workspace.path, file).replaceAll('\\', '/');
const failureOf = (attempt: Promise<unknown>) =>
  attempt.then(
    () => null,
    (error: unknown) => error as ProjectFileFailure,
  );

describe('reading before anything is stored', () => {
  it('finds no Languages, and makes no folder', async () => {
    expect(await repository().findAllByProject(P1)).toEqual([]);
    expect(await repository().findById(P1, toLanguageId(uuid(10)))).toBeNull();
    expect(await readdir(workspace.path)).toEqual([]);
  });
});

describe.skipIf(canWrite)('where storing Languages has not been verified', () => {
  it('stores none: no new one, and no change to one that is there', async () => {
    const before = language(10, 1);
    await putLanguage(workspace.path, before);
    const stored = await readFile(fileOf(10), 'utf8');
    const everything = await readdir(workspace.path, { recursive: true });
    expect(await repository().availability()).toBe('platform');

    for (const [attempt, file] of [
      [() => repository().save(language(11, 1), null), fileOf(11)],
      [() => repository().save(language(12, 2), null), fileOf(12, P2)],
      [() => repository().save(language(10, 1, { state: 'Archived' }), before), fileOf(10)],
    ] as const) {
      const failure = await failureOf(attempt());
      expect(failure).toBeInstanceOf(ProjectFileFailure);
      expect(failure?.location).toBe(shown(file));
    }
    expect(await readFile(fileOf(10), 'utf8')).toBe(stored);
    expect(await readdir(workspace.path, { recursive: true })).toEqual(everything);
  });
});

describe.runIf(canWrite)('storing Languages', () => {
  it("keeps each in one file in its own Project's folder, and reads it back", async () => {
    const [one, two, other] = [language(10, 1), language(11, 1), language(12, 2)];
    for (const each of [one, two, other]) await repository().save(each, null);

    expect((await readdir(workspace.path, { recursive: true })).sort()).toEqual(
      [
        P1,
        path.join(P1, 'languages'),
        path.join(P1, 'languages', `${uuid(10)}.json`),
        path.join(P1, 'languages', `${uuid(11)}.json`),
        P2,
        path.join(P2, 'languages'),
        path.join(P2, 'languages', `${uuid(12)}.json`),
      ].sort(),
    );
    expect(await repository().findById(P1, one.id)).toEqual(one);
    expect(await repository().findAllByProject(P1)).toEqual([one, two]);
    expect(await repository().findAllByProject(P2)).toEqual([other]);
    expect(await repository().findById(P2, one.id)).toBeNull();
  });

  it('keeps the request that created it, and the translations out of use', async () => {
    const created = language(10, 1, { createdIn: toOperationId(uuid(99)) });
    await repository().save(created, null);
    const read = await repository().findById(P1, created.id);
    expect(read?.createdIn).toBe(uuid(99));
    expect(read?.supportedLocales).not.toContain('es');
    expect(read?.displayName.others.map(({ locale }) => locale)).toEqual(['ar', 'es']);
  });

  it('replaces exactly what was read, and nothing newer', async () => {
    const before = language(10, 1);
    const after = language(10, 1, { state: 'Archived' });
    await repository().save(before, null);
    await repository().save(after, before);
    expect(await repository().findById(P1, before.id)).toEqual(after);

    const failure = await failureOf(repository().save(before, before));
    expect(failure).toBeInstanceOf(ProjectFileFailure);
    expect(failure?.location).toBe(shown(fileOf(10)));
    expect(String(failure?.cause)).toMatch(/changed it/);
    expect(await repository().findById(P1, before.id)).toEqual(after);
  });

  it('never puts a new Language over a file that is there', async () => {
    await repository().save(language(10, 1), null);
    const again = language(10, 1, { state: 'Draft' });
    expect(await failureOf(repository().save(again, null))).toBeInstanceOf(ProjectFileFailure);
    expect((await repository().findById(P1, again.id))?.state).toBe('Active');
  });

  it("leaves a failed write outside the Project's folder", async () => {
    await repository().save(language(10, 1), null);
    await failureOf(repository().save(language(10, 1), null));
    expect(await readdir(folder())).toEqual([`${uuid(10)}.json`]);
    expect((await readdir(workspace.path)).filter((name) => name.endsWith('.tmp'))).toHaveLength(1);
  });
});

describe('one Language that can not be read — T4', () => {
  beforeEach(async () => {
    await putLanguage(workspace.path, language(10, 1));
    await putLanguage(workspace.path, language(12, 2));
  });

  const valid = () => JSON.parse(serializeLanguage(language(11, 1))) as Record<string, unknown>;
  it.each<[string, string | (() => string), string?]>([
    ['nothing in it', ''],
    ['no JSON', '{'],
    ['a list', '[]'],
    ['no format version', () => JSON.stringify({ ...valid(), schemaVersion: undefined })],
    ['a newer format version', () => JSON.stringify({ ...valid(), schemaVersion: 2, code: 7 })],
    ['a bad Code', () => JSON.stringify({ ...valid(), code: 'a b' })],
    [
      'a locale with private use',
      () => JSON.stringify({ ...valid(), supportedLocales: ['en-US', 'ar-x-1'] }),
    ],
    ['no name in its base locale', () => JSON.stringify({ ...valid(), displayName: { ar: 'x' } })],
    ['a name that is a number', () => JSON.stringify({ ...valid(), displayName: { 'en-US': 1 } })],
    ['an unknown state', () => JSON.stringify({ ...valid(), state: 'Deleted' })],
    ['a bad date', () => JSON.stringify({ ...valid(), updatedAt: 'yesterday' })],
    ["another Language's id", () => JSON.stringify({ ...valid(), id: uuid(12) })],
    ["another Project's id", () => JSON.stringify({ ...valid(), projectId: P2 })],
    ['a name that is no id', () => serializeLanguage(language(11, 1)), 'asl.json'],
  ])("fails its own Project's list, for %s", async (_what, contents, name = `${uuid(11)}.json`) => {
    const file = path.join(folder(), name);
    await writeFile(file, typeof contents === 'string' ? contents : contents());

    const failure = await failureOf(repository().findAllByProject(P1));
    expect(failure).toBeInstanceOf(ProjectFileFailure);
    expect(failure?.location).toBe(shown(file));
    // The others are still found one by one, and other Projects aren't affected.
    expect(await repository().findById(P1, toLanguageId(uuid(10)))).not.toBeNull();
    expect(await repository().findAllByProject(P2)).toHaveLength(1);
  });

  it('names a newer version as the problem, before anything else about the file', async () => {
    await writeFile(fileOf(11), JSON.stringify({ schemaVersion: 2, state: 'Imagined' }));
    const failure = await failureOf(repository().findAllByProject(P1));
    expect(failure?.cause).toBeInstanceOf(DomainError);
    expect(failure?.message).toMatch(/newer than this Studio build/);
  });

  it('ignores files that nobody would read as a Language', async () => {
    await writeFile(path.join(folder(), 'notes.txt'), 'x');
    expect(await repository().findAllByProject(P1)).toHaveLength(1);
  });

  it('fails for a folder where a Language should be', async () => {
    await mkdir(fileOf(11));
    expect((await failureOf(repository().findAllByProject(P1)))?.location).toBe(shown(fileOf(11)));
  });
});

describe('links — WL-07', () => {
  it.each(['its folder', 'its Languages folder'])(
    'neither reads nor writes through a link in place of %s',
    async (which) => {
      await putLanguage(workspace.path, language(10, 1));
      const place = which === 'its folder' ? path.join(workspace.path, P1) : folder();
      const target = path.join(workspace.path, 'elsewhere');
      await rename(place, target);
      await symlink(target, place, 'junction');
      const before = await readdir(target, { recursive: true });

      expect(await failureOf(repository().findAllByProject(P1))).toBeInstanceOf(ProjectFileFailure);
      expect(await failureOf(repository().save(language(11, 1), null))).toBeInstanceOf(
        ProjectFileFailure,
      );
      expect(await readdir(target, { recursive: true })).toEqual(before);
      await (process.platform === 'win32' ? rmdir : unlink)(place);
    },
  );
});

it.runIf(canWrite)('is written as text that an author can read', async () => {
  await repository().save(language(10, 1), null);
  expect(await readFile(fileOf(10), 'utf8')).toBe(`{
  "schemaVersion": 1,
  "id": "${uuid(10)}",
  "projectId": "${uuid(1)}",
  "code": "lang-10",
  "state": "Active",
  "baseLocale": "en-US",
  "supportedLocales": [
    "en-US",
    "ar"
  ],
  "displayName": {
    "en-US": "Language 10",
    "ar": "لغة",
    "es": "L"
  },
  "createdAt": "2026-12-28T10:00:00.000Z",
  "updatedAt": "2026-12-28T11:00:00.000Z",
  "tags": [
    "pilot"
  ],
  "notes": "Reviewed."
}
`);
});
