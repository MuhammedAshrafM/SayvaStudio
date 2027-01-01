import { DomainError } from '../errors.js';
import type { Clock, IdGenerator } from '../ports/index.js';
import type { OperationId } from '../project/operation-id.js';
import type { ProjectId } from '../project/project-id.js';
import { canonicalLocale, sameLocale, type LocaleCode } from '../shared/locale-code.js';
import { localizedText, textIn, type LocalizedText } from '../shared/localized-text.js';
import { createMetadata, touchMetadata, type Metadata } from '../shared/metadata.js';
import type { LanguageCode } from './language-code.js';
import { newLanguageId, type LanguageId } from './language-id.js';

/**
 * The Language lifecycle — Domain Model §8:
 *
 *   Draft → Active ⇄ Archived
 *
 * Each arrow is an explicit command (P14, P15): Activate, Archive, Restore.
 * There is no Draft → Archived, and nothing deletes a Language yet (P19a).
 */
export const LANGUAGE_STATES = ['Draft', 'Active', 'Archived'] as const;
export type LanguageState = (typeof LANGUAGE_STATES)[number];

/** The format version of a stored Language. Its own number, unrelated to a Project's. */
export const CURRENT_LANGUAGE_SCHEMA_VERSION = 1;

/** Fails unless this build can read a Language stored in `schemaVersion`. */
export function assertLanguageSchemaVersion(schemaVersion: number): void {
  if (!Number.isSafeInteger(schemaVersion) || schemaVersion < 1) {
    throw new DomainError(
      `Language schemaVersion must be a positive integer; received ${String(schemaVersion)}.`,
    );
  }
  if (schemaVersion > CURRENT_LANGUAGE_SCHEMA_VERSION) {
    throw new DomainError(
      `Language schemaVersion ${String(schemaVersion)} is newer than this Studio build can read ` +
        `(supports up to ${String(CURRENT_LANGUAGE_SCHEMA_VERSION)}).`,
    );
  }
}

/** A sign language being taught — Domain Model §3. Its cover image waits for Phase 4. */
export type Language = {
  readonly id: LanguageId;
  /** The one Project it belongs to. It never moves to another. */
  readonly projectId: ProjectId;
  /** Unique in the Project, whatever state the other Languages are in (P5b). */
  readonly code: LanguageCode;
  /**
   * Its name in the base locale, and any translations. A translation into a
   * locale that is no longer supported stays here, out of use (P3).
   */
  readonly displayName: LocalizedText;
  /** What its content is written in first. It can't change in Phase 3 (P12). */
  readonly baseLocale: LocaleCode;
  /** Every locale its content is offered in, the base locale included (P2). */
  readonly supportedLocales: readonly LocaleCode[];
  readonly state: LanguageState;
  readonly metadata: Metadata;
  /**
   * The request that created it, so that repeating the request finds it (N4).
   * `null` for a copy: another request made that one.
   */
  readonly createdIn: OperationId | null;
};

/** Whether `text` can be a Language's name: anything but nothing, or only spaces. */
export function isDisplayName(text: string): boolean {
  return text.trim() !== '';
}

/** Whether another of the Project's Languages has this Code. Archived ones count (P5b). */
export function isCodeTaken(
  languages: readonly Language[],
  code: LanguageCode,
  except?: LanguageId,
): boolean {
  return languages.some((language) => language.code === code && language.id !== except);
}

export type CreateLanguageInput = {
  projectId: ProjectId;
  code: LanguageCode;
  /** The name in the base locale. */
  displayName: string;
  baseLocale: LocaleCode;
  /** Supported besides the base locale. */
  otherLocales?: readonly LocaleCode[];
  createdIn: OperationId;
};

/** The only way a new Language comes into existence. It is always a Draft (P14). */
export function createLanguage(
  input: CreateLanguageInput,
  deps: { ids: IdGenerator; clock: Clock },
): Language {
  const { projectId, code, displayName, baseLocale, otherLocales = [], createdIn } = input;
  assertDistinct([baseLocale, ...otherLocales]);
  return checked({
    id: newLanguageId(deps.ids),
    projectId,
    code,
    displayName: localizedText({ locale: baseLocale, text: displayName.trim() }),
    baseLocale,
    supportedLocales: [baseLocale, ...otherLocales],
    state: 'Draft',
    metadata: createMetadata(deps.clock),
    createdIn,
  });
}

export type LanguageChanges = {
  readonly code?: LanguageCode;
  /** The complete new list. It must contain the base locale. */
  readonly supportedLocales?: readonly LocaleCode[];
  /** Names to set. `null` removes a translation; the base name can't be removed. */
  readonly names?: readonly { readonly locale: LocaleCode; readonly text: string | null }[];
};

/**
 * Applies an edit. An archived Language is read-only (P15).
 *
 * Removing a locale leaves its translation where it is, and a name can only be
 * set in a locale that is supported once the edit is applied (P3, P16).
 */
export function editLanguage(language: Language, changes: LanguageChanges, clock: Clock): Language {
  if (language.state === 'Archived') {
    throw new DomainError('An archived Language is read-only. It has to be restored first.');
  }
  const supportedLocales = changes.supportedLocales ?? language.supportedLocales;
  if (changes.supportedLocales) assertDistinct(changes.supportedLocales);
  return checked({
    ...language,
    code: changes.code ?? language.code,
    supportedLocales: [...supportedLocales],
    displayName: (changes.names ?? []).reduce((name, { locale, text }) => {
      if (!supports({ supportedLocales }, locale)) {
        throw new DomainError(`"${locale}" isn't one of the Language's supported locales.`);
      }
      return withName(name, locale, text);
    }, language.displayName),
    metadata: touchMetadata(language.metadata, clock),
  });
}

function withName(name: LocalizedText, locale: LocaleCode, text: string | null): LocalizedText {
  const isBase = sameLocale(name.base.locale, locale);
  if (isBase && text === null) throw new DomainError("The base name can't be removed.");
  const trimmed = text?.trim();
  if (isBase) return localizedText({ ...name.base, text: trimmed ?? '' }, name.others);
  const others = name.others.filter((entry) => !sameLocale(entry.locale, locale));
  return localizedText(
    name.base,
    trimmed === undefined ? others : [...others, { locale, text: trimmed }],
  );
}

/** Whether content is offered in `locale` now. */
export function supports(
  { supportedLocales }: Pick<Language, 'supportedLocales'>,
  locale: LocaleCode,
): boolean {
  return supportedLocales.some((supported) => sameLocale(supported, locale));
}

/** The name to show for `locale`: a kept translation is out of use until its locale is back. */
export function nameIn(language: Language, locale: LocaleCode): string {
  return textIn(language.displayName, supports(language, locale) ? locale : language.baseLocale);
}

export function activateLanguage(language: Language, clock: Clock): Language {
  return moved(language, 'Draft', 'Active', clock);
}

export function archiveLanguage(language: Language, clock: Clock): Language {
  return moved(language, 'Active', 'Archived', clock);
}

/** Brings an archived Language back. Reading one from storage is `rebuildLanguage`. */
export function restoreLanguage(language: Language, clock: Clock): Language {
  return moved(language, 'Archived', 'Active', clock);
}

function moved(language: Language, from: LanguageState, to: LanguageState, clock: Clock): Language {
  if (language.state !== from) {
    throw new DomainError(`A Language that is ${language.state} can't become ${to}.`);
  }
  return { ...language, state: to, metadata: touchMetadata(language.metadata, clock) };
}

/**
 * The same Language in another Project — P8a. A new identity and new times,
 * with everything the author wrote, in the state it was in (P8b).
 */
export function copyLanguage(
  language: Language,
  projectId: ProjectId,
  deps: { ids: IdGenerator; clock: Clock },
): Language {
  const { createdAt, updatedAt } = createMetadata(deps.clock);
  return {
    ...language,
    id: newLanguageId(deps.ids),
    projectId,
    metadata: { ...language.metadata, createdAt, updatedAt },
    createdIn: null,
  };
}

/** Rebuilds a Language read back from storage. Every rule is checked again. */
export function rebuildLanguage(stored: Language): Language {
  if (!LANGUAGE_STATES.includes(stored.state)) {
    throw new DomainError(`Unknown Language state "${String(stored.state)}".`);
  }
  return checked(stored);
}

/** The rules that hold for every Language, however it was made. */
function checked(language: Language): Language {
  const { displayName, baseLocale, supportedLocales } = language;
  for (const { locale, text } of [displayName.base, ...displayName.others]) {
    if (!isDisplayName(text)) throw new DomainError(`The name for "${locale}" is empty.`);
  }
  if (!sameLocale(displayName.base.locale, baseLocale)) {
    throw new DomainError('A Language needs a name in its base locale.');
  }
  if (!supports(language, baseLocale)) {
    throw new DomainError('The base locale must be one of the supported locales.');
  }
  assertOnce(supportedLocales);
  return language;
}

/**
 * New input is compared in its usual spelling, so `iw` beside `he` is a repeat.
 *
 * Stored lists aren't: the usual spelling can change with the system's data, and
 * that must not make a file unreadable that was fine when it was saved.
 */
function assertDistinct(locales: readonly LocaleCode[]): void {
  assertOnce(locales.map(canonicalLocale));
}

function assertOnce(locales: readonly LocaleCode[]): void {
  if (new Set(locales.map((locale) => locale.toLowerCase())).size !== locales.length) {
    throw new DomainError('A locale is supported more than once.');
  }
}
