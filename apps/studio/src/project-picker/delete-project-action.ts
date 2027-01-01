'use server';

import type { DeleteProjectResult } from '@sayva/application';
import { projectService } from '@/composition-root';

/**
 * The Delete command's serializable Server Action boundary.
 *
 * `confirmation` came with the preview that the author agreed to, and goes back
 * unchanged. A page can't make one: whether it is genuine, and still describes
 * the Project, is the use case's to check (ADR-004 WS-08).
 */
export async function deleteProjectAction(
  projectId: unknown,
  confirmation: unknown,
): Promise<DeleteProjectResult> {
  if (typeof projectId !== 'string' || typeof confirmation !== 'string') {
    throw new TypeError(
      "deleteProjectAction expects the ProjectId and the preview's confirmation as strings.",
    );
  }
  return projectService().deleteProject({ id: projectId, confirmation });
}
