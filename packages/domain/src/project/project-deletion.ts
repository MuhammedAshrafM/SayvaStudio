import type { LanguageId } from '../language/language-id.js';
import type { OperationId } from './operation-id.js';
import type { ProjectId } from './project-id.js';
import type { ContentStamp } from './stored-contents.js';

/**
 * What is written down before a Project is deleted — ADR-006 WL-21. It names
 * everything the author agreed to delete, and nothing else may be deleted
 * because of it.
 */
export type DeletionRecord = {
  readonly operation: OperationId;
  readonly project: ProjectId;
  readonly name: string;
  readonly stamp: ContentStamp;
  readonly languages: readonly {
    readonly id: LanguageId;
    /** Kept to show what was deleted, once the Language itself is gone. */
    readonly name: string;
    readonly stamp: ContentStamp;
  }[];
};

/**
 * How a deletion ended: `finished`, or `withdrawn` when it was refused before
 * anything was removed.
 */
export const DELETION_OUTCOMES = ['finished', 'withdrawn'] as const;
export type DeletionOutcome = (typeof DELETION_OUTCOMES)[number];

/** A deletion that was begun and has no outcome. */
export type OpenDeletion = {
  readonly operation: OperationId;
  readonly project: ProjectId;
  /** `null` when the record's content is damaged. The ids come from its name. */
  readonly record: DeletionRecord | null;
};

/**
 * The deletion records. Entries are only ever added, so an operation and how it
 * ended stay known for good. Fails with `ProjectFileFailure`.
 */
export interface DeletionJournal {
  readOpen(): Promise<readonly OpenDeletion[]>;
  /** How an operation ended, or `null` when it hasn't, or was never begun. */
  outcomeOf(operation: OperationId): Promise<DeletionOutcome | null>;
  /**
   * Resolves only once the record is in place and flushed. Fails for an operation
   * that was begun before: each one can remove something only once.
   */
  begin(record: DeletionRecord): Promise<void>;
  /** The first outcome is the final one. A later one changes nothing. */
  conclude(
    deletion: Pick<DeletionRecord, 'operation' | 'project'>,
    outcome: DeletionOutcome,
  ): Promise<void>;
}
