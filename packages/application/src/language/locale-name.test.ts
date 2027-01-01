import { describe, expect, it } from 'vitest';
import { localeName } from './locale-name.js';

describe('localeName — P4b', () => {
  it.each([
    ['ar', 'Arabic'],
    ['EN', 'English'],
    ['en-GB', 'British English'],
  ])('names %s', (code, name) => {
    expect(localeName(code)).toBe(name);
  });

  it.each(['qaa', 'zzz', 'en-ZZ', 'en-Zzzz', 'en_GB', 'not a locale', ''])(
    'has no name for %j, and never fails',
    (code) => {
      expect(localeName(code)).toBeNull();
    },
  );
});
