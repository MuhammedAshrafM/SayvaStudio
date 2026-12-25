'use server';

import { deleteProjectUseCase, type DeleteProjectResult } from '@sayva/application';
import { projectDeleteDeps } from '@/composition-root';

/** The Delete command's serializable Server Action boundary. */
export async function deleteProjectAction(projectId: unknown): Promise<DeleteProjectResult> {
  if (typeof projectId !== 'string') {
    throw new TypeError('deleteProjectAction expects the ProjectId as a string.');
  }
  return deleteProjectUseCase(projectDeleteDeps(), { id: projectId });
}
