'use server';

import type { DuplicateProjectResult } from '@sayva/application';
import { projectService } from '@/composition-root';

/**
 * The Duplicate command's delivery mechanism — Architecture Blueprint §6: a
 * Server Action carries a Command use case, and only serializable Request
 * and Response Models cross it.
 *
 * Like the Create and Open actions, it checks shape and nothing else: that the
 * source id, the copy's name, the page's token and the attempt's id each arrived
 * as a string. Whether the name is valid is Domain's to decide, and whether the id names a Project is
 * the use case's — answered as `invalid-name` and `not-here`. Anything that
 * is not a string is a malformed call, and it fails as one.
 *
 * The token is the one the page was given (ADR-006 WL-14). A page can't make
 * one: whether it is genuine is the use case's to check. The attempt's id is the
 * page's own, and the same attempt sent again never makes a second copy (WL-19).
 */
export async function duplicateProjectAction(
  projectId: unknown,
  name: unknown,
  copyToken: unknown,
  operationId: unknown,
): Promise<DuplicateProjectResult> {
  if (
    typeof projectId !== 'string' ||
    typeof name !== 'string' ||
    typeof copyToken !== 'string' ||
    typeof operationId !== 'string'
  ) {
    throw new TypeError(
      "duplicateProjectAction expects the source ProjectId, the copy's name, the page's token and the attempt's id as strings.",
    );
  }
  return projectService().duplicateProject({ id: projectId, name, copyToken, operationId });
}
