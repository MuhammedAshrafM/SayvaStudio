import {
  nameIn,
  supports,
  type Clock,
  type Language,
  type LanguageState,
  type Project,
  type ProtectionUnavailableReason,
} from '@sayva/domain';
import type { PartlyDeleted } from '../project/project-models.js';
import type { TracedFailure } from '../workspace/traced.js';
import type { UnavailableResult } from '../workspace/unavailable.js';
import { localeName } from './locale-name.js';
import { timeInWords } from './time-in-words.js';

/**
 * The Language Response Models — Architecture Blueprint AD-02. Plain data, with
 * every decision about what to show already made (AD-07).
 */
export type LocaleView = {
  readonly code: string;
  /** In English. `null` for an unknown one is worth a warning, never a refusal (P4b). */
  readonly name: string | null;
};

export type LanguageView = {
  readonly id: string;
  readonly code: string;
  /** Its name in the base locale. */
  readonly name: string;
  readonly baseLocale: LocaleView;
  /** Every supported locale, the base locale included. */
  readonly supportedLocales: readonly LocaleView[];
  /** Its translated names. One that isn't `inUse` waits for its locale to come back (P3). */
  readonly translations: readonly {
    readonly locale: string;
    readonly text: string;
    readonly inUse: boolean;
  }[];
  readonly state: LanguageState;
  /** In words, as they were when this was read. */
  readonly createdAgo: string;
  readonly updatedAgo: string;
  /** The same as machine values, for `<time>`. */
  readonly createdAt: string;
  readonly updatedAt: string;
};

/** The Project that Languages are shown for. */
export type LanguageOwner = { readonly id: string; readonly name: string };

/**
 * Why nothing could be looked at or done:
 *
 * - `not-here` — no such Project, or no such Language in it. The second still
 *   says which Project, so that the page can stay where it is (P11).
 * - `cant-read` — the Project, any one of its Languages (T4), or the recovery
 *   records can't be read.
 * - `unfinished-deletion` — part of the Project was deleted already.
 */
export type LanguageAccessProblem =
  | { readonly status: 'not-here'; readonly missing: 'project' }
  | { readonly status: 'not-here'; readonly missing: 'language'; readonly project: LanguageOwner }
  | ({ readonly status: 'cant-read' } & TracedFailure)
  | PartlyDeleted
  | UnavailableResult;

export type ListLanguagesResult =
  | {
      readonly status: 'listed';
      readonly project: LanguageOwner;
      /** In the order of their Codes. None is an ordinary answer. */
      readonly languages: readonly LanguageView[];
      /** Why none can be created here, or `null` when they can be. */
      readonly changesUnavailable: ProtectionUnavailableReason | null;
    }
  | LanguageAccessProblem;

export type GetLanguageResult =
  | {
      readonly status: 'found';
      readonly project: LanguageOwner;
      readonly language: LanguageView;
      /** Why no stored Language can be changed here, or `null` when it can be. */
      readonly changesUnavailable: ProtectionUnavailableReason | null;
    }
  | LanguageAccessProblem;

/**
 * What is wrong with one field. `value` names the entry of a list it is about.
 *
 * - `required` — it is empty, or the base locale is missing from the list.
 * - `malformed` — it isn't a Code or a locale.
 * - `taken` — another Language of the Project has this Code, even an archived one.
 * - `repeated` — a locale is there twice, in whatever spelling.
 * - `unsupported` — a translation for a locale the Language doesn't support.
 */
export type LanguageProblem = {
  readonly field: 'code' | 'name' | 'baseLocale' | 'supportedLocales' | 'operationId';
  readonly problem: 'required' | 'malformed' | 'taken' | 'repeated' | 'unsupported';
  readonly value?: string;
};

/** What stops any change besides, before anything is written. */
export type LanguageCommandProblem =
  | LanguageAccessProblem
  | { readonly status: 'invalid'; readonly problems: readonly LanguageProblem[] }
  /** The Project is itself a copy that isn't settled (ADR-006 WL-16). */
  | { readonly status: 'unsettled-copy' }
  | ({ readonly status: 'write-failed' } & TracedFailure);

export type CreateLanguageResult =
  { readonly status: 'created'; readonly language: LanguageView } | LanguageCommandProblem;

/**
 * One field that was changed here and also somewhere else since it was read —
 * P18. Both values are given, and the author chooses.
 */
export type LanguageConflict =
  | { readonly field: 'code'; readonly yours: string; readonly stored: string }
  | {
      readonly field: 'supportedLocales';
      readonly yours: readonly string[];
      readonly stored: readonly string[];
    }
  | {
      readonly field: 'name';
      readonly locale: string;
      /** `null` for no translation. */
      readonly yours: string | null;
      readonly stored: string | null;
    };

/** Not possible in the state the Language is in now. */
export type NotAllowed = { readonly status: 'not-allowed'; readonly state: LanguageState };

export type UpdateLanguageResult =
  | { readonly status: 'saved'; readonly language: LanguageView }
  /** Nothing was written. `language` is what is stored now. */
  | {
      readonly status: 'conflict';
      readonly conflicts: readonly LanguageConflict[];
      readonly language: LanguageView;
    }
  | NotAllowed
  | LanguageCommandProblem;

export type ChangeLanguageStateResult =
  | { readonly status: 'saved'; readonly language: LanguageView }
  | NotAllowed
  | LanguageCommandProblem;

/** The one place a Language becomes a Response Model. */
export function toLanguageView(language: Language, { clock }: { clock: Clock }): LanguageView {
  const { createdAt, updatedAt } = language.metadata;
  const now = clock.now();
  const locale = (code: Language['baseLocale']) => ({ code, name: localeName(code) });
  return {
    id: language.id,
    code: language.code,
    name: nameIn(language, language.baseLocale),
    baseLocale: locale(language.baseLocale),
    supportedLocales: language.supportedLocales.map(locale),
    translations: language.displayName.others.map(({ locale: code, text }) => ({
      locale: code,
      text,
      inUse: supports(language, code),
    })),
    state: language.state,
    createdAgo: timeInWords(createdAt, now),
    updatedAgo: timeInWords(updatedAt, now),
    createdAt: createdAt.toISOString(),
    updatedAt: updatedAt.toISOString(),
  };
}

export function toLanguageOwner({ id, name }: Project): LanguageOwner {
  return { id, name };
}
