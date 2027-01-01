import { describe, expect, it } from 'vitest';
import { canonicalLocale, DomainError, isLocaleCode, sameLocale, toLocaleCode } from '../index.js';

/** Examples from RFC 5646, mostly its Appendix A. */
const WELL_FORMED = [
  ['de', 'a language'],
  ['yue', 'a three-letter language'],
  ['zh-cmn-Hans-CN', 'an extended language'],
  ['zh-Hant', 'a script'],
  ['en-US', 'a region'],
  ['es-419', 'a numeric region'],
  ['sl-rozaj-biske', 'variants'],
  ['de-CH-1901', 'a variant that starts with a digit'],
  ['i-klingon', 'an irregular registered tag'],
  ['en-GB-oed', 'an irregular registered tag with a region'],
  ['sgn-BE-FR', 'an irregular sign language tag'],
  ['zh-min-nan', 'a regular registered tag'],
  ['ase', 'American Sign Language'],
  ['de-DE-1901-1901', 'a repeated variant: well-formed, though not valid'],
  ['qq-QQ', 'subtags nobody registered: well-formed, though not valid'],
] as const;

/** Well-formed in RFC 5646, and refused here — P4a. */
const NOT_SUPPORTED = [
  ['en-US-u-ca-buddhist', 'an extension'],
  ['en-a-myext-b-another', 'two extensions'],
  ['en-US-x-custom', 'private use after a region'],
  ['de-CH-x-phonebk', 'private use after a language'],
  ['x-whatever', 'private use alone'],
  ['EN-US-X-CUSTOM', 'private use in capitals'],
] as const;

const MALFORMED = [
  ['', 'nothing'],
  ['e', 'too short'],
  ['en_US', 'an underscore'],
  ['en-', 'an empty last subtag'],
  ['-en', 'an empty first subtag'],
  ['en--US', 'an empty subtag'],
  [' en', 'a space'],
  ['en-US\n', 'a line break'],
  ['a-DE', 'an extension without a language'],
  ['de-419-DE', 'two regions'],
  ['en-u', 'an extension without content'],
  ['en-x', 'private use without content'],
  ['x', 'private use alone without content'],
  ['toolongtag', 'a subtag over eight letters'],
  ['i-unknown', 'an irregular tag that was never registered'],
  ['عربي', 'letters outside ASCII'],
] as const;

describe('LocaleCode — BCP-47, without extensions or private use', () => {
  it.each(WELL_FORMED)('accepts %s (%s), as written', (value) => {
    expect(isLocaleCode(value)).toBe(true);
    expect(toLocaleCode(value)).toBe(value);
  });

  it.each(NOT_SUPPORTED)('refuses %s (%s)', (value) => {
    expect(isLocaleCode(value)).toBe(false);
    expect(() => toLocaleCode(value)).toThrow(DomainError);
  });

  it.each(MALFORMED)('refuses %j (%s)', (value) => {
    expect(isLocaleCode(value)).toBe(false);
    expect(() => toLocaleCode(value)).toThrow(DomainError);
  });

  it('answers a long hostile value at once', () => {
    const started = performance.now();
    expect(isLocaleCode(`en${'-a1b2c'.repeat(20_000)}!`)).toBe(false);
    expect(performance.now() - started).toBeLessThan(1_000);
  });
});

describe('comparing two locales', () => {
  it('ignores case, which carries no meaning in BCP-47', () => {
    expect(sameLocale(toLocaleCode('en-us'), toLocaleCode('EN-US'))).toBe(true);
  });

  it('matches nothing looser than that', () => {
    expect(sameLocale(toLocaleCode('en'), toLocaleCode('en-US'))).toBe(false);
  });
});

describe('the usual spelling of a locale — T10', () => {
  const canonical = (value: string) => canonicalLocale(toLocaleCode(value));

  it.each([
    ['en-us', 'en-US'],
    ['AR-eg', 'ar-EG'],
    ['zh-hans-cn', 'zh-Hans-CN'],
    ['iw', 'he'],
  ])('writes %s as %s', (value, expected) => {
    expect(canonical(value)).toBe(expected);
  });

  it.each([
    ['DE-de-1901-1901', 'de-DE-1901-1901'],
    ['ARSL', 'arsl'],
    ['SGN-be-fr', 'sgn-BE-FR'],
    ['I-Klingon', 'i-klingon'],
  ])('still spells %s, which Intl refuses, as %s', (value, expected) => {
    expect(() => Intl.getCanonicalLocales(value)).toThrow(RangeError);
    expect(canonical(value)).toBe(expected);
  });

  it('changes nothing the second time', () => {
    for (const [value] of WELL_FORMED) expect(canonical(canonical(value))).toBe(canonical(value));
  });
});
