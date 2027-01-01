import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { LANGUAGES } from '@/language-management/language-copy';
import { LanguageListPage } from '@/language-management/language-list-page';
import { resolveLanguages } from '@/language-management/resolve-languages';
import {
  CANT_READ_THE_LANGUAGES,
  errorHeading,
  tabTitle,
} from '@/workspace-entry/workspace-entry-copy';

/**
 * `/workspace/{projectId}/languages` — a Project's Languages (ADR-004 WS-09,
 * ADR-005 OP-13). Before the shell, and outside the URL contract, like the
 * Workspace Entry it is reached from. Read on every request (OP-02).
 */
export const dynamic = 'force-dynamic';

type LanguagesRouteProps = { params: Promise<{ projectId: string }> };

export async function generateMetadata({ params }: LanguagesRouteProps): Promise<Metadata> {
  const result = await resolveLanguages((await params).projectId);
  switch (result.status) {
    case 'not-here':
      return {};
    case 'listed':
      return { title: tabTitle(LANGUAGES) };
    case 'cant-read-languages':
      return { title: tabTitle(CANT_READ_THE_LANGUAGES) };
    default:
      return { title: tabTitle(errorHeading(result)) };
  }
}

/** A Project that isn't here returns to `/`, as from the Workspace Entry (OP-07). */
export default async function LanguagesPage({ params }: LanguagesRouteProps) {
  const { projectId } = await params;
  const result = await resolveLanguages(projectId);
  if (result.status === 'not-here') redirect('/');
  return <LanguageListPage projectId={projectId} result={result} />;
}
