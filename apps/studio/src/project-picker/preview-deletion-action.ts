'use server';

import type { DeletionPreviewResult } from '@sayva/application';
import { projectService } from '@/composition-root';

/**
 * What deleting a Project would delete, read before the author confirms it —
 * ADR-005 OP-13. It changes nothing.
 */
export async function previewDeletionAction(projectId: unknown): Promise<DeletionPreviewResult> {
  if (typeof projectId !== 'string') {
    throw new TypeError('previewDeletionAction expects the ProjectId as a string.');
  }
  return projectService().previewDeletion({ id: projectId });
}
