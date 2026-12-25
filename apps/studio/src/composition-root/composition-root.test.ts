// @vitest-environment node
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createProjectUseCase,
  deleteProjectUseCase,
  duplicateProjectUseCase,
  openProjectUseCase,
} from '@sayva/application';
import {
  WORKSPACE_ROOT_ENV,
  projectCreateDeps,
  projectDuplicateDeps,
  projectDeleteDeps,
  projectListDeps,
  projectOpenDeps,
  projectUseCaseDeps,
  resetCompositionRoot,
} from './index';

/**
 * `server-only` is a marker: outside the `react-server` condition its entry
 * throws, which is how it keeps this module out of client bundles. A unit
 * test is neither a client bundle nor a React server, so the marker is
 * stubbed here — and only the marker (Vitest hoists this above the imports).
 * Everything below runs the real module against the real adapters.
 */
vi.mock('server-only', () => ({}));

let root: string;

beforeEach(async () => {
  root = await mkdtemp(path.join(os.tmpdir(), 'sayva-composition-root-'));
  vi.stubEnv(WORKSPACE_ROOT_ENV, root);
  resetCompositionRoot();
});

afterEach(async () => {
  resetCompositionRoot();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  await rm(root, { recursive: true, force: true });
});

describe('Composition Root — the Open dependency set (ADR-005 OP-09, ADR-003 SR-11)', () => {
  it('gives Open a tracer, and never gives the base set one', () => {
    expect(projectOpenDeps().tracer).toEqual({ trace: expect.any(Function) });
    expect('tracer' in projectUseCaseDeps()).toBe(false);
  });

  it("builds Open's set from the base set's adapters", () => {
    const base = projectUseCaseDeps();
    const open = projectOpenDeps();
    expect(open.projects).toBe(base.projects);
    expect(open.ids).toBe(base.ids);
    expect(open.clock).toBe(base.clock);
  });

  it("keeps Open's set its own — not the list query's and not Create's", () => {
    const open = projectOpenDeps();
    expect(open).not.toBe(projectListDeps());
    expect(open).not.toBe(projectCreateDeps());
    expect(open.tracer).not.toBe(projectListDeps().tracer);
    expect(open.tracer).not.toBe(projectCreateDeps().tracer);
  });

  it('memoises the set for the life of the process', () => {
    expect(projectOpenDeps()).toBe(projectOpenDeps());
  });

  it("resetCompositionRoot clears Open's set too", () => {
    const before = projectOpenDeps();
    resetCompositionRoot();
    const after = projectOpenDeps();
    expect(after).not.toBe(before);
    expect(after.tracer).not.toBe(before.tracer);
  });

  it('composes Open end to end: opened, not-here and cant-read against a real workspace', async () => {
    const created = await createProjectUseCase(projectCreateDeps(), { name: 'ArSL Curriculum' });
    if (created.status !== 'created') throw new Error(`expected created, got ${created.status}`);

    const corruptId = '7c9e6679-7425-40de-944b-e07fc1f90ae7';
    const corruptFile = path.join(root, `${corruptId}.sayva`);
    await writeFile(corruptFile, '{ not json', 'utf8');

    const diagnostics = vi.spyOn(console, 'error').mockImplementation(() => {});

    const opened = await openProjectUseCase(projectOpenDeps(), { id: created.project.id });
    expect(opened).toEqual({ status: 'opened', project: created.project });

    expect(await openProjectUseCase(projectOpenDeps(), { id: 'not-a-uuid' })).toEqual({
      status: 'not-here',
    });
    expect(
      await openProjectUseCase(projectOpenDeps(), { id: '00000000-0000-4000-8000-000000000000' }),
    ).toEqual({ status: 'not-here' });
    expect(diagnostics).not.toHaveBeenCalled();

    const unreadable = await openProjectUseCase(projectOpenDeps(), { id: corruptId });
    if (unreadable.status !== 'cant-read')
      throw new Error(`expected cant-read, got ${unreadable.status}`);
    expect(unreadable.location).toBe(corruptFile);
    expect(diagnostics).toHaveBeenCalledTimes(1);
    expect(diagnostics.mock.calls[0]?.[0]).toBe(`Trace ID ${unreadable.traceId}`);
  });
});

describe('Composition Root — the Duplicate dependency set (ADR-003 SR-11)', () => {
  it('gives Duplicate a tracer, and never gives the base set one', () => {
    expect(projectDuplicateDeps().tracer).toEqual({ trace: expect.any(Function) });
    expect('tracer' in projectUseCaseDeps()).toBe(false);
  });

  it("builds Duplicate's set from the base set's adapters", () => {
    const base = projectUseCaseDeps();
    const duplicate = projectDuplicateDeps();
    expect(duplicate.projects).toBe(base.projects);
    expect(duplicate.ids).toBe(base.ids);
    expect(duplicate.clock).toBe(base.clock);
  });

  it("keeps Duplicate's set its own — not the list query's, Create's or Open's", () => {
    const duplicate = projectDuplicateDeps();
    for (const other of [projectListDeps(), projectCreateDeps(), projectOpenDeps()]) {
      expect(duplicate).not.toBe(other);
      expect(duplicate.tracer).not.toBe(other.tracer);
    }
  });

  it('memoises the set, and resetCompositionRoot clears it', () => {
    const before = projectDuplicateDeps();
    expect(projectDuplicateDeps()).toBe(before);
    resetCompositionRoot();
    expect(projectDuplicateDeps()).not.toBe(before);
  });

  it('composes Duplicate end to end against a real workspace', async () => {
    const created = await createProjectUseCase(projectCreateDeps(), { name: 'ArSL Curriculum' });
    if (created.status !== 'created') throw new Error(`expected created, got ${created.status}`);
    const diagnostics = vi.spyOn(console, 'error').mockImplementation(() => {});

    const copied = await duplicateProjectUseCase(projectDuplicateDeps(), {
      id: created.project.id,
      name: 'ArSL Curriculum — Spring',
    });
    if (copied.status !== 'duplicated')
      throw new Error(`expected duplicated, got ${copied.status}`);
    expect(copied.project.id).not.toBe(created.project.id);

    const corruptId = '7c9e6679-7425-40de-944b-e07fc1f90ae7';
    const corruptFile = path.join(root, `${corruptId}.sayva`);
    await writeFile(corruptFile, '{ not json', 'utf8');
    const unreadable = await duplicateProjectUseCase(projectDuplicateDeps(), {
      id: corruptId,
      name: 'Copy',
    });
    if (unreadable.status !== 'cant-read')
      throw new Error(`expected cant-read, got ${unreadable.status}`);
    expect(unreadable.location).toBe(corruptFile);
    expect(diagnostics).toHaveBeenCalledTimes(1);
    expect(diagnostics.mock.calls[0]?.[0]).toBe(`Trace ID ${unreadable.traceId}`);
  });
});

describe('Composition Root — the Delete dependency set (Phase 2 lifecycle decisions)', () => {
  it('gives Delete a tracer and keeps it out of the base set', () => {
    expect(projectDeleteDeps().tracer).toEqual({ trace: expect.any(Function) });
    expect('tracer' in projectUseCaseDeps()).toBe(false);
  });

  it("builds Delete's set from the base adapters and keeps its tracer separate", () => {
    const base = projectUseCaseDeps();
    const deletion = projectDeleteDeps();
    expect(deletion.projects).toBe(base.projects);
    expect(deletion.ids).toBe(base.ids);
    expect(deletion.clock).toBe(base.clock);
    for (const other of [
      projectListDeps(),
      projectCreateDeps(),
      projectOpenDeps(),
      projectDuplicateDeps(),
    ]) {
      expect(deletion).not.toBe(other);
      expect(deletion.tracer).not.toBe(other.tracer);
    }
  });

  it('memoises Delete dependencies and resetCompositionRoot clears them', () => {
    const before = projectDeleteDeps();
    expect(projectDeleteDeps()).toBe(before);
    resetCompositionRoot();
    expect(projectDeleteDeps()).not.toBe(before);
    expect(projectDeleteDeps().tracer).not.toBe(before.tracer);
  });

  it('composes Delete against a real workspace and traces read failures', async () => {
    const created = await createProjectUseCase(projectCreateDeps(), { name: 'ArSL Curriculum' });
    if (created.status !== 'created') throw new Error(`expected created, got ${created.status}`);
    const diagnostics = vi.spyOn(console, 'error').mockImplementation(() => {});

    await expect(
      deleteProjectUseCase(projectDeleteDeps(), { id: created.project.id }),
    ).resolves.toEqual({
      status: 'deleted',
    });
    await expect(
      deleteProjectUseCase(projectDeleteDeps(), { id: created.project.id }),
    ).resolves.toEqual({
      status: 'not-here',
    });

    const corruptId = '7c9e6679-7425-40de-944b-e07fc1f90ae7';
    const corruptFile = path.join(root, `${corruptId}.sayva`);
    await writeFile(corruptFile, '{ not json', 'utf8');
    const unreadable = await deleteProjectUseCase(projectDeleteDeps(), { id: corruptId });
    if (unreadable.status !== 'cant-read')
      throw new Error(`expected cant-read, got ${unreadable.status}`);
    expect(unreadable.location).toBe(corruptFile);
    expect(diagnostics).toHaveBeenCalledTimes(1);
    expect(diagnostics.mock.calls[0]?.[0]).toBe(`Trace ID ${unreadable.traceId}`);
  });
});
