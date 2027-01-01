import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { ProjectFileFailure } from '@sayva/domain';
import { shownName } from '../workspace/shown-name.js';
import { ProjectFileError } from './project-file-error.js';

/**
 * ProjectFileError realises the Domain-side failure contract — ADR-003 SR-10.
 *
 * This is the seam the Project Picker's error state depends on: Application
 * recognises a `ProjectFileFailure` and reads its `location`, without ever
 * importing this package. If this stopped being true, every read failure
 * would stop reaching the screen as a file failure.
 */
describe('ProjectFileError', () => {
  const name = '3f2504e0-4f89-41d3-9a0c-0305e82c3301.sayva';
  const workspace = path.resolve('/authors/somebody/projects');
  const where = path.join(workspace, name);

  it('is a ProjectFileFailure', () => {
    expect(new ProjectFileError(workspace, where, 'is not valid JSON.')).toBeInstanceOf(
      ProjectFileFailure,
    );
  });

  it.each([
    [[name], name],
    [[], 'projects'],
    [['3f2504e0', 'languages', 'a b.json'], '3f2504e0/languages/a b.json'],
  ])('tells a person the name inside the workspace, or its own: %j', (names, location) => {
    const file = path.join(workspace, ...names);
    const error = new ProjectFileError(workspace, file, 'is not valid JSON.');
    expect(error.location).toBe(location);
    // Whoever reads the server's output can find it.
    expect(error.path).toBe(file);
    expect(error.message).toContain(file);
  });

  it('has only its letter to tell for a workspace that is a whole drive', () => {
    const drive = path.parse(process.cwd()).root;
    expect(new ProjectFileError(drive, drive, 'could not be listed.').location).toBe(drive);
    expect(new ProjectFileError(drive, path.join(drive, name), 'x').location).toBe(name);
  });

  it('tells the folder’s name also for one that was configured as a relative path', () => {
    const here = path.basename(process.cwd());
    for (const relative of ['.', `../${here}`, `../${here}/`]) {
      expect(shownName(relative)).toBe(here);
    }
  });

  it('keeps its own name and message', () => {
    const error = new ProjectFileError(workspace, where, 'is not valid JSON.');
    expect(error.name).toBe('ProjectFileError');
    expect(error.message).toBe(`Project file "${where}" is not valid JSON.`);
  });
});
