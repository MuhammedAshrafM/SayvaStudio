import type { Project, ProjectState, ProtectionUnavailableReason } from '@sayva/domain';
import type { UnavailableResult } from '../workspace/unavailable.js';
import type { EntryLabel } from './entry-label.js';

/**
 * The Project Response Model.
 *
 * Plain, serializable data — never a Domain entity (Architecture Blueprint
 * AD-02). Dates cross as ISO-8601 strings rather than `Date` objects: a
 * Response Model has to survive a Server Action boundary, and §6 notes that
 * Next.js "Server Actions must take and return serializable values, which
 * is exactly what a Request/Response Model boundary requires anyway".
 */
export type ProjectView = {
  readonly id: string;
  readonly name: string;
  readonly schemaVersion: number;
  readonly state: ProjectState;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly tags: readonly string[];
  readonly notes?: string;
};

/**
 * One row of the Project Picker — only what the row shows.
 *
 * The canonical row carries `name` then `updatedAt` (Screens §04). `id` rides
 * along as the row's identity, not as content. `updatedAt` is the ISO 8601
 * machine value for a `<time datetime>`; `updatedAgo` is RB-3's label for it,
 * computed in the Query so no component formats anything (AD-07).
 */
export type ProjectListItem = {
  readonly id: string;
  readonly name: string;
  readonly updatedAt: string;
  readonly updatedAgo: string;
};

/**
 * The Project list as the Project Picker shows it — a Query View Model.
 *
 * AD-07 keeps every decision about which state to show inside a Query use
 * case, so each branch below is one of the canonical states and the page
 * only renders whichever it is handed. Plain and serializable (AD-02).
 *
 * - `listed` — the Projects that can be read, in PP-04 order. It is empty when
 *   there are Project files and none of them can be read.
 * - `first-run` — the workspace holds none. Decided here rather than left to
 *   a component checking for an empty array, because the canonical design
 *   treats it as its own state, never as an empty list.
 * - `error` — the list could not be read. `location` is where (ADR-003
 *   SR-10); `traceId` is which occurrence (SR-11). They are separate
 *   contracts and neither stands in for the other.
 */
export type ProjectListView =
  | { readonly status: 'listed'; readonly projects: readonly ProjectListItem[] }
  | { readonly status: 'first-run' }
  | { readonly status: 'error'; readonly traceId: string; readonly location: string };

/**
 * Something about the workspace that the author should know — ADR-006 WL-07,
 * WL-11, WL-12 and WL-16. `name` is `null` when no record of it can be read.
 *
 * - `uncertain-copy` — a Duplicate was started, and whether it made a copy is
 *   unknown. A missing file doesn't settle it.
 * - `changed-copy` — a copy is there, and isn't what was written. It can be
 *   kept when it still opens as a Project.
 * - `unidentified-record` — a file among the recovery records that Studio
 *   can't identify. Until it is moved, nothing can be duplicated.
 * - `linked-entry` — a link in the workspace, which Studio doesn't follow.
 * - `unfinished-deletion` — a deletion stopped after it had removed something
 *   (P7). Until it is finished, the Project can't be used.
 * - `unreadable-project` — a Project's file that can't be read (T29). It is why a
 *   Project isn't in the list. There is one of these for each such file.
 * - `unclassified-files` — files that Studio doesn't recognise, or that nothing
 *   owns any more (T12). Studio never deletes them. `more` counts those that
 *   aren't listed.
 * - `recovery-unreadable` — the recovery records can't be read.
 */
export type ProjectFinding =
  | {
      readonly kind: 'uncertain-copy';
      readonly operationId: string;
      readonly name: string | null;
      /** The author dismissed this notice. The copy is as uncertain as before (WL-24). */
      readonly dismissed: boolean;
    }
  | {
      readonly kind: 'changed-copy';
      readonly operationId: string;
      readonly name: string | null;
      readonly canKeep: boolean;
    }
  | { readonly kind: 'unidentified-record'; readonly entry: EntryLabel }
  | { readonly kind: 'linked-entry'; readonly entry: EntryLabel }
  | {
      readonly kind: 'unfinished-deletion';
      readonly operationId: string;
      /** `null` when its record is damaged. */
      readonly name: string | null;
      /** What its files' names begin with, so that they can be found. */
      readonly projectId: string;
      /** How many Languages are gone, or `null` when that can't be known. */
      readonly languages: { readonly gone: number; readonly of: number } | null;
    }
  | {
      readonly kind: 'unreadable-project';
      readonly entry: EntryLabel;
      /** The Project it is named after, if it is named after one. */
      readonly projectId: string | null;
      readonly traceId: string;
    }
  | {
      readonly kind: 'unclassified-files';
      readonly entries: readonly EntryLabel[];
      readonly more: number;
      /** Projects that can't be deleted or duplicated because of them, by name. */
      readonly blocks: readonly string[];
    }
  | {
      readonly kind: 'recovery-unreadable';
      readonly traceId: string;
      readonly location: string;
    };

/** Everything the Project Picker shows, read in one turn. */
export type ProjectPickerView = {
  readonly list: ProjectListView | UnavailableResult;
  readonly findings: readonly ProjectFinding[];
  /** Goes back with a Duplicate, unchanged. `null` when there is nothing to copy. */
  readonly copyToken: string | null;
  /** The Projects that have Languages, where none can be stored: they can't be copied here. */
  readonly notDuplicable: readonly string[];
  /** Why nothing can be deleted here, or `null` when Projects can be. */
  readonly deletionUnavailable: ProtectionUnavailableReason | null;
  /**
   * Why no new file can be made here, or `null` when one can: no Project, no
   * copy and no note about one. Then nothing that would make one is offered.
   *
   * - `component` — the Windows helper couldn't start (ADR-006 WL-09).
   * - `workspace` — the folder can't be used or read, and `list` says why.
   * - `platform` — on this system a new file could take the place of one that
   *   another program puts there in the last moment (T21).
   */
  readonly writingUnavailable: 'component' | 'workspace' | 'platform' | null;
};

/** Nothing was tried, because no file can be stored safely on this system (T21). */
export type UnsafeHere = { readonly status: 'unsafe-here'; readonly traceId: string };

/**
 * What the Create command reports — the Create decision closure's B10.
 *
 * A Command's Response Model, shaped like the Blueprint's result object and
 * discriminated the way `ProjectListView` is. Three outcomes, because the
 * canonical Create design (Screens §04 §3) has three things to show:
 *
 * - `created` — the Project was written. It carries the new Project as a
 *   Response Model, never the entity (AD-02).
 * - `invalid-name` — Domain refused the name. The drawer shows its invalid
 *   message; nothing was written.
 * - `write-failed` — storage refused the write. `location` is where
 *   (ADR-003 SR-10) and `traceId` is which occurrence (SR-11's Create
 *   extension). Neither the Domain failure nor its Infrastructure cause
 *   crosses into the UI — only these two strings.
 *
 * And `unsafe-here`.
 */
export type CreateProjectResult =
  | { readonly status: 'created'; readonly project: ProjectView }
  | { readonly status: 'invalid-name' }
  | { readonly status: 'write-failed'; readonly traceId: string; readonly location: string }
  | UnsafeHere
  | UnavailableResult;

/** Part of the Project was deleted already, so it can't be used (ADR-006 WL-21). */
export type PartlyDeleted = { readonly status: 'unfinished-deletion'; readonly traceId: string };

/**
 * What opening a Project reports — ADR-005 OP-09.
 *
 * A Query's Response Model, discriminated like `CreateProjectResult`. One
 * branch per category OP-07 defines, and no others:
 *
 * - `opened` — the Project read cleanly. It carries the existing Response
 *   Model, never the entity (AD-02).
 * - `not-here` — nothing answers to the id: it is malformed, or no file
 *   holds it. Absence, not failure, so it carries nothing at all — no trace,
 *   no location, and not the id it was given.
 * - `cant-read` — a file is there and cannot be read, a newer schema version
 *   included (OD-6). `location` is where (ADR-003 SR-10) and `traceId` is
 *   which occurrence (SR-11's Open extension).
 * - `unfinished-deletion` — part of the Project was deleted already, so it isn't
 *   opened (ADR-006 WL-21).
 * - `unavailable` — Studio can't use the workspace, so it can't say whether
 *   the Project is there (OP-12).
 */
export type OpenProjectResult =
  | { readonly status: 'opened'; readonly project: ProjectView }
  | { readonly status: 'not-here' }
  | PartlyDeleted
  | { readonly status: 'cant-read'; readonly traceId: string; readonly location: string }
  | UnavailableResult;

/**
 * Why a Duplicate was refused before this request copied anything — ADR-006.
 *
 * - `recovery-unreadable` — whether a copy is unfinished can't be known (WL-11).
 * - `unidentified-record` — a record can't be identified, so it may be about
 *   this Project (WL-11).
 * - `unsettled-source` — the Project is itself a copy that isn't settled (WL-16).
 * - `owns-more` — it owns something this build can't copy.
 * - `has-languages` — it has Languages, and none can be stored here (WL-17).
 * - `unsafe-here` — no file can be stored safely on this system (T21).
 * - `stale-page` — the page is from an earlier run of Studio (WL-14).
 * - `stale-question` — the question was answered already, or is from an earlier
 *   run (WL-15).
 * - `unfinished-deletion` — part of the Project was deleted already (WL-21).
 * - `made-nothing` — this same request was carried out before. It is recorded that
 *   it published no copy, and none of its files is there (WL-19, WL-25).
 * - `left-files` — the same, and some of its files are still there.
 * - `may-have-left-files` — the same, and Studio can't look whether any are.
 * - `outcome-unknown` — this same request was carried out before, and no copy is
 *   there now that could show what it did (WL-19).
 */
export type DuplicateBlockedReason =
  | 'recovery-unreadable'
  | 'unidentified-record'
  | 'unsettled-source'
  | 'owns-more'
  | 'has-languages'
  | 'unsafe-here'
  | 'stale-page'
  | 'stale-question'
  | 'unfinished-deletion'
  | 'made-nothing'
  | 'left-files'
  | 'may-have-left-files'
  | 'outcome-unknown';

/**
 * What attempts that published no copy left behind — ADR-006 WL-25. Only `none`
 * says that it's all gone, and it takes a look at the drive: clearing may have
 * been impossible, and it doesn't cover a Language that was never finished.
 * `unknown` when Studio can't look.
 */
export type Leftovers = 'none' | 'some' | 'unknown';

/**
 * What the Duplicate command reports — the Duplicate Project closure's D1–D10
 * (Screens §04 §7).
 *
 * Create's outcomes for the copy, and Open's for the source (ADR-005 OP-07):
 *
 * - `duplicated` — the copy was written. It carries the copy as a Response
 *   Model, never the entity (AD-02).
 * - `invalid-name` — Domain refused the name. Nothing was read or written.
 * - `write-failed` — storage refused the copy's write. `location` is where
 *   (ADR-003 SR-10) and `traceId` is which occurrence (SR-11's Duplicate
 *   extension). No copy was published.
 * - `not-here` — nothing answers to the source id: it is malformed, or no
 *   file holds it. Absence, not failure, so it carries nothing.
 * - `cant-read` — the source's file is there and cannot be read. `location`
 *   and `traceId` as for `write-failed`.
 *
 * And ADR-006's:
 *
 * - `confirm` — this request published no copy, because one may already exist, or
 *   because the Project changed while it was being copied (`sourceChanged`,
 *   WL-20). It names the copies that may exist and those made since the page
 *   was read. Only `operationId` goes back.
 * - `blocked` — nothing was copied, and why.
 * - `uncertain` — whether the copy was made could not be confirmed.
 *
 * `leftovers` is what Studio saw right after the failure, for every attempt of
 * this run to copy that Project (WL-25). It is left out where there was none.
 * `uncertain` has none: what is there may be the copy itself.
 */
export type DuplicateProjectResult =
  | { readonly status: 'duplicated'; readonly project: ProjectView }
  | { readonly status: 'invalid-name' }
  | {
      readonly status: 'write-failed';
      readonly traceId: string;
      readonly location: string;
      readonly leftovers: Leftovers;
    }
  | { readonly status: 'not-here' }
  | {
      readonly status: 'cant-read';
      readonly traceId: string;
      readonly location: string;
      readonly leftovers?: Leftovers;
    }
  | {
      readonly status: 'confirm';
      readonly operationId: string;
      readonly mayExist: readonly { readonly name: string | null }[];
      readonly copies: readonly { readonly name: string | null }[];
      readonly sourceChanged: boolean;
      readonly leftovers: Leftovers;
    }
  | {
      readonly status: 'blocked';
      readonly reason: DuplicateBlockedReason;
      readonly traceId: string;
      readonly location: string | null;
      readonly leftovers?: Leftovers;
    }
  | { readonly status: 'uncertain'; readonly traceId: string; readonly location: string | null }
  | UnavailableResult;

/** What keeping a changed copy reports — ADR-006 WL-16. */
export type KeepCopyResult =
  | { readonly status: 'kept' }
  /** It is settled already, is gone, or no longer opens as a Project. */
  | { readonly status: 'nothing-to-keep' }
  | { readonly status: 'keep-failed'; readonly traceId: string; readonly location: string }
  | UnsafeHere
  | UnavailableResult;

/** What dismissing the notice of an uncertain copy reports — ADR-006 WL-24. */
export type DismissCopyResult =
  | { readonly status: 'dismissed' }
  /** The copy isn't uncertain any more, or there is no such operation. */
  | { readonly status: 'nothing-to-dismiss' }
  | { readonly status: 'dismiss-failed'; readonly traceId: string; readonly location: string }
  | UnsafeHere
  | UnavailableResult;

/**
 * Why a Project was not deleted — ADR-006 WL-08. Nothing was removed.
 *
 * - `unavailable` — Studio can't delete safely here.
 * - `owns-more` — the Project owns something no rule covers yet.
 * - `changed` — its file changed after it was read.
 * - `in-use` — another program has the file open.
 * - `not-a-file` — it isn't an ordinary file directly in the workspace.
 * - `unfinished` — an earlier deletion of it stopped part of the way (WL-21).
 */
export type DeleteRefusedReason =
  'unavailable' | 'owns-more' | 'changed' | 'in-use' | 'not-a-file' | 'unfinished';

/** A refusal carries a trace ID because it is shown as an error. */
export type DeleteRefusal = {
  readonly status: 'refused';
  readonly reason: DeleteRefusedReason;
  readonly traceId: string;
};

/**
 * What deleting a Project would delete — P6b, T7. `ready` lists every one of its
 * Languages by name. `confirmation` goes back with the command, unchanged.
 */
export type DeletionPreviewResult =
  | {
      readonly status: 'ready';
      readonly languages: readonly string[];
      readonly confirmation: string;
    }
  | { readonly status: 'not-here' }
  | { readonly status: 'cant-read'; readonly traceId: string; readonly location: string }
  | DeleteRefusal
  | UnavailableResult;

/** The Project isn't what the author confirmed any more. Nothing was deleted. */
export type ReviewAgain = { readonly status: 'review-again'; readonly traceId: string };

/**
 * What deleting a Project reports — the Phase 2 lifecycle Delete decisions, and
 * ADR-006 WL-21's.
 *
 * Absence is `not-here`, not a failure and not traced. Expected repository
 * failures carry both their location and a trace ID for that occurrence.
 *
 * - `review-again` — it has to be shown to the author again first.
 * - `unfinished` — some of it was deleted, and the rest wasn't.
 */
export type DeleteProjectResult =
  | { readonly status: 'deleted' }
  | { readonly status: 'not-here' }
  | { readonly status: 'cant-read'; readonly traceId: string; readonly location: string }
  | { readonly status: 'delete-failed'; readonly traceId: string; readonly location: string }
  | ReviewAgain
  | { readonly status: 'unfinished'; readonly traceId: string; readonly location: string }
  | DeleteRefusal
  | UnavailableResult;

/**
 * No unfinished deletion answers to the id (`nothing-to-review`), or its record
 * or what is left can't be read, so it can't be finished (`unknown`).
 */
type NotReviewable =
  | { readonly status: 'nothing-to-review' }
  | { readonly status: 'unknown'; readonly name: string | null };

/**
 * What an unfinished deletion has deleted, and what it hasn't — T6.
 *
 * `changed` names what isn't as it was agreed: files with other content, and
 * files that appeared since. It carries no confirmation, so it can't be finished.
 */
export type DeletionReviewResult =
  | {
      readonly status: 'ready';
      readonly name: string;
      /** Languages, by name. */
      readonly gone: readonly string[];
      readonly left: readonly string[];
      /** The Project's own file is deleted last, so it is usually still there. */
      readonly projectGone: boolean;
      readonly confirmation: string;
    }
  | {
      readonly status: 'changed';
      readonly name: string;
      /** Languages, by name. */
      readonly languages: readonly string[];
      readonly projectChanged: boolean;
      readonly appeared: readonly EntryLabel[];
    }
  | NotReviewable
  | { readonly status: 'cant-read'; readonly traceId: string; readonly location: string }
  | UnavailableResult;

/** What finishing an unfinished deletion reports — T5. */
export type ResumeDeletionResult = DeleteProjectResult | NotReviewable;

/** The one place a Domain entity becomes a Response Model. */
export function toProjectView(project: Project): ProjectView {
  return {
    id: project.id,
    name: project.name,
    schemaVersion: project.schemaVersion,
    state: project.state,
    createdAt: project.metadata.createdAt.toISOString(),
    updatedAt: project.metadata.updatedAt.toISOString(),
    tags: [...project.metadata.tags],
    ...(project.metadata.notes === undefined ? {} : { notes: project.metadata.notes }),
  };
}

/**
 * Raised when a use case is handed an id nothing answers to.
 *
 * An Application concern, not a Domain one: the entity is not invalid, it
 * is absent. Domain Model §5 wants a stale reference "detectably broken
 * rather than silently pointing at the wrong thing", and this is what
 * detects it at the use-case boundary.
 */
export class ProjectNotFoundError extends Error {
  constructor(readonly projectId: string) {
    super(`No Project with id "${projectId}".`);
    this.name = 'ProjectNotFoundError';
  }
}

/** Raised when an edit is aimed at a Project with an open Duplicate or deletion — ADR-006 WL-16. */
export class ProjectUnsettledError extends Error {
  constructor(readonly projectId: string) {
    super(`Project "${projectId}" has an unfinished Duplicate or deletion, so it can't be edited.`);
    this.name = 'ProjectUnsettledError';
  }
}
