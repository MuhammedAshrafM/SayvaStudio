import { describe, expect, expectTypeOf, it } from 'vitest';
import * as application from './index';
import type { DeleteProjectResult, DeleteRefusal, UnavailableResult } from './index';

/**
 * The package's public surface.
 *
 * A Phase 0 smoke test until Phase 2 gave it something real to assert. It
 * pinned "exports nothing yet", which was true then and is the thing that
 * changed. What it guards now is the boundary itself: ADR-002 DR-05 makes
 * this barrel the only way in, so an accidental export widens the contract
 * as surely as an accidental import would.
 */
const EXPECTED_SURFACE = [
  'CopyLedger',
  'ProjectNotFoundError',
  'ProjectUnsettledError',
  'createLanguageService',
  'createProjectService',
  'createProjectUseCase',
  'createWorkspaceQueue',
  'deleteProjectUseCase',
  'duplicateProjectUseCase',
  'listProjectsUseCase',
  'localeName',
  'openProjectUseCase',
  'saveProjectUseCase',
  'toProjectView',
  'viewProjectListUseCase',
];

describe('@sayva/application public surface', () => {
  it('exports exactly what it means to', () => {
    expect(Object.keys(application).sort()).toEqual(EXPECTED_SURFACE);
  });

  it('exports the complete Delete result contract through the package root', () => {
    expectTypeOf<DeleteProjectResult>().toEqualTypeOf<
      | { readonly status: 'deleted' }
      | { readonly status: 'not-here' }
      | { readonly status: 'cant-read'; readonly traceId: string; readonly location: string }
      | { readonly status: 'delete-failed'; readonly traceId: string; readonly location: string }
      | { readonly status: 'review-again'; readonly traceId: string }
      | { readonly status: 'unfinished'; readonly traceId: string; readonly location: string }
      | DeleteRefusal
      | UnavailableResult
    >();
  });

  it('resolves its @sayva/domain dependency through the real toolchain', async () => {
    // The one allowed edge (DR-02). Loading proves it resolves through
    // domain's exports map, not by reaching past it.
    await expect(import('@sayva/domain')).resolves.toBeTypeOf('object');
  });
});
