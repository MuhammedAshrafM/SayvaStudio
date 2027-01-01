import {
  assertProjectSchemaVersion,
  restoreProject,
  CURRENT_PROJECT_SCHEMA_VERSION,
  type Project,
} from '@sayva/domain';
import {
  optionalString,
  parseFields,
  requireSchemaVersion,
  requireString,
  requireStrings,
} from './file-fields.js';

/**
 * The `.sayva` file — ADR-003 SR-03.
 *
 * One Project, one UTF-8 JSON file. The fields are exactly the ones Domain
 * needs to reconstitute a Project through `restoreProject`, with `Date`
 * values as ISO 8601 strings because JSON has no date type. No envelope, no
 * wrapper, nothing else: SR-03 forbids inventing structure the Domain and
 * Application contracts do not already require.
 *
 * `createdBy` is deliberately absent. Domain Model §4 calls it "a reserved
 * no-op in v1 — no auth yet" and `restoreMetadata` does not accept it, so
 * writing it would produce a field nothing can read back.
 *
 * Everything here treats the file as untrusted input. That split is
 * Architecture Blueprint §6's — shape is checked at this boundary, truth is
 * checked by Domain — so this module decides only whether the JSON has the
 * right fields of the right primitive types, and lets `restoreProject`
 * decide whether what they contain is a legal Project.
 */

/** The on-disk shape. Serialized key order is presentational only. */
export type ProjectFile = {
  schemaVersion: number;
  id: string;
  name: string;
  state: string;
  createdAt: string;
  updatedAt: string;
  tags: string[];
  notes?: string;
};

/** The extension that marks a file as a Project. */
export const PROJECT_FILE_EXTENSION = '.sayva';

/**
 * A Project as it is written to disk.
 *
 * `schemaVersion` is the current build's, never the value the Project was
 * loaded with: this build is the one doing the writing. It is emitted first
 * so the compatibility gate sits at the top of the file — cosmetic, since
 * JSON object key order carries no meaning.
 */
export function serializeProject(project: Project): string {
  const file: ProjectFile = {
    schemaVersion: CURRENT_PROJECT_SCHEMA_VERSION,
    id: project.id,
    name: project.name,
    state: project.state,
    createdAt: project.metadata.createdAt.toISOString(),
    updatedAt: project.metadata.updatedAt.toISOString(),
    tags: [...project.metadata.tags],
    ...(project.metadata.notes === undefined ? {} : { notes: project.metadata.notes }),
  };
  // Trailing newline: this is a text file an author may well open.
  return `${JSON.stringify(file, null, 2)}\n`;
}

/**
 * Parses the contents of a `.sayva` file into a Project.
 *
 * The order is SR-07's and is not incidental: the schema version is read and
 * gated *before* any other field is examined. A file from a newer build may
 * carry a state or a field shape that only looks wrong from here, and
 * reporting it as malformed would name the wrong problem.
 *
 * Throws `MalformedFile` when the bytes are not a readable document, and lets
 * Domain's own `DomainError` through when they are readable but describe
 * something that is not a legal Project. The caller wraps both.
 */
export function deserializeProject(contents: string): Project {
  const fields = parseFields(contents);
  const schemaVersion = requireSchemaVersion(fields, assertProjectSchemaVersion);
  const tags = requireStrings(fields, 'tags');
  const notes = optionalString(fields, 'notes');

  return restoreProject({
    id: requireString(fields, 'id'),
    name: requireString(fields, 'name'),
    schemaVersion,
    // `restoreProject` rejects a state it does not know; this boundary only
    // guarantees it is a string, so the cast hands Domain the check rather
    // than making it here.
    state: requireString(fields, 'state') as Parameters<typeof restoreProject>[0]['state'],
    createdAt: new Date(requireString(fields, 'createdAt')),
    updatedAt: new Date(requireString(fields, 'updatedAt')),
    tags,
    ...(notes === undefined ? {} : { notes }),
  });
}
