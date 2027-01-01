import {
  editLanguage,
  isDisplayName,
  isLocaleCode,
  sameLocale,
  supports,
  toLocaleCode,
  type Language,
  type LanguageChanges,
  type LocaleCode,
} from '@sayva/domain';
import type { ProjectWorkspaceDeps } from '../project/project-workspace.js';
import { traced } from '../workspace/traced.js';
import { openLanguagesForChange, pick } from './language-access.js';
import { LanguageInput } from './language-input.js';
import {
  toLanguageView,
  type LanguageConflict,
  type LanguageProblem,
  type UpdateLanguageResult,
} from './language-models.js';

/** A field the author changed: what they started from, and what they want. */
export type FieldEdit<T> = { readonly from: T; readonly to: T };

/** Only the fields that were changed. */
export type UpdateLanguageRequest = {
  projectId: string;
  languageId: string;
  code?: FieldEdit<string>;
  /** The complete lists, the base locale included. */
  supportedLocales?: FieldEdit<readonly string[]>;
  /** The name in one locale each. `null` is no translation. */
  names?: readonly ({ readonly locale: string } & FieldEdit<string | null>)[];
};

/**
 * Command. Saves an edit, field by field — P17a, P18.
 *
 * A field that changed in storage since the author started, to something else
 * than they want, is a conflict. Then nothing is written: every such field is
 * reported with both values, and the author chooses. Fields that only someone
 * else changed are kept as they are.
 */
export async function updateLanguageUseCase(
  deps: ProjectWorkspaceDeps,
  request: UpdateLanguageRequest,
): Promise<UpdateLanguageResult> {
  const opened = await openLanguagesForChange(deps, request.projectId);
  if ('status' in opened) return opened;
  const stored = pick(opened, request.languageId);
  if ('status' in stored) return stored;
  if (stored.state === 'Archived') return { status: 'not-allowed', state: stored.state };

  const conflicts = findConflicts(stored, request);
  if (conflicts.length > 0) {
    return { status: 'conflict', conflicts, language: toLanguageView(stored, deps) };
  }
  const { changes, problems } = readChanges(stored, opened.languages, request);
  if (problems.length > 0) return { status: 'invalid', problems };
  if (!changesAnything(stored, changes)) {
    return { status: 'saved', language: toLanguageView(stored, deps) };
  }

  const edited = editLanguage(stored, changes, deps.clock);
  try {
    await deps.languages.save(edited, stored);
  } catch (failure) {
    return { status: 'write-failed', ...traced(deps, failure) };
  }
  return { status: 'saved', language: toLanguageView(edited, deps) };
}

function findConflicts(
  language: Language,
  { code, supportedLocales, names = [] }: UpdateLanguageRequest,
): LanguageConflict[] {
  const conflicts: LanguageConflict[] = [];
  if (code && isConflict(code, language.code, sameCode)) {
    conflicts.push({ field: 'code', yours: code.to, stored: language.code });
  }
  if (supportedLocales && isConflict(supportedLocales, language.supportedLocales, sameLocales)) {
    const { to: yours } = supportedLocales;
    conflicts.push({ field: 'supportedLocales', yours, stored: language.supportedLocales });
  }
  for (const { locale, ...edit } of names) {
    const stored = storedName(language, locale);
    if (isConflict(edit, stored, sameName)) {
      conflicts.push({ field: 'name', locale, yours: edit.to, stored });
    }
  }
  return conflicts;
}

function isConflict<T>({ from, to }: FieldEdit<T>, stored: T, same: (a: T, b: T) => boolean) {
  return !same(stored, from) && !same(stored, to);
}

const sameCode = (one: string, other: string) =>
  one.trim().toLowerCase() === other.trim().toLowerCase();
const sameName = (one: string | null, other: string | null) => one?.trim() === other?.trim();

/** The same set of locales. Their order says nothing. */
function sameLocales(one: readonly string[], other: readonly string[]): boolean {
  const has = (list: readonly string[], locale: string) =>
    list.some((known) => isSameLocale(known, locale));
  return one.every((locale) => has(other, locale)) && other.every((locale) => has(one, locale));
}

function isSameLocale(one: string, other: string): boolean {
  if (!isLocaleCode(one) || !isLocaleCode(other)) return one === other;
  return sameLocale(toLocaleCode(one), toLocaleCode(other));
}

function storedName({ displayName }: Language, locale: string): string | null {
  const names = [displayName.base, ...displayName.others];
  return names.find((name) => isSameLocale(name.locale, locale))?.text ?? null;
}

/** The request in Domain's terms, or everything that is wrong with it. */
function readChanges(
  language: Language,
  others: readonly Language[],
  { code, supportedLocales, names = [] }: UpdateLanguageRequest,
): { changes: LanguageChanges; problems: readonly LanguageProblem[] } {
  const { supportedLocales: current, displayName } = language;
  const named = [displayName.base, ...displayName.others].map(({ locale }) => locale);
  const input = new LanguageInput([...current, ...named]);
  const newCode = code && input.code(code.to, others, language.id);
  const locales = supportedLocales && input.locales(supportedLocales.to);
  if (locales && !supports({ supportedLocales: locales }, language.baseLocale)) {
    input.note({ field: 'supportedLocales', problem: 'required', value: language.baseLocale });
  }

  const supported = { supportedLocales: locales ?? current };
  const newNames: { locale: LocaleCode; text: string | null }[] = [];
  for (const { locale: value, to: text } of names) {
    const locale = isLocaleCode(value) ? input.spelled(toLocaleCode(value)) : null;
    const isBase = locale !== null && sameLocale(locale, language.baseLocale);
    if (!locale || !supports(supported, locale)) {
      input.note({ field: 'name', problem: 'unsupported', value });
    } else if (text === null ? isBase : !isDisplayName(text)) {
      input.note({ field: 'name', problem: 'required', value });
    } else {
      newNames.push({ locale, text });
    }
  }
  return {
    changes: {
      ...(newCode ? { code: newCode } : {}),
      ...(locales ? { supportedLocales: locales } : {}),
      names: newNames,
    },
    problems: input.problems,
  };
}

function changesAnything(
  language: Language,
  { code, supportedLocales, names = [] }: LanguageChanges,
): boolean {
  return (
    (code !== undefined && code !== language.code) ||
    (supportedLocales !== undefined && !sameLocales(supportedLocales, language.supportedLocales)) ||
    names.some(({ locale, text }) => !sameName(text, storedName(language, locale)))
  );
}
