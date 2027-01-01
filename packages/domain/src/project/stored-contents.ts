import { DomainError } from '../errors.js';
import type { LanguageId } from '../language/language-id.js';
import type { ProtectionAvailability } from '../workspace/workspace.js';
import type { OperationId } from './operation-id.js';
import type { ProjectId } from './project-id.js';

declare const contentStampBrand: unique symbol;

/**
 * The SHA-256 of a stored file's exact bytes — ADR-003 SR-14.
 *
 * Equal bytes give equal stamps, even in another file. A stamp describes
 * content: not which file it is, not who wrote it, and not whether it is valid.
 */
export type ContentStamp = string & { readonly [contentStampBrand]: 'ContentStamp' };

const SHA_256 = /^[0-9a-f]{64}$/;

export function isContentStamp(value: unknown): value is ContentStamp {
  return typeof value === 'string' && SHA_256.test(value);
}

export function toContentStamp(value: string): ContentStamp {
  if (!isContentStamp(value)) {
    throw new DomainError('ContentStamp must be a SHA-256 in lowercase hexadecimal.');
  }
  return value;
}

/** One stored Language of a Project, and its content. */
export type StoredLanguage = { readonly id: LanguageId; readonly stamp: ContentStamp };

/** Exactly what a published Project consists of. */
export type ProjectInventory = {
  readonly stamp: ContentStamp;
  readonly languages: readonly StoredLanguage[];
};

/** What the workspace holds for one Project. */
export type StoredContents = {
  /** The published Project file. A `link` is never followed. */
  readonly project:
    | { readonly state: 'absent' }
    | { readonly state: 'present'; readonly stamp: ContentStamp }
    | { readonly state: 'link' };
  /** Copies written for this Project and not published, each still in its own place. */
  readonly prepared: readonly {
    readonly operation: OperationId;
    readonly stamp: ContentStamp;
  }[];
  /** Its Languages, in the order of their ids. Reading them isn't part of this. */
  readonly languages: readonly StoredLanguage[];
  /**
   * Anything else kept for this Project, described for a person. Not a path:
   * nothing accepts it back.
   */
  readonly others: readonly string[];
};

/** Something in the workspace that belongs to no Project and to no known purpose — T12. */
export type UnclaimedEntry = {
  /** Described for a person. Not a path. */
  readonly entry: string;
  /** The Project whose folder this would be, if there were one. */
  readonly project: ProjectId | null;
};

/** Reads what is stored. Fails with `ProjectFileFailure` when it can't. */
export interface StoredContentsReader {
  inspect(id: ProjectId): Promise<StoredContents>;
  /** Linked entries that Studio doesn't follow, described for a person. */
  findLinks(): Promise<readonly string[]>;
  /** What Studio doesn't recognise. It never touches these (T12). */
  findUnclaimed(): Promise<readonly UnclaimedEntry[]>;
  /**
   * Whether anything is stored that this operation may have written for its copy:
   * a Project, a Language, a folder, or a file that was never finished. Finished
   * recovery records aren't meant: those are kept on purpose.
   */
  holdsAnythingOf(copy: ProjectId, operation: OperationId): Promise<boolean>;
}

/**
 * What a removal did. Only `removed` changed anything:
 * - `already-gone` — the Project's file wasn't there, and nothing else was;
 * - `changed` — something isn't what was listed, or is there and wasn't listed;
 * - `in-use` — another program has a file or folder open;
 * - `refused` — something isn't an ordinary file or folder where it should be;
 * - `published` — a Project exists where only an unpublished copy may be cleared;
 * - `unavailable` — no safe removal is possible here.
 */
export type RemovalResult =
  'removed' | 'already-gone' | 'changed' | 'in-use' | 'refused' | 'published' | 'unavailable';

/**
 * Removes stored contents — ADR-003 SR-13.
 *
 * Every removal checks all its files first, holds them, and removes them
 * through the same handles, or doesn't happen. There is no path-based fallback
 * to add. Languages go first and the Project's own file last (T5).
 *
 * A removal that fails with `ProjectFileFailure` may have removed something.
 * What is left has to be looked at.
 */
export interface StoredContentsRemover {
  /** Whether anything can be removed safely here. */
  availability(): Promise<ProtectionAvailability>;
  /**
   * Deletes a published Project that consists of exactly `expected`. When it is
   * `resuming` an earlier deletion, whatever is gone already is passed over.
   */
  removePublished(
    id: ProjectId,
    expected: ProjectInventory,
    options?: { readonly resuming: boolean },
  ): Promise<RemovalResult>;
  /**
   * Clears a copy that was never published: its prepared file, and the listed
   * Languages. Whatever is gone already is passed over.
   */
  clearUnpublished(
    id: ProjectId,
    operation: OperationId,
    expected: {
      readonly prepared: ContentStamp | null;
      readonly languages: readonly StoredLanguage[];
    },
  ): Promise<RemovalResult>;
}
