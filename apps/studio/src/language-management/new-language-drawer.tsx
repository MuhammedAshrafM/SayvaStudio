'use client';

import { startTransition, useEffect, useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { localeName, type CreateLanguageResult, type LanguageProblem } from '@sayva/application';
import { SyButton, SyDrawer, SyField } from '@sayva/design-system';
import { newOperationId } from '../operation-id';
import { useIsWide } from '../window-width';
import { markOpenArrival } from '../workspace-entry/open-arrival';
import { CommandFailed, type CommandFailure } from './command-failure';
import { createDraftStore, useKept } from './draft-store';
import { createLanguageAction } from './language-actions';
import {
  BASE_LOCALE,
  BASE_LOCALE_HELP,
  CANCEL,
  CANT_CREATE,
  CODE,
  CODE_HELP,
  CREATE_LANGUAGE,
  CREATE_NARROW_REASON,
  NAME,
  NAME_HELP,
  NEW_LANGUAGE,
  OTHER_LOCALES,
  OTHER_LOCALES_HELP,
  STILL_TYPED,
  fieldsNeedAttention,
  languageHref,
  localesAdvice,
  problemText,
} from './language-copy';
import type { Announce } from './use-announcer';

/**
 * The New language drawer — frame L5 of the approved design (P9b).
 *
 * It works like New Project: it is never dirty, `Cancel` and `Esc` discard, and a
 * new Language opens once the list has been read again. Unlike there, following a
 * link or going Back keeps what was typed (requirement 1), with the attempt's id:
 * an answer that was lost still can't make a second Language (N4).
 */

/** What was typed, as it was typed. */
type NewLanguage = {
  readonly operationId: string;
  readonly name: string;
  readonly code: string;
  readonly baseLocale: string;
  readonly otherLocales: string;
};
type Typed = Omit<NewLanguage, 'operationId'>;

const EMPTY: Typed = { name: '', code: '', baseLocale: '', otherLocales: '' };
const FIELDS = Object.keys(EMPTY) as (keyof Typed)[];

export function parseNewLanguage(value: unknown): NewLanguage | null {
  if (typeof value !== 'object' || value === null) return null;
  const kept = value as Record<string, unknown>;
  const isWhole = [...FIELDS, 'operationId'].every((field) => typeof kept[field] === 'string');
  return isWhole && FIELDS.some((field) => kept[field] !== '') ? (kept as NewLanguage) : null;
}

/** By Project. */
export const newLanguages = createDraftStore('new-language', parseNewLanguage);

type Outcome =
  | {
      readonly status: 'invalid';
      readonly problems: readonly LanguageProblem[];
      /** Typed locales that nobody knows: advice, which refuses nothing (P4b). */
      readonly unknown: Readonly<Record<'baseLocale' | 'otherLocales', readonly string[]>>;
    }
  | { readonly status: 'failed'; readonly failure: CommandFailure };

export function NewLanguageDrawer({
  projectId,
  trigger,
  onClose,
  announce,
}: {
  projectId: string;
  /** Where focus returns. */
  trigger: HTMLElement;
  onClose: () => void;
  announce: Announce;
}) {
  const router = useRouter();
  const kept = useKept(newLanguages, projectId);
  const [wasKept] = useState(kept !== null);
  /** What was created, still shown while the list is read again. */
  const [sent, setSent] = useState<Typed>(EMPTY);
  const typed = kept ?? sent;
  const canType = useIsWide();
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [created, setCreated] = useState<string | null>(null);
  const [rescanning, startRescan] = useTransition();
  const [sending, setSending] = useState(false);
  const isSending = useRef(false);
  const isOpen = useRef(true);
  const fields = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLElement | null>(trigger);

  useEffect(() => {
    isOpen.current = true;
    return () => {
      isOpen.current = false;
    };
  }, []);

  // The drawer takes focus itself, and this passes it on.
  useEffect(() => fields.current?.querySelector('input')?.focus(), []);

  // Opens the new Language once the list has it, so that Back shows it too (CO-6).
  useEffect(() => {
    if (created === null || rescanning) return;
    const href = languageHref(projectId, created);
    markOpenArrival(href);
    startTransition(() => router.push(href));
  }, [created, projectId, rescanning, router]);

  // The first field with a problem.
  useEffect(() => {
    if (outcome?.status !== 'invalid') return;
    fields.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [outcome]);

  function type(change: Partial<Typed>) {
    const next = { ...typed, operationId: kept?.operationId ?? newOperationId(), ...change };
    newLanguages.keep(projectId, parseNewLanguage(next));
  }

  function discard() {
    newLanguages.keep(projectId, null);
    onClose();
  }

  async function create() {
    if (isSending.current || created !== null) return;
    isSending.current = true;
    setSending(true);
    const { name, code, baseLocale } = typed;
    const otherLocales = splitLocales(typed.otherLocales);
    let result: CreateLanguageResult;
    try {
      result = await createLanguageAction({
        projectId,
        operationId: kept?.operationId ?? newOperationId(),
        name,
        code,
        baseLocale,
        otherLocales,
      });
    } finally {
      isSending.current = false;
      setSending(false);
    }

    if (result.status === 'created') {
      // Typed again since, in a drawer that was opened after this one: that stays.
      if (newLanguages.read(projectId)?.operationId === kept?.operationId) {
        newLanguages.keep(projectId, null);
      }
      if (isOpen.current) {
        setSent(typed);
        setCreated(result.language.id);
      }
      startRescan(() => router.refresh());
    } else if (!isOpen.current) {
      return;
    } else if (result.status === 'not-here') {
      // The page itself says so, once it has looked.
      startRescan(() => router.refresh());
    } else if (result.status === 'invalid') {
      // The kept draft lost its attempt's id. What it says is to look at the list
      // first, so trying again is another attempt, and not the same dead end.
      if (kept && result.problems.some(({ field }) => field === 'operationId')) {
        newLanguages.keep(projectId, { ...kept, operationId: newOperationId() });
      }
      setOutcome({
        status: 'invalid',
        problems: result.problems,
        unknown: {
          baseLocale: unknownLocales([baseLocale.trim()], result.problems),
          otherLocales: unknownLocales(otherLocales, result.problems),
        },
      });
      announce(fieldsNeedAttention(fieldsWithProblems(result.problems).size), 'assertive');
    } else {
      setOutcome({ status: 'failed', failure: result });
    }
  }

  const problems = outcome?.status === 'invalid' ? outcome.problems : [];
  const unknown = outcome?.status === 'invalid' ? outcome.unknown : null;
  const invalid = (field: keyof Typed) =>
    problems
      .filter((problem) => fieldOf(problem) === field)
      .map(problemText)
      .join(' ') || undefined;
  const advice = (field: 'baseLocale' | 'otherLocales') =>
    unknown && unknown[field].length > 0 ? localesAdvice(unknown[field]) : undefined;
  const lock = canType ? {} : ({ readOnly: true, readOnlyReason: CREATE_NARROW_REASON } as const);
  const isBusy = sending || created !== null;

  return (
    <SyDrawer
      open
      onClose={discard}
      title={NEW_LANGUAGE}
      triggerRef={triggerRef}
      // As wide as its text, up to what L5 shows. Longer text wraps, so that the
      // list stays visible and nothing leaves the window.
      className="max-w-lg min-w-0 wrap-anywhere"
      onSubmit={() => void create()}
      footer={
        <>
          <SyButton loading={isBusy} onClick={() => void create()}>
            {CREATE_LANGUAGE}
          </SyButton>
          <SyButton variant="secondary" onClick={discard}>
            {CANCEL}
          </SyButton>
        </>
      }
    >
      <div ref={fields} className="flex flex-col gap-400">
        {wasKept ? <p className="text-body text-text-secondary">{STILL_TYPED}</p> : null}
        <SyField
          label={NAME}
          required
          lang={localeName(typed.baseLocale) === null ? undefined : typed.baseLocale.trim()}
          dir="auto"
          value={typed.name}
          onValueChange={(name) => type({ name })}
          invalid={invalid('name')}
          helper={NAME_HELP}
          {...lock}
        />
        <SyField
          label={CODE}
          variant="mono"
          required
          value={typed.code}
          onValueChange={(code) => type({ code })}
          invalid={invalid('code')}
          helper={CODE_HELP}
          {...lock}
        />
        <SyField
          label={BASE_LOCALE}
          variant="mono"
          required
          value={typed.baseLocale}
          onValueChange={(baseLocale) => type({ baseLocale })}
          invalid={invalid('baseLocale')}
          warning={advice('baseLocale')}
          helper={BASE_LOCALE_HELP}
          {...lock}
        />
        <SyField
          label={OTHER_LOCALES}
          variant="mono"
          value={typed.otherLocales}
          onValueChange={(otherLocales) => type({ otherLocales })}
          invalid={invalid('otherLocales')}
          warning={advice('otherLocales')}
          helper={OTHER_LOCALES_HELP}
          {...lock}
        />
        {outcome?.status === 'failed' ? (
          <CommandFailed
            heading={CANT_CREATE}
            failure={outcome.failure}
            onRetry={() => void create()}
          />
        ) : null}
      </div>
    </SyDrawer>
  );
}

const splitLocales = (typed: string): string[] =>
  typed
    .split(',')
    .map((locale) => locale.trim())
    .filter((locale) => locale !== '');

/** Which field of this form a problem belongs to. */
function fieldOf({ field }: LanguageProblem): keyof Typed {
  switch (field) {
    case 'supportedLocales':
      return 'otherLocales';
    // It isn't a field. The first one says what to do.
    case 'operationId':
      return 'name';
    default:
      return field;
  }
}

const fieldsWithProblems = (problems: readonly LanguageProblem[]) => new Set(problems.map(fieldOf));

/** Without the ones that were refused: those have their own message. */
function unknownLocales(
  locales: readonly string[],
  problems: readonly LanguageProblem[],
): readonly string[] {
  const refused = new Set(problems.map(({ value }) => value));
  return locales.filter(
    (locale) => locale !== '' && !refused.has(locale) && localeName(locale) === null,
  );
}
