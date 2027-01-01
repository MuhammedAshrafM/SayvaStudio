'use client';

import { startTransition, useEffect, useRef, useState, type RefObject } from 'react';
import { useRouter } from 'next/navigation';
import type {
  LanguageConflict,
  LanguageOwner,
  LanguageProblem,
  LanguageView,
} from '@sayva/application';
import { SyButton, SyDialog } from '@sayva/design-system';
import { FITS_THE_WINDOW } from '../fits-the-window';
import { useIsWide } from '../window-width';
import { markOpenArrival } from '../workspace-entry/open-arrival';
import { languagesHref } from '../workspace-entry/workspace-entry-copy';
import { CommandFailed, type CommandFailure } from './command-failure';
import { createDraftStore, useKept } from './draft-store';
import { updateLanguageAction } from './language-actions';
import { ConflictChoices } from './conflict-choices';
import {
  ARCHIVED_LINE,
  CANT_SAVE,
  CHANGES_UNAVAILABLE,
  CONFLICT_ANNOUNCED,
  DISCARD,
  EDIT_NARROW_REASON,
  FINISH_WHEN_NARROW,
  LANGUAGES,
  LEAVE,
  LEAVE_TITLE,
  NOTHING_TO_SAVE,
  RESTORE_TO_SAVE,
  SAVE,
  SAVED,
  STAY,
  STILL_UNSAVED,
  UNSAVED,
  changedElsewhere,
  fieldsNeedAttention,
  madeAndChanged,
  notSaved,
  type ChangesUnavailable,
} from './language-copy';
import {
  draftOf,
  editsOf,
  parseKeptDraft,
  type KeptDraft,
  type LanguageDraft,
} from './language-draft';
import { LanguageFacts } from './language-facts';
import { LanguageForm } from './language-form';
import { LanguageStateCommand } from './language-state-command';
import { AreaLink, AreaPage, StateBadge, UnavailableButton } from './languages-area';
import { useAnnouncer } from './use-announcer';
import { useUnsavedChangesWarning } from './use-unsaved-changes-warning';

/**
 * One Language, to look at and to change — frames L6 to L10 and L12 to L14.
 *
 * Nothing is saved until `Save changes` (P17a). Until then the draft belongs to
 * the tab (`draft-store`), not to this page: Back and Forward take the page away
 * and bring it back with the same draft (requirement 1).
 *
 * Below 900px nothing new can be edited, but what was edited can be saved or
 * discarded (requirement 2). So with a draft the form stays, and its fields can
 * only be read. Without one, the page is text.
 *
 * Where nothing stored can be changed safely (ADR-006 WL-17), it is the same at
 * every width, and `Save changes` is there to say why.
 */

/** By Project and Language. */
export const languageDrafts = createDraftStore('language', parseKeptDraft);
export const draftId = (projectId: string, languageId: string) => `${projectId}/${languageId}`;

/** What the last save answered, when it wasn't saved. */
type Refusal =
  | { readonly status: 'invalid'; readonly problems: readonly LanguageProblem[] }
  | { readonly status: 'failed'; readonly failure: CommandFailure }
  | {
      readonly status: 'conflict';
      readonly conflicts: readonly LanguageConflict[];
      readonly stored: LanguageView;
    };

const NO_PROBLEMS: readonly LanguageProblem[] = [];

export function LanguageEditor({
  headingRef,
  project,
  language: read,
  changesUnavailable,
  onGone,
}: {
  headingRef: RefObject<HTMLHeadingElement | null>;
  project: LanguageOwner;
  /** As this page read it. */
  language: LanguageView;
  changesUnavailable: ChangesUnavailable;
  /** It isn't here any more: reads the page again, which says so. */
  onGone: () => void;
}) {
  const projectId = project.id;
  const router = useRouter();
  const [language, showLanguage] = useNewest(read);
  const id = draftId(projectId, language.id);
  const kept = useKept(languageDrafts, id);
  const isWide = useIsWide();
  const unavailable = changesUnavailable && CHANGES_UNAVAILABLE[changesUnavailable];
  const readOnlyReason = unavailable ?? (isWide ? null : EDIT_NARROW_REASON);
  const [announcements, announce] = useAnnouncer();
  /** The draft was begun on this page, not brought back to it. */
  const [begunHere, setBegunHere] = useState(false);
  const [refusal, setRefusal] = useState<Refusal | null>(null);
  const [saving, setSaving] = useState(false);
  const isSaving = useRef(false);
  const [leavingTo, setLeavingTo] = useState<string | null>(null);
  const form = useRef<HTMLDivElement>(null);
  const isArchived = language.state === 'Archived';
  const isBroughtBack = kept !== null && !begunHere;

  useUnsavedChangesWarning(kept !== null);

  // Said a moment after the page is there: a new live region isn't listened to yet.
  useEffect(() => {
    if (!isBroughtBack) return;
    const say = setTimeout(() => announce(STILL_UNSAVED), 100);
    return () => clearTimeout(say);
  }, [announce, isBroughtBack]);

  useEffect(() => {
    if (refusal?.status !== 'invalid') return;
    form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [refusal]);

  function edit(to: LanguageDraft) {
    const from = kept?.from ?? draftOf(language);
    const isChanged = editsOf(from, to) !== null;
    if (isChanged && !kept) {
      setBegunHere(true);
      announce(UNSAVED);
    }
    if (!isChanged) setBegunHere(false);
    languageDrafts.keep(id, isChanged ? { from, to } : null);
  }

  /** The draft is over. The buttons go away, so focus goes to the heading. */
  function finish(now: LanguageView) {
    showLanguage(now);
    setRefusal(null);
    setBegunHere(false);
    languageDrafts.keep(id, null);
    headingRef.current?.focus();
    // Also clears what Back would show of the list (CO-6).
    startTransition(() => router.refresh());
  }

  async function save(draft: KeptDraft) {
    const edits = editsOf(draft.from, draft.to);
    if (isSaving.current || !edits) return;
    isSaving.current = true;
    setSaving(true);
    let result: Awaited<ReturnType<typeof updateLanguageAction>>;
    try {
      result = await updateLanguageAction({ projectId, languageId: language.id, ...edits });
    } finally {
      isSaving.current = false;
      setSaving(false);
    }

    switch (result.status) {
      case 'saved': {
        const typedSince = languageDrafts.read(id);
        announce(SAVED);
        if (!typedSince || typedSince.to === draft.to) return finish(result.language);
        // What was typed while it was being saved stays, on top of what is saved now.
        const from = draftOf(result.language);
        const isMore = editsOf(from, typedSince.to) !== null;
        if (!isMore) return finish(result.language);
        languageDrafts.keep(id, { from, to: typedSince.to });
        showLanguage(result.language);
        setRefusal(null);
        return startTransition(() => router.refresh());
      }
      case 'invalid': {
        setRefusal({ status: 'invalid', problems: result.problems });
        const fields = new Set(
          result.problems.map(({ field, value }) => (field === 'code' ? field : value)),
        );
        return announce(fieldsNeedAttention(fields.size), 'assertive');
      }
      case 'conflict':
        setRefusal({
          status: 'conflict',
          conflicts: result.conflicts,
          stored: result.language,
        });
        return announce(CONFLICT_ANNOUNCED, 'assertive');
      // Archived meanwhile. The page reads it again, and the draft waits for `Restore`.
      case 'not-allowed':
        setRefusal(null);
        announce(RESTORE_TO_SAVE, 'assertive');
        headingRef.current?.focus();
        return startTransition(() => router.refresh());
      case 'not-here':
        return onGone();
      default:
        setRefusal({ status: 'failed', failure: result });
    }
  }

  /** The author chose between two values for every field in conflict (P18). */
  function settle(to: LanguageDraft, stored: LanguageView) {
    const next = { from: draftOf(stored), to };
    if (editsOf(next.from, next.to) === null) {
      announce(NOTHING_TO_SAVE);
      return finish(stored);
    }
    languageDrafts.keep(id, next);
    void save(next);
  }

  function leave() {
    languageDrafts.keep(id, null);
    markOpenArrival(leavingTo!);
    router.push(leavingTo!);
  }

  const conflict = refusal?.status === 'conflict' && kept ? refusal : null;
  const shown = conflict?.stored ?? language;
  return (
    <>
      <AreaPage
        headingRef={headingRef}
        up={
          <AreaLink
            href={languagesHref(projectId)}
            beforeLeaving={(href) => {
              if (!kept) return 'leave';
              setLeavingTo(href);
              return 'stay';
            }}
          >
            {LANGUAGES}
          </AreaLink>
        }
        title={
          <span lang={shown.baseLocale.code} dir="auto">
            {shown.name}
          </span>
        }
        badge={<StateBadge state={shown.state} />}
        meta={conflict ? changedElsewhere(shown) : isArchived ? undefined : madeAndChanged(shown)}
        action={
          <LanguageStateCommand
            projectId={projectId}
            language={shown}
            hasDraft={kept !== null}
            unavailable={unavailable}
            headingRef={headingRef}
            onGone={onGone}
            onChanged={(now) => {
              showLanguage(now);
              startTransition(() => router.refresh());
            }}
            announce={announce}
          />
        }
      >
        {body()}
        {announcements}
      </AreaPage>
      {leavingTo ? (
        <SyDialog
          open
          title={LEAVE_TITLE}
          className={FITS_THE_WINDOW}
          cancelLabel={STAY}
          onCancel={() => setLeavingTo(null)}
          confirm={{ label: LEAVE, onSelect: leave }}
        >
          {notSaved(language.name)}
        </SyDialog>
      ) : null}
    </>
  );

  function body() {
    if (isArchived) {
      return (
        <>
          <p className="text-body">{ARCHIVED_LINE}</p>
          {kept ? <SaveBar says={RESTORE_TO_SAVE} onDiscard={() => finish(language)} /> : null}
          <LanguageFacts language={language} />
        </>
      );
    }
    if (conflict && kept) {
      return (
        <ConflictChoices
          kept={kept}
          conflicts={conflict.conflicts}
          stored={conflict.stored}
          saving={saving}
          onSettled={(to) => settle(to, conflict.stored)}
          onDiscard={() => finish(conflict.stored)}
        />
      );
    }
    return (
      <>
        {kept && !unavailable && !isWide ? <p className="text-body">{FINISH_WHEN_NARROW}</p> : null}
        {kept || !unavailable ? (
          <div ref={form} className={kept ? undefined : 'max-md:hidden'}>
            <LanguageForm
              language={language}
              kept={kept ?? { from: draftOf(language), to: draftOf(language) }}
              problems={refusal?.status === 'invalid' ? refusal.problems : NO_PROBLEMS}
              readOnlyReason={kept ? readOnlyReason : null}
              onEdit={edit}
              announce={announce}
            />
          </div>
        ) : null}
        {kept ? (
          <>
            {refusal?.status === 'failed' ? (
              <CommandFailed
                heading={CANT_SAVE}
                failure={refusal.failure}
                onRetry={() => void save(kept)}
              />
            ) : null}
            <SaveBar
              says={begunHere ? UNSAVED : STILL_UNSAVED}
              saving={saving}
              unavailable={unavailable}
              onSave={() => void save(kept)}
              onDiscard={() => finish(language)}
            />
          </>
        ) : (
          <div className={unavailable ? 'flex flex-col gap-400' : 'md:hidden'}>
            <LanguageFacts language={language} />
            {unavailable ? <UnavailableButton label={SAVE} reason={unavailable} /> : null}
          </div>
        )}
      </>
    );
  }
}

/** What there is to do with the changes, and that there are some (L7, L13). */
function SaveBar({
  says,
  saving = false,
  unavailable = null,
  onSave,
  onDiscard,
}: {
  says: string;
  saving?: boolean;
  /** Why nothing can be saved here, or `null` when it can be. */
  unavailable?: string | null;
  onSave?: () => void;
  onDiscard: () => void;
}) {
  return (
    <div className="flex max-w-2xl flex-wrap items-center gap-300 border-t border-border-default pt-400">
      {onSave && unavailable ? (
        <UnavailableButton label={SAVE} reason={unavailable} />
      ) : onSave ? (
        <SyButton loading={saving} onClick={onSave}>
          {SAVE}
        </SyButton>
      ) : null}
      <SyButton variant="secondary" onClick={onDiscard}>
        {DISCARD}
      </SyButton>
      <p className="text-body text-text-secondary">{says}</p>
    </div>
  );
}

/**
 * What was read, or what a command answered since. The answer is shown at once,
 * and the next reading replaces it.
 */
function useNewest(read: LanguageView) {
  const [newest, setNewest] = useState({ read, language: read });
  // Adjusted while rendering, as React prescribes for state that follows a prop.
  if (newest.read !== read) setNewest({ read, language: read });
  const show = (language: LanguageView) => setNewest({ read, language });
  return [newest.read === read ? newest.language : read, show] as const;
}
