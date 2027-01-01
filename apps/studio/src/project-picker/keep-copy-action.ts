'use server';

import type { KeepCopyResult } from '@sayva/application';
import { projectService } from '@/composition-root';

/** Accepts a copy that differs from its record — ADR-006 WL-16. */
export async function keepCopyAction(operationId: unknown): Promise<KeepCopyResult> {
  if (typeof operationId !== 'string') {
    throw new TypeError('keepCopyAction expects the operation id as a string.');
  }
  return projectService().keepCopy({ operationId });
}
