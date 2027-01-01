import { DomainError } from '../errors.js';

declare const localeCodeBrand: unique symbol;

/**
 * `LocaleCode` — Domain Model §4: a BCP-47 tag, such as `en-US`.
 *
 * Well-formed is the grammar of RFC 5646 §2.1. Whether a subtag is registered,
 * or repeated, is *validity* (§2.2.9), and it changes with the registry's date.
 * There is no list of allowed locales (P4b).
 *
 * One part of the grammar is refused: extensions and private use (P4a), so
 * `en-US-u-ca-buddhist` and `en-US-x-custom` aren't locales here. They describe
 * preferences or private agreements, not what a translation is written in.
 *
 * A stored code is kept as it was written, so that a newer Studio can't change
 * what a file means. New input goes through `canonicalLocale`.
 */
export type LocaleCode = string & { readonly [localeCodeBrand]: 'LocaleCode' };

const LANGUAGE = '(?:[a-z]{2,3}(?:-[a-z]{3}){0,3}|[a-z]{4,8})';
const SCRIPT = '(?:-[a-z]{4})?';
const REGION = '(?:-(?:[a-z]{2}|[0-9]{3}))?';
const VARIANTS = '(?:-(?:[a-z0-9]{5,8}|[0-9][a-z0-9]{3}))*';

/** The older registered tags that the grammar lists by name: they fit no other rule. */
const IRREGULAR =
  'en-gb-oed|i-(?:ami|bnn|default|enochian|hak|klingon|lux|mingo|navajo|pwn|tao|tay|tsu)|sgn-(?:be-fr|be-nl|ch-de)';

const WELL_FORMED = new RegExp(`^(?:${LANGUAGE}${SCRIPT}${REGION}${VARIANTS}|${IRREGULAR})$`, 'i');

export function isLocaleCode(value: string): boolean {
  return WELL_FORMED.test(value);
}

export function toLocaleCode(value: string): LocaleCode {
  if (!isLocaleCode(value)) {
    throw new DomainError(
      `LocaleCode must be a BCP-47 tag without extensions or private use; received "${value}".`,
    );
  }
  return value as LocaleCode;
}

/**
 * The usual way to write a locale: `EN-us` becomes `en-US`, and a tag that the
 * registry replaced becomes the current one, as `iw` becomes `he`.
 *
 * `Intl` only spells what the grammar above has already accepted (T10). It
 * refuses some well-formed tags, such as a repeated variant. Those get the
 * capitals that RFC 5646 §2.1.1 recommends, and nothing else changes.
 */
export function canonicalLocale(locale: LocaleCode): LocaleCode {
  try {
    const [canonical] = Intl.getCanonicalLocales(locale);
    if (canonical !== undefined && isLocaleCode(canonical)) return canonical as LocaleCode;
  } catch (error) {
    if (!(error instanceof RangeError)) throw error;
  }
  const [language = '', ...others] = locale.toLowerCase().split('-');
  return [language, ...others.map(withUsualCapitals)].join('-') as LocaleCode;
}

function withUsualCapitals(subtag: string): string {
  if (/^[a-z]{2}$/.test(subtag)) return subtag.toUpperCase();
  if (/^[a-z]{4}$/.test(subtag)) return subtag.charAt(0).toUpperCase() + subtag.slice(1);
  return subtag;
}

/** Whether two codes name the same locale: `en-us` and `en-US` do (RFC 5646 §2.1.1). */
export function sameLocale(one: LocaleCode, other: LocaleCode): boolean {
  return one.toLowerCase() === other.toLowerCase();
}
