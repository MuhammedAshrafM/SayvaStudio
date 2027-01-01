'use client';

import { useId, useRef, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import {
  localeName,
  type LanguageProblem,
  type LanguageView,
  type LocaleView,
} from '@sayva/application';
import { SyButton, SyField } from '@sayva/design-system';
import {
  ADD,
  ADD_AGAIN,
  ADD_A_LOCALE,
  ADD_A_LOCALE_HELP,
  BASE_ROW_HELP,
  CODE,
  CODE_HELP_HERE,
  IDENTITY,
  KEPT_FROM_REMOVED,
  LOCALES_AND_NAMES,
  LOCALE_ADVICE,
  REMOVE,
  alreadyHere,
  localeAdded,
  localeLabel,
  nameInLocale,
  problemText,
} from './language-copy';
import {
  addLocale,
  hasLocale,
  keptNames,
  localeKey,
  removeLocale,
  type KeptDraft,
  type LanguageDraft,
} from './language-draft';
import type { Announce } from './use-announcer';

/**
 * A Language's fields — frames L6 and L7. It shows a draft and says what the
 * author wants to change it to. It saves nothing, and checks nothing while typing.
 */
export function LanguageForm({
  language,
  kept,
  problems,
  readOnlyReason,
  onEdit,
  announce,
}: {
  language: LanguageView;
  kept: KeptDraft;
  /** What the last save refused. */
  problems: readonly LanguageProblem[];
  /** Why the fields can only be read now, or `null` when they can be edited. */
  readOnlyReason: string | null;
  onEdit: (to: LanguageDraft) => void;
  announce: Announce;
}) {
  const { to } = kept;
  const form = useRef<HTMLDivElement>(null);
  const lock = readOnlyReason === null ? {} : ({ readOnly: true, readOnlyReason } as const);
  const baseKey = localeKey(language.baseLocale.code);
  const read = [language.baseLocale, ...language.supportedLocales];
  /** With its name as the server gave it. One that was just added is named here. */
  const viewOf = (code: string): LocaleView =>
    read.find((locale) => localeKey(locale.code) === localeKey(code)) ?? {
      code,
      name: localeName(code),
    };
  // The base locale comes first, whatever the order is in the file.
  const locales = [...to.supportedLocales]
    .sort((one, other) => Number(localeKey(other) === baseKey) - Number(localeKey(one) === baseKey))
    .map(viewOf);
  function problemOf(isThis: (problem: LanguageProblem) => boolean): string | undefined {
    const found = problems.filter(isThis);
    // The name of a locale that isn't one is refused with it. The locale says why.
    const own = found.filter(({ problem }) => problem !== 'unsupported');
    return (own.length > 0 ? own : found).map(problemText).join(' ') || undefined;
  }
  const isAbout = (code: string) => (problem: LanguageProblem) =>
    problem.field !== 'code' && localeKey(problem.value ?? '') === localeKey(code);

  /** A button that goes away with its row leaves focus to the next one, or to `Add a locale`. */
  function editRows(next: LanguageDraft, buttons: string, index: number) {
    flushSync(() => onEdit(next));
    const left = form.current?.querySelectorAll<HTMLElement>(buttons);
    const add = form.current?.querySelector<HTMLElement>('[data-add-a-locale] input');
    (left?.[index] ?? add)?.focus();
  }

  return (
    <div ref={form} className="flex flex-col gap-400">
      <Section title={IDENTITY}>
        <SyField
          label={CODE}
          variant="mono"
          required
          value={to.code}
          onValueChange={(code) => onEdit({ ...to, code })}
          invalid={problemOf(({ field }) => field === 'code')}
          helper={CODE_HELP_HERE}
          {...lock}
        />
      </Section>
      <Section title={LOCALES_AND_NAMES}>
        <ul className="divide-y divide-border-default">
          {locales.map((locale, index) => {
            const key = localeKey(locale.code);
            const isBase = key === baseKey;
            return (
              <li key={key} className="flex items-start gap-300 py-300">
                <div className="min-w-0 flex-1">
                  <SyField
                    label={nameInLocale(locale)}
                    required={isBase}
                    lang={locale.code}
                    dir="auto"
                    value={to.names[key] ?? ''}
                    onValueChange={(name) => onEdit({ ...to, names: { ...to.names, [key]: name } })}
                    invalid={problemOf(isAbout(locale.code))}
                    warning={locale.name === null ? LOCALE_ADVICE : undefined}
                    helper={isBase ? BASE_ROW_HELP : undefined}
                    {...lock}
                  />
                </div>
                {isBase || readOnlyReason ? null : (
                  <BesideAField>
                    <SyButton
                      data-remove
                      variant="ghost"
                      // The base locale's row has no such button, and is first.
                      onClick={() =>
                        editRows(removeLocale(kept, locale.code), '[data-remove]', index - 1)
                      }
                    >
                      {REMOVE} <span className="sr-only">{localeLabel(locale)}</span>
                    </SyButton>
                  </BesideAField>
                )}
              </li>
            );
          })}
        </ul>
        {readOnlyReason ? null : (
          <AddALocale
            draft={to}
            onAdd={(code) => {
              onEdit(addLocale(to, code));
              announce(localeAdded(viewOf(localeKey(code))));
            }}
          />
        )}
        <KeptNames
          kept={kept}
          canAdd={readOnlyReason === null}
          onAddAgain={(code, index) => editRows(addLocale(to, code), '[data-add-again]', index)}
        />
      </Section>
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  const headingId = useId();
  return (
    <section
      aria-labelledby={headingId}
      className="flex max-w-2xl flex-col gap-300 border-t border-border-default pt-400"
    >
      <h2 id={headingId} className="text-heading-md">
        {title}
      </h2>
      {children}
    </section>
  );
}

/** Lines a button up with the field beside it, below the field's label. */
const BesideAField = ({ children }: { children: ReactNode }) => (
  <div className="flex flex-col gap-100">
    <span aria-hidden="true" className="text-caption">
      &nbsp;
    </span>
    {children}
  </div>
);

/** `Enter` adds, as in any form. A tag that isn't one is refused when it is saved. */
function AddALocale({ draft, onAdd }: { draft: LanguageDraft; onAdd: (code: string) => void }) {
  const [typed, setTyped] = useState('');
  const [problem, setProblem] = useState<string | undefined>();

  function add() {
    const code = typed.trim();
    if (code === '') return;
    if (hasLocale(draft, code)) return setProblem(alreadyHere(code));
    setProblem(undefined);
    setTyped('');
    onAdd(code);
  }

  return (
    <form
      data-add-a-locale
      noValidate
      className="flex items-start gap-300"
      onSubmit={(event) => {
        event.preventDefault();
        add();
      }}
    >
      <div className="min-w-0 flex-1">
        <SyField
          label={ADD_A_LOCALE}
          variant="mono"
          value={typed}
          onValueChange={setTyped}
          invalid={problem}
          helper={ADD_A_LOCALE_HELP}
        />
      </div>
      <BesideAField>
        <SyButton type="submit" variant="secondary">
          {ADD}
        </SyButton>
      </BesideAField>
    </form>
  );
}

/** Names whose locale was removed. They stay in the file, and come back with it (P3). */
function KeptNames({
  kept,
  canAdd,
  onAddAgain,
}: {
  kept: KeptDraft;
  canAdd: boolean;
  onAddAgain: (code: string, index: number) => void;
}) {
  const names = keptNames(kept);
  if (names.length === 0) return null;
  return (
    <div className="text-body text-text-secondary">
      <p>{KEPT_FROM_REMOVED}</p>
      <ul>
        {names.map(([code, text], index) => (
          <li key={code} className="flex items-center gap-300">
            <span className="wrap-anywhere">
              <span className="text-mono">{code}</span> —{' '}
              <span lang={code} dir="auto">
                {text}
              </span>
            </span>
            {canAdd ? (
              <SyButton data-add-again variant="ghost" onClick={() => onAddAgain(code, index)}>
                {ADD_AGAIN} <span className="sr-only">{code}</span>
              </SyButton>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  );
}
