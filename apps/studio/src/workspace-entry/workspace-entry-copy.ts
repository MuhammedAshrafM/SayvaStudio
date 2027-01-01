import type { OpenProjectResult, TracedFailure } from '@sayva/application';
import { CANT_USE_THIS_FOLDER, whyUnavailable } from '../workspace-unavailable-copy';

/**
 * Every string the Workspace Entry shows — `Sayva Studio Screens.dc.html`
 * §04.1, its copy table, as vendored in the inventory's `workspace-entry`
 * recipe, and what the Owner approved on 2026-12-28 and 2026-12-29. What it says when
 * Studio can't use the folder is shared with the Picker
 * (`workspace-unavailable-copy`).
 *
 * A plain module rather than part of the `'use client'` component file,
 * because the route's `generateMetadata` runs on the server and needs the
 * tab titles as strings: an export of a client module reaches a Server
 * Component as a client reference, not as its value.
 */

/** Fixed by ADR-005 OP-08 (§04.1 F8): can't read's heading. */
export const CANT_OPEN_THE_PROJECT = 'Can’t open the project';

/** The loading state's accessible name, which names the act, not the Project. */
export const OPENING_THE_PROJECT = 'Opening the project';

/** The zero-Language heading and line (OP-06: zero Languages are valid). */
export const NO_LANGUAGES_YET = 'No languages yet';
export const NO_LANGUAGES_LINE = 'This project is open and has no sign languages.';

/**
 * What the Entry says about Languages, and its link to the area that manages
 * them — ADR-004 WS-09, approved by the Owner on 2026-12-29. The zero-Language
 * heading and line above are older.
 */
export const MANAGE_LANGUAGES = 'Manage languages';
export const CANT_READ_THE_LANGUAGES = 'Can’t read the languages';
export const languagesHeading = (count: number): string =>
  count === 0 ? NO_LANGUAGES_YET : count === 1 ? '1 language' : `${count} languages`;
export const languagesLine = (count: number): string =>
  count === 0
    ? NO_LANGUAGES_LINE
    : `This project is open and has ${count === 1 ? '1 sign language' : `${count} sign languages`}.`;

/** Where Languages are managed — ADR-005 OP-13. */
export const languagesHref = (projectId: string): string =>
  `/workspace/${encodeURIComponent(projectId)}/languages`;

/** Part of the Project was deleted already (ADR-006 WL-21). Awaits review too. */
export const PARTLY_DELETED =
  'Part of this project is already deleted, so it can’t be opened. “Needs your attention” on the Projects page says what to do.';

/** Can't read's line. The location is the failure's own (ADR-003 SR-10). */
export const couldNotRead = (location: string): string => `Studio couldn’t read ${location}.`;

/** The error action's label — the frozen error state's own. */
export const RETRY = 'Retry';

/** The three tab titles: "{subject} — Sayva Studio". */
export const tabTitle = (subject: string): string => `${subject} — Sayva Studio`;

/** How many Languages an opened Project has, or that they can't be read (T4). */
export type LanguagesSummary =
  | { readonly status: 'counted'; readonly count: number }
  | ({ readonly status: 'cant-read' } & TracedFailure);

type Opened = Extract<OpenProjectResult, { status: 'opened' }>;
export type ResolvedWorkspace =
  Exclude<OpenProjectResult, Opened> | (Opened & { readonly languages: LanguagesSummary });

/** What a readable Project or a read failure shows; not here never renders (F7). */
export type WorkspaceResult = Exclude<ResolvedWorkspace, { status: 'not-here' }>;

/** The error state's heading: the Project can't be read, or the folder can't be used. */
export function errorHeading({ status }: Exclude<WorkspaceResult, { status: 'opened' }>): string {
  return status === 'unavailable' ? CANT_USE_THIS_FOLDER : CANT_OPEN_THE_PROJECT;
}

/** What happened, in one line. The trace ID and Retry are shown beside it. */
export function errorLine(result: Exclude<WorkspaceResult, { status: 'opened' }>): string {
  switch (result.status) {
    case 'unavailable':
      return whyUnavailable(result);
    case 'unfinished-deletion':
      return PARTLY_DELETED;
    case 'cant-read':
      return couldNotRead(result.location);
  }
}

/** The tab title for a resolved state: the Project's name, or the error's heading. */
export function workspaceTitle(result: WorkspaceResult): string {
  return tabTitle(result.status === 'opened' ? result.project.name : errorHeading(result));
}
