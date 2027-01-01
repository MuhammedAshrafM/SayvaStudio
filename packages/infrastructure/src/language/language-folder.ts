import path from 'node:path';
import { isLanguageId, toLanguageId, type LanguageId, type ProjectId } from '@sayva/domain';
import type { WorkspaceFolder } from '../workspace/folder-identity.js';
import type { ContainedFolder } from '../workspace/held-folder.js';
import { availabilityOf } from '../workspace/windows-helper.js';

/** `<workspace>/<ProjectId>/languages/<LanguageId>.json` — ADR-006 WL-17, T1. */
export const LANGUAGES_FOLDER = 'languages';
const EXTENSION = '.json';

export function languageFileName(id: LanguageId): string {
  return `${id}${EXTENSION}`;
}

/** The Language a file is named after, or `null` for any other name. */
export function languageOf(fileName: string): LanguageId | null {
  const name = fileName.toLowerCase();
  const id = name.slice(0, -EXTENSION.length);
  return name.endsWith(EXTENSION) && isLanguageId(id) ? toLanguageId(id) : null;
}

/** Whether a file here would be read as a Language, whatever it is named. */
export function looksLikeLanguage(fileName: string): boolean {
  return fileName.toLowerCase().endsWith(EXTENSION);
}

/** Where a Project's Languages are, for reading a location in a message. */
export function languagesPath(workspacePath: string, projectId: ProjectId): string {
  return path.join(workspacePath, projectId, LANGUAGES_FOLDER);
}

/**
 * Holds the Languages folder of a Project for a write, and makes it if needed.
 *
 * Every Language that is written passes here, a new one and a copied one, too. So
 * none is, where the Owner hasn't approved it: that a new file replaces nothing
 * doesn't make storing it verified (WL-17).
 */
export async function withLanguagesFolder<T>(
  { helper }: Pick<WorkspaceFolder, 'helper'>,
  root: ContainedFolder,
  projectId: ProjectId,
  work: (languages: ContainedFolder) => Promise<T>,
): Promise<T> {
  if ((await availabilityOf(helper)) !== null) throw new Error("Languages aren't stored here.");
  return root.within(projectId, { create: true }, (project) =>
    project.within(LANGUAGES_FOLDER, { create: true }, work),
  );
}
