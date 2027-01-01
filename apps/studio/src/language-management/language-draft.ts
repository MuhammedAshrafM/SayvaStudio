import type { LanguageConflict, LanguageView, UpdateLanguageRequest } from '@sayva/application';

/**
 * A Language while it is being edited — P17a and P18, ADR-006 WL-23.
 *
 * Plain functions without a screen: what was changed, what has to be sent to save
 * it, how a conflict is settled, and what the tab keeps until then.
 */
export type LanguageDraft = {
  readonly code: string;
  readonly supportedLocales: readonly string[];
  /** The name in each locale, by `localeKey`. Empty text is no translation. */
  readonly names: Readonly<Record<string, string>>;
};

/**
 * What the tab keeps — requirement 1 of the approved design (P9b). It remembers
 * what the author started from, so that saving it later still finds a conflict.
 */
export type KeptDraft = { readonly from: LanguageDraft; readonly to: LanguageDraft };

/** One spelling for each locale, so that `en-us` and `en-US` are the same one. */
export function localeKey(locale: string): string {
  try {
    return Intl.getCanonicalLocales(locale.trim())[0] ?? locale;
  } catch {
    // Not a locale. It stays what was typed, and saving it is refused.
    return locale.trim();
  }
}

export function draftOf(saved: LanguageView): LanguageDraft {
  const names = saved.translations.map(({ locale, text }) => [localeKey(locale), text] as const);
  return {
    code: saved.code,
    supportedLocales: saved.supportedLocales.map(({ code }) => code),
    names: { [localeKey(saved.baseLocale.code)]: saved.name, ...Object.fromEntries(names) },
  };
}

type Edits = Pick<UpdateLanguageRequest, 'code' | 'supportedLocales' | 'names'>;

/**
 * What saving a draft has to send, or `null` when nothing was changed. The name
 * for a locale that was taken out isn't sent: it is kept as it is stored (P3).
 */
export function editsOf(from: LanguageDraft, draft: LanguageDraft): Edits | null {
  const names = draft.supportedLocales
    .map((locale) => ({
      locale,
      from: from.names[localeKey(locale)] || null,
      to: draft.names[localeKey(locale)] || null,
    }))
    .filter((name) => name.from !== name.to);
  const edits: Edits = {
    ...(draft.code === from.code ? {} : { code: { from: from.code, to: draft.code } }),
    ...(sameLocales(draft.supportedLocales, from.supportedLocales)
      ? {}
      : { supportedLocales: { from: from.supportedLocales, to: draft.supportedLocales } }),
    ...(names.length === 0 ? {} : { names }),
  };
  return Object.keys(edits).length === 0 ? null : edits;
}

/**
 * With one more locale, in its usual spelling, as it will be stored. A name that
 * was kept for it is there again (P3).
 */
export function addLocale(draft: LanguageDraft, locale: string): LanguageDraft {
  return { ...draft, supportedLocales: [...draft.supportedLocales, localeKey(locale)] };
}

/**
 * Without a locale. Its name goes back to what is stored, because that is what is
 * kept (P3): a save doesn't send a name for a locale that was taken out.
 */
export function removeLocale({ from, to }: KeptDraft, locale: string): LanguageDraft {
  const key = localeKey(locale);
  const stored = from.names[key];
  const others = Object.entries(to.names).filter(([other]) => other !== key);
  return {
    ...to,
    supportedLocales: to.supportedLocales.filter((other) => localeKey(other) !== key),
    names: Object.fromEntries(stored === undefined ? others : [...others, [key, stored]]),
  };
}

export const hasLocale = (draft: LanguageDraft, locale: string): boolean =>
  draft.supportedLocales.some((known) => localeKey(known) === localeKey(locale));

/** Names that are stored for locales the draft doesn't support, by locale. */
export function keptNames({ from, to }: KeptDraft): readonly (readonly [string, string])[] {
  return Object.entries(from.names).filter(([locale, text]) => text && !hasLocale(to, locale));
}

/** A draft as the tab kept it, or `null` when it isn't one, or changes nothing. */
export function parseKeptDraft(value: unknown): KeptDraft | null {
  const { from, to } = fieldsOf(value);
  return isDraft(from) && isDraft(to) && editsOf(from, to) !== null ? { from, to } : null;
}

function isDraft(value: unknown): value is LanguageDraft {
  const { code, supportedLocales, names } = fieldsOf(value);
  return (
    typeof code === 'string' &&
    Array.isArray(supportedLocales) &&
    supportedLocales.every((locale) => typeof locale === 'string') &&
    typeof names === 'object' &&
    names !== null &&
    Object.values(names).every((name) => typeof name === 'string')
  );
}

const fieldsOf = (value: unknown): Readonly<Record<string, unknown>> =>
  typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};

/** Whose value to keep. There is no default: the author chooses each one (P18). */
export type ConflictChoice = 'yours' | 'stored';

/**
 * The draft to save after a conflict, on top of what is stored now. `null` while
 * a conflict has no choice yet.
 *
 * Fields that only the author changed keep their value, and fields that only
 * someone else changed take the stored one.
 */
export function settleConflicts({
  from,
  to: draft,
  stored,
  conflicts,
  choices,
}: KeptDraft & {
  /** What the conflict says is stored now. */
  stored: LanguageView;
  conflicts: readonly LanguageConflict[];
  /** One for each conflict, in the same order. */
  choices: readonly (ConflictChoice | undefined)[];
}): LanguageDraft | null {
  if (conflicts.some((_, index) => choices[index] === undefined)) return null;

  const now = draftOf(stored);
  const chosen = (isThis: (conflict: LanguageConflict) => boolean) =>
    choices[conflicts.findIndex(isThis)];
  const keepsYours = (changed: boolean, choice: ConflictChoice | undefined) =>
    choice ? choice === 'yours' : changed;

  const names: Record<string, string> = {};
  for (const key of new Set([...Object.keys(now.names), ...Object.keys(draft.names)])) {
    const yours = draft.names[key] ?? '';
    const choice = chosen(
      (conflict) => conflict.field === 'name' && localeKey(conflict.locale) === key,
    );
    names[key] = keepsYours(yours !== (from.names[key] ?? ''), choice)
      ? yours
      : (now.names[key] ?? '');
  }
  return {
    code: keepsYours(
      draft.code !== from.code,
      chosen(({ field }) => field === 'code'),
    )
      ? draft.code
      : now.code,
    supportedLocales: keepsYours(
      !sameLocales(draft.supportedLocales, from.supportedLocales),
      chosen(({ field }) => field === 'supportedLocales'),
    )
      ? draft.supportedLocales
      : now.supportedLocales,
    names,
  };
}

/** The same locales, in whatever order and spelling. */
function sameLocales(one: readonly string[], other: readonly string[]): boolean {
  const keys = (locales: readonly string[]) => new Set(locales.map(localeKey));
  const [first, second] = [keys(one), keys(other)];
  return first.size === second.size && [...first].every((key) => second.has(key));
}
