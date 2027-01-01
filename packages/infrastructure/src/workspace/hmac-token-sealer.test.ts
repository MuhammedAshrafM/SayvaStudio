import { describe, expect, it } from 'vitest';
import { createHmacTokenSealer } from './hmac-token-sealer.js';

describe('createHmacTokenSealer — ADR-006 WL-14', () => {
  const sealer = createHmacTokenSealer();

  it('opens what it sealed', () => {
    for (const value of ['', '3', 'a.b.c', 'é'])
      expect(sealer.open(sealer.seal(value))).toBe(value);
  });

  it('opens nothing that was changed or invented', () => {
    const token = sealer.seal('3');
    for (const forged of [
      '',
      '3',
      '3.',
      '9' + token.slice(1),
      token.slice(0, -1),
      `${token}x`,
      token.replace(/.$/, (last) => (last === 'A' ? 'E' : 'A')),
    ]) {
      expect(sealer.open(forged)).toBeNull();
    }
  });

  it('opens nothing from another run', () => {
    expect(createHmacTokenSealer().open(sealer.seal('3'))).toBeNull();
  });
});
