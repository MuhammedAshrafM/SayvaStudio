'use server';

import type { DeletionReviewResult } from '@sayva/application';
import { projectService } from '@/composition-root';

/** What an interrupted deletion deleted, and what is left — ADR-006 WL-21. It changes nothing. */
export async function reviewDeletionAction(operationId: unknown): Promise<DeletionReviewResult> {
  if (typeof operationId !== 'string') {
    throw new TypeError('reviewDeletionAction expects the operation id as a string.');
  }
  return projectService().reviewDeletion({ operationId });
}
