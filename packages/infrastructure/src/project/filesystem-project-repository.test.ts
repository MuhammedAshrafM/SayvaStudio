import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  createProject,
  renameProject,
  toProjectId,
  CURRENT_PROJECT_SCHEMA_VERSION,
  DomainError,
  ProjectFileFailure,
  type Clock,
  type IdGenerator,
  type Project,
  type ProjectRepository,
} from '@sayva/domain';
import { canWrite, putProject, temporaryWorkspace } from '../../test-support/fixtures.js';
import { createFilesystemProjectRepository } from './filesystem-project-repository.js';
import { ProjectFileError } from './project-file-error.js';

/**
 * The filesystem `ProjectRepository` — ADR-003.
 *
 * Every test runs against a real directory on the real filesystem, created
 * fresh per test and removed afterwards. No `fs` mocking: the whole point of
 * this adapter is what actually happens on disk, and a mocked rename would
 * prove nothing about SR-06's crash-safety claim.
 *
 * What only has to be there to be read is put there directly, so that reading is
 * tested everywhere, and storing where it is allowed (T21).
 */

const UUID_A = '3f2504e0-4f89-41d3-9a0c-0305e82c3301';
const UUID_B = '7c9e6679-7425-40de-944b-e07fc1f90ae7';

function ids(...queue: string[]): IdGenerator {
  const remaining = [...queue];
  return { newId: () => remaining.shift() ?? UUID_B };
}
const clockAt = (iso: string): Clock => ({ now: () => new Date(iso) });
const AT = '2026-09-11T10:00:00.000Z';
/** The fields of `aProject()`, as a file holds them. */
const valid = {
  schemaVersion: CURRENT_PROJECT_SCHEMA_VERSION,
  id: UUID_A,
  name: 'ArSL Curriculum',
  state: 'Created',
  createdAt: AT,
  updatedAt: AT,
  tags: [],
};

function aProject(name = 'ArSL Curriculum', id = UUID_A, at = AT): Project {
  return createProject(
    { name, schemaVersion: CURRENT_PROJECT_SCHEMA_VERSION },
    { ids: ids(id), clock: clockAt(at) },
  );
}

let workspace: Awaited<ReturnType<typeof temporaryWorkspace>>;
let root: string;
let repository: ProjectRepository;

beforeEach(async () => {
  // A unique directory per test — tests never see each other's files, and
  // they can run in any order or in parallel.
  workspace = await temporaryWorkspace();
  root = workspace.path;
  repository = createFilesystemProjectRepository(workspace);
});

afterEach(() => workspace.remove());

/** The same adapter for another place, which nobody claimed: for reading only. */
const repositoryAt = (place: string): ProjectRepository =>
  createFilesystemProjectRepository({ ...workspace, path: path.resolve(place) });

/** The raw bytes of a `.sayva` file, for asserting on the format itself. */
const readRaw = (id: string): Promise<string> => readFile(path.join(root, `${id}.sayva`), 'utf8');

/** Writes a fixture file directly, bypassing the adapter. */
const writeRaw = (fileName: string, contents: string): Promise<void> =>
  writeFile(path.join(root, fileName), contents, 'utf8');

describe('reading what was stored', () => {
  it('reads a project back identical', async () => {
    const project = aProject();
    await putProject(root, project);

    expect(await repository.findById(project.id)).toEqual(project);
  });

  it('preserves dates as Dates, not as the strings they were stored as', async () => {
    const project = aProject();
    await putProject(root, project);
    const read = await repository.findById(project.id);

    expect(read?.metadata.createdAt).toBeInstanceOf(Date);
    expect(read?.metadata.createdAt.toISOString()).toBe(AT);
  });

  it('preserves tags and notes when the project carries them', async () => {
    const project = createProject(
      { name: 'X', schemaVersion: CURRENT_PROJECT_SCHEMA_VERSION, tags: ['pilot', 'arsl'] },
      { ids: ids(UUID_A), clock: clockAt(AT) },
    );
    await putProject(root, project);

    expect((await repository.findById(project.id))?.metadata.tags).toEqual(['pilot', 'arsl']);
  });

  it('returns null for a project that was never saved', async () => {
    expect(await repository.findById(toProjectId(UUID_B))).toBeNull();
  });
});

describe.skipIf(canWrite)('where no file can be stored safely — T21', () => {
  it('stores no new project, changes none that is there, and leaves nothing behind', async () => {
    const stored = aProject('Stored');
    await putProject(root, stored);
    const before = await readRaw(UUID_A);
    const renamed = renameProject(stored, 'Renamed', clockAt(AT));
    for (const attempt of [
      () => repository.save(aProject('New', UUID_B), null),
      () => repository.save(renamed, stored),
    ]) {
      await expect(attempt()).rejects.toThrow(ProjectFileError);
    }
    expect(await readRaw(UUID_A)).toBe(before);
    expect(await readdir(root)).toEqual([`${UUID_A}.sayva`]);
  });
});

describe.runIf(canWrite)('storing against the real filesystem', () => {
  /**
   * Roadmap Phase 2's integration criterion — "create → save → reopen
   * roundtrip against the real filesystem" — exercised through the port.
   *
   * The same roundtrip driven by the *use cases* cannot live here: DR-02
   * forbids infrastructure from importing @sayva/application, so it belongs
   * wherever both layers are visible at once. The use cases themselves are
   * already covered against an in-memory fake in @sayva/application.
   */
  it('survives create, save, reopen, edit, save, reopen', async () => {
    const created = aProject('ArSL Curriculum');
    await repository.save(created, null);

    const reopened = await repository.findById(created.id);
    expect(reopened?.name).toBe('ArSL Curriculum');

    const renamed = renameProject(reopened!, 'ArSL Curriculum v2', clockAt('2026-09-12T08:00:00Z'));
    await repository.save(renamed, reopened);

    const again = await repository.findById(created.id);
    expect(again?.name).toBe('ArSL Curriculum v2');
    expect(again?.metadata.createdAt).toEqual(created.metadata.createdAt);
    expect(again?.metadata.updatedAt.toISOString()).toBe('2026-09-12T08:00:00.000Z');
  });

  it('never puts a new project in the place of a file that is there — T21', async () => {
    for (const theirs of ['theirs', '', JSON.stringify({ id: UUID_A })]) {
      await writeRaw(`${UUID_A}.sayva`, theirs);
      const failure = await repository.save(aProject(), null).catch((error: unknown) => error);
      expect(failure).toBeInstanceOf(ProjectFileError);
      expect((failure as ProjectFileError).location).toBe(`${UUID_A}.sayva`);
      expect(await readRaw(UUID_A)).toBe(theirs);
    }
  });

  it('changes a stored project only while it is still what was read', async () => {
    const stored = aProject('Stored');
    const renamed = renameProject(stored, 'Renamed', clockAt(AT));
    // Not there at all, then changed by another program, then something else entirely.
    await expect(repository.save(renamed, stored)).rejects.toThrow(ProjectFileError);
    expect(await readdir(root)).toEqual([]);
    for (const theirs of [JSON.stringify({ ...valid, name: 'Theirs' }), '{ half']) {
      await writeRaw(`${UUID_A}.sayva`, theirs);
      await expect(repository.save(renamed, stored)).rejects.toThrow(ProjectFileError);
      expect(await readRaw(UUID_A)).toBe(theirs);
    }
    // However it is laid out, it is the same Project.
    await writeRaw(`${UUID_A}.sayva`, JSON.stringify({ ...valid, name: 'Stored' }));
    await repository.save(renamed, stored);
    expect(await repository.findById(stored.id)).toEqual(renamed);
    expect(await readdir(root)).toEqual([`${UUID_A}.sayva`]);
  });
});

describe.runIf(canWrite)('the `.sayva` file itself — SR-03', () => {
  it('is one UTF-8 JSON file named after the ProjectId', async () => {
    const project = aProject();
    await repository.save(project, null);

    expect(await readdir(root)).toEqual([`${UUID_A}.sayva`]);
    expect(JSON.parse(await readRaw(UUID_A))).toMatchObject({ id: UUID_A });
  });

  it('carries exactly the contracted fields and nothing invented', async () => {
    await repository.save(aProject(), null);
    const file = JSON.parse(await readRaw(UUID_A)) as Record<string, unknown>;

    // SR-03 forbids structure the Domain/Application contracts do not
    // require. `notes` is absent because this project has none, and
    // `createdBy` is absent because restoreMetadata cannot read it back.
    expect(Object.keys(file).sort()).toEqual([
      'createdAt',
      'id',
      'name',
      'schemaVersion',
      'state',
      'tags',
      'updatedAt',
    ]);
  });

  it('writes the current schema version, not whatever it was loaded with', async () => {
    await repository.save(aProject(), null);
    const file = JSON.parse(await readRaw(UUID_A)) as { schemaVersion: number };
    expect(file.schemaVersion).toBe(CURRENT_PROJECT_SCHEMA_VERSION);
  });

  it('omits notes entirely rather than writing null', async () => {
    await repository.save(aProject(), null);
    expect(await readRaw(UUID_A)).not.toContain('notes');
  });
});

/** What `findAll` answers for a workspace without Projects. */
const NONE = { projects: [], unreadable: [] };

describe('findAll', () => {
  it('returns every project in the workspace root', async () => {
    await putProject(root, aProject('One', UUID_A));
    await putProject(root, aProject('Two', UUID_B));

    const { projects, unreadable } = await repository.findAll();
    expect(projects.map((p) => p.name).sort()).toEqual(['One', 'Two']);
    expect(unreadable).toEqual([]);
  });

  it('treats a root that does not exist yet as an empty workspace', async () => {
    const missing = repositoryAt(path.join(root, 'not-created-yet'));
    await expect(missing.findAll()).resolves.toEqual(NONE);
  });

  it('returns an empty list for an empty root', async () => {
    await expect(repository.findAll()).resolves.toEqual(NONE);
  });

  it('ignores files that are not projects, and directories', async () => {
    await putProject(root, aProject());
    await writeRaw('notes.txt', 'not a project');
    await writeRaw('.DS_Store', 'noise');
    // The sibling Assets/ directory Phase 12's bundle describes.
    await mkdir(path.join(root, 'Assets'));

    const { projects, unreadable } = await repository.findAll();
    expect(projects).toHaveLength(1);
    expect(unreadable).toEqual([]);
  });

  it('does not mistake a directory named like a project file for one', async () => {
    await mkdir(path.join(root, `${UUID_B}.sayva`));
    await expect(repository.findAll()).resolves.toEqual(NONE);
  });
});

describe('removal — withdrawn by SR-13', () => {
  it('offers no way to remove a file by its id', () => {
    expect(Object.keys(repository).sort()).toEqual(['findAll', 'findById', 'save']);
  });
});

describe('atomic writes — SR-06', () => {
  it.runIf(canWrite)('leaves no temporary file behind after a successful save', async () => {
    await repository.save(aProject(), null);
    expect(await readdir(root)).toEqual([`${UUID_A}.sayva`]);
  });

  /**
   * The actual guarantee SR-06 buys, tested as the observable thing it is.
   *
   * A crash between the write and the rename leaves a temporary file. These
   * two tests stand in for that crash by planting exactly what it would
   * leave behind, and assert the repository is blind to it.
   */
  it('ignores the debris an interrupted write leaves', async () => {
    await writeRaw(`${UUID_B}.sayva.abc-123.tmp`, 'half a proj');

    expect(await repository.findAll()).toEqual(NONE);
    expect(await repository.findById(toProjectId(UUID_B))).toBeNull();
  });

  it('leaves the previously saved project readable after an interrupted write', async () => {
    const project = aProject('Saved earlier');
    await putProject(root, project);
    await writeRaw(`${UUID_A}.sayva.abc-123.tmp`, '{"schemaVersion": 1, "id": "trunc');

    expect((await repository.findById(project.id))?.name).toBe('Saved earlier');
    expect((await repository.findAll()).projects).toHaveLength(1);
  });
});

describe('corrupt and invalid files', () => {
  /** Plants a file under a given id and reads it back through the adapter. */
  const readBack = async (contents: string, id = UUID_A): Promise<Project | null> => {
    await writeRaw(`${id}.sayva`, contents);
    return repository.findById(toProjectId(id));
  };

  it('rejects a file that is not JSON, naming the file', async () => {
    await expect(readBack('{ not json at all')).rejects.toThrow(ProjectFileError);
    await expect(readBack('{ not json at all')).rejects.toThrow(/not valid JSON/);
    await expect(readBack('{ not json at all')).rejects.toThrow(`${UUID_A}.sayva`);
  });

  it('keeps the underlying failure as `cause`', async () => {
    await writeRaw(`${UUID_A}.sayva`, '{ not json');
    const error = await repository.findById(toProjectId(UUID_A)).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ProjectFileError);
    expect((error as ProjectFileError).cause).toBeInstanceOf(SyntaxError);
    expect((error as ProjectFileError).path).toBe(path.join(root, `${UUID_A}.sayva`));
  });

  it.each([
    ['a JSON string', '"just a string"'],
    ['a JSON array', '[]'],
    ['JSON null', 'null'],
    ['a number', '42'],
  ])('rejects %s where an object belongs', async (_label, contents) => {
    await expect(readBack(contents)).rejects.toThrow(ProjectFileError);
  });

  it.each([
    ['schemaVersion', 'missing'],
    ['id', 'missing'],
    ['name', 'missing'],
    ['state', 'missing'],
    ['createdAt', 'missing'],
    ['updatedAt', 'missing'],
    ['tags', 'missing'],
  ])('rejects a file with "%s" %s', async (field) => {
    const withoutField: Record<string, unknown> = { ...valid };
    delete withoutField[field];
    await expect(readBack(JSON.stringify(withoutField))).rejects.toThrow(ProjectFileError);
  });

  it.each([
    ['schemaVersion', '"1"'],
    ['id', '42'],
    ['name', '{}'],
    ['state', '7'],
    ['createdAt', 'true'],
    ['tags', '"pilot"'],
    ['tags', '[1, 2]'],
    ['notes', '99'],
  ])('rejects "%s" holding %s', async (field, json) => {
    const contents = JSON.stringify({ ...valid, [field]: JSON.parse(json) });
    await expect(readBack(contents)).rejects.toThrow(ProjectFileError);
  });

  it('rejects an unparseable timestamp', async () => {
    await expect(readBack(JSON.stringify({ ...valid, createdAt: 'nonsense' }))).rejects.toThrow(
      ProjectFileError,
    );
  });

  it('rejects a state this build does not know', async () => {
    await expect(readBack(JSON.stringify({ ...valid, state: 'Published' }))).rejects.toThrow(
      /Unknown Project state/,
    );
  });

  it('lets a Domain invariant failure through as the cause', async () => {
    await writeRaw(`${UUID_A}.sayva`, JSON.stringify({ ...valid, name: '   ' }));
    const error = await repository.findById(toProjectId(UUID_A)).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ProjectFileError);
    expect((error as ProjectFileError).cause).toBeInstanceOf(DomainError);
    expect((error as ProjectFileError).message).toMatch(/name is required/i);
  });

  it('names every unreadable file beside the projects that can be read — T29', async () => {
    await putProject(root, aProject('Readable', UUID_A));
    await writeRaw(`${UUID_B}.sayva`, '{ corrupt');
    await writeRaw('budget 2026.sayva', '');

    const { projects, unreadable } = await repository.findAll();
    expect(projects.map((p) => p.name)).toEqual(['Readable']);
    // Leaving one out in silence would look exactly like a deletion (ADR-003).
    expect(unreadable.map(({ entry, project }) => ({ entry, project }))).toEqual(
      expect.arrayContaining([
        { entry: `${UUID_B}.sayva`, project: UUID_B },
        { entry: 'budget 2026.sayva', project: null },
      ]),
    );
    expect(unreadable).toHaveLength(2);
    for (const { entry, failure } of unreadable) {
      expect(failure).toBeInstanceOf(ProjectFileFailure);
      expect(failure.location).toBe(entry);
    }
    // Reading changed nothing: it is no repair, and removes nothing.
    expect(await readRaw(UUID_B)).toBe('{ corrupt');
  });

  it('still fails findAll when the folder itself can not be listed', async () => {
    const file = path.join(root, 'not-a-folder');
    await writeFile(file, 'x', 'utf8');
    await expect(repositoryAt(file).findAll()).rejects.toMatchObject({
      location: 'not-a-folder',
    });
  });

  it('rejects a file whose id disagrees with its name — SR-04', async () => {
    // Exactly what copying a.sayva to b.sayva produces.
    await writeRaw(`${UUID_B}.sayva`, JSON.stringify(valid));

    await expect(repository.findById(toProjectId(UUID_B))).rejects.toThrow(
      /contains project ".*", but its name claims/,
    );
  });
});

describe('incompatible schema versions — SR-07', () => {
  const future = {
    schemaVersion: CURRENT_PROJECT_SCHEMA_VERSION + 1,
    id: UUID_A,
    name: 'From a newer Studio',
    state: 'Created',
    createdAt: AT,
    updatedAt: AT,
    tags: [],
  };

  it('refuses a project written by a newer build, naming both versions', async () => {
    await writeRaw(`${UUID_A}.sayva`, JSON.stringify(future));

    await expect(repository.findById(toProjectId(UUID_A))).rejects.toThrow(
      /schemaVersion 2 is newer than this Studio build can read \(supports up to 1\)/,
    );
  });

  it('reports it as a ProjectFileError with the DomainError as cause', async () => {
    await writeRaw(`${UUID_A}.sayva`, JSON.stringify(future));
    const error = await repository.findById(toProjectId(UUID_A)).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ProjectFileError);
    expect((error as ProjectFileError).cause).toBeInstanceOf(DomainError);
  });

  /**
   * The ordering half of SR-07, and the reason the gate is checked first.
   *
   * A version-2 file is allowed to contain things this build has never heard
   * of. Reporting "Unknown Project state" would send whoever has to act on
   * it after the wrong problem entirely.
   */
  it('blames the version, not the unfamiliar state a newer format brought with it', async () => {
    await writeRaw(
      `${UUID_A}.sayva`,
      JSON.stringify({ ...future, state: 'SomeFutureState', tags: ['still-fine'] }),
    );

    await expect(repository.findById(toProjectId(UUID_A))).rejects.toThrow(
      /newer than this Studio build can read/,
    );
  });

  it('blames the version even when the newer format reshaped a field', async () => {
    await writeRaw(
      `${UUID_A}.sayva`,
      JSON.stringify({ ...future, name: { base: 'ArSL', locales: {} } }),
    );

    await expect(repository.findById(toProjectId(UUID_A))).rejects.toThrow(
      /newer than this Studio build can read/,
    );
  });

  it('still reads a file at the current version', async () => {
    await writeRaw(`${UUID_A}.sayva`, JSON.stringify({ ...future, schemaVersion: 1 }));
    expect((await repository.findById(toProjectId(UUID_A)))?.name).toBe('From a newer Studio');
  });

  it('says so in findAll too, for that file', async () => {
    await writeRaw(`${UUID_A}.sayva`, JSON.stringify(future));
    const { unreadable } = await repository.findAll();
    expect(unreadable[0]?.failure.message).toMatch(/newer than this Studio build can read/);
  });
});

describe('the workspace root — SR-05', () => {
  it.runIf(canWrite)(
    'is the folder that was claimed, and nothing else is written into',
    async () => {
      const other = path.join(root, 'other');
      await mkdir(other);
      const failure = await repositoryAt(other)
        .save(aProject(), null)
        .catch((error: unknown) => error);
      expect(failure).toBeInstanceOf(ProjectFileError);
      expect(String((failure as ProjectFileError).cause)).toMatch(/not the one Studio claimed/);
      expect(await readdir(other)).toEqual([]);
    },
  );

  describe('findById on a root that is not a directory — SR-10, extended 2026-10-11', () => {
    /**
     * The root's path is taken by a file. Reading beneath it fails `ENOENT`
     * on Windows and `ENOTDIR` on POSIX; this runs whichever one the platform
     * produces, and the root-not-a-directory test file injects both, so each
     * runs on any platform.
     */
    let fileRoot: string;

    beforeEach(async () => {
      fileRoot = path.join(root, 'not-a-folder');
      await writeFile(fileRoot, 'x', 'utf8');
    });

    const openFrom = (workspaceRoot: string): Promise<unknown> =>
      repositoryAt(workspaceRoot)
        .findById(toProjectId(UUID_A))
        .catch((failure: unknown) => failure);

    it('fails as the port contract, located at the root', async () => {
      const error = await openFrom(fileRoot);

      expect(error).toBeInstanceOf(ProjectFileError);
      expect(error).toBeInstanceOf(ProjectFileFailure);
      expect((error as ProjectFileError).location).toBe('not-a-folder');
      expect((error as ProjectFileError).path).toBe(path.resolve(fileRoot));
      expect((error as ProjectFileError).message).toMatch(/is not a directory/);
    });

    it('carries no read error as its cause, and no fields beyond location, name and path', async () => {
      const error = (await openFrom(fileRoot)) as ProjectFileError;

      // Decided from the root, so neither platform's read error is carried.
      expect(error.cause).toBeUndefined();
      expect(Object.keys(error).sort()).toEqual(['location', 'name', 'path']);
    });

    it("reads without writing: the file in the root's place is untouched", async () => {
      await openFrom(fileRoot);

      expect(await readdir(root)).toEqual(['not-a-folder']);
      expect(await readFile(fileRoot, 'utf8')).toBe('x');
    });
  });

  describe('findById where nothing is there — unchanged', () => {
    it('answers null for a root that does not exist', async () => {
      const missing = repositoryAt(path.join(root, 'not-created-yet'));
      await expect(missing.findById(toProjectId(UUID_A))).resolves.toBeNull();
    });

    it('answers null for a missing Project file in a root that is a directory', async () => {
      await putProject(root, aProject('Another', UUID_B));
      await expect(repository.findById(toProjectId(UUID_A))).resolves.toBeNull();
    });
  });

  it('keeps two roots completely independent', async () => {
    const second = await temporaryWorkspace();
    const other = createFilesystemProjectRepository(second);
    await putProject(root, aProject('Mine', UUID_A));
    await putProject(second.path, aProject('Theirs', UUID_B));

    expect((await repository.findAll()).projects.map((p) => p.name)).toEqual(['Mine']);
    expect((await other.findAll()).projects.map((p) => p.name)).toEqual(['Theirs']);
    await second.remove();
  });
});
