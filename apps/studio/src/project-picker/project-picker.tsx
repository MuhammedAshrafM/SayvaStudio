'use client';

import {
  createContext,
  startTransition,
  Suspense,
  use,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useTransition,
  type RefObject,
  type ReactNode,
} from 'react';
import { useRouter } from 'next/navigation';
import type {
  DeleteProjectResult,
  DeletionPreviewResult,
  OpenProjectResult,
  ProjectFinding,
  ProjectListItem,
  ProjectListView,
  ProjectPickerView,
  UnavailableResult,
} from '@sayva/application';
import { SyButton, SyStateBlock } from '@sayva/design-system';
import { clearOpenArrival, markOpenArrival } from '@/workspace-entry/open-arrival';
import {
  CANT_READ_THE_FOLDER,
  CANT_USE_THIS_FOLDER,
  CREATING_IS_OFF,
  LANGUAGES_CANT_BE_COPIED,
  PROJECTS_CANT_BE_COPIED,
  whyUnavailable,
} from '../workspace-unavailable-copy';
import { CreateProjectDrawer } from './create-project-drawer';
import { deleteProjectAction } from './delete-project-action';
import {
  DELETE_FAILED,
  DeleteProjectDialog,
  deleteFailure,
  type DeleteFailure,
  type DeletionPreview,
} from './delete-project-dialog';
import { DuplicateProjectDrawer } from './duplicate-project-drawer';
import { FinishDeletionDialog } from './finish-deletion-dialog';
import { focusNotice, isFocusLost } from './notice-focus';
import { openProjectAction } from './open-project-action';
import { previewDeletionAction } from './preview-deletion-action';
import { keyOf, ProjectFindings, type OpenFinish } from './project-findings';
import { useFinishDeletion, type FinishedDeletion } from './use-finish-deletion';
import { isWide } from '../window-width';

/**
 * The pre-shell Project Picker.
 *
 * Canonical source: `Sayva Studio Screens.dc.html` §04 (specified-not-drawn),
 * with its planning-side text in docs/planning/phase-2-project-picker-design.md.
 * The surface sits before `SyAppShell` (ADR-004), so there is no rail, no
 * scope bar and no `SyCollection` — a header, then the list or one state.
 *
 * Specified, not drawn: this adds no spacing, colour or typography of its
 * own. Structure and copy come from the design; every visual treatment comes
 * from a frozen primitive. The row is screen-local composition, not a new
 * component. The layout overrides are approved and local to the Picker, and
 * only let text wrap: the inline-row error's (`INLINE_ROW_ERROR_WRAPS`), and a
 * row's name (`ROW_NAME_WRAPS`). The Delete dialog has its own.
 *
 * `ProjectPickerFrame` is the header, the one Create-or-Duplicate drawer
 * slot, and the Delete dialog. It is rendered by the route's layout so it
 * stays mounted while the list loads, fails, retries and re-scans — which
 * lets an open surface survive the list arriving or changing beneath it
 * (B15). `ProjectPickerBody` and `ProjectPickerLoading` are the list's
 * states, rendered by the page and its loading boundary.
 *
 * Each listed row's actions are `Open`, `Duplicate`, then `Delete` (§5, U4).
 */

/** The product's name — the header's heading. */
const PRODUCT_NAME = 'Sayva Studio';

/** RB-4: the header's line. RB-5: the loading state's accessible name. */
const lookingIn = (root: string) => `Studio is looking in ${root}`;

/** The header's single primary action, and first-run's (§04 appBar, §6). */
const NEW_PROJECT = 'New Project';

/** B6: New Project's stated reason below `bp.md`. */
const NARROW_REASON = 'Creating a project needs a window at least 900px wide.';

/** A row's action (§5), and what its failures say (ADR-005 OP-08, §04 §4). */
const OPEN = 'Open';
const CANT_OPEN_THE_PROJECT = 'Can’t open the project';
const CANT_FIND_THAT_PROJECT = 'Can’t find that project';
/** ADR-006 WL-21. */
const PARTLY_DELETED =
  'Part of it was deleted already. See “Needs your attention” below the list of projects';
const RETRY = 'Retry';

/** A row's other action (§5, D1), and its stated reason below `bp.md` (D10). */
const DUPLICATE = 'Duplicate';
const DUPLICATE_NARROW_REASON = 'Duplicating a project needs a window at least 900px wide.';

/** Delete's row action and the copy required below 900px (LC-8, U13). */
const DELETE = 'Delete';
const DELETE_NARROW_REASON = 'Deleting a project needs a window at least 900px wide.';

/**
 * Why `Delete` is unavailable everywhere here — ADR-004 WS-07, ADR-006 WL-08.
 */
type DeletionUnavailable = ProjectPickerView['deletionUnavailable'];
const DELETE_UNAVAILABLE: Record<NonNullable<DeletionUnavailable>, string> = {
  platform:
    'Deleting is turned off. On this system, Studio can’t make sure that it removes only the project’s own files.',
  blocked:
    'Deleting is turned off. The Windows component that Studio needs to delete safely didn’t run on this computer.',
};

/**
 * How long an announcement stays in the live region before it is cleared.
 * A screen reader takes the words when the region changes; this leaves room
 * for one that is slow to, and after it, browsing the page finds nothing
 * stale. Clearing announces nothing: the region reports additions only.
 */
const ANNOUNCEMENT_LIFETIME_MS = 2000;

/**
 * The inline-row error's one local override. `SyStateBlock`'s inline size is
 * a single row that never wraps, and a long location — a Windows path has
 * few places to break — pushed the row, and the page, wider than the window.
 *
 * The location is the block's first `p`. It may break anywhere, so no path
 * is clipped or widens the row, at any width: that alone ends the overflow,
 * and from `bp.md` up the row is otherwise unchanged. Below `bp.md` the row
 * also wraps, with the location on a full line of its own, so it is not
 * squeezed into a column beside the heading. The switch is `max-md:`, from
 * the `--breakpoint-md` token, as New Project's is. Nothing changes for any
 * other `SyStateBlock`.
 */
const INLINE_ROW_ERROR_WRAPS =
  '[&>p:first-of-type]:wrap-anywhere max-md:flex-wrap max-md:[&>p:first-of-type]:basis-full';

/**
 * A row's name breaks anywhere it has to, for the same reason: one long word
 * otherwise made the row, and the page, as wide as itself. On the name alone,
 * so the actions beside it keep their labels whole and wrap as units.
 */
const ROW_NAME_WRAPS = 'wrap-anywhere';

/** Opens the Create drawer, remembering which control did it (B14). */
type OpenCreate = (opener: HTMLElement | null) => void;

const OpenCreateContext = createContext<OpenCreate | null>(null);

function useOpenCreate(): OpenCreate {
  const openCreate = useContext(OpenCreateContext);
  if (!openCreate) throw new Error('The Project Picker body renders inside ProjectPickerFrame.');
  return openCreate;
}

/** Opens the Duplicate drawer for one Project, remembering which control did it (A07). */
type OpenDuplicate = (projectId: string, copyToken: string, opener: HTMLElement) => void;

const OpenDuplicateContext = createContext<OpenDuplicate | null>(null);

function useOpenDuplicate(): OpenDuplicate {
  const openDuplicate = useContext(OpenDuplicateContext);
  if (!openDuplicate) throw new Error('The Project Picker body renders inside ProjectPickerFrame.');
  return openDuplicate;
}

/** What the notices need of the frame: its dialog, and its one polite announcement. */
type NoticesFrame = { readonly openFinish: OpenFinish; readonly announce: (says: string) => void };

const NoticesContext = createContext<NoticesFrame | null>(null);

function useNoticesFrame(): NoticesFrame {
  const frame = useContext(NoticesContext);
  if (!frame) throw new Error('The Project Picker body renders inside ProjectPickerFrame.');
  return frame;
}

type RowRetryAction = 'open' | 'delete';

type DeletePickerContextValue = {
  openDelete: (projectId: string, name: string, opener: HTMLElement) => void;
  activeDeleteId: string | null;
  failures: Readonly<Record<string, DeleteFailure>>;
  failureFocusProjectId: string | null;
  clearFailure: (projectId: string) => void;
  onViewCommit: () => void;
  focusDeleteTarget: (projectId: string | null) => void;
};

const DeletePickerContext = createContext<DeletePickerContextValue | null>(null);

function useDeletePicker(): DeletePickerContextValue {
  const value = useContext(DeletePickerContext);
  if (!value) throw new Error('The Project Picker body renders inside ProjectPickerFrame.');
  return value;
}

/**
 * The control an overlay was opened from — the one A07 returns focus to.
 *
 * Each overlay session owns its own, created when that session opens and
 * handed only to that session's overlay. No overlay can read or overwrite
 * another's, so an overlay that is replaced or closed can only ever return
 * focus to the control that opened it.
 */
type OverlayTrigger = RefObject<HTMLElement | null>;

/**
 * The frame's one drawer: Create, or Duplicate for one Project. `session`
 * numbers each opening, and keys the drawer, so every session mounts its own
 * `SyDrawer` — its own trigger, its own focus entry — and a session that has
 * ended can never reach the one that replaced it (DP-6).
 */
type DrawerSession =
  | { readonly kind: 'create'; readonly session: number; readonly trigger: OverlayTrigger }
  | {
      readonly kind: 'duplicate';
      readonly session: number;
      readonly projectId: string;
      /** What the list had seen when this drawer opened (ADR-006 WL-14). */
      readonly copyToken: string;
      readonly trigger: OverlayTrigger;
    };

type DeleteDialogSession = {
  readonly session: number;
  readonly projectId: string;
  readonly name: string;
  readonly trigger: OverlayTrigger;
  readonly preview: DeletionPreview;
  readonly failure?: DeleteFailure;
};

/** Any overlay surface the frame renders: a drawer, or the Delete dialog. */
const OVERLAY_SURFACE = '[role="dialog"], [role="alertdialog"]';

/** A listed Project's row, or undefined once the list no longer has it. */
const rowOf = (projectId: string) =>
  [...document.querySelectorAll<HTMLElement>('[data-project-row]')].find(
    (row) => row.dataset.projectRow === projectId,
  );

/** The row's `Open`, unless the row or its actions are gone. */
const openActionIn = (row: HTMLElement | undefined) =>
  row?.querySelector<HTMLButtonElement>('[data-open-action]:not(:disabled)') ?? null;

type DeleteOperation = {
  readonly session: number;
  readonly projectId: string;
  readonly name: string;
};

/**
 * Where focus was when a late result arrived (U5 item 4). `overlaySession` is
 * the newest overlay session by then: a higher one at the re-scan means that
 * the author has opened another overlay since.
 */
type DeleteArrival = {
  readonly nextProjectId: string | null;
  readonly overlaySession: number;
} & (
  | { readonly kind: 'row' | 'lost' | 'elsewhere' }
  | { readonly kind: 'overlay'; readonly triggerDeleted: boolean }
);

/**
 * A result that arrived while its dialog was open: success (U11a, Case A) or
 * not-here (U11b). `nextProjectId` is the row that followed at arrival, taken
 * before the re-scan changes the list.
 */
type DialogRescanTask = {
  readonly kind: 'dialog-deleted' | 'dialog-not-here';
  readonly operation: DeleteOperation;
  readonly nextProjectId: string | null;
};

type LateRescanTask = {
  readonly kind: 'late';
  readonly result: 'deleted' | 'not-here';
  readonly operation: DeleteOperation;
  readonly arrival: DeleteArrival;
};

type DeleteRescanTask = DialogRescanTask | LateRescanTask;

type DeferredOverlayResult = {
  readonly drawerSession: number;
  readonly result: 'deleted' | 'not-here';
  readonly name: string;
};

/** Announces, in the frame's live region, that an Open found no Project. */
type AnnounceNotHere = () => void;

const AnnounceNotHereContext = createContext<AnnounceNotHere | null>(null);

function useAnnounceNotHere(): AnnounceNotHere {
  const announce = useContext(AnnounceNotHereContext);
  if (!announce) throw new Error('The Project Picker body renders inside ProjectPickerFrame.');
  return announce;
}

/**
 * The single `main` landmark (§10), named by its own heading. Its heading is
 * an `h1`; the state blocks below keep their default `h2`, and the drawer's
 * title is `SyDrawer`'s own `h2`.
 *
 * The header is present in every state — with the list, and in first-run,
 * loading and error (B15) — because it is rendered once, here, around them.
 *
 * So is the not-found announcement (ADR-005 OP-08): a screen-local
 * assertive live region, here rather than in the list because an Open that
 * finds nothing re-scans, and the region has to outlive the list it reports
 * on. Visually hidden: no canonical source gives it a visual treatment, and
 * a sighted author sees the row go. Each occurrence renders a new node, so
 * the same words are announced again; the region itself is always present,
 * as a live region must be before its content changes. The words are cleared
 * once delivered (`ANNOUNCEMENT_LIFETIME_MS`), so they are not met again
 * later as if new; the next occurrence starts from an empty region.
 *
 * Mounting the frame drops any arrival mark an earlier Open left behind
 * without arriving, so a later visit cannot mistake it for its own.
 *
 * One Create or Duplicate drawer at a time (DP-6). Activating the control whose drawer is
 * already open does nothing, and keeps what was typed: New Project, from the
 * header or first-run, while Create is open, or the same row's Duplicate
 * while its drawer is. Any other drawer control replaces the open drawer,
 * which ends that session as closing it would.
 */
export function ProjectPickerFrame({
  root,
  folder,
  creationOff,
  children,
}: {
  /** The whole path. The header is the one place that shows it. */
  root: string;
  /** The folder's own name. */
  folder: string;
  /**
   * Why no Project can be made here, or `null`. Finding out can take a moment,
   * which must not keep the header off the screen.
   */
  creationOff: Promise<string | null>;
  children: ReactNode;
}) {
  const router = useRouter();
  const headingId = useId();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const wideNewProjectRef = useRef<HTMLButtonElement>(null);
  const [drawer, setDrawer] = useState<DrawerSession | null>(null);
  const [deleteDialog, setDeleteDialog] = useState<DeleteDialogSession | null>(null);
  const [operation, setOperation] = useState<DeleteOperation | null>(null);
  const [deleteFailures, setDeleteFailures] = useState<Readonly<Record<string, DeleteFailure>>>({});
  const [failureFocusProjectId, setFailureFocusProjectId] = useState<string | null>(null);
  // An in-dialog result whose re-scan has landed, until its dialog has closed.
  const [afterDialogClose, setAfterDialogClose] = useState<DialogRescanTask | null>(null);
  // The occurrence being announced, counted from 1; 0 while there is none.
  const [notFound, setNotFound] = useState(0);
  /** How a deletion ended, or a notice was dismissed, in the words that are announced. */
  const [announcement, setAnnouncement] = useState<{
    readonly occurrence: number;
    readonly says: string;
  } | null>(null);
  const sessions = useRef(0);
  const drawerRef = useRef(drawer);
  const dialogRef = useRef(deleteDialog);
  const operationRef = useRef(operation);
  // The trigger of the overlay closed most recently, while it may still be
  // leaving the DOM — see `focusAtArrival`.
  const closingTriggerRef = useRef<OverlayTrigger | null>(null);
  // The Project whose dialog the author has just cancelled — see `cancelDialog`.
  const canceledProjectRef = useRef<string | null>(null);
  const rescanTaskRef = useRef<DeleteRescanTask | null>(null);
  const deferredOverlayRef = useRef<DeferredOverlayResult | null>(null);
  const frameAlive = useRef(false);
  const announcementOccurrence = useRef(0);

  const announceNotHere = useCallback<AnnounceNotHere>(() => setNotFound((n) => n + 1), []);

  /**
   * The overlays and the Delete operation, each set as ref and state together.
   *
   * State renders them. The ref is what asynchronous work reads — a Server
   * Action's result resumes outside React, and can do so before React has
   * rendered the transition an event handler just made. So the ref must hold
   * that transition the moment the handler returns: an effect that copied
   * state across would run only after the render, too late for a result
   * that resumes first. Every transition goes through one of these, so ref
   * and state never disagree.
   */
  const commitDrawer = useCallback((next: DrawerSession | null) => {
    drawerRef.current = next;
    setDrawer(next);
  }, []);
  const commitDialog = useCallback((next: DeleteDialogSession | null) => {
    dialogRef.current = next;
    setDeleteDialog(next);
  }, []);
  const commitOperation = useCallback((next: DeleteOperation | null) => {
    operationRef.current = next;
    setOperation(next);
  }, []);

  const focusNewProject = useCallback(() => {
    if (isWide() && wideNewProjectRef.current && !wideNewProjectRef.current.disabled) {
      wideNewProjectRef.current.focus();
    } else {
      headingRef.current?.focus();
    }
  }, []);

  const focusDeleteTarget = useCallback(
    (projectId: string | null) => {
      if (projectId) {
        const row = rowOf(projectId);
        if (isWide()) {
          const remove = row?.querySelector<HTMLButtonElement>('[data-delete-action="wide"]');
          if (remove && !remove.disabled) {
            remove.focus();
            return;
          }
        }
        const open = openActionIn(row);
        if (open) {
          open.focus();
          return;
        }
      }
      focusNewProject();
    },
    [focusNewProject],
  );

  const announce = useCallback((says: string) => {
    announcementOccurrence.current += 1;
    setAnnouncement({ occurrence: announcementOccurrence.current, says });
  }, []);
  const announceDeleted = useCallback((name: string) => announce(`Deleted ${name}`), [announce]);

  // Finishing an interrupted deletion (ADR-006 WL-21) has a dialog of its own.
  const newSession = useCallback(() => (sessions.current += 1), []);
  const onFinishEnded = useCallback(
    ({ result, name, nextNotice }: FinishedDeletion) => {
      if (isFocusLost(document.activeElement)) focusNotice(nextNotice);
      if (result === 'deleted') announceDeleted(name);
      else if (result === 'stopped-again') announce(`Deleting ${name} stopped again`);
    },
    [announceDeleted, announce],
  );
  const finish = useFinishDeletion({ newSession, onEnded: onFinishEnded });
  const { isOpen: isFinishOpen, open: showFinish } = finish;
  /** Whether focus is an overlay's to keep, other than the Delete dialog's. */
  const isAnotherOverlayOpen = useCallback(
    () => drawerRef.current !== null || isFinishOpen(),
    [isFinishOpen],
  );

  const finishDelete = useCallback(
    (session: number) => {
      if (operationRef.current?.session !== session) return;
      commitOperation(null);
    },
    [commitOperation],
  );

  /**
   * Ends the Delete dialog's session — `cancelDialog`, or a result that
   * closes it — and only if that session is still the open one.
   */
  const endDialog = useCallback(
    (session: number) => {
      const open = dialogRef.current;
      if (open?.session !== session) return;
      closingTriggerRef.current = open.trigger;
      commitDialog(null);
    },
    [commitDialog],
  );

  /**
   * The author's own close: Cancel or Escape. It cancels no deletion (§3).
   *
   * A07 returns focus to the row's `Delete`. If the window was narrowed below
   * 900px meanwhile that is hidden, so the row's `Open` stands in for it, or
   * the h1 once the row or its `Open` is gone (V3) — see the effect that
   * reads this. Not once the deletion has succeeded: that row is going, and
   * Case A settles where focus goes when its re-scan lands.
   */
  const cancelDialog = useCallback(
    (session: number) => {
      const open = dialogRef.current;
      if (open?.session !== session) return;
      if (rescanTaskRef.current?.kind !== 'dialog-deleted') {
        canceledProjectRef.current = open.projectId;
      }
      endDialog(session);
    },
    [endDialog],
  );

  const announceResult = useCallback(
    (result: 'deleted' | 'not-here', name: string) => {
      if (result === 'deleted') announceDeleted(name);
      else announceNotHere();
    },
    [announceDeleted, announceNotHere],
  );

  /**
   * Leaves a result to its Project's own Duplicate drawer, if that is open
   * now that the re-scan has landed, and says whether it did (U5 item 5).
   *
   * That drawer keeps focus while it is open, and its trigger went with the
   * row, so A07 will have nothing to return focus to. Both the focus and the
   * announcement therefore wait for that session's close. Any other drawer
   * keeps its focus too, but returns it to its own trigger: nothing waits.
   */
  const deferToOwnDrawer = useCallback(
    (result: 'deleted' | 'not-here', { projectId, name }: DeleteOperation): boolean => {
      const open = drawerRef.current;
      if (open?.kind !== 'duplicate' || open.projectId !== projectId) return false;
      deferredOverlayRef.current = { drawerSession: open.session, result, name };
      return true;
    },
    [],
  );

  /** A drawer that lost its trigger leaves focus nowhere: New Project takes it (U5 item 5). */
  const recoverLostFocus = useCallback(() => {
    if (isFocusLost(document.activeElement)) focusNewProject();
  }, [focusNewProject]);

  /**
   * Settles a deferred result once the drawer it waits for is no longer the
   * open one. Closed: focus goes to New Project, then the result is
   * announced. Replaced: focus is the newer overlay's, so none is taken, and
   * the result is announced at once. Focus the author has moved out of the
   * drawer themselves is not lost, and is left alone either way.
   */
  const settleDeferredOverlay = useCallback(() => {
    const deferred = deferredOverlayRef.current;
    if (!deferred) return;
    if (drawerRef.current?.session === deferred.drawerSession) return;
    deferredOverlayRef.current = null;
    if (!drawerRef.current && !dialogRef.current) recoverLostFocus();
    announceResult(deferred.result, deferred.name);
  }, [announceResult, recoverLostFocus]);

  const nextProjectAfter = useCallback((projectId: string): string | null => {
    const rows = [...document.querySelectorAll<HTMLElement>('[data-project-row]')];
    const index = rows.findIndex((row) => row.dataset.projectRow === projectId);
    return index < 0 ? null : (rows[index + 1]?.dataset.projectRow ?? null);
  }, []);

  /**
   * Where focus is when a late result arrives, once no overlay is open.
   *
   * An overlay closed in the same turn as the result may not have left the
   * DOM yet, so the focused element can still be inside it. That overlay is
   * already closed, and as it unmounts A07 hands focus to its trigger if the
   * trigger is still connected — so that trigger is where focus is. With no
   * connected trigger, focus is lost.
   */
  const focusAtArrival = useCallback((): Element | null => {
    const active = document.activeElement;
    if (active instanceof HTMLElement && active.closest(OVERLAY_SURFACE)) {
      const trigger = closingTriggerRef.current?.current ?? null;
      return trigger?.isConnected ? trigger : null;
    }
    return active;
  }, []);

  /**
   * The arrival snapshot for a late result (U5 item 4). Whether an overlay is
   * open comes from the overlay refs, which hold every transition made so
   * far — never from the DOM, which can still show one that has closed.
   */
  const captureLateArrival = useCallback(
    (projectId: string): DeleteArrival => {
      const at = {
        nextProjectId: nextProjectAfter(projectId),
        overlaySession: sessions.current,
      };
      const openDrawer = drawerRef.current;
      if (openDrawer) {
        return {
          ...at,
          kind: 'overlay',
          triggerDeleted: openDrawer.kind === 'duplicate' && openDrawer.projectId === projectId,
        };
      }
      if (dialogRef.current || isFinishOpen()) {
        return { ...at, kind: 'overlay', triggerDeleted: false };
      }

      const active = focusAtArrival();
      if (rowOf(projectId)?.contains(active)) return { ...at, kind: 'row' };
      return { ...at, kind: isFocusLost(active) ? 'lost' : 'elsewhere' };
    },
    [focusAtArrival, isFinishOpen, nextProjectAfter],
  );

  const startDeleteRescan = useCallback(
    (task: DeleteRescanTask) => {
      rescanTaskRef.current = task;
      startTransition(() => router.refresh());
    },
    [router],
  );

  /**
   * Case B: a late result, once its re-scan has landed. The arrival snapshot
   * decides, however focus has moved since (U5 item 4) — unless the author has
   * opened another overlay since. One still open keeps focus (item 5); one
   * that has closed has given it back to its own trigger, and focus moves only
   * if that trigger went with the row.
   */
  const settleLate = useCallback(
    ({ arrival, operation: settled, result }: LateRescanTask) => {
      if (deferToOwnDrawer(result, settled)) return;
      if (!isAnotherOverlayOpen()) {
        const overlaySince = sessions.current !== arrival.overlaySession;
        const wasInRowOrLost = arrival.kind === 'row' || arrival.kind === 'lost';
        if (wasInRowOrLost && (!overlaySince || isFocusLost(document.activeElement))) {
          focusDeleteTarget(arrival.nextProjectId);
        } else if (overlaySince || (arrival.kind === 'overlay' && arrival.triggerDeleted)) {
          recoverLostFocus();
        }
      }
      announceResult(result, settled.name);
    },
    [announceResult, deferToOwnDrawer, focusDeleteTarget, isAnotherOverlayOpen, recoverLostFocus],
  );

  const onViewCommit = useCallback(() => {
    const task = rescanTaskRef.current;
    if (!task || !frameAlive.current) return;
    rescanTaskRef.current = null;

    if (task.kind !== 'late') {
      // Closes the dialog, unless the author already has. The rest waits for
      // that close to finish, so A07 has restored focus before it is moved.
      endDialog(task.operation.session);
      setAfterDialogClose(task);
      return;
    }

    settleLate(task);
    finishDelete(task.operation.session);
  }, [endDialog, finishDelete, settleLate]);

  /**
   * U11a, Case A: a success that arrived while its dialog was open, once its
   * re-scan has landed and the dialog has closed.
   *
   * Move-to-target, by the Owner's decision: focus goes to the next row's
   * Delete, or to New Project, then the deletion is announced. Where focus is
   * by now is not asked — it was the dialog's when the result arrived, and
   * neither A07's restore nor a later move during the re-scan changes that.
   *
   * Only another overlay, opened after this dialog was closed, keeps focus
   * (U5 item 5). If it is the deleted row's own Duplicate, its trigger is
   * gone, so the result waits for that drawer as a late one would.
   */
  const settleDialogDeleted = useCallback(
    ({ operation: settled, nextProjectId }: DialogRescanTask) => {
      if (deferToOwnDrawer('deleted', settled)) return;
      if (!isAnotherOverlayOpen()) focusDeleteTarget(nextProjectId);
      announceDeleted(settled.name);
    },
    [announceDeleted, deferToOwnDrawer, focusDeleteTarget, isAnotherOverlayOpen],
  );

  /**
   * U11b: a not-here that arrived while its dialog was open, once its re-scan
   * has landed and the dialog has closed. Focus is evaluated now, not at
   * arrival: in the affected row or lost, it moves to the next row's Delete;
   * anywhere else, an open drawer included, it is left there.
   */
  const settleDialogNotHere = useCallback(
    ({ operation: settled, nextProjectId }: DialogRescanTask) => {
      if (deferToOwnDrawer('not-here', settled)) return;
      const active = document.activeElement;
      const inRowOrLost = isFocusLost(active) || rowOf(settled.projectId)?.contains(active);
      if (!isAnotherOverlayOpen() && inRowOrLost) focusDeleteTarget(nextProjectId);
      announceNotHere();
    },
    [announceNotHere, deferToOwnDrawer, focusDeleteTarget, isAnotherOverlayOpen],
  );

  /**
   * Reads what the dialog's Project would lose, and shows it (P6b). An answer
   * that arrives after the author has closed the dialog changes nothing.
   *
   * `changed` is true when it is read again because it isn't what they confirmed.
   */
  const checkDeletion = useCallback(
    async (session: number, changed = false) => {
      const update = (next: Partial<DeleteDialogSession>) => {
        const open = dialogRef.current;
        if (open?.session === session) commitDialog({ ...open, ...next });
      };
      const checked = dialogRef.current;
      if (checked?.session !== session) return;
      update({ preview: { status: 'checking' } });

      let result: DeletionPreviewResult;
      try {
        result = await previewDeletionAction(checked.projectId);
      } catch (error) {
        update({ preview: { status: 'not-checked' }, failure: undefined });
        throw error;
      }
      if (!frameAlive.current || dialogRef.current?.session !== session) return;

      if (result.status === 'ready') {
        const { languages, confirmation } = result;
        update({
          preview: { status: 'ready', languages, confirmation, changed },
          failure: undefined,
        });
      } else if (result.status === 'not-here') {
        // As for a Delete that finds nothing (U11b), so nothing else can start.
        const { projectId, name } = checked;
        const settled: DeleteOperation = { session, projectId, name };
        commitOperation(settled);
        startDeleteRescan({
          kind: 'dialog-not-here',
          operation: settled,
          nextProjectId: nextProjectAfter(projectId),
        });
      } else {
        update({ preview: { status: 'not-checked' }, failure: deleteFailure(result) });
      }
    },
    [commitDialog, commitOperation, nextProjectAfter, startDeleteRescan],
  );

  const openDelete = useCallback(
    (projectId: string, name: string, opener: HTMLElement) => {
      if (dialogRef.current || operationRef.current || isFinishOpen()) return;
      sessions.current += 1;
      // An open Create or Duplicate drawer is replaced first (LC-8).
      if (drawerRef.current) commitDrawer(null);
      commitDialog({
        session: sessions.current,
        projectId,
        name,
        trigger: { current: opener },
        preview: { status: 'checking' },
      });
      void checkDeletion(sessions.current);
    },
    [checkDeletion, commitDialog, commitDrawer, isFinishOpen],
  );
  const openFinish = useCallback<OpenFinish>(
    (operationId, name, opener) => {
      if (dialogRef.current || isFinishOpen()) return;
      // As for Delete: an open Create or Duplicate drawer is replaced (LC-8).
      if (drawerRef.current) commitDrawer(null);
      showFinish(operationId, name, opener);
    },
    [commitDrawer, isFinishOpen, showFinish],
  );
  const noticesFrame = useMemo(() => ({ openFinish, announce }), [announce, openFinish]);

  const confirmDelete = async (session: number) => {
    const current = dialogRef.current;
    if (!current || current.session !== session || operationRef.current) return;
    if (current.preview.status === 'checking') return;
    // Nothing was shown yet, so nothing can be confirmed: look again.
    if (current.preview.status === 'not-checked') return checkDeletion(session);

    const currentOperation: DeleteOperation = {
      session,
      projectId: current.projectId,
      name: current.name,
    };
    commitOperation(currentOperation);

    let result: DeleteProjectResult;
    try {
      result = await deleteProjectAction(current.projectId, current.preview.confirmation);
    } catch (error) {
      finishDelete(session);
      const open = dialogRef.current;
      if (open?.session === session) commitDialog({ ...open, failure: undefined });
      throw error;
    }

    if (!frameAlive.current) return;
    const dialogOpenAtArrival = dialogRef.current?.session === session;

    if (result.status === 'deleted') {
      const task: DeleteRescanTask = dialogOpenAtArrival
        ? {
            kind: 'dialog-deleted',
            operation: currentOperation,
            nextProjectId: nextProjectAfter(current.projectId),
          }
        : {
            kind: 'late',
            result: 'deleted',
            operation: currentOperation,
            arrival: captureLateArrival(current.projectId),
          };
      startDeleteRescan(task);
      return;
    }

    if (result.status === 'not-here') {
      startDeleteRescan(
        dialogOpenAtArrival
          ? {
              kind: 'dialog-not-here',
              operation: currentOperation,
              nextProjectId: nextProjectAfter(current.projectId),
            }
          : {
              kind: 'late',
              result: 'not-here',
              operation: currentOperation,
              arrival: captureLateArrival(current.projectId),
            },
      );
      return;
    }

    finishDelete(session);
    // The Picker says what stopped part of the way, so it is scanned again.
    if (result.status === 'unfinished') startTransition(() => router.refresh());
    if (dialogOpenAtArrival) {
      if (result.status === 'review-again') return checkDeletion(session, true);
      const open = dialogRef.current;
      if (open?.session === session) {
        commitDialog({ ...open, failure: deleteFailure(result) });
      }
      return;
    }

    const arrival = captureLateArrival(current.projectId);
    setDeleteFailures((failures) => ({
      ...failures,
      [current.projectId]: deleteFailure(result),
    }));
    setFailureFocusProjectId(arrival.kind === 'row' ? current.projectId : null);
  };

  const clearDeleteFailure = useCallback((projectId: string) => {
    setDeleteFailures((failures) => {
      const next = { ...failures };
      delete next[projectId];
      return next;
    });
    setFailureFocusProjectId((current) => (current === projectId ? null : current));
  }, []);

  const openCreate = useCallback<OpenCreate>(
    (opener) => {
      if (dialogRef.current || isFinishOpen()) return;
      if (drawerRef.current?.kind === 'create') return;
      sessions.current += 1;
      commitDrawer({ kind: 'create', session: sessions.current, trigger: { current: opener } });
    },
    [commitDrawer, isFinishOpen],
  );
  const openDuplicate = useCallback<OpenDuplicate>(
    (projectId, copyToken, opener) => {
      if (dialogRef.current || isFinishOpen()) return;
      const open = drawerRef.current;
      if (open?.kind === 'duplicate' && open.projectId === projectId) return;
      sessions.current += 1;
      commitDrawer({
        kind: 'duplicate',
        session: sessions.current,
        projectId,
        copyToken,
        trigger: { current: opener },
      });
    },
    [commitDrawer, isFinishOpen],
  );
  // Only the session still open can close the drawer.
  const closeDrawer = useCallback(
    (session: number) => {
      const open = drawerRef.current;
      if (open?.session !== session) return;
      closingTriggerRef.current = open.trigger;
      commitDrawer(null);
    },
    [commitDrawer],
  );
  useEffect(() => {
    frameAlive.current = true;
    clearOpenArrival();
    return () => {
      frameAlive.current = false;
    };
  }, []);

  // A later occurrence restarts the lifetime for its own words.
  useEffect(() => {
    if (notFound === 0) return;
    const clear = setTimeout(() => setNotFound(0), ANNOUNCEMENT_LIFETIME_MS);
    return () => clearTimeout(clear);
  }, [notFound]);

  useEffect(() => {
    if (!announcement) return;
    const occurrence = announcement.occurrence;
    const clear = setTimeout(() => {
      setAnnouncement((current) => (current?.occurrence === occurrence ? null : current));
    }, ANNOUNCEMENT_LIFETIME_MS);
    return () => clearTimeout(clear);
  }, [announcement]);

  // After every overlay transition has rendered — and after the closing
  // overlay's own A07 cleanup — settle a deferred result against the session
  // it belongs to: released by that session's close, ended by any newer one.
  useEffect(() => {
    settleDeferredOverlay();
  }, [deleteDialog, drawer, settleDeferredOverlay]);

  // An in-dialog result's focus and announcement. This runs only once the
  // dialog has left the tree, so after its A07 cleanup: focus moved here is
  // moved last, and nothing takes it back.
  useEffect(() => {
    if (!afterDialogClose || deleteDialog) return;
    let canceled = false;
    queueMicrotask(() => {
      if (canceled) return;
      if (afterDialogClose.kind === 'dialog-deleted') settleDialogDeleted(afterDialogClose);
      else settleDialogNotHere(afterDialogClose);
      finishDelete(afterDialogClose.operation.session);
      setAfterDialogClose(null);
    });
    return () => {
      canceled = true;
    };
  }, [afterDialogClose, deleteDialog, finishDelete, settleDialogDeleted, settleDialogNotHere]);

  // V3: after a cancelled dialog's own A07 cleanup. Below 900px that found the
  // row's Delete hidden, and a hidden control takes no focus.
  useEffect(() => {
    const projectId = canceledProjectRef.current;
    if (deleteDialog || projectId === null) return;
    canceledProjectRef.current = null;
    if (isWide()) return;
    (openActionIn(rowOf(projectId)) ?? headingRef.current)?.focus();
  }, [deleteDialog]);

  const deleteContext: DeletePickerContextValue = {
    openDelete,
    activeDeleteId: operation?.projectId ?? null,
    failures: deleteFailures,
    failureFocusProjectId,
    clearFailure: clearDeleteFailure,
    onViewCommit,
    focusDeleteTarget,
  };

  return (
    <main aria-labelledby={headingId}>
      <header>
        <h1 ref={headingRef} id={headingId} tabIndex={-1}>
          {PRODUCT_NAME}
        </h1>
        <p>{lookingIn(root)}</p>
        <Suspense fallback={<NewProject checking />}>
          <CheckedNewProject
            creationOff={creationOff}
            onOpen={openCreate}
            wideRef={wideNewProjectRef}
          />
        </Suspense>
      </header>
      <OpenCreateContext.Provider value={openCreate}>
        <OpenDuplicateContext.Provider value={openDuplicate}>
          <DeletePickerContext.Provider value={deleteContext}>
            <AnnounceNotHereContext.Provider value={announceNotHere}>
              <NoticesContext.Provider value={noticesFrame}>{children}</NoticesContext.Provider>
            </AnnounceNotHereContext.Provider>
          </DeletePickerContext.Provider>
        </OpenDuplicateContext.Provider>
      </OpenCreateContext.Provider>
      <div aria-live="assertive" aria-atomic="true" className="sr-only">
        {notFound > 0 ? <span key={notFound}>{CANT_FIND_THAT_PROJECT}</span> : null}
      </div>
      <div aria-live="polite" aria-atomic="true" className="sr-only">
        {announcement ? <span key={announcement.occurrence}>{announcement.says}</span> : null}
      </div>
      {drawer?.kind === 'create' ? (
        <CreateProjectDrawer
          key={drawer.session}
          open
          onClose={() => closeDrawer(drawer.session)}
          triggerRef={drawer.trigger}
        />
      ) : null}
      {drawer?.kind === 'duplicate' ? (
        <DuplicateProjectDrawer
          key={drawer.session}
          projectId={drawer.projectId}
          copyToken={drawer.copyToken}
          onClose={() => closeDrawer(drawer.session)}
          onNotHere={announceNotHere}
          triggerRef={drawer.trigger}
        />
      ) : null}
      {deleteDialog ? (
        <DeleteProjectDialog
          name={deleteDialog.name}
          preview={deleteDialog.preview}
          failure={deleteDialog.failure}
          deleting={operation?.session === deleteDialog.session}
          onCancel={() => cancelDialog(deleteDialog.session)}
          onConfirm={() => void confirmDelete(deleteDialog.session)}
          triggerRef={deleteDialog.trigger}
        />
      ) : null}
      {finish.dialog ? (
        <FinishDeletionDialog
          folder={folder}
          dialog={finish.dialog}
          busy={finish.busy}
          onCancel={finish.cancel}
          onConfirm={() => void finish.confirm()}
        />
      ) : null}
    </main>
  );
}

/**
 * The header's New Project, in both of the forms §8 gives it.
 *
 * From `bp.md` up it opens the Create drawer. Below it — `bp.sm`, "Read and
 * review only" — it stays visible and disabled, with its stated reason (B6).
 * `SyButton` gives the reason to assistive technology and leaves the visible
 * statement to the screen ("Disabled is never used without an adjacent
 * stated reason"), so the screen states it too; that copy is hidden from
 * assistive technology only because the button already carries it.
 *
 * The switch is `md:` / `max-md:`, which compile from the `--breakpoint-md`
 * token, so no width is written here: the token stays the one source for
 * where `bp.sm` ends.
 *
 * Where no Project can be made, it is disabled at every width, with the cause as
 * its reason (ADR-006 WL-03, WL-09). Until that is known it is busy, and does
 * nothing.
 */
function NewProject({
  checking = false,
  off = null,
  onOpen,
  wideRef,
}: {
  checking?: boolean;
  /** Why none can be made here, or `null`. */
  off?: string | null;
  onOpen?: OpenCreate;
  wideRef?: RefObject<HTMLButtonElement | null>;
}) {
  if (off !== null) return <DisabledNewProject reason={off} />;
  return (
    <>
      <SyButton
        ref={wideRef}
        data-new-project="wide"
        className="max-md:hidden"
        loading={checking}
        onClick={(event) => onOpen?.(event.currentTarget)}
      >
        {NEW_PROJECT}
      </SyButton>
      <div className="md:hidden">
        <DisabledNewProject reason={NARROW_REASON} />
      </div>
    </>
  );
}

function CheckedNewProject({
  creationOff,
  ...rest
}: {
  creationOff: Promise<string | null>;
  onOpen: OpenCreate;
  wideRef: RefObject<HTMLButtonElement | null>;
}) {
  return <NewProject off={use(creationOff)} {...rest} />;
}

function DisabledNewProject({ reason }: { reason: string }) {
  return (
    <>
      <SyButton disabled disabledReason={reason}>
        {NEW_PROJECT}
      </SyButton>
      <p aria-hidden="true">{reason}</p>
    </>
  );
}

/** The Suspense fallback while the scan is in flight — skeleton, not spinner. */
export function ProjectPickerLoading({ root }: { root: string }) {
  return <SyStateBlock state="loading" label={lookingIn(root)} />;
}

const NO_FINDINGS: readonly ProjectFinding[] = [];
const NONE: readonly string[] = [];

/** The list, one of its states, or a folder Studio can't use. */
type ListedView = ProjectListView | UnavailableResult;

/**
 * A row's Retry and the re-scan it started: the row, the view it was pressed
 * on, and — once it arrives — the view that answered it.
 */
type RowRetry = {
  readonly projectId: string;
  readonly action: RowRetryAction;
  readonly nextProjectId: string | null;
  readonly on: ListedView;
  readonly answer?: ListedView;
};

/**
 * The list's states, and where focus goes when a row's Retry is answered.
 *
 * Every re-scan answers with a new view, so the answer to a row's Retry is
 * the first view after the one it was pressed on. Focus follows that answer
 * and nothing else — the author's action caused it:
 * - still unreadable: the row gives way to the file's own notice (T29), and
 *   its `Check again` takes focus;
 * - the folder can't be listed: the list's own error appears, and its Retry
 *   takes focus;
 * - repaired: the row returns, and its `Open` takes focus;
 * - removed: the row is gone, and focus is left alone (Ruling 6).
 * The next view after the answer is someone else's re-scan — a not-here, the
 * list's own Retry, a Create — so the Retry is spent and moves nothing more.
 * The intent lives here because the list it came from does not outlive an
 * error answer.
 *
 * After whichever state it is comes what needs attention (ADR-004 WS-07).
 */
export function ProjectPickerBody({
  root,
  view,
  findings = NO_FINDINGS,
  copyToken = null,
  notDuplicable = NONE,
  deletionUnavailable = null,
  writingUnavailable,
}: {
  root: string;
  view: ListedView;
  findings?: readonly ProjectFinding[];
  copyToken?: string | null;
  notDuplicable?: readonly string[];
  deletionUnavailable?: DeletionUnavailable;
  writingUnavailable: ProjectPickerView['writingUnavailable'];
}) {
  const { onViewCommit, focusDeleteTarget } = useDeletePicker();
  const { openFinish, announce } = useNoticesFrame();
  const [retry, setRetry] = useState<RowRetry | null>(null);
  const previousView = useRef(view);

  useEffect(() => {
    if (previousView.current === view) return;
    previousView.current = view;
    onViewCommit();
  }, [onViewCommit, view]);

  // Adjusted while rendering, as React prescribes for state that follows a
  // prop: the first new view is recorded as the answer, a later one ends it.
  if (retry && view !== retry.on && view !== retry.answer) {
    setRetry(retry.answer ? null : { ...retry, answer: view });
  }
  const answered = retry?.answer === view ? retry : null;
  const restored =
    answered &&
    view.status === 'listed' &&
    view.projects.some((project) => project.id === answered.projectId)
      ? answered
      : null;
  const stillUnreadable =
    answered &&
    findings.find(
      (finding) =>
        finding.kind === 'unreadable-project' && finding.projectId === answered.projectId,
    );

  useEffect(() => {
    if (stillUnreadable) return focusNotice(keyOf(stillUnreadable));
    if (!answered || answered.action !== 'delete') return;
    if (view.status === 'error' || view.status === 'unavailable') return;
    if (
      view.status === 'listed' &&
      view.projects.some((project) => project.id === answered.projectId)
    )
      return;
    focusDeleteTarget(answered.nextProjectId);
  }, [answered, focusDeleteTarget, stillUnreadable, view]);

  return (
    <>
      {view.status === 'listed' ? (
        <ProjectList
          projects={view.projects}
          copyToken={copyToken ?? ''}
          notDuplicable={notDuplicable}
          writingUnavailable={writingUnavailable}
          deletionUnavailable={deletionUnavailable}
          restored={restored}
          onRetry={(projectId, action, nextProjectId) =>
            setRetry({ projectId, action, nextProjectId, on: view })
          }
        />
      ) : view.status === 'first-run' ? (
        <FirstRun root={root} canCreateProjects={writingUnavailable === null} />
      ) : (
        <ProjectListError view={view} answersRowRetry={answered !== null} />
      )}
      <ProjectFindings
        findings={findings}
        deletionUnavailable={deletionUnavailable}
        writingUnavailable={writingUnavailable}
        onFinish={openFinish}
        announce={announce}
      />
    </>
  );
}

/** A row Open could not open: the failure's trace ID, and where or why. */
type UnreadableRow = { readonly traceId: string; readonly detail: string };

function openFailure(
  result: Exclude<OpenProjectResult, { status: 'opened' | 'not-here' }>,
): UnreadableRow {
  const { traceId } = result;
  switch (result.status) {
    case 'unavailable':
      return { traceId, detail: whyUnavailable(result) };
    case 'unfinished-deletion':
      return { traceId, detail: PARTLY_DELETED };
    case 'cant-read':
      return { traceId, detail: result.location };
  }
}

/**
 * The listed Projects, each with `Open`, `Duplicate` and `Delete` — U4,
 * ADR-005 OP-08, Screens §04 §4 and §7.
 *
 * `list` / `listitem`, never `role=grid`, which belongs to SyCollection
 * (§10). The order is the View Model's: PP-04 decides it, this preserves it.
 *
 * Open reads the Project before it navigates, through the read-only action
 * OP-10 allows, and acts on the Query's own classification:
 * - `opened` marks the arrival as Open's and navigates to the workspace URL,
 *   which resolves the Project again (OP-02). Nothing is handed across.
 * - `not-here` re-scans, so the row is gone, and the frame announces it.
 *   Focus is not moved: nothing names a target for it.
 * - `cant-read` replaces the row in place with the inline-row error. Its
 *   Retry re-scans; only an Open produces this state, so Retry takes focus.
 *   The error stays until the re-scan answers, and where focus goes then is
 *   `ProjectPickerBody`'s: a row that returns hands its `Open` focus.
 *
 * One Open at a time across the whole list. Server Actions run one after
 * another, so a second Open would otherwise navigate after the first. While
 * one reads or navigates, the transition is pending and every Open ignores
 * activation — its own `SyButton` loading state already does — and none is
 * disabled, since a disabled button needs a stated reason. The active one
 * keeps its label, is `aria-busy` and keeps focus.
 *
 * `Duplicate` follows `Open`, and `Delete` follows `Duplicate` on every row
 * that shows actions, so Tab reaches them in the approved order (U4). A row
 * replaced by an Open or Delete failure shows only that error's Retry.
 * The list states Duplicate's and Delete's reasons once, above the rows,
 * rather than repeating them beside each action.
 */
function ProjectList({
  projects,
  copyToken,
  notDuplicable,
  writingUnavailable,
  deletionUnavailable,
  restored,
  onRetry,
}: {
  projects: readonly ProjectListItem[];
  /** What this list has seen, for the Duplicate that starts from it. */
  copyToken: string;
  /** The Projects that can't be copied here, because of their Languages. */
  notDuplicable: readonly string[];
  /** Why no new file can be made here, and so no copy of any Project, or `null`. */
  writingUnavailable: ProjectPickerView['writingUnavailable'];
  /** Why no Project can be deleted here, or `null` when they can be. */
  deletionUnavailable: DeletionUnavailable;
  /** The row a Retry's answer brought back, if this view is that answer. */
  restored: { readonly projectId: string; readonly action: RowRetryAction } | null;
  onRetry: (projectId: string, action: RowRetryAction, nextProjectId: string | null) => void;
}) {
  const router = useRouter();
  const announceNotHere = useAnnounceNotHere();
  const deletePicker = useDeletePicker();
  const { focusDeleteTarget } = deletePicker;
  const [opening, setOpening] = useState<string | null>(null);
  const [pending, startOpening] = useTransition();
  const [unreadable, setUnreadable] = useState<Readonly<Record<string, UnreadableRow>>>({});
  const restoredOpen = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!restored) return;
    if (restored.action === 'open') restoredOpen.current?.focus();
    else focusDeleteTarget(restored.projectId);
  }, [focusDeleteTarget, restored]);

  function open(projectId: string) {
    if (pending) return;
    setOpening(projectId);
    startOpening(async () => {
      const result = await openProjectAction(projectId);
      startOpening(() => {
        if (result.status === 'opened') {
          markOpenArrival(projectId);
          router.push(`/workspace/${encodeURIComponent(projectId)}`);
        } else if (result.status === 'not-here') {
          announceNotHere();
          router.refresh();
        } else {
          setUnreadable((rows) => ({ ...rows, [projectId]: openFailure(result) }));
        }
      });
    });
  }

  /**
   * The row's Retry re-scans (OP-08). Its failure is forgotten in the same
   * transition, so the error — and Retry, with focus — stays until the
   * re-scan answers rather than flashing back to a row that may be gone.
   */
  function retry(projectId: string, action: RowRetryAction) {
    const index = projects.findIndex((project) => project.id === projectId);
    const nextProjectId = index < 0 ? null : (projects[index + 1]?.id ?? null);
    startTransition(() => {
      if (action === 'open') {
        setUnreadable((rows) =>
          Object.fromEntries(Object.entries(rows).filter(([id]) => id !== projectId)),
        );
      } else {
        deletePicker.clearFailure(projectId);
      }
      onRetry(projectId, action, nextProjectId);
      router.refresh();
    });
  }

  const whyNotDuplicated = (projectId: string) =>
    writingUnavailable === 'component'
      ? CREATING_IS_OFF
      : notDuplicable.includes(projectId)
        ? LANGUAGES_CANT_BE_COPIED
        : writingUnavailable
          ? PROJECTS_CANT_BE_COPIED
          : null;
  const reasons = new Set<string | null>(projects.map(({ id }) => whyNotDuplicated(id)));

  // No Project can be read. The notices below say which files these are (T29).
  if (projects.length === 0) return null;
  return (
    <>
      {/* D10: Duplicate's reasons, stated once for the list. Each disabled
          Duplicate already gives its own to assistive technology, so this copy
          is hidden from it, as New Project's is. Where no Project can be made at
          all, the header says why, right above. */}
      {[LANGUAGES_CANT_BE_COPIED, PROJECTS_CANT_BE_COPIED]
        .filter((reason) => reasons.has(reason))
        .map((reason) => (
          <p key={reason} aria-hidden="true">
            {reason}
          </p>
        ))}
      {writingUnavailable === null ? (
        <p className="md:hidden" aria-hidden="true">
          {DUPLICATE_NARROW_REASON}
        </p>
      ) : null}
      {deletionUnavailable ? (
        // The same reason at every width, so it replaces the narrow one.
        <p aria-hidden="true">{DELETE_UNAVAILABLE[deletionUnavailable]}</p>
      ) : (
        <p className="md:hidden" aria-hidden="true">
          {DELETE_NARROW_REASON}
        </p>
      )}
      <ul>
        {projects.map((project) => {
          const unopened = unreadable[project.id];
          const failure = unopened ?? deletePicker.failures[project.id];
          return (
            <li key={project.id} data-project-row={project.id}>
              {failure ? (
                <SyStateBlock
                  key={failure.traceId}
                  className={INLINE_ROW_ERROR_WRAPS}
                  state="error"
                  size="inline"
                  heading={unopened ? CANT_OPEN_THE_PROJECT : DELETE_FAILED}
                  description={failure.detail}
                  traceId={failure.traceId}
                  userInitiated={!!unopened || deletePicker.failureFocusProjectId === project.id}
                  action={{
                    label: RETRY,
                    onAction: () => retry(project.id, unopened ? 'open' : 'delete'),
                  }}
                />
              ) : (
                <>
                  <span className={ROW_NAME_WRAPS}>{project.name}</span>{' '}
                  <time dateTime={project.updatedAt}>{project.updatedAgo}</time>{' '}
                  <SyButton
                    ref={
                      restored?.projectId === project.id && restored.action === 'open'
                        ? restoredOpen
                        : undefined
                    }
                    data-open-action
                    variant="secondary"
                    loading={pending && opening === project.id}
                    onClick={() => open(project.id)}
                  >
                    {OPEN}
                  </SyButton>{' '}
                  <DuplicateAction
                    projectId={project.id}
                    copyToken={copyToken}
                    unavailable={whyNotDuplicated(project.id)}
                  />
                  <DeleteAction
                    projectId={project.id}
                    name={project.name}
                    unavailable={deletionUnavailable}
                  />
                </>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}

/**
 * A row's Duplicate, in both of the forms §8 gives it (D10), as New Project
 * has them: from `bp.md` up a ghost `SyButton` that opens the drawer, and
 * below it the same button disabled, with its reason given to assistive
 * technology by `SyButton`. The disabled form is wrapped so that its reason
 * leaves the accessibility tree with it from `bp.md` up.
 *
 * Where this Project can't be copied it is disabled at every width, as Delete is.
 */
function DuplicateAction({
  projectId,
  copyToken,
  unavailable,
}: {
  projectId: string;
  copyToken: string;
  unavailable: string | null;
}) {
  const openDuplicate = useOpenDuplicate();
  if (unavailable) {
    return (
      <SyButton variant="ghost" disabled disabledReason={unavailable}>
        {DUPLICATE}
      </SyButton>
    );
  }
  return (
    <>
      <SyButton
        className="max-md:hidden"
        variant="ghost"
        onClick={(event) => openDuplicate(projectId, copyToken, event.currentTarget)}
      >
        {DUPLICATE}
      </SyButton>
      <span className="md:hidden">
        <SyButton variant="ghost" disabled disabledReason={DUPLICATE_NARROW_REASON}>
          {DUPLICATE}
        </SyButton>
      </span>
    </>
  );
}

/**
 * Delete's last row action, with its own stated reason below 900px (U4, U13).
 *
 * Where nothing can be deleted safely it stays, disabled at every width with
 * that reason (ADR-004 WS-07).
 */
function DeleteAction({
  projectId,
  name,
  unavailable,
}: {
  projectId: string;
  name: string;
  unavailable: DeletionUnavailable;
}) {
  const { openDelete, activeDeleteId } = useDeletePicker();
  const loading = activeDeleteId === projectId;
  if (unavailable) {
    return (
      <SyButton variant="ghost" disabled disabledReason={DELETE_UNAVAILABLE[unavailable]}>
        {DELETE}
      </SyButton>
    );
  }
  return (
    <>
      <SyButton
        data-delete-action="wide"
        className="max-md:hidden"
        variant="ghost"
        loading={loading}
        onClick={(event) => openDelete(projectId, name, event.currentTarget)}
      >
        {DELETE}
      </SyButton>
      <span className="md:hidden">
        <SyButton
          data-delete-action="narrow"
          variant="ghost"
          disabled
          disabledReason={DELETE_NARROW_REASON}
          loading={loading}
        >
          {DELETE}
        </SyButton>
      </span>
    </>
  );
}

/**
 * First-run: heading, line, and New Project as its action — RB-6's boundary
 * ends with the Create slice.
 *
 * Below `bp.md` it renders no action and nothing in its place (B6).
 * `SyStateBlock`'s action has no disabled form, and its frozen contract is
 * not widened to give it one, so the narrow form is the same block without
 * the action. Only one of the two is ever displayed.
 *
 * Where nothing can be created that narrow form is shown at every width. The
 * header's New Project says why.
 */
function FirstRun({ root, canCreateProjects }: { root: string; canCreateProjects: boolean }) {
  const openCreate = useOpenCreate();
  const heading = 'No projects yet';
  const description = `${lookingIn(root)}. A project is one .sayva file.`;

  if (!canCreateProjects) {
    return <SyStateBlock state="first-run" heading={heading} description={description} />;
  }
  return (
    <>
      <SyStateBlock
        className="max-md:hidden"
        state="first-run"
        heading={heading}
        description={description}
        action={{
          label: NEW_PROJECT,
          // The action's own button has focus when it is used, by pointer or
          // key; it is the control focus returns to (B14).
          onAction: () =>
            openCreate(
              document.activeElement instanceof HTMLElement ? document.activeElement : null,
            ),
        }}
      />
      <SyStateBlock
        className="md:hidden"
        state="first-run"
        heading={heading}
        description={description}
      />
    </>
  );
}

/**
 * The canonical error state: heading, the affected location as its line
 * (ADR-003 SR-10), the trace ID through `SyStateBlock`'s own "Trace ID" label
 * (SR-11), and Retry.
 *
 * Retry re-scans: `router.refresh()` re-renders this route on the server,
 * which runs the Project list query again. Nothing is cached in between, so a
 * failure that persists arrives as a new occurrence with a new trace ID.
 *
 * `userInitiated` follows the frozen contract exactly: the action "receives
 * focus on appearance only when the user's action caused the state". An
 * error present on first paint does not take focus; once the author has
 * pressed Retry, a failure that comes back is one they caused. So is one
 * that answers a row's Retry — the file is still unreadable, and findAll
 * fails the whole list (`answersRowRetry`).
 *
 * Keyed by trace ID, because each occurrence is its own appearance. The
 * contract's focus runs when the block appears; without the key, a second
 * failure would re-render the first block in place, `userInitiated` would
 * not change, and the returning failure would never hand the author Retry.
 * A new occurrence mounts a new block, whose Retry is described by its own
 * error, so the author hears the new one.
 *
 * A folder Studio can't use is the same state with its own heading and reason
 * (ADR-006 WL-03): there is no list to show, and Retry looks again.
 */
function ProjectListError({
  view,
  answersRowRetry,
}: {
  view: Extract<ListedView, { status: 'error' | 'unavailable' }>;
  answersRowRetry: boolean;
}) {
  const router = useRouter();
  const [retried, setRetried] = useState(false);

  return (
    <SyStateBlock
      key={view.traceId}
      state="error"
      heading={view.status === 'error' ? CANT_READ_THE_FOLDER : CANT_USE_THIS_FOLDER}
      description={view.status === 'error' ? view.location : whyUnavailable(view)}
      traceId={view.traceId}
      userInitiated={retried || answersRowRetry}
      action={{
        label: 'Retry',
        onAction: () => {
          setRetried(true);
          router.refresh();
        },
      }}
    />
  );
}
