import 'server-only';

import { cache } from 'react';
import { languageService, projectService } from '@/composition-root';
import type { LanguagesSummary, ResolvedWorkspace } from './workspace-entry-copy';

/**
 * Resolves a workspace URL's Project, and how many Languages it has (N2) — once
 * per request.
 *
 * ADR-005 OP-02 resolves the Project on every request through the existing
 * `openProjectUseCase`; nothing else holds the open Project. The page and its
 * `generateMetadata` both need the result, and resolving twice would read
 * the file twice and, for a read failure, trace it twice.
 *
 * React's `cache` is used only as the M1 ruling allows (ADR-005 OP-09):
 * request-scoped memoization. It is not a persistent cache or a global store —
 * each request starts empty, so a refresh or a Retry resolves again.
 */
export const resolveWorkspace = cache(async (projectId: string): Promise<ResolvedWorkspace> => {
  const opened = await projectService().openProject({ id: projectId });
  if (opened.status !== 'opened') return opened;

  const listed = await languageService().listLanguages({ projectId });
  switch (listed.status) {
    // Something changed between the two reads. The newer answer counts.
    case 'not-here':
      return { status: 'not-here' };
    case 'unfinished-deletion':
    case 'unavailable':
      return listed;
    default:
      return { ...opened, languages: summarize(listed) };
  }
});

/** A Project whose Languages can't be read still opens (T4). */
function summarize(
  listed:
    | { status: 'listed'; languages: readonly unknown[] }
    | { status: 'cant-read'; traceId: string; location: string },
): LanguagesSummary {
  return listed.status === 'listed'
    ? { status: 'counted', count: listed.languages.length }
    : listed;
}
