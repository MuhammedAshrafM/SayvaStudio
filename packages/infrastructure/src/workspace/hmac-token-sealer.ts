import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import type { TokenSealer } from '@sayva/domain';

/**
 * `TokenSealer` with a key that exists only in this process's memory —
 * ADR-006 WL-14.
 *
 * `<value>.<signature>`. A changed value, an invented token and one from an
 * earlier run all fail the same check. It isn't a login and grants nothing.
 */
export function createHmacTokenSealer(): TokenSealer {
  const key = randomBytes(32);
  const sign = (value: string) => createHmac('sha256', key).update(value).digest('base64url');

  return {
    seal: (value) => `${value}.${sign(value)}`,
    open(token) {
      const split = token.lastIndexOf('.');
      if (split < 0) return null;
      const value = token.slice(0, split);
      const given = Buffer.from(token.slice(split + 1));
      const expected = Buffer.from(sign(value));
      return given.length === expected.length && timingSafeEqual(given, expected) ? value : null;
    },
  };
}
