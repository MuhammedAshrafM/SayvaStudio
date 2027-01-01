'use server';

import type { ResumeDeletionResult } from '@sayva/application';
import { projectService } from '@/composition-root';

/**
 * Finishes an interrupted deletion — ADR-006 WL-21.
 *
 * `confirmation` came with the review that the author agreed to, and goes back
 * unchanged. Whether it is genuine, whether it still describes what is left, and
 * whether anything can be removed safely here are the use case's to check.
 */
export async function resumeDeletionAction(
  operationId: unknown,
  confirmation: unknown,
): Promise<ResumeDeletionResult> {
  if (typeof operationId !== 'string' || typeof confirmation !== 'string') {
    throw new TypeError(
      "resumeDeletionAction expects the operation id and the review's confirmation as strings.",
    );
  }
  return projectService().resumeDeletion({ operationId, confirmation });
}
