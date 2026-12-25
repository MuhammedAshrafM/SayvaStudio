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
} from '@sayva/domain';
import {
  ProjectNotFoundError,
  toProjectView,
  type CreateProjectResult,
  type DeleteProjectResult,
  type DuplicateProjectResult,
  type OpenProjectResult,
  type ProjectListView,
  type ProjectView,
} from './project-models.js';
import { updatedAgo } from './updated-ago.js';

/**
 * The five Project use cases — Roadmap Phase 2 scope, and the Architecture
 * Blueprint §4 table minus ImportProject/ExportProject, which the Roadmap
 * defers to Phase 12.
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
    await deps.projects.save(project);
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
 * which this is. `ProjectRepository.findAll()` is untouched and takes no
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
export async function listProjectsUseCase(
  deps: ProjectUseCaseDeps,
): Promise<readonly ProjectView[]> {
  const projects = await deps.projects.findAll();
  return [...projects].sort(mostRecentlyUpdatedFirst).map(toProjectView);
}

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

/**
 * Query. The Project list as the Project Picker renders it: the list, the
 * first-run state, or a traced read failure.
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
): Promise<ProjectListView> {
  let projects: readonly ProjectView[];
  try {
    projects = await listProjectsUseCase(deps);
  } catch (failure) {
    if (!(failure instanceof ProjectFileFailure)) throw failure;
    return { status: 'error', traceId: deps.tracer.trace(failure), location: failure.location };
  }

  if (projects.length === 0) return { status: 'first-run' };

  const now = deps.clock.now();
  return {
    status: 'listed',
    projects: projects.map((project) => ({
      id: project.id,
      name: project.name,
      updatedAt: project.updatedAt,
      updatedAgo: updatedAgo(new Date(project.updatedAt), now),
    })),
  };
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
 * mutable field a Project has: the owned Language list arrives with Phase 3,
 * and `schemaVersion` is written once by the build that created the file.
 */
export async function saveProjectUseCase(
  deps: ProjectUseCaseDeps,
  request: SaveProjectRequest,
): Promise<ProjectView> {
  const project = await load(deps, request.id);
  const renamed = renameProject(project, request.name, deps.clock);
  await deps.projects.save(renamed);
  return toProjectView(renamed);
}

// --- DuplicateProject -----------------------------------------------------

export type DuplicateProjectRequest = {
  id: string;
  /** The copy's name. Required, like any Project's — it is a new entity. */
  name: string;
};

/**
 * What the Duplicate command needs: the ordinary Project dependencies plus
 * the tracer — ADR-003 SR-11's Duplicate extension. Its own type, like
 * Create's and Open's, so the tracer reaches this command through its own
 * dependencies and never through `ProjectUseCaseDeps` as a whole.
 */
export type DuplicateProjectUseCaseDeps = ProjectUseCaseDeps & { tracer: FailureTracer };

/**
 * Command. Copies a Project under a fresh identity, reporting one of the five
 * outcomes the Duplicate closure defines (D1–D10, Screens §04 §7), in this
 * order:
 *
 * 1. The name, before anything is read (D3). Domain's name rule is applied
 *    the only way Domain offers it — by `createProject` — with the name and
 *    the current schema version and nothing from the source. That Project is
 *    discarded: it is never saved and never becomes the copy. A refused name
 *    is `invalid-name`, with no file read, no write and no trace. The extra
 *    id and clock reading it costs were accepted with the closure.
 * 2. The source, as Open classifies it (ADR-005 OP-07, OP-09). An id
 *    `isProjectId` rejects is `not-here` before any read; `findById`
 *    answering `null` is `not-here`; neither is traced. `ProjectFileFailure`
 *    is `cant-read`, traced once.
 * 3. The copy: a second `createProject`, with the same name and the source's
 *    `tags`. A new `ProjectId` and new timestamps, never the source's —
 *    Domain Model §5 forbids reusing an id, and a copy carrying the
 *    original's `createdAt` would claim a history it does not have. Written
 *    at `CURRENT_PROJECT_SCHEMA_VERSION`, whatever version the source was
 *    read at, because this build is the one writing it — the closure's copy
 *    table, as B9 has it for Create. `notes` is not copied: `createProject`
 *    takes none.
 * 4. The write. `ProjectFileFailure` is `write-failed`, traced once.
 *
 * Anything else is a defect and is rethrown untraced. The source is only
 * read, so it is left exactly as it was. Only the Project record is copied,
 * which is the whole of it in this phase — Languages and Assets become real
 * work when those aggregates exist.
 */
export async function duplicateProjectUseCase(
  deps: DuplicateProjectUseCaseDeps,
  request: DuplicateProjectRequest,
): Promise<DuplicateProjectResult> {
  const factory = { ids: deps.ids, clock: deps.clock };

  try {
    createProject({ name: request.name, schemaVersion: CURRENT_PROJECT_SCHEMA_VERSION }, factory);
  } catch (error) {
    if (error instanceof ProjectNameRequiredError) return { status: 'invalid-name' };
    throw error;
  }

  if (!isProjectId(request.id)) return { status: 'not-here' };

  let source: Project | null;
  try {
    source = await deps.projects.findById(toProjectId(request.id));
  } catch (failure) {
    if (!(failure instanceof ProjectFileFailure)) throw failure;
    return {
      status: 'cant-read',
      traceId: deps.tracer.trace(failure),
      location: failure.location,
    };
  }
  if (source === null) return { status: 'not-here' };

  const copy = createProject(
    {
      name: request.name,
      schemaVersion: CURRENT_PROJECT_SCHEMA_VERSION,
      tags: source.metadata.tags,
    },
    factory,
  );

  try {
    await deps.projects.save(copy);
  } catch (failure) {
    if (!(failure instanceof ProjectFileFailure)) throw failure;
    return {
      status: 'write-failed',
      traceId: deps.tracer.trace(failure),
      location: failure.location,
    };
  }

  return { status: 'duplicated', project: toProjectView(copy) };
}

// --- DeleteProject --------------------------------------------------------

export type DeleteProjectRequest = { id: string };

/** Delete's own tracer dependency — failures are traced only in this command. */
export type DeleteProjectUseCaseDeps = ProjectUseCaseDeps & { tracer: FailureTracer };

/**
 * Command. Removes a Project.
 *
 * Destructive, per Domain Model §8 — the record goes, rather than a flag
 * being set. The `Deleted` lifecycle state names that outcome; it is never
 * a value a stored Project carries.
 *
 * The read first confirms that the Project is present and readable. Missing
 * files are `not-here`; expected read and removal failures are traced here.
 */
export async function deleteProjectUseCase(
  deps: DeleteProjectUseCaseDeps,
  request: DeleteProjectRequest,
): Promise<DeleteProjectResult> {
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

  try {
    await deps.projects.delete(project.id);
  } catch (failure) {
    if (!(failure instanceof ProjectFileFailure)) throw failure;
    return {
      status: 'delete-failed',
      traceId: deps.tracer.trace(failure),
      location: failure.location,
    };
  }

  return { status: 'deleted' };
}
