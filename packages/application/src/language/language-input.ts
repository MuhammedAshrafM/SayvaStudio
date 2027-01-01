import {
  canonicalLocale,
  isCodeTaken,
  isLanguageCode,
  isLocaleCode,
  sameLocale,
  toLanguageCode,
  toLocaleCode,
  type Language,
  type LanguageCode,
  type LanguageId,
  type LocaleCode,
} from '@sayva/domain';
import type { LanguageProblem } from './language-models.js';

/**
 * What an author typed, checked by Domain's own rules. Every problem is
 * collected, so that a form can show all of them at once.
 */
export class LanguageInput {
  readonly problems: LanguageProblem[] = [];
  readonly #known: readonly LocaleCode[];

  /** `known` is every locale that the Language's file already names. */
  constructor(known: readonly LocaleCode[] = []) {
    this.#known = known;
  }

  /** The Code, or `null` after noting why it can't be one. */
  code(value: string, others: readonly Language[], except?: LanguageId): LanguageCode | null {
    if (value.trim() === '') return this.#refuse({ field: 'code', problem: 'required' });
    if (!isLanguageCode(value)) return this.#refuse({ field: 'code', problem: 'malformed' });
    const code = toLanguageCode(value);
    return isCodeTaken(others, code, except)
      ? this.#refuse({ field: 'code', problem: 'taken', value: code })
      : code;
  }

  locale(field: 'baseLocale' | 'supportedLocales', value: string): LocaleCode | null {
    const locale = value.trim();
    if (locale === '') return this.#refuse({ field, problem: 'required' });
    return isLocaleCode(locale)
      ? this.spelled(toLocaleCode(locale))
      : this.#refuse({ field, problem: 'malformed', value: locale });
  }

  /**
   * How a typed locale is stored: `en-gb` as `en-GB`. One that the file already
   * names keeps the spelling it has there, so that saving a name changes no more.
   */
  spelled(typed: LocaleCode): LocaleCode {
    const usual = canonicalLocale(typed);
    return (
      this.#known.find((locale) => sameLocale(locale, typed)) ??
      this.#known.find((locale) => canonicalLocale(locale) === usual) ??
      usual
    );
  }

  /** The locales, without those that were refused. */
  locales(values: readonly string[], alsoSupported: readonly LocaleCode[] = []): LocaleCode[] {
    const seen = new Set(alsoSupported.map(canonicalLocale));
    const locales: LocaleCode[] = [];
    for (const value of values) {
      const locale = this.locale('supportedLocales', value);
      if (!locale) continue;
      const spelling = canonicalLocale(locale);
      if (seen.has(spelling)) {
        this.#refuse({ field: 'supportedLocales', problem: 'repeated', value: value.trim() });
      } else {
        locales.push(locale);
      }
      seen.add(spelling);
    }
    return locales;
  }

  note(problem: LanguageProblem): void {
    this.problems.push(problem);
  }

  #refuse(problem: LanguageProblem): null {
    this.note(problem);
    return null;
  }
}
