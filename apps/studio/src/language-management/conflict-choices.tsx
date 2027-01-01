'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { localeName, type LanguageConflict, type LanguageView } from '@sayva/application';
import { SyButton } from '@sayva/design-system';
import {
  CHOOSE_FIRST,
  CODE,
  CONFLICT,
  CONFLICT_LINE,
  DISCARD_MINE,
  LOCALES,
  NO_TRANSLATION,
  SAVED_NOW,
  SAVE_CHOICES,
  YOURS,
  nameInLocale,
} from './language-copy';
import {
  settleConflicts,
  type ConflictChoice,
  type KeptDraft,
  type LanguageDraft,
} from './language-draft';

/**
 * The same field was changed in two places — P18, frame L9. Nothing was written,
 * nothing is chosen in advance, and both values stay in sight. It works in a
 * narrow window too, because it finishes a save (requirement 2).
 */
export function ConflictChoices({
  kept,
  conflicts,
  stored,
  saving,
  onSettled,
  onDiscard,
}: {
  kept: KeptDraft;
  conflicts: readonly LanguageConflict[];
  stored: LanguageView;
  saving: boolean;
  onSettled: (to: LanguageDraft) => void;
  onDiscard: () => void;
}) {
  const headingId = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  // A choice is about one conflict. If the save finds others, it is asked again.
  const [choices, setChoices] = useState<{
    readonly of: readonly LanguageConflict[];
    readonly made: readonly (ConflictChoice | undefined)[];
  }>({ of: conflicts, made: [] });
  const made = choices.of === conflicts ? choices.made : [];
  const settled = settleConflicts({ ...kept, stored, conflicts, choices: made });

  useEffect(() => {
    heading.current?.focus();
  }, [conflicts]);

  function choose(index: number, choice: ConflictChoice) {
    setChoices({
      of: conflicts,
      made: conflicts.map((_, other) => (other === index ? choice : made[other])),
    });
  }

  return (
    <section
      aria-labelledby={headingId}
      className="flex max-w-2xl flex-col gap-300 border border-status-warning-border p-400"
    >
      <h2 ref={heading} id={headingId} tabIndex={-1} className="text-heading-md">
        {CONFLICT}
      </h2>
      <p className="text-body">{CONFLICT_LINE}</p>
      {conflicts.map((conflict, index) => (
        <Choice
          key={keyOf(conflict)}
          conflict={conflict}
          stored={stored}
          choice={made[index]}
          onChoose={(choice) => choose(index, choice)}
        />
      ))}
      <div className="flex flex-wrap items-center gap-300">
        {settled ? (
          <SyButton loading={saving} onClick={() => onSettled(settled)}>
            {SAVE_CHOICES}
          </SyButton>
        ) : (
          <SyButton disabled disabledReason={CHOOSE_FIRST}>
            {SAVE_CHOICES}
          </SyButton>
        )}
        <SyButton variant="secondary" onClick={onDiscard}>
          {DISCARD_MINE}
        </SyButton>
        {settled ? null : (
          <p aria-hidden="true" className="text-caption text-text-tertiary">
            {CHOOSE_FIRST}
          </p>
        )}
      </div>
    </section>
  );
}

const keyOf = (conflict: LanguageConflict) =>
  conflict.field === 'name' ? `name ${conflict.locale}` : conflict.field;

function Choice({
  conflict,
  stored,
  choice,
  onChoose,
}: {
  conflict: LanguageConflict;
  stored: LanguageView;
  choice: ConflictChoice | undefined;
  onChoose: (choice: ConflictChoice) => void;
}) {
  const group = useId();
  const options = [
    { is: 'yours', label: YOURS, value: conflict.yours },
    { is: 'stored', label: SAVED_NOW, value: conflict.stored },
  ] as const;
  return (
    <fieldset className="flex min-w-0 flex-col gap-200 border border-border-default p-300 text-body">
      <legend className="px-100 text-body-strong">{fieldName(conflict, stored)}</legend>
      {options.map(({ is, label, value }) => (
        <label
          key={is}
          className="flex min-h-[var(--hit-min)] items-center gap-200 pointer-coarse:min-h-[var(--hit-touch)]"
        >
          <input type="radio" name={group} checked={choice === is} onChange={() => onChoose(is)} />
          <span className="text-text-secondary">{label}</span>{' '}
          {conflict.field === 'name' && value !== null ? (
            <span lang={conflict.locale} dir="auto" className="wrap-anywhere">
              {value}
            </span>
          ) : (
            <span className="wrap-anywhere">
              {value === null
                ? NO_TRANSLATION
                : typeof value === 'string'
                  ? value
                  : value.join(', ')}
            </span>
          )}
        </label>
      ))}
    </fieldset>
  );
}

function fieldName(conflict: LanguageConflict, { supportedLocales }: LanguageView): string {
  switch (conflict.field) {
    case 'code':
      return CODE;
    case 'supportedLocales':
      return LOCALES;
    case 'name': {
      const { locale: code } = conflict;
      const known = supportedLocales.find((locale) => locale.code === code);
      return nameInLocale(known ?? { code, name: localeName(code) });
    }
  }
}
