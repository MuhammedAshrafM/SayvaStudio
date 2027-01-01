import type { Language } from '../language/language.js';
import type { OperationId } from './operation-id.js';
import type { ProjectId } from './project-id.js';
import type { ProjectFileFailure } from './project-repository.js';
import type { Project } from './project.js';
import type { ProjectInventory } from './stored-contents.js';

/** What is written down before a copy is made — ADR-006 WL-11. */
export type CopyRecord = {
  readonly operation: OperationId;
  readonly source: ProjectId;
  readonly copy: ProjectId;
  readonly name: string;
  /** Exactly what the finished copy will consist of. */
  readonly contents: ProjectInventory;
};

/**
 * How an operation ended:
 * - `published` — the copy was confirmed to exist, exactly as recorded;
 * - `not-published` — there is positive evidence that it never did;
 * - `kept` — it differs from its record, and the author kept it;
 * - `removed` — a file was there, and the author deleted it.
 */
export const COPY_OUTCOMES = ['published', 'not-published', 'kept', 'removed'] as const;
export type CopyOutcome = (typeof COPY_OUTCOMES)[number];

/** One operation as the journal holds it. */
export type JournalledCopy = {
  readonly operation: OperationId;
  readonly source: ProjectId;
  readonly copy: ProjectId;
  /** `null` when the record's content is damaged. The ids come from its name. */
  readonly record: CopyRecord | null;
  /** False when the record was never completed, so no copy was begun. */
  readonly begun: boolean;
  readonly outcomes: readonly CopyOutcome[];
  /**
   * The author doesn't want its notice any more — ADR-006 WL-24. **Not an
   * outcome:** it says nothing about the copy, and settles nothing.
   */
  readonly dismissed: boolean;
};

export type CopyJournalContents = {
  readonly copies: readonly JournalledCopy[];
  /** Entries that can't be identified, described for a person. */
  readonly unidentified: readonly string[];
};

/**
 * The recovery records. Entries are only ever added. Every method fails with
 * `ProjectFileFailure`.
 */
export interface CopyJournal {
  read(): Promise<CopyJournalContents>;
  /** Resolves only once the record is in place and flushed. */
  begin(record: CopyRecord): Promise<void>;
  conclude(
    copy: Pick<CopyRecord, 'operation' | 'source' | 'copy'>,
    outcome: CopyOutcome,
  ): Promise<void>;
  /** Writes down that the author dismissed its notice, and nothing else. */
  dismiss(copy: Pick<CopyRecord, 'operation' | 'source' | 'copy'>): Promise<void>;
}

/** A Project with its Languages, about to be stored as one copy. */
export type ProjectCopy = {
  readonly project: Project;
  readonly languages: readonly Language[];
};

/**
 * What a publisher knows about its own last step. `failed-before` and
 * `withdrawn` are positive evidence that the copy was never published;
 * `failed-during` is not.
 */
export type PublicationAttempt =
  | { readonly status: 'completed' }
  /** `isStillWanted` said no, so the last step was never taken. */
  | { readonly status: 'withdrawn' }
  | {
      readonly status: 'failed-before' | 'failed-during';
      readonly failure: ProjectFileFailure;
    };

/** Writes a copy so that it appears complete or not at all. */
export interface ProjectCopyPublisher {
  /** What this copy will consist of once it is stored. */
  inventoryOf(copy: ProjectCopy): ProjectInventory;
  /**
   * Writes everything, then asks `isStillWanted` immediately before the one
   * step that publishes it.
   */
  publish(
    operation: OperationId,
    copy: ProjectCopy,
    isStillWanted: () => Promise<boolean>,
  ): Promise<PublicationAttempt>;
}
