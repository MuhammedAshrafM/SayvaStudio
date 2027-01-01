/**
 * Reading the fields of a stored file, which is untrusted input.
 *
 * The split is Architecture Blueprint §6's: shape is checked here, and whether
 * the values make a legal entity is Domain's to say.
 */

/**
 * A file that isn't a readable document at all. It never leaves this package:
 * a repository turns it into a `ProjectFileError`, which can name the file.
 */
export class MalformedFile extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = 'MalformedFile';
  }
}

export type Fields = Record<string, unknown>;

function isFields(value: unknown): value is Fields {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** What a value is, for a message about a value that is wrong. */
export function describe(value: unknown): string {
  if (value === undefined) return 'missing';
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'an array';
  return `a ${typeof value}`;
}

export function parseFields(contents: string): Fields {
  let parsed: unknown;
  try {
    parsed = JSON.parse(contents);
  } catch (cause) {
    throw new MalformedFile('not valid JSON.', { cause });
  }
  if (!isFields(parsed)) {
    throw new MalformedFile(`expected a JSON object, but found ${describe(parsed)}.`);
  }
  return parsed;
}

/**
 * The file's format version, once `assertReadable` has accepted it.
 *
 * Asked before any other field is looked at (ADR-003 SR-07): a file from a
 * newer build may have fields that only look wrong from here.
 */
export function requireSchemaVersion(
  fields: Fields,
  assertReadable: (version: number) => void,
): number {
  const version = fields['schemaVersion'];
  if (typeof version !== 'number') {
    throw new MalformedFile(`"schemaVersion" must be a number, but was ${describe(version)}.`);
  }
  assertReadable(version);
  return version;
}

export function requireString(fields: Fields, field: string): string {
  const value = fields[field];
  if (typeof value !== 'string') {
    throw new MalformedFile(`"${field}" must be a string, but was ${describe(value)}.`);
  }
  return value;
}

export function optionalString(fields: Fields, field: string): string | undefined {
  const value = fields[field];
  if (value !== undefined && typeof value !== 'string') {
    throw new MalformedFile(
      `"${field}" must be a string when present, but was ${describe(value)}.`,
    );
  }
  return value;
}

export function requireStrings(fields: Fields, field: string): string[] {
  const value = fields[field];
  if (!Array.isArray(value) || value.some((item) => typeof item !== 'string')) {
    throw new MalformedFile(`"${field}" must be an array of strings, but was ${describe(value)}.`);
  }
  return value as string[];
}

/** An object whose values are all strings. */
export function requireStringMap(fields: Fields, field: string): [key: string, text: string][] {
  const value = fields[field];
  if (!isFields(value)) {
    throw new MalformedFile(`"${field}" must be an object, but was ${describe(value)}.`);
  }
  return Object.keys(value).map((key) => [key, requireString(value, key)]);
}

/** The failure worth keeping: what was under a `MalformedFile`, if anything was. */
export function underlying(error: unknown): unknown {
  return error instanceof MalformedFile && error.cause !== undefined ? error.cause : error;
}

export function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
