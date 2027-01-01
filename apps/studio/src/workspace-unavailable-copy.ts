import type { ProjectPickerView, UnavailableResult } from '@sayva/application';

/**
 * What Studio says when it can't use the workspace folder — ADR-005 OP-12 and
 * ADR-006 WL-03. Shown on the Picker, on the Workspace Entry, and by any action
 * that finds it so.
 *
 * A plain module, because the Workspace Entry's tab title is built on the
 * server. The Owner approved the wording on 2026-12-29, and the two sentences about
 * T21 further down on 2026-12-31.
 *
 * `location` is the folder's own name. Where it is on this computer is in the
 * header of the Projects page, and nowhere else (ADR-003 SR-10).
 */

export const CANT_USE_THIS_FOLDER = 'Studio can’t use this folder';

/** The list's own error (§04 §6). */
export const CANT_READ_THE_FOLDER = 'Can’t read the projects folder';

/** Beside every way to make a Project or a Language, where none works (ADR-006 WL-09). */
export const CREATING_IS_OFF =
  'Creating projects and languages is turned off because Studio’s required Windows component couldn’t start.';

/** Where a new Project's file could take another program's place (T21). */
export const PROJECTS_CANT_BE_CREATED =
  'Creating a project is turned off because Studio can’t safely save a new project file on this computer.';

/** Where a copy's Languages can't be stored (ADR-006 WL-17). */
export const LANGUAGES_CANT_BE_COPIED =
  'Duplicating a project with languages is turned off because Studio can’t safely save the copied language files on this computer.';

/** Where its own file can't be, for the same reason as a new Project's (T21). */
export const PROJECTS_CANT_BE_COPIED =
  'Duplicating a project is turned off because Studio can’t safely save the copied project file on this computer.';

/** Beside New Project: the very thing that keeps one from being made, or `null`. */
export function whyNothingIsCreated({
  list,
  writingUnavailable,
}: Pick<ProjectPickerView, 'list' | 'writingUnavailable'>): string | null {
  switch (writingUnavailable) {
    case null:
      return null;
    case 'component':
      return CREATING_IS_OFF;
    case 'platform':
      return PROJECTS_CANT_BE_CREATED;
    case 'workspace':
      return list.status === 'unavailable' ? whyUnavailable(list) : CANT_READ_THE_FOLDER;
  }
}

export function whyUnavailable({ reason, location }: UnavailableResult): string {
  switch (reason) {
    case 'in-use':
      return `Another Studio is already using ${location}. Close it, then retry.`;
    case 'unsupported-place':
      return `Studio can’t work safely in ${location}. Choose a folder on a local drive of this computer.`;
    case 'synced':
      return `Studio can’t safely use ${location} because it’s synced. Choose a local folder that isn’t synced.`;
    case 'replaced':
      return `${location} was moved or replaced while Studio was using it. Retry, and restart Studio if this stays.`;
  }
}
