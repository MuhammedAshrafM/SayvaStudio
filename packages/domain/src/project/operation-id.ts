import { DomainError } from '../errors.js';
import type { IdGenerator } from '../ports/index.js';
import { isProjectId } from './project-id.js';

declare const operationIdBrand: unique symbol;

/** One attempt to copy, delete or create something. Never reused — ADR-006 WL-13. */
export type OperationId = string & { readonly [operationIdBrand]: 'OperationId' };

/** Whether a string could be an `OperationId`: a canonical UUID, as entity ids are. */
export function isOperationId(value: string): boolean {
  return isProjectId(value);
}

export function toOperationId(value: string): OperationId {
  if (!isOperationId(value)) throw new DomainError('OperationId must be a canonical UUID.');
  return value.toLowerCase() as OperationId;
}

export function newOperationId(ids: IdGenerator): OperationId {
  return toOperationId(ids.newId());
}
