import { mkdir, mkdtemp, realpath, rm, stat, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  localizedText,
  rebuildLanguage,
  toLanguageCode,
  toLanguageId,
  toLocaleCode,
  toProjectId,
  type Language,
  type Project,
} from '@sayva/domain';
import { serializeLanguage } from '../src/language/language-file.js';
import { languageFileName, languagesPath } from '../src/language/language-folder.js';
import { serializeProject } from '../src/project/project-file.js';
import { identityOf, type WorkspaceFolder } from '../src/workspace/folder-identity.js';
import { createWindowsHelper } from '../src/workspace/windows-helper.js';
import type { PlaceChecks } from '../src/workspace/workspace-place.js';

export const SYSTEM_ROOT = process.env.SystemRoot ?? 'C:\\Windows';

/** One for each test file, as Studio has one: starting it takes most of a second. */
export const helper = process.platform === 'win32' ? createWindowsHelper(SYSTEM_ROOT) : null;

/** Nowhere else can a file be stored without the chance of replacing another's (T21). */
export const canWrite = process.platform === 'win32';

/** A place that nothing is wrong with. */
export const FINE: PlaceChecks = { isVerified: async () => true, isSynced: async () => false };

/** An empty workspace of its own. `remove` it when the case is over. */
export async function temporaryWorkspace(): Promise<
  WorkspaceFolder & { remove: () => Promise<void> }
> {
  const root = await mkdtemp(path.join(os.tmpdir(), 'sayva-é-'));
  return {
    ...(await claimedFolder(root)),
    remove: () => rm(root, { recursive: true, force: true, maxRetries: 5 }),
  };
}

/** What Studio knows about a folder once it owns it. */
export async function claimedFolder(root: string): Promise<WorkspaceFolder> {
  const realPath = await realpath(root);
  const identity = identityOf(await stat(realPath, { bigint: true }));
  return { path: realPath, identity, helper };
}

/** Puts a Project's file in place, as if it had been stored elsewhere and copied here. */
export async function putProject(workspace: string, project: Project): Promise<void> {
  await writeFile(path.join(workspace, `${project.id}.sayva`), serializeProject(project));
}

/** The same for a Language's. */
export async function putLanguage(workspace: string, language: Language): Promise<void> {
  const folder = languagesPath(workspace, language.projectId);
  await mkdir(folder, { recursive: true });
  await writeFile(path.join(folder, languageFileName(language.id)), serializeLanguage(language));
}

export const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

const text = (locale: string, words: string) => ({ locale: toLocaleCode(locale), text: words });

export function language(id: number, project: number, change: Partial<Language> = {}): Language {
  return rebuildLanguage({
    id: toLanguageId(uuid(id)),
    projectId: toProjectId(uuid(project)),
    code: toLanguageCode(`lang-${id}`),
    displayName: localizedText(text('en-US', `Language ${id}`), [
      text('ar', 'لغة'),
      text('es', 'L'),
    ]),
    baseLocale: toLocaleCode('en-US'),
    supportedLocales: ['en-US', 'ar'].map(toLocaleCode),
    state: 'Active',
    metadata: {
      createdAt: new Date('2026-12-28T10:00:00.000Z'),
      updatedAt: new Date('2026-12-28T11:00:00.000Z'),
      tags: ['pilot'],
      notes: 'Reviewed.',
    },
    createdIn: null,
    ...change,
  });
}
