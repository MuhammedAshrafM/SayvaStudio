import {
  createProject,
  isProjectId,
  renameProject,
  toProjectId,
  CURRENT_PROJECT_SCHEMA_VERSION,
  ProjectFileFailure,
  ProjectNameRequiredError,
  type Clock,
  type FailureTracer,
  type IdGenerator,
  type Project,
  type ProjectRepository,
  type UnreadableProject,
} from '@sayva/domain';
import {
  ProjectNotFoundError,
  ProjectUnsettledError,
  toProjectView,
  type CreateProjectResult,
  type OpenProjectResult,
  type ProjectFinding,
  type ProjectListView,
  type ProjectView,
} from './project-models.js';
import { settleCopies } from './copy-state.js';
import { isBeingDeleted, settleDeletions } from './deletion-state.js';
import { toEntryLabel } from './entry-label.js';
import type { ProjectWorkspaceDeps } from './project-workspace.js';
import { updatedAgo } from './updated-ago.js';

/**
 * Create, Open, List and Save — Roadmap Phase 2 scope. With `duplicate-project`
 * and `delete-project` they are the Architecture Blueprint §4 table minus
 * ImportProject/ExportProject, which the Roadmap defers to Phase 12.
 *
 * Each is a Command or a Query that takes a Request Model, orchestrates
 * Domain objects through a repository, and returns a Response Model
 * (AD-02). None of them knows how storage works: they hold the
 * `ProjectRepository` port, which is exactly what leaves the filesystem
 * adapter free to arrive later without touching this layer.
 */

export type ProjectUseCaseDeps = {
  projects: ProjectRepository;
  ids: IdGenerator;
  clock: Clock;
};

/** Loads a Project or fails loudly. Shared by every use case that takes an id. */
async function load(deps: ProjectUseCaseDeps, id: string): Promise<Project> {
  const project = await deps.projects.findById(toProjectId(id));
  if (project === null) throw new ProjectNotFoundError(id);
  return project;
}

// --- CreateProject --------------------------------------------------------

/**
 * The name, and nothing else — the Create decision closure's B9.
 *
 * `schemaVersion` is not here because the build supplies it, never the
 * caller: ADR-003 SR-07 fixed `CURRENT_PROJECT_SCHEMA_VERSION`, and the
 * canonical Create design has the author supply "a name and nothing else".
 * `tags` is not here because no canonical source makes it author-facing.
 */
export type CreateProjectRequest = { name: string };

/**
 * What the Create command needs: the ordinary Project dependencies plus the
 * tracer. Its own type, like `ProjectListUseCaseDeps`, so the tracer reaches
 * this command and the list query and nothing else (ADR-003 SR-11 and its
 * Create extension) — never `ProjectUseCaseDeps` as a whole.
 */
export type CreateProjectUseCaseDeps = ProjectUseCaseDeps & { tracer: FailureTracer };

/**
 * Command. Creates a Project and persists it, reporting one of the three
 * outcomes the canonical Create design shows (Screens §04 §3).
 *
 * Only two failures are outcomes, and each is caught by its exact type:
 *
 * - `ProjectNameRequiredError` — Domain's name rule — is `invalid-name`.
 *   Nothing is written and nothing is traced: the author's name was
 *   refused, the storage never came into it.
 * - `ProjectFileFailure` — the port's failure contract (SR-10) — is
 *   `write-failed`. The tracer is asked once for this occurrence (SR-11's
 *   Create extension), and its `location` travels with the trace ID.
 *
 * Anything else — another invariant, a broken adapter, a bug — is a defect
 * and is rethrown untraced, rather than dressed up as a name the author
 * must fix or a folder they must repair.
 */
export async function createProjectUseCase(
  deps: CreateProjectUseCaseDeps,
  request: CreateProjectRequest,
): Promise<CreateProjectResult> {
  let project: Project;
  try {
    project = createProject(
      { name: request.name, schemaVersion: CURRENT_PROJECT_SCHEMA_VERSION },
      { ids: deps.ids, clock: deps.clock },
    );
  } catch (error) {
    if (error instanceof ProjectNameRequiredError) return { status: 'invalid-name' };
    throw error;
  }

  try {
    await deps.projects.save(project, null);
  } catch (failure) {
    if (!(failure instanceof ProjectFileFailure)) throw failure;
    return {
      status: 'write-failed',
      traceId: deps.tracer.trace(failure),
      location: failure.location,
    };
  }

  return { status: 'created', project: toProjectView(project) };
}

// --- OpenProject ----------------------------------------------------------

/** The raw id as it arrived — a route parameter, not yet known to be one. */
export type OpenProjectRequest = { id: string };

/**
 * What Open needs: the ordinary Project dependencies plus the tracer — ADR-003
 * SR-11's Open extension. Its own type, like the list query's and the Create
 * command's, so the tracer reaches Open through Open's dependencies and never
 * through `ProjectUseCaseDeps` as a whole (ADR-005 OP-09).
 */
export type OpenProjectUseCaseDeps = ProjectUseCaseDeps & { tracer: FailureTracer };

/**
 * Query. Opens one Project, reporting one of the three outcomes ADR-005 OP-07
 * defines, in the order OP-09 fixes:
 *
 * 1. An id `isProjectId` rejects is `not-here`, before any read and without a
 *    trace. It never reaches `toProjectId`, whose error message would echo it.
 * 2. `findById` answering `null` is `not-here`, untraced: no file holds that
 *    id — the file, the workspace folder, or the folder setting has changed.
 * 3. `ProjectFileFailure` — the port's failure contract (SR-10) — is
 *    `cant-read`. The tracer is asked once for this occurrence, and the
 *    failure's `location` travels with the trace ID.
 * 4. Anything else is a defect and is rethrown untraced, rather than
 *    presented as a file the author must repair.
 * 5. Otherwise the Project is `opened`, as its Response Model.
 *
 * It reads and never writes. The mapping to a Response Model sits outside
 * the read's `try`, so a mapping defect can never pass for a read failure.
 */
export async function openProjectUseCase(
  deps: OpenProjectUseCaseDeps,
  request: OpenProjectRequest,
): Promise<OpenProjectResult> {
  if (!isProjectId(request.id)) return { status: 'not-here' };

  let project: Project | null;
  try {
    project = await deps.projects.findById(toProjectId(request.id));
  } catch (failure) {
    if (!(failure instanceof ProjectFileFailure)) throw failure;
    return {
      status: 'cant-read',
      traceId: deps.tracer.trace(failure),
      location: failure.location,
    };
  }

  if (project === null) return { status: 'not-here' };
  return { status: 'opened', project: toProjectView(project) };
}

/**
 * Query. Every Project, most recently edited first.
 *
 * The order is decided here, in the Query's View Model assembly, because
 * AD-07 puts "any decision-worthy logic" there — never in a Server
 * Component — and a list's default order is exactly that kind of decision:
 * left to each consumer, two screens could disagree about what "the project
 * list" is. The canonical Project Picker design (Screens §04) reads
 * "`updatedAt` descending … client-side — no port change", and PP-04 records
 * that as *outside the repository and outside a server-side data query*,
 * which this is. `ProjectRepository.findAll()` sorts nothing and takes no
 * sort parameter.
 *
 * There is deliberately **no tie-breaker**. Two Projects edited at the same
 * instant compare equal and keep whatever relative order the repository
 * returned them in — `Array.prototype.sort` is stable. No source ranks one
 * equally-recent Project above another, and ordering by name or id here would
 * be inventing a rule the design never stated.
 *
 * The port's array is copied before sorting: it is `readonly`, and sorting it
 * in place would reorder the repository's own result behind its back.
 */
export async function listProjectsUseCase(deps: ProjectUseCaseDeps): Promise<ListedProjects> {
  const { projects, unreadable } = await deps.projects.findAll();
  return { projects: [...projects].sort(mostRecentlyUpdatedFirst).map(toProjectView), unreadable };
}

/** The Projects that can be read, and the files that can't be (T29). */
export type ListedProjects = {
  readonly projects: readonly ProjectView[];
  readonly unreadable: readonly UnreadableProject[];
};

function mostRecentlyUpdatedFirst(a: Project, b: Project): number {
  return b.metadata.updatedAt.getTime() - a.metadata.updatedAt.getTime();
}

/**
 * What the Project list query needs: the ordinary Project dependencies plus
 * the tracer. A separate type rather than a new field on `ProjectUseCaseDeps`,
 * so the tracer reaches this one query and no other use case — ADR-003 SR-11
 * scopes tracing to the Project list's read failure.
 */
export type ProjectListUseCaseDeps = ProjectUseCaseDeps & { tracer: FailureTracer };

/** The list, and one notice for each Project's file that can't be read. */
export type ProjectListReading = {
  readonly list: ProjectListView;
  readonly unreadable: readonly ProjectFinding[];
};

/**
 * Query. The Project list as the Project Picker renders it: the list, the
 * first-run state, or a traced read failure. With it comes a traced notice for
 * each file that can't be read: the other Projects are listed all the same (T29).
 *
 * Every choice between those is made here, per AD-07, so a Server Component
 * never has to catch, count or format anything. The Projects themselves come
 * from `listProjectsUseCase` unchanged — same PP-04 order.
 *
 * On a read failure the repository throws a `ProjectFileFailure`, the port's
 * Domain-side failure contract (ADR-003 SR-10). Its `location` goes into the
 * error state; the tracer is asked once for a trace ID for this occurrence
 * (SR-11), minted for it and never derived from the failure — not its
 * location, not a framework digest. Nothing is written to the repository: a
 * failed read changes nothing on disk.
 *
 * Only that failure is caught. Anything else is not a read failure — it is a
 * defect — and is rethrown rather than presented as "Can't read the projects
 * folder", which would name the wrong problem. This narrows the temporary
 * catch-all RB-2 shipped with, which was waiting for exactly this contract.
 *
 * `now` is read once, so every row's `updatedAgo` is measured against the same
 * instant.
 */
export async function viewProjectListUseCase(
  deps: ProjectListUseCaseDeps,
): Promise<ProjectListReading> {
  let found: ListedProjects;
  try {
    found = await listProjectsUseCase(deps);
  } catch (failure) {
    if (!(failure instanceof ProjectFileFailure)) throw failure;
    const traceId = deps.tracer.trace(failure);
    return { list: { status: 'error', traceId, location: failure.location }, unreadable: [] };
  }

  const unreadable = found.unreadable.map(({ entry, project, failure }) => ({
    kind: 'unreadable-project' as const,
    entry: toEntryLabel(entry),
    projectId: project,
    traceId: deps.tracer.trace(failure),
  }));
  // Files that can't be read are Projects, too: this is no first run.
  if (found.projects.length === 0 && unreadable.length === 0) {
    return { list: { status: 'first-run' }, unreadable };
  }

  const now = deps.clock.now();
  const projects = found.projects.map(({ id, name, updatedAt }) => ({
    id,
    name,
    updatedAt,
    updatedAgo: updatedAgo(new Date(updatedAt), now),
  }));
  return { list: { status: 'listed', projects }, unreadable };
}

// --- SaveProject ----------------------------------------------------------

export type SaveProjectRequest = {
  id: string;
  /** The only field a Project can currently change. */
  name: string;
};

/**
 * Command. Applies an edit and persists it.
 *
 * Renaming is the whole of "save" in this phase, because `name` is the only
 * mutable field a Project has: its Languages are stored on their own, and
 * `schemaVersion` is written once by the build that created the file.
 *
 * A Project with an open Duplicate or deletion can't be edited (ADR-006 WL-16):
 * the edit would later look like damage. Open operations are settled first, so
 * that one whose outcome was only not written down yet doesn't count.
 */
export async function saveProjectUseCase(
  deps: ProjectWorkspaceDeps,
  request: SaveProjectRequest,
): Promise<ProjectView> {
  const project = await load(deps, request.id);
  const renamed = renameProject(project, request.name, deps.clock);
  const { unsettled } = await settleCopies(deps);
  const beingDeleted = isBeingDeleted(await settleDeletions(deps), project.id);
  if (beingDeleted || unsettled.some(({ copy }) => copy.copy === project.id)) {
    throw new ProjectUnsettledError(project.id);
  }
  await deps.projects.save(renamed, project);
  return toProjectView(renamed);
}
