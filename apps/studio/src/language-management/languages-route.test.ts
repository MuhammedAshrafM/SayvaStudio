// @vitest-environment node
import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
// Relative, not `@/`: tsconfig.json excludes test files.
import LanguagesPage, * as listRoute from '../app/workspace/[projectId]/languages/page';
import OnePage, * as oneRoute from '../app/workspace/[projectId]/languages/[languageId]/page';
import { WORKSPACE_ROOT_ENV, resetCompositionRoot } from '../composition-root';
import { putLanguage } from '../composition-root/test-stored-language';
import { putProject } from '../composition-root/test-stored-project';
import { LanguageListPage } from './language-list-page';
import { LanguagePage } from './language-page';

/**
 * The two routes of the languages area, with the real Composition Root and a
 * temporary workspace — ADR-004 WS-09, ADR-005 OP-13.
 */
vi.mock('server-only', () => ({}));
vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  useRouter: () => ({}),
}));
// Every write here is really flushed, which is slow while other suites run too.
vi.setConfig({ testTimeout: 30_000 });

let root: string;

beforeEach(async () => {
  root = await mkdtemp(path.join(os.tmpdir(), 'sayva-languages-route-'));
  vi.stubEnv(WORKSPACE_ROOT_ENV, root);
  resetCompositionRoot();
});

afterEach(async () => {
  resetCompositionRoot();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  await rm(root, { recursive: true, force: true });
});

const list = (projectId: string) => ({ params: Promise.resolve({ projectId }) });
const one = (projectId: string, languageId: string) => ({
  params: Promise.resolve({ projectId, languageId }),
});
const NOWHERE = '00000000-0000-4000-8000-000000000000';

/** Where a `redirect()` error sends the request, read from Next's own digest. */
async function redirectOf(page: Promise<unknown>): Promise<string | undefined> {
  const failure = await page.then(
    () => null,
    (thrown: unknown) => thrown,
  );
  const digest = (failure as { digest?: unknown } | null)?.digest;
  return typeof digest === 'string' && digest.startsWith('NEXT_REDIRECT;')
    ? digest.split(';')[2]
    : undefined;
}

async function aProject() {
  const { id, name } = await putProject(root, 'ArSL Curriculum');
  return { id, name };
}

const aLanguage = (projectId: string, code?: string, name?: string) =>
  putLanguage(root, projectId, { code, name });

/** One whose file can't be read. */
async function aBrokenLanguage(projectId: string) {
  const language = await aLanguage(projectId);
  await writeFile(language.file, '{ not json', 'utf8');
  vi.spyOn(console, 'error').mockImplementation(() => {});
  return language;
}

it('reads both pages on every request', () => {
  expect(listRoute.dynamic).toBe('force-dynamic');
  expect(oneRoute.dynamic).toBe('force-dynamic');
});

describe('/workspace/{projectId}/languages', () => {
  it('shows the Languages in the order of their codes', async () => {
    const project = await aProject();
    const second = await aLanguage(project.id, 'ssl', 'Saudi Sign Language');
    const first = await aLanguage(project.id, 'arsl', 'Arabic Sign Language');
    const element = await LanguagesPage(list(project.id));
    expect(element.type).toBe(LanguageListPage);
    expect(element.props).toMatchObject({
      projectId: project.id,
      result: { status: 'listed', project, languages: [{ id: first.id }, { id: second.id }] },
    });
    expect(await listRoute.generateMetadata(list(project.id))).toEqual({
      title: 'Languages — Sayva Studio',
    });
  });

  it('names the file that can’t be read, and whose Project it is (T4)', async () => {
    const project = await aProject();
    const { location } = await aBrokenLanguage(project.id);
    const element = await LanguagesPage(list(project.id));
    expect(element.props.result).toEqual({
      status: 'cant-read-languages',
      project,
      location,
      traceId: expect.any(String),
    });
    expect((await listRoute.generateMetadata(list(project.id))).title).toBe(
      'Can’t read the languages — Sayva Studio',
    );
  });

  it('gives the Workspace Entry’s own answer for a Project that can’t be read', async () => {
    const project = await aProject();
    const file = path.join(root, `${project.id}.sayva`);
    await writeFile(file, '{ not json', 'utf8');
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const element = await LanguagesPage(list(project.id));
    expect(element.props.result).toMatchObject({
      status: 'cant-read',
      location: path.basename(file),
    });
    expect((await listRoute.generateMetadata(list(project.id))).title).toBe(
      'Can’t open the project — Sayva Studio',
    );
  });

  it.each(['not-a-uuid', NOWHERE])(
    'returns to / for a Project that isn’t here (%s)',
    async (id) => {
      expect(await redirectOf(LanguagesPage(list(id)))).toBe('/');
      expect(await listRoute.generateMetadata(list(id))).toEqual({});
    },
  );

  it('writes nothing', async () => {
    const project = await aProject();
    await LanguagesPage(list(project.id));
    expect(await readdir(root)).toEqual([`${project.id}.sayva`]);
  });
});

describe('/workspace/{projectId}/languages/{languageId}', () => {
  it('shows one Language, and names it in the tab', async () => {
    const project = await aProject();
    const language = await aLanguage(project.id);
    const element = await OnePage(one(project.id, language.id));
    expect(element.type).toBe(LanguagePage);
    expect(element.props).toMatchObject({
      projectId: project.id,
      languageId: language.id,
      result: { status: 'found', project, language: { id: language.id, code: 'esl' } },
    });
    expect((await oneRoute.generateMetadata(one(project.id, language.id))).title).toBe(
      'Emirati Sign Language — Languages — Sayva Studio',
    );
  });

  it.each(['not-a-uuid', NOWHERE])(
    'says in place that a Language isn’t here (P11): %s',
    async (id) => {
      const project = await aProject();
      const element = await OnePage(one(project.id, id));
      expect(element.props.result).toEqual({ status: 'not-here', missing: 'language', project });
      expect((await oneRoute.generateMetadata(one(project.id, id))).title).toBe(
        'Can’t find that language — Languages — Sayva Studio',
      );
    },
  );

  it('doesn’t show another Project’s Language', async () => {
    const [mine, other] = [await aProject(), await aProject()];
    const language = await aLanguage(other.id);
    const element = await OnePage(one(mine.id, language.id));
    expect(element.props.result).toMatchObject({ status: 'not-here', missing: 'language' });
  });

  it('returns to / only when the Project isn’t here', async () => {
    expect(await redirectOf(OnePage(one(NOWHERE, NOWHERE)))).toBe('/');
    expect(await oneRoute.generateMetadata(one(NOWHERE, NOWHERE))).toEqual({});
  });

  it('names the file that can’t be read', async () => {
    const project = await aProject();
    const { id, location } = await aBrokenLanguage(project.id);
    const element = await OnePage(one(project.id, id));
    expect(element.props.result).toMatchObject({
      status: 'cant-read-languages',
      project,
      location,
    });
  });
});
