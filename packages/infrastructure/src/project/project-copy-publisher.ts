import path from 'node:path';
import type { ProjectCopyPublisher } from '@sayva/domain';
import { serializeLanguage } from '../language/language-file.js';
import { languageFileName, withLanguagesFolder } from '../language/language-folder.js';
import { withContainedFolder } from '../workspace/contained-folder.js';
import type { WorkspaceFolder } from '../workspace/folder-identity.js';
import { PROJECT_FILE_EXTENSION, serializeProject } from './project-file.js';
import { ProjectFileError } from './project-file-error.js';
import { preparedCopyName, stampOfContents } from './stored-contents.js';

/** Ends a publication before its rename, because the caller no longer wants it. */
class Withdrawn extends Error {}

/**
 * `ProjectCopyPublisher` over the workspace folder — ADR-006 WL-12 and WL-18.
 *
 * The Project's file is written first, under a name that carries its operation.
 * Then come its Languages, and last the rename. That rename is the only step
 * that publishes the copy, so:
 *
 * - as long as it was never issued, the copy was never published;
 * - while the first file is still at its first name, that can be seen;
 * - once it is done, every Language is there.
 */
export function createProjectCopyPublisher(workspace: WorkspaceFolder): ProjectCopyPublisher {
  return {
    inventoryOf: ({ project, languages }) => ({
      stamp: stampOfContents(serializeProject(project)),
      languages: languages.map((language) => ({
        id: language.id,
        stamp: stampOfContents(serializeLanguage(language)),
      })),
    }),

    async publish(operation, { project, languages }, isStillWanted) {
      const name = `${project.id}${PROJECT_FILE_EXTENSION}`;
      let publishing = false;
      try {
        await withContainedFolder(workspace, async (folder) => {
          if ((await folder.kindOf(name)) !== 'none') {
            throw new Error('The new id is already in use.');
          }
          await folder.write(
            {
              name,
              temporaryName: preparedCopyName(project.id, operation),
              contents: serializeProject(project),
            },
            async () => {
              if (languages.length > 0) {
                await withLanguagesFolder(workspace, folder, project.id, async (inside) => {
                  for (const language of languages) {
                    const file = languageFileName(language.id);
                    await inside.write({
                      name: file,
                      temporaryName: `${file}.${operation}.tmp`,
                      temporaryIn: 'workspace',
                      contents: serializeLanguage(language),
                    });
                  }
                });
              }
              if (!(await isStillWanted())) throw new Withdrawn();
              publishing = true;
            },
          );
        });
        return { status: 'completed' };
      } catch (error) {
        if (error instanceof Withdrawn) return { status: 'withdrawn' };
        const file = path.join(workspace.path, name);
        return {
          status: publishing ? 'failed-during' : 'failed-before',
          failure: new ProjectFileError(workspace.path, file, 'could not be written.', {
            cause: error,
          }),
        };
      }
    },
  };
}
