import { DomainError } from '../errors.js';

declare const languageCodeBrand: unique symbol;

/**
 * A Language's short Code, such as `ase` — Domain Model §3, P5a.
 *
 * An editable name, unique in its Project. It isn't the Language's identity,
 * which is its `LanguageId`, and it isn't a `LocaleCode`, which names what a
 * translation is written in.
 */
export type LanguageCode = string & { readonly [languageCodeBrand]: 'LanguageCode' };

const SHORTEST = 2;
const LONGEST = 32;

/** A letter, then letters and digits, in groups separated by single hyphens. */
const PATTERN = /^[A-Za-z][A-Za-z0-9]*(?:-[A-Za-z0-9]+)*$/;

/** Whether `value` is a Code once the spaces around it are removed. */
export function isLanguageCode(value: string): boolean {
  const code = value.trim();
  return code.length >= SHORTEST && code.length <= LONGEST && PATTERN.test(code);
}

/**
 * The Code as it is stored and compared: without outer spaces, in lowercase.
 *
 * Checked before it is lowercased. Some letters outside ASCII become ASCII
 * letters in lowercase, such as the Kelvin sign, and would slip through.
 */
export function toLanguageCode(value: string): LanguageCode {
  if (!isLanguageCode(value)) {
    throw new DomainError(
      `LanguageCode must be ${SHORTEST} to ${LONGEST} ASCII letters, digits and single hyphens, ` +
        `starting with a letter and not ending with a hyphen; received "${value}".`,
    );
  }
  return value.trim().toLowerCase() as LanguageCode;
}
