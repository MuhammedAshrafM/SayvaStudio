import type { Project } from './project.js';
import type { ProjectId } from './project-id.js';

/**
 * The Project port — Architecture Blueprint §3, and AD-01: repository
 * interfaces live in Domain and are implemented in Infrastructure, because
 * Domain Services need to see them.
 *
 * findById, findAll and save are the Blueprint's own. Its `delete` was
 * withdrawn by ADR-003 SR-13: "remove what this id names" can only be done by
 * path, and a removal must act on the file it checked. `StoredContentsRemover`
 * removes instead.
 *
 * Every one returns a Promise, and that is a consequence rather than a
 * preference: the Blueprint defers the storage mechanism to a later
 * decision (§9 — direct Node `fs`, an Electron/Tauri host, or the browser
 * File System Access API), and two of those three are asynchronous only.
 * A synchronous port would have decided that question by accident.
 */
export interface ProjectRepository {
  findById(id: ProjectId): Promise<Project | null>;
  /** Fails only when the Projects can't be listed at all. */
  findAll(): Promise<StoredProjects>;
  /**
   * Stores a Project, in place of `previous` or, with `null`, as a new one. Fails
   * when something else is stored there, and then changes nothing (T21).
   */
  save(project: Project, previous: Project | null): Promise<void>;
}

/**
 * Every Project there is — ADR-003 SR-10, as extended by T29. One file that
 * can't be read hides no other, and is never left out in silence: that would look
 * like a deletion.
 */
export type StoredProjects = {
  readonly projects: readonly Project[];
  readonly unreadable: readonly UnreadableProject[];
};

/** A Project's file that is there and can't be read. */
export type UnreadableProject = {
  /** The file, described for a person. Not a path: nothing accepts it back. */
  readonly entry: string;
  /** The Project it is named after, if it is named after one. */
  readonly project: ProjectId | null;
  readonly failure: ProjectFileFailure;
};

/**
 * The port's failure contract — ADR-003 SR-10.
 *
 * A repository that cannot read or write where Projects are kept throws one
 * of these. It carries the affected `location` because the canonical Project
 * Picker's error state names it, and it is declared here, beside the port,
 * because that is the only place both Application and Infrastructure can see
 * (ADR-002 DR-02). Application catches it without ever importing
 * Infrastructure; Infrastructure's own error type extends it and stays an
 * implementation detail.
 *
 * `location` is where the failure happened — the folder that could not be
 * listed, or the Project file that could not be read — as a person is told:
 * by its name inside the workspace, or the workspace's own name. Where the
 * workspace is on this computer isn't part of it. It is never a trace ID: that
 * is a separate contract (SR-11) and the two are not interchangeable.
 *
 * Not a `DomainError`. That type means a Project broke an invariant; this
 * means the place Projects are stored could not be used. The cause, when
 * there is one — a `DomainError` for a file whose contents are illegal,
 * among others — travels as `cause`.
 */
export class ProjectFileFailure extends Error {
  readonly location: string;

  constructor(message: string, location: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = 'ProjectFileFailure';
    this.location = location;
  }
}
