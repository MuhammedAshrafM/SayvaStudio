import type {
  GetLanguageResult,
  LanguageProblem,
  LanguageView,
  LocaleView,
} from '@sayva/application';
import { CREATING_IS_OFF } from '../workspace-unavailable-copy';
import { couldNotRead, languagesHref, tabTitle } from '../workspace-entry/workspace-entry-copy';

/**
 * Every string of the languages area — the approved design (P9b, B8), and where
 * its pages are (ADR-005 OP-13). A plain module, because the tab titles are made
 * on the server.
 */

export const LANGUAGES = 'Languages';
export const LOADING_LANGUAGES = 'Loading languages';
export const RETRY = 'Retry';

export const languageHref = (projectId: string, languageId: string): string =>
  `${languagesHref(projectId)}/${encodeURIComponent(languageId)}`;
export const languageTitle = (subject: string): string => tabTitle(`${subject} — ${LANGUAGES}`);

// The list — L1 to L4, L12.
export const NEW_LANGUAGE = 'New language';
export const NO_LANGUAGES_YET = 'No languages yet';
export const ADD_THE_FIRST = 'Add the first sign language this project teaches.';
export const CREATE_NARROW_REASON = 'Creating a language needs a window at least 900px wide.';
export const signLanguages = (count: number): string =>
  count === 1 ? '1 sign language' : `${count} sign languages`;
export const unreadable = (location: string): string =>
  `${couldNotRead(location)} Repair the file, or move it out of the folder, then try again. Your other projects aren’t affected.`;

// Not here — L11.
export const CANT_FIND_THE_LANGUAGE = 'Can’t find that language';
export const SHOW_ALL_LANGUAGES = 'Show all languages';
export const notInTheProject = (project: string): string =>
  `It isn’t in “${project}”. Its file may have been moved or removed.`;

// Creating — L5.
export const CREATE_LANGUAGE = 'Create language';
export const CANCEL = 'Cancel';
export const CANT_CREATE = 'Can’t create the language';
export const STILL_TYPED = 'What you typed before is still here.';
export const NAME = 'Name';
export const NAME_HELP = 'In the base locale';
export const CODE = 'Code';
export const CODE_HELP = '2 to 32 letters, digits and single hyphens';
export const BASE_LOCALE = 'Base locale';
export const BASE_LOCALE_HELP = 'Every text must exist in it. It can’t be changed later.';
export const OTHER_LOCALES = 'Other locales';
export const OTHER_LOCALES_HELP = 'Separated by commas. You can add more later.';

// One language — L6, L7, L10, L12 to L14.
export const IDENTITY = 'Identity';
export const LOCALES_AND_NAMES = 'Locales and names';
export const CODE_HELP_HERE = `${CODE_HELP}. Unique in this project.`;
export const BASE_ROW_HELP = 'Base locale. It can’t be changed or removed.';
export const ADD_A_LOCALE = 'Add a locale';
export const ADD_A_LOCALE_HELP = 'A language tag, such as ar or en-GB';
export const ADD = 'Add';
export const REMOVE = 'Remove';
export const ADD_AGAIN = 'Add again';
export const KEPT_FROM_REMOVED = 'Kept from removed locales:';
export const SAVE = 'Save changes';
export const DISCARD = 'Discard changes';
export const UNSAVED = 'You have unsaved changes.';
export const STILL_UNSAVED = 'Your unsaved changes are still here.';
export const SAVED = 'Saved';
export const CANT_SAVE = 'Can’t save the changes';
export const EDIT_NARROW_REASON = 'Changing a language needs a window at least 900px wide.';
export const FINISH_WHEN_NARROW = `${EDIT_NARROW_REASON} You can still save or discard what you changed.`;
/** Why no Language can be stored here, changed or new (WL-17). */
export type ChangesUnavailable = Extract<
  GetLanguageResult,
  { status: 'found' }
>['changesUnavailable'];
export const CHANGES_UNAVAILABLE: Record<NonNullable<ChangesUnavailable>, string> = {
  platform:
    'Changing a language is turned off because Studio can’t prevent other programs from changing its file while it’s being saved on this computer.',
  blocked:
    'Changing a language is turned off because the Windows component Studio needs for safe saving couldn’t start.',
};
export const CREATION_UNAVAILABLE: Record<NonNullable<ChangesUnavailable>, string> = {
  platform:
    'Creating a language is turned off because Studio can’t safely save a new language file on this computer.',
  blocked: CREATING_IS_OFF,
};
export const SAVE_FIRST = 'Save or discard your changes first.';
export const ARCHIVED_LINE =
  'This language is archived. Restore it to change it. Its code stays taken.';
export const RESTORE_TO_SAVE = `${STILL_UNSAVED} Restore this language to save them.`;
export const madeAndChanged = ({ code, createdAgo, updatedAgo }: LanguageView): string =>
  `${code} · created ${createdAgo} · updated ${updatedAgo}`;

/** "Arabic (ar)", as a locale is named everywhere. */
export const localeLabel = ({ code, name }: LocaleView): string =>
  `${name ?? 'unknown language'} (${code})`;
export const nameInLocale = (locale: LocaleView): string => `Name in ${localeLabel(locale)}`;
export const LOCALE_ADVICE =
  'Studio doesn’t know this locale. Check the spelling. You can keep it.';
export const localesAdvice = (codes: readonly string[]): string =>
  `Studio doesn’t know ${codes.map((code) => `“${code}”`).join(', ')}. Check the spelling. You can keep it.`;
export const alreadyHere = (locale: string): string => `This language already has “${locale}”.`;
export const localeAdded = (locale: LocaleView): string => `${localeLabel(locale)} was added.`;

// Leaving — L8.
export const LEAVE_TITLE = 'Leave without saving?';
export const LEAVE = 'Leave without saving';
export const STAY = 'Stay';
export const notSaved = (name: string): string => `Your changes to “${name}” aren’t saved.`;

// A conflict — L9.
export const CONFLICT = 'This language was changed somewhere else';
export const CONFLICT_ANNOUNCED = `${CONFLICT}. Nothing was saved.`;
export const CONFLICT_LINE =
  'Nothing was saved. Choose which value to keep for each field. Your other changes stay.';
export const YOURS = 'Yours:';
export const SAVED_NOW = 'Saved now:';
export const NO_TRANSLATION = 'No translation';
export const LOCALES = 'Locales';
export const SAVE_CHOICES = 'Save these choices';
export const CHOOSE_FIRST = 'Choose a value for every field first.';
export const DISCARD_MINE = 'Discard my changes';
export const NOTHING_TO_SAVE = 'Nothing was changed. The saved values stay.';
export const changedElsewhere = ({ updatedAgo }: LanguageView): string =>
  `Changed somewhere else ${updatedAgo}`;

/** A command that this project refuses, for a reason that has no trace. */
export const UNSETTLED_COPY =
  'Studio can’t confirm that this project was copied correctly, so its languages can’t be changed. “Needs your attention” on the Projects page says what to do.';

export const fieldsNeedAttention = (count: number): string =>
  count === 1 ? '1 field needs your attention' : `${count} fields need your attention`;

/** What is wrong with a field, and what to do. */
export function problemText({ field, problem, value }: LanguageProblem): string {
  switch (field) {
    case 'code':
      return problem === 'required'
        ? 'Give the language a code.'
        : problem === 'taken'
          ? `Another language in this project already uses “${value}”. Archived languages keep their code.`
          : 'Use 2–32 ASCII letters (A–Z or a–z), digits, and single hyphens. Start with a letter.';
    case 'name':
      return problem === 'unsupported'
        ? 'This locale was removed somewhere else. Remove it here too, or discard your changes.'
        : value === undefined
          ? 'Give the language a name.'
          : 'Write a name. Spaces alone aren’t a name.';
    case 'baseLocale':
    case 'supportedLocales':
      return problem === 'repeated'
        ? `You wrote “${value}” more than once.`
        : problem === 'required'
          ? 'Give the base locale, such as en.'
          : `“${value}” isn’t a language tag. Write one like ar or en-GB.`;
    case 'operationId':
      return 'Studio couldn’t confirm whether the language was created. Check the language list before trying again.';
  }
}
