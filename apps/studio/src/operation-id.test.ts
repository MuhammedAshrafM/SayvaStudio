// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { newOperationId } from './operation-id';

describe('newOperationId', () => {
  it('is a version 4 UUID, and another one every time', () => {
    const ids = Array.from({ length: 200 }, newOperationId);
    for (const id of ids) {
      expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    }
    expect(new Set(ids).size).toBe(ids.length);
  });
});
