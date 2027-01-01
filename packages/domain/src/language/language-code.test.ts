import { describe, expect, it } from 'vitest';
import { DomainError, isLanguageCode, toLanguageCode } from '../index.js';

describe('LanguageCode — P5a', () => {
  it.each([
    ['ase', 'ase', 'an ordinary code'],
    ['ASE', 'ase', 'capitals'],
    ['  ArSL \t', 'arsl', 'outer spaces'],
    ['ab', 'ab', 'the shortest'],
    ['a'.repeat(32), 'a'.repeat(32), 'the longest'],
    ['a1-b2-3', 'a1-b2-3', 'digits and single hyphens'],
  ])('stores %j as %j (%s)', (input, stored) => {
    expect(isLanguageCode(input)).toBe(true);
    expect(toLanguageCode(input)).toBe(stored);
  });

  it.each([
    ['', 'nothing'],
    ['  ', 'only spaces'],
    ['a', 'too short'],
    [' a ', 'too short once trimmed'],
    ['a'.repeat(33), 'too long'],
    ['1ab', 'a digit first'],
    ['-ab', 'a hyphen first'],
    ['ab-', 'a hyphen last'],
    ['a--b', 'two hyphens together'],
    ['a b', 'a space inside'],
    ['a_b', 'an underscore'],
    ['a/b', 'a separator'],
    ['ab\nc', 'a line break inside'],
    ['åsl', 'a letter outside ASCII'],
    ['\u212Aab', 'the Kelvin sign, which becomes an ASCII k in lowercase'],
    ['عربي', 'another script'],
  ])('refuses %j (%s)', (input) => {
    expect(isLanguageCode(input)).toBe(false);
    expect(() => toLanguageCode(input)).toThrow(DomainError);
  });
});
