'use server';

import type { DismissCopyResult } from '@sayva/application';
import { projectService } from '@/composition-root';

/** Hides the notice of an uncertain copy, and decides nothing about it — ADR-006 WL-24. */
export async function dismissCopyAction(operationId: unknown): Promise<DismissCopyResult> {
  if (typeof operationId !== 'string') {
    throw new TypeError('dismissCopyAction expects the operation id as a string.');
  }
  return projectService().dismissCopy({ operationId });
}
