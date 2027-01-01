import { randomUUID } from 'node:crypto';
import { lstat, readFile, readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import {
  isProjectId,
  toProjectId,
  type Project,
  type ProjectId,
  type ProjectRepository,
  type StoredProjects,
  type UnreadableProject,
} from '@sayva/domain';
import { messageOf, underlying } from './file-fields.js';
import { deserializeProject, serializeProject, PROJECT_FILE_EXTENSION } from './project-file.js';
import { ProjectFileError } from './project-file-error.js';
import { withContainedFolder } from '../workspace/contained-folder.js';
import type { WorkspaceFolder } from '../workspace/folder-identity.js';

/**
 * `ProjectRepository` backed by the local filesystem — ADR-003.
 *
 * SR-01 fixes the mechanism as direct Node `fs`; SR-02 keeps that confined
 * to this package, reachable only through the Composition Root. Nothing
 * here is visible to Application or Domain, which hold the port and nothing
 * else (AD-01).
 *
 * The layout is one UTF-8 JSON file per Project (SR-03), named after its
 * `ProjectId` (SR-04), inside a workspace folder supplied by the caller
 * (SR-05). A new one goes through a flushed temporary sibling and a rename (SR-06,
 * SR-12), inside a folder that is held for as long as that takes. Nothing here
 * removes a file: SR-13 gives that to `StoredContentsRemover`.
 */

/** `<workspace root>/<ProjectId>.sayva` — SR-04. */
function fileNameFor(id: string): string {
  return `${id}${PROJECT_FILE_EXTENSION}`;
}

/** The `ProjectId` a file name claims, or `null` if it is not a Project file. */
function idFromFileName(fileName: string): string | null {
  if (!fileName.endsWith(PROJECT_FILE_EXTENSION)) return null;
  return fileName.slice(0, -PROJECT_FILE_EXTENSION.length);
}

function isNotFound(error: unknown): boolean {
  return (error as NodeJS.ErrnoException | null)?.code === 'ENOENT';
}

/**
 * Builds the adapter for the workspace folder that this process owns.
 *
 * The folder is an argument and has no default — SR-05. Choosing where an
 * author's projects live belongs to the Composition Root (AD-05). A write into
 * any other folder that has come to stand at the same path is refused (ADR-006
 * WL-03).
 */
export function createFilesystemProjectRepository(workspace: WorkspaceFolder): ProjectRepository {
  const root = workspace.path;
  const pathFor = (id: string): string => path.join(root, fileNameFor(id));

  /**
   * Reads one `.sayva` file.
   *
   * Every failure that is not "the file is absent" becomes a
   * `ProjectFileError` naming the path, with the original error as its
   * `cause` — a bare `DomainError` about an empty name is true but says
   * nothing about *which* of an author's projects will not open.
   */
  async function read(filePath: string): Promise<Project | null> {
    let contents: string;
    try {
      // Only the read below decides whether the file is there.
      const entry = await lstat(filePath).catch(() => null);
      if (entry?.isSymbolicLink()) {
        throw new ProjectFileError(root, filePath, 'is a link, which Studio does not follow.');
      }
      contents = await readFile(filePath, 'utf8');
    } catch (error) {
      if (isNotFound(error)) return null;
      if (error instanceof ProjectFileError) throw error;
      throw new ProjectFileError(root, filePath, 'could not be read.', { cause: error });
    }

    let project: Project;
    try {
      project = deserializeProject(contents);
    } catch (error) {
      throw new ProjectFileError(root, filePath, messageOf(error), { cause: underlying(error) });
    }

    // SR-04: the file name is the identity. Without this, copying
    // `a.sayva` to `b.sayva` would make `findById(b)` return a Project whose
    // id is `a` — a wrong answer that looks like a right one all the way up
    // through the use cases.
    const claimed = idFromFileName(path.basename(filePath));
    if (claimed !== project.id) {
      throw new ProjectFileError(
        root,
        filePath,
        `contains project "${project.id}", but its name claims "${String(claimed)}".`,
      );
    }
    return project;
  }

  /**
   * Fails when the workspace root exists but is not a directory — ADR-003
   * SR-10, extended 2026-10-11.
   *
   * Decided from the root itself, never from the error a read produced:
   * reading a path beneath a file fails `ENOENT` on Windows and `ENOTDIR` on
   * POSIX, so the code alone would split one condition across two outcomes.
   * A root that does not exist, or cannot be inspected, passes — a missing
   * root stays an empty workspace, and every other failure keeps its own
   * classification.
   */
  async function assertRootIsADirectory(): Promise<void> {
    const stats = await stat(root).catch(() => null);
    if (stats !== null && !stats.isDirectory()) {
      throw new ProjectFileError(root, root, 'is not a directory.');
    }
  }

  return {
    /**
     * The Project with this id, or `null` when its file is not there.
     *
     * A root that exists but is not a directory is not "not there": it is
     * the port's failure contract, located at the root, on every platform.
     * The root is inspected only once a read has not succeeded, so opening a
     * Project that is there costs nothing extra.
     */
    async findById(id: ProjectId): Promise<Project | null> {
      let project: Project | null;
      try {
        project = await read(pathFor(id));
      } catch (error) {
        await assertRootIsADirectory();
        throw error;
      }
      if (project === null) await assertRootIsADirectory();
      return project;
    },

    /**
     * Every Project in the workspace root.
     *
     * Only `*.sayva` files count (SR-05), which is what keeps a sibling
     * `Assets/` directory and an interrupted write's temporary file from
     * being mistaken for Projects. A root that does not exist yet is an
     * empty workspace, not an error — nothing has been saved into it.
     *
     * A file that can't be read is reported beside the Projects that can be
     * (T29). It is never left out in silence: that would look exactly like a
     * deletion.
     */
    async findAll(): Promise<StoredProjects> {
      let entries;
      try {
        entries = await readdir(root, { withFileTypes: true });
      } catch (error) {
        if (isNotFound(error)) return { projects: [], unreadable: [] };
        throw new ProjectFileError(root, root, 'could not be listed.', { cause: error });
      }

      const projects: Project[] = [];
      const unreadable: UnreadableProject[] = [];
      const names = entries
        .filter((entry) => entry.isFile() && entry.name.endsWith(PROJECT_FILE_EXTENSION))
        .map(({ name }) => name)
        // Folders list their entries in any order. What is reported doesn't change with it.
        .sort();
      const readings = await Promise.allSettled(names.map((name) => read(path.join(root, name))));
      for (const [index, reading] of readings.entries()) {
        const entry = names[index] ?? '';
        if (reading.status === 'fulfilled') {
          // A file listed a moment ago and gone now read as `null`; it was
          // deleted mid-scan, so it is simply not in the result.
          if (reading.value) projects.push(reading.value);
        } else if (reading.reason instanceof ProjectFileError) {
          const id = idFromFileName(entry) ?? '';
          const project = isProjectId(id) ? toProjectId(id) : null;
          unreadable.push({ entry, project, failure: reading.reason });
        } else {
          throw reading.reason;
        }
      }
      return { projects, unreadable };
    },

    /**
     * Writes a Project, atomically — SR-06.
     *
     * The temporary file is a sibling of its destination because a rename is
     * atomic only within one filesystem. What this buys precisely: a crash
     * between the write and the rename leaves a `*.tmp` file, which is not a
     * `.sayva` file, so `findById` and `findAll` never see it.
     *
     * The rename never replaces anything. That the id is random is no reason to
     * trust that its name is free: another program may put a file there at any
     * moment (T21). A stored Project is replaced only while it still holds
     * `previous`, and no other program can change it in between.
     *
     * The temporary file is flushed before the rename, and the folder after it
     * where the system can (SR-12). That reduces what a power loss can take. It
     * is not a promise that nothing is lost.
     *
     * A failed write leaves its temporary file. Removing it by path is what
     * SR-13 forbids, and nothing reads a file with that name.
     */
    async save(project: Project, previous: Project | null): Promise<void> {
      const destination = pathFor(project.id);
      const name = fileNameFor(project.id);
      const file = {
        name,
        temporaryName: `${name}.${randomUUID()}.tmp`,
        contents: serializeProject(project),
      };
      try {
        await withContainedFolder(workspace, (folder) =>
          previous ? folder.replace(file, (stored) => holds(stored, previous)) : folder.write(file),
        );
      } catch (error) {
        throw new ProjectFileError(root, destination, 'could not be written.', { cause: error });
      }
    },
  };
}

/** Whether a file's contents are exactly this Project, however they are laid out. */
function holds(contents: string, project: Project): boolean {
  return serializeProject(deserializeProject(contents)) === serializeProject(project);
}
