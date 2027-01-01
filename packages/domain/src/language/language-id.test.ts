import { describe, expect, it } from 'vitest';
import { DomainError, isLanguageId, newLanguageId, toLanguageId } from '../index.js';

const ID = '3f2504e0-4f89-41d3-9a0c-0305e82c3301';

describe('LanguageId', () => {
  it('is minted from the id generator', () => {
    expect(newLanguageId({ newId: () => ID })).toBe(ID);
  });

  it('is one identity, however its letters are written', () => {
    expect(toLanguageId(ID.toUpperCase())).toBe(ID);
  });

  it.each([[''], ['asl'], [`${ID} `], [`{${ID}}`], [ID.replaceAll('-', '')]])(
    'refuses %j: a Code or a broken reference is not an identity',
    (value) => {
      expect(isLanguageId(value)).toBe(false);
      expect(() => toLanguageId(value)).toThrow(DomainError);
    },
  );
});
