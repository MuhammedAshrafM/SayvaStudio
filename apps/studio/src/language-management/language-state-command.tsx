'use client';

import { useRef, useState, type RefObject } from 'react';
import { useRouter } from 'next/navigation';
import type { LanguageView } from '@sayva/application';
import { SyButton } from '@sayva/design-system';
import { CommandFailed, type CommandFailure } from './command-failure';
import {
  activateLanguageAction,
  archiveLanguageAction,
  restoreLanguageAction,
} from './language-actions';
import { EDIT_NARROW_REASON, SAVE_FIRST } from './language-copy';
import { UnavailableButton } from './languages-area';
import type { Announce } from './use-announcer';

/** The one command of each state (P14, P15). There is no other way between them. */
const COMMANDS = {
  Draft: { label: 'Activate', run: activateLanguageAction, failed: 'Can’t activate the language' },
  Active: { label: 'Archive', run: archiveLanguageAction, failed: 'Can’t archive the language' },
  Archived: { label: 'Restore', run: restoreLanguageAction, failed: 'Can’t restore the language' },
} as const satisfies Record<LanguageView['state'], object>;

const isNow = ({ name, state }: LanguageView) => `${name} is ${state.toLowerCase()}.`;

/**
 * `Activate`, `Archive` or `Restore`. None of them asks first: each can be undone
 * or is harmless.
 *
 * The next command takes this one's place, in the same button, so focus stays.
 * With unsaved changes it waits, except `Restore`: an archived Language has to be
 * restored before its draft can be saved.
 */
export function LanguageStateCommand({
  projectId,
  language,
  hasDraft,
  unavailable,
  headingRef,
  onChanged,
  onGone,
  announce,
}: {
  projectId: string;
  language: LanguageView;
  hasDraft: boolean;
  /** Why nothing stored can be changed here, or `null` when it can be. */
  unavailable: string | null;
  headingRef: RefObject<HTMLHeadingElement | null>;
  onChanged: (language: LanguageView) => void;
  /** It isn't here any more. */
  onGone: () => void;
  announce: Announce;
}) {
  const router = useRouter();
  const [failure, setFailure] = useState<{ heading: string; result: CommandFailure } | null>(null);
  const [pending, setPending] = useState(false);
  const isPending = useRef(false);
  const button = useRef<HTMLButtonElement>(null);
  const { label, run, failed } = COMMANDS[language.state];

  /** With unsaved changes, the command that comes next is disabled. */
  function keepFocus() {
    if (hasDraft) headingRef.current?.focus();
    // `Retry` had it, and is gone.
    else if (failure) button.current?.focus();
  }

  async function change() {
    if (isPending.current) return;
    isPending.current = true;
    setPending(true);
    let result: Awaited<ReturnType<typeof run>>;
    try {
      result = await run(projectId, language.id);
    } finally {
      isPending.current = false;
      setPending(false);
    }
    switch (result.status) {
      case 'saved':
        setFailure(null);
        onChanged(result.language);
        announce(isNow(result.language));
        return keepFocus();
      // It was changed or removed somewhere else. The page reads it again.
      case 'not-allowed':
        setFailure(null);
        announce(isNow({ ...language, state: result.state }));
        keepFocus();
        return router.refresh();
      case 'not-here':
      case 'invalid':
        return onGone();
      default:
        setFailure({ heading: failed, result });
    }
  }

  if (unavailable) {
    return (
      // The reason is longer than the others. Beside the heading, it wraps.
      <div className="md:max-w-xs">
        <UnavailableButton label={label} variant="secondary" reason={unavailable} />
      </div>
    );
  }
  if (hasDraft && language.state !== 'Archived') {
    return <UnavailableButton label={label} variant="secondary" reason={SAVE_FIRST} />;
  }
  return (
    <div className="flex flex-col items-end gap-300 max-md:items-start">
      <SyButton
        ref={button}
        className="max-md:hidden"
        variant="secondary"
        loading={pending}
        onClick={() => void change()}
      >
        {label}
      </SyButton>
      <div className="md:hidden">
        <UnavailableButton label={label} variant="secondary" reason={EDIT_NARROW_REASON} />
      </div>
      {failure ? (
        <CommandFailed
          heading={failure.heading}
          failure={failure.result}
          onRetry={() => void change()}
        />
      ) : null}
    </div>
  );
}
