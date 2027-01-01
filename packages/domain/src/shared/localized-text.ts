import { DomainError } from '../errors.js';
import { sameLocale, type LocaleCode } from './locale-code.js';

/** Text in one locale. */
export type LocalizedEntry = { readonly locale: LocaleCode; readonly text: string };

/**
 * `LocalizedText` — Domain Model §4: "Base-locale entry required; others
 * optional; no empty strings; falls back to base at read time".
 *
 * It holds the base locale it was given. For a Language's content that is the
 * Language's `baseLocale` (P1).
 */
export type LocalizedText = {
  readonly base: LocalizedEntry;
  /** Every other locale, once each. */
  readonly others: readonly LocalizedEntry[];
};

export function localizedText(
  base: LocalizedEntry,
  others: readonly LocalizedEntry[] = [],
): LocalizedText {
  const entries = [base, ...others];
  entries.forEach(({ locale, text }, index) => {
    if (text === '') throw new DomainError(`The text for "${locale}" is empty.`);
    if (entries.slice(0, index).some((earlier) => sameLocale(earlier.locale, locale))) {
      throw new DomainError(`There is more than one text for "${locale}".`);
    }
  });
  return { base: { ...base }, others: others.map((entry) => ({ ...entry })) };
}

/** The text in `locale`, or the base text when there is none. */
export function textIn({ base, others }: LocalizedText, locale: LocaleCode): string {
  return (others.find((entry) => sameLocale(entry.locale, locale)) ?? base).text;
}
