import 'server-only';

import { cache } from 'react';
import type {
  GetLanguageResult,
  LanguageOwner,
  ListLanguagesResult,
  OpenProjectResult,
} from '@sayva/application';
import { languageService, projectService } from '@/composition-root';

/**
 * What a page of the languages area shows, read once per request, as
 * `resolveWorkspace` does (ADR-005 OP-09).
 *
 * The Project is opened first, and answers for itself: a Project that isn't here,
 * can't be read, or is partly deleted is the Workspace Entry's to describe. What
 * can't be read after that is one of its Languages, and then the page still knows
 * whose they are (T4, L4).
 */
type Opened = Extract<OpenProjectResult, { status: 'opened' }>;
type ProjectProblem = Exclude<OpenProjectResult, Opened>;
type LanguagesProblem = {
  readonly status: 'cant-read-languages';
  readonly project: LanguageOwner;
  readonly traceId: string;
  readonly location: string;
};

type Resolved<Result extends { status: string }> =
  | Extract<Result, { status: 'listed' | 'found' }>
  | Extract<Result, { missing: 'language' }>
  | LanguagesProblem
  | ProjectProblem;
export type ResolvedLanguages = Resolved<ListLanguagesResult>;
export type ResolvedLanguage = Resolved<GetLanguageResult>;

export const resolveLanguages = cache((projectId: string): Promise<ResolvedLanguages> =>
  resolve(projectId, () => languageService().listLanguages({ projectId })),
);

export const resolveLanguage = cache(
  (projectId: string, languageId: string): Promise<ResolvedLanguage> =>
    resolve(projectId, () => languageService().getLanguage({ projectId, languageId })),
);

async function resolve<Result extends ListLanguagesResult | GetLanguageResult>(
  projectId: string,
  read: () => Promise<Result>,
): Promise<Resolved<Result>> {
  const opened = await projectService().openProject({ id: projectId });
  if (opened.status !== 'opened') return opened;
  const result: ListLanguagesResult | GetLanguageResult = await read();
  if (result.status === 'cant-read') {
    const { id, name } = opened.project;
    return { ...result, status: 'cant-read-languages', project: { id, name } };
  }
  // It went away between the two reads. The newer answer counts.
  if (result.status === 'not-here' && result.missing === 'project') return { status: 'not-here' };
  return result as Resolved<Result>;
}
