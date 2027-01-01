'use client';

import { useEffect, useRef, useState, type RefObject } from 'react';
import type { LanguageOwner, LanguageView } from '@sayva/application';
import { SyButton, SyStateBlock } from '@sayva/design-system';
import { CantOpenTheProject } from '../workspace-entry/workspace-entry';
import { errorHeading, errorLine, languagesHref } from '../workspace-entry/workspace-entry-copy';
import {
  ADD_THE_FIRST,
  CREATE_NARROW_REASON,
  CREATION_UNAVAILABLE,
  LANGUAGES,
  NEW_LANGUAGE,
  NO_LANGUAGES_YET,
  STILL_TYPED,
  languageHref,
  signLanguages,
  type ChangesUnavailable,
} from './language-copy';
import {
  AreaLink,
  AreaPage,
  LanguagesUnreadable,
  ProjectLink,
  StateBadge,
  UnavailableButton,
  useArrival,
} from './languages-area';
import { NewLanguageDrawer, newLanguages } from './new-language-drawer';
import type { ResolvedLanguages } from './resolve-languages';
import { useAnnouncer } from './use-announcer';

/**
 * `/workspace/{projectId}/languages` — frames L1 to L5 and L12 of the approved
 * design (P9b). Not here never reaches it: the route goes to `/` first (OP-07).
 */
export type LanguagesResult = Exclude<ResolvedLanguages, { status: 'not-here' }>;

export function LanguageListPage({
  projectId,
  result,
}: {
  projectId: string;
  result: LanguagesResult;
}) {
  const { heading, isAuthors, retry } = useArrival(
    languagesHref(projectId),
    result.status === 'listed' ? result.status : null,
  );
  switch (result.status) {
    case 'listed':
      return (
        <LanguageList
          headingRef={heading}
          project={result.project}
          languages={result.languages}
          unavailable={result.changesUnavailable}
        />
      );
    case 'cant-read-languages':
      // No `New language`: without the list, nobody knows which codes are taken.
      return (
        <AreaPage up={<ProjectLink project={result.project} />} title={LANGUAGES}>
          <LanguagesUnreadable
            location={result.location}
            traceId={result.traceId}
            isAuthors={isAuthors}
            onRetry={retry}
          />
        </AreaPage>
      );
    default:
      return (
        <CantOpenTheProject
          traceId={result.traceId}
          heading={errorHeading(result)}
          line={errorLine(result)}
          userCaused={isAuthors}
          onRetry={retry}
        />
      );
  }
}

function LanguageList({
  headingRef,
  project,
  languages,
  unavailable,
}: {
  headingRef: RefObject<HTMLHeadingElement | null>;
  project: LanguageOwner;
  languages: readonly LanguageView[];
  /** Why no Language can be stored here, at any width. */
  unavailable: ChangesUnavailable;
}) {
  const [opener, setOpener] = useState<HTMLElement | null>(null);
  const [announcements, announce] = useAnnouncer();
  const hadDrawer = useRef(false);
  const isEmpty = languages.length === 0;

  // In a narrow window the button that opened the drawer is hidden, and can't take
  // focus back.
  useEffect(() => {
    const isFocusLost = document.activeElement === document.body;
    if (hadDrawer.current && !opener && isFocusLost) headingRef.current?.focus();
    hadDrawer.current = opener !== null;
  }, [headingRef, opener]);

  function openDrawer(from: HTMLElement | null) {
    setOpener(from ?? document.body);
    if (newLanguages.read(project.id)) announce(STILL_TYPED);
  }

  // Where creating is off the wide form isn't there, so nothing looks usable that isn't.
  const wideOnly = 'max-md:hidden';
  const cantCreateHere = unavailable ? (
    <UnavailableButton label={NEW_LANGUAGE} reason={CREATION_UNAVAILABLE[unavailable]} />
  ) : (
    <div className="md:hidden">
      <UnavailableButton label={NEW_LANGUAGE} reason={CREATE_NARROW_REASON} />
    </div>
  );
  return (
    <>
      <AreaPage
        headingRef={headingRef}
        up={<ProjectLink project={project} />}
        title={LANGUAGES}
        meta={isEmpty ? undefined : signLanguages(languages.length)}
        action={
          isEmpty ? undefined : (
            <>
              {unavailable ? null : (
                <SyButton className={wideOnly} onClick={(event) => openDrawer(event.currentTarget)}>
                  {NEW_LANGUAGE}
                </SyButton>
              )}
              {cantCreateHere}
            </>
          )
        }
      >
        {isEmpty ? (
          <>
            {unavailable ? null : (
              <SyStateBlock
                className={wideOnly}
                state="first-run"
                heading={NO_LANGUAGES_YET}
                description={ADD_THE_FIRST}
                action={{
                  label: NEW_LANGUAGE,
                  tone: 'primary',
                  // The button that was used has the focus.
                  onAction: () => openDrawer(document.activeElement as HTMLElement | null),
                }}
              />
            )}
            {/* The block's action can't be disabled, so the reason is given beside it. */}
            <SyStateBlock
              className={unavailable ? undefined : 'md:hidden'}
              state="first-run"
              heading={NO_LANGUAGES_YET}
              description={ADD_THE_FIRST}
            />
            {cantCreateHere}
          </>
        ) : (
          <>
            <LanguageTable projectId={project.id} languages={languages} />
            <NarrowList projectId={project.id} languages={languages} />
          </>
        )}
        {announcements}
      </AreaPage>
      {opener ? (
        <NewLanguageDrawer
          projectId={project.id}
          trigger={opener}
          onClose={() => setOpener(null)}
          announce={announce}
        />
      ) : null}
    </>
  );
}

const HEAD = 'px-300 py-200 text-start text-caption text-text-tertiary';
const CELL = 'px-300 py-200 text-start font-normal';
const COLUMNS = ['Name', 'State', 'Code', 'Locales', 'Updated'];

function LanguageLink({ projectId, language }: { projectId: string; language: LanguageView }) {
  return (
    <AreaLink href={languageHref(projectId, language.id)} className="text-body-strong">
      <span lang={language.baseLocale.code} dir="auto">
        {language.name}
      </span>
    </AreaLink>
  );
}

const Updated = ({ language: { updatedAt, updatedAgo } }: { language: LanguageView }) => (
  <time dateTime={updatedAt}>{updatedAgo}</time>
);

type Listed = { projectId: string; languages: readonly LanguageView[] };

/** In the order of their codes, which is how they arrive (L1). */
function LanguageTable({ projectId, languages }: Listed) {
  return (
    <table className="w-full border border-border-default text-body max-md:hidden">
      <caption className="sr-only">{LANGUAGES}</caption>
      <thead className="border-b border-border-default">
        <tr>
          {COLUMNS.map((column) => (
            <th key={column} scope="col" className={HEAD}>
              {column}
            </th>
          ))}
        </tr>
      </thead>
      <tbody className="divide-y divide-border-default">
        {languages.map((language) => (
          <tr key={language.id}>
            <th scope="row" className={CELL}>
              <LanguageLink projectId={projectId} language={language} />
            </th>
            <td className={CELL}>
              <StateBadge state={language.state} />
            </td>
            <td className={`${CELL} text-mono text-text-secondary`}>{language.code}</td>
            <td className={`${CELL} text-mono text-text-secondary`}>
              {language.supportedLocales.map(({ code }) => code).join(', ')}
            </td>
            <td className={`${CELL} text-text-secondary`}>
              <Updated language={language} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** The same below 900px: name, code and state (L12). */
function NarrowList({ projectId, languages }: Listed) {
  return (
    <ul className="divide-y divide-border-default border-y border-border-default md:hidden">
      {languages.map((language) => (
        <li key={language.id} className="flex items-center justify-between gap-300 py-300">
          <div className="min-w-0">
            <LanguageLink projectId={projectId} language={language} />
            <p className="text-mono text-text-secondary">{language.code}</p>
          </div>
          <StateBadge state={language.state} />
        </li>
      ))}
    </ul>
  );
}
