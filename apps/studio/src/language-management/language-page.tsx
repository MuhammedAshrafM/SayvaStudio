'use client';

import { CantOpenTheProject } from '../workspace-entry/workspace-entry';
import { errorHeading, errorLine, languagesHref } from '../workspace-entry/workspace-entry-copy';
import {
  CANT_FIND_THE_LANGUAGE,
  LANGUAGES,
  SHOW_ALL_LANGUAGES,
  languageHref,
  notInTheProject,
} from './language-copy';
import { LanguageEditor } from './language-editor';
import { AreaLink, AreaPage, LanguagesUnreadable, ProjectLink, useArrival } from './languages-area';
import type { ResolvedLanguage } from './resolve-languages';

/**
 * `/workspace/{projectId}/languages/{languageId}` — frames L6 to L14 of the
 * approved design (P9b): one page for a Language's overview and its settings (B2).
 *
 * A Language that isn't here is said in place (P11, L11). A Project that isn't
 * here never reaches it: the route goes to `/` first (OP-07).
 */
export type LanguageResult =
  | Exclude<ResolvedLanguage, { status: 'not-here' }>
  | Extract<ResolvedLanguage, { missing: 'language' }>;

export function LanguagePage({
  projectId,
  languageId,
  result,
}: {
  projectId: string;
  languageId: string;
  result: LanguageResult;
}) {
  const { heading, isAuthors, retry } = useArrival(
    languageHref(projectId, languageId),
    result.status === 'found' || result.status === 'not-here' ? result.status : null,
  );
  const all = languagesHref(projectId);

  switch (result.status) {
    case 'found':
      return (
        <LanguageEditor
          key={result.language.id}
          headingRef={heading}
          project={result.project}
          language={result.language}
          changesUnavailable={result.changesUnavailable}
          onGone={retry}
        />
      );
    case 'not-here':
      return (
        <AreaPage
          headingRef={heading}
          up={<AreaLink href={all}>{LANGUAGES}</AreaLink>}
          title={CANT_FIND_THE_LANGUAGE}
        >
          <p className="text-body wrap-anywhere">{notInTheProject(result.project.name)}</p>
          <p>
            <AreaLink href={all}>{SHOW_ALL_LANGUAGES}</AreaLink>
          </p>
        </AreaPage>
      );
    case 'cant-read-languages':
      return (
        <AreaPage up={<ProjectLink project={result.project} />} title={LANGUAGES}>
          <LanguagesUnreadable
            location={result.location}
            traceId={result.traceId}
            isAuthors={isAuthors}
            onRetry={retry}
          />
        </AreaPage>
      );
    default:
      return (
        <CantOpenTheProject
          traceId={result.traceId}
          heading={errorHeading(result)}
          line={errorLine(result)}
          userCaused={isAuthors}
          onRetry={retry}
        />
      );
  }
}
