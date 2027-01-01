import { describe, expect, it } from 'vitest';
import {
  DomainError,
  isContentStamp,
  newOperationId,
  toContentStamp,
  toOperationId,
  WorkspaceUnavailable,
} from '../index.js';

const ID = '3f2504e0-4f89-41d3-9a0c-0305e82c3301';
const STAMP = 'a'.repeat(64);

describe('OperationId — ADR-006 WL-13', () => {
  it('is minted from the id generator, and is one identity in any case', () => {
    expect(newOperationId({ newId: () => ID })).toBe(ID);
    expect(toOperationId(ID.toUpperCase())).toBe(ID);
  });

  it('refuses anything else, because it becomes part of a record’s name', () => {
    expect(() => toOperationId('../outside')).toThrow(DomainError);
  });
});

describe('ContentStamp — ADR-003 SR-14', () => {
  it('is a SHA-256 in lowercase hexadecimal', () => {
    expect(toContentStamp(STAMP)).toBe(STAMP);
  });

  it.each([[''], [STAMP.toUpperCase()], [STAMP.slice(1)], [`${STAMP}a`], ['g'.repeat(64)]])(
    'refuses %j',
    (value) => {
      expect(isContentStamp(value)).toBe(false);
      expect(() => toContentStamp(value)).toThrow(DomainError);
    },
  );
});

describe('WorkspaceUnavailable — ADR-006 WL-03', () => {
  it('carries the reason and the place, and isn’t a broken rule', () => {
    const cause = new Error('taken');
    const refusal = new WorkspaceUnavailable('in-use', 'C:/projects', { cause });
    expect(refusal).toMatchObject({ reason: 'in-use', location: 'C:/projects', cause });
    expect(refusal).not.toBeInstanceOf(DomainError);
  });
});
