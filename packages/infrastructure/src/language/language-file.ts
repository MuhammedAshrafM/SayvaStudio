import {
  assertLanguageSchemaVersion,
  localizedText,
  rebuildLanguage,
  restoreMetadata,
  sameLocale,
  toLanguageCode,
  toLanguageId,
  toLocaleCode,
  toOperationId,
  toProjectId,
  CURRENT_LANGUAGE_SCHEMA_VERSION,
  type Language,
  type LanguageState,
} from '@sayva/domain';
import {
  MalformedFile,
  optionalString,
  parseFields,
  requireSchemaVersion,
  requireString,
  requireStringMap,
  requireStrings,
} from '../project/file-fields.js';

/**
 * A Language's file: one UTF-8 JSON document — ADR-006 WL-17.
 *
 * `displayName` maps each locale to its text. The base locale isn't marked in
 * it, because `baseLocale` already says which one that is.
 */
type LanguageFile = {
  schemaVersion: number;
  id: string;
  projectId: string;
  code: string;
  state: string;
  baseLocale: string;
  supportedLocales: string[];
  displayName: Record<string, string>;
  createdAt: string;
  updatedAt: string;
  tags: string[];
  notes?: string;
  /** Absent for a copy. */
  createdIn?: string;
};

export function serializeLanguage(language: Language): string {
  const { displayName, metadata, createdIn } = language;
  const file: LanguageFile = {
    schemaVersion: CURRENT_LANGUAGE_SCHEMA_VERSION,
    id: language.id,
    projectId: language.projectId,
    code: language.code,
    state: language.state,
    baseLocale: language.baseLocale,
    supportedLocales: [...language.supportedLocales],
    displayName: Object.fromEntries(
      [displayName.base, ...displayName.others].map(({ locale, text }) => [locale, text]),
    ),
    createdAt: metadata.createdAt.toISOString(),
    updatedAt: metadata.updatedAt.toISOString(),
    tags: [...metadata.tags],
    ...(metadata.notes === undefined ? {} : { notes: metadata.notes }),
    ...(createdIn === null ? {} : { createdIn }),
  };
  return `${JSON.stringify(file, null, 2)}\n`;
}

/**
 * Fails with `MalformedFile` when it isn't a readable document, and with
 * Domain's `DomainError` when it doesn't describe a legal Language.
 */
export function deserializeLanguage(contents: string): Language {
  const fields = parseFields(contents);
  requireSchemaVersion(fields, assertLanguageSchemaVersion);

  const baseLocale = toLocaleCode(requireString(fields, 'baseLocale'));
  const names = requireStringMap(fields, 'displayName').map(([locale, text]) => ({
    locale: toLocaleCode(locale),
    text,
  }));
  const base = names.find(({ locale }) => sameLocale(locale, baseLocale));
  if (!base) throw new MalformedFile('"displayName" has no text in the base locale.');
  const notes = optionalString(fields, 'notes');
  const createdIn = optionalString(fields, 'createdIn');

  return rebuildLanguage({
    id: toLanguageId(requireString(fields, 'id')),
    projectId: toProjectId(requireString(fields, 'projectId')),
    code: toLanguageCode(requireString(fields, 'code')),
    // Domain refuses a state it doesn't know. Only its type is known here.
    state: requireString(fields, 'state') as LanguageState,
    baseLocale,
    supportedLocales: requireStrings(fields, 'supportedLocales').map(toLocaleCode),
    displayName: localizedText(
      base,
      names.filter((name) => name !== base),
    ),
    metadata: restoreMetadata({
      createdAt: new Date(requireString(fields, 'createdAt')),
      updatedAt: new Date(requireString(fields, 'updatedAt')),
      tags: requireStrings(fields, 'tags'),
      ...(notes === undefined ? {} : { notes }),
    }),
    createdIn: createdIn === undefined ? null : toOperationId(createdIn),
  });
}
