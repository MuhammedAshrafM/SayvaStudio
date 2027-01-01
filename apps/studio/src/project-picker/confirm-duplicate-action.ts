'use server';

import type { DuplicateProjectResult } from '@sayva/application';
import { projectService } from '@/composition-root';

/**
 * Answers the question a Duplicate asked — ADR-006 WL-15.
 *
 * Only the operation's id arrives. What was asked is held by the server, so a
 * page can't change what it is agreeing to.
 */
export async function confirmDuplicateAction(
  operationId: unknown,
): Promise<DuplicateProjectResult> {
  if (typeof operationId !== 'string') {
    throw new TypeError('confirmDuplicateAction expects the operation id as a string.');
  }
  return projectService().confirmDuplicate({ operationId });
}
