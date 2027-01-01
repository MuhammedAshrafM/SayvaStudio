import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { CANT_FIND_THE_LANGUAGE, languageTitle } from '@/language-management/language-copy';
import { LanguagePage } from '@/language-management/language-page';
import { resolveLanguage } from '@/language-management/resolve-languages';
import {
  CANT_READ_THE_LANGUAGES,
  errorHeading,
  tabTitle,
} from '@/workspace-entry/workspace-entry-copy';

/**
 * `/workspace/{projectId}/languages/{languageId}` — one Language (ADR-005 OP-13).
 * Read on every request (OP-02).
 */
export const dynamic = 'force-dynamic';

type LanguageRouteProps = { params: Promise<{ projectId: string; languageId: string }> };

export async function generateMetadata({ params }: LanguageRouteProps): Promise<Metadata> {
  const { projectId, languageId } = await params;
  const result = await resolveLanguage(projectId, languageId);
  switch (result.status) {
    case 'found':
      return { title: languageTitle(result.language.name) };
    case 'not-here':
      return 'missing' in result ? { title: languageTitle(CANT_FIND_THE_LANGUAGE) } : {};
    case 'cant-read-languages':
      return { title: tabTitle(CANT_READ_THE_LANGUAGES) };
    default:
      return { title: tabTitle(errorHeading(result)) };
  }
}

/** Only a missing Project returns to `/` (OP-07). A missing Language is said here (P11). */
export default async function Page({ params }: LanguageRouteProps) {
  const { projectId, languageId } = await params;
  const result = await resolveLanguage(projectId, languageId);
  if (result.status === 'not-here' && !('missing' in result)) redirect('/');
  return <LanguagePage projectId={projectId} languageId={languageId} result={result} />;
}
