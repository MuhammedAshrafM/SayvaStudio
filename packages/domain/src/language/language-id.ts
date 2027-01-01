import { DomainError } from '../errors.js';
import type { IdGenerator } from '../ports/index.js';
import { isProjectId } from '../project/project-id.js';

declare const languageIdBrand: unique symbol;

/** A Language's permanent identity — Domain Model §3 and §5. Never its Code. */
export type LanguageId = string & { readonly [languageIdBrand]: 'LanguageId' };

/** Whether a string could be a `LanguageId`: a canonical UUID, as every entity id is. */
export function isLanguageId(value: string): boolean {
  return isProjectId(value);
}

/** Rebuilds an identity read back from storage, validating its shape. */
export function toLanguageId(value: string): LanguageId {
  if (!isLanguageId(value)) {
    throw new DomainError(`LanguageId must be a canonical UUID; received "${value}".`);
  }
  return value.toLowerCase() as LanguageId;
}

export function newLanguageId(ids: IdGenerator): LanguageId {
  return toLanguageId(ids.newId());
}
