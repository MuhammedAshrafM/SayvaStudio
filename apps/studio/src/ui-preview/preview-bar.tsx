'use client';

import { useId, useState, type ReactNode } from 'react';
import { cn } from './ui/cn';
import { PreviewLink, usePreview, type PaneRule } from './preview-context';
import { AREAS, SCREENS } from './screens';

const CONTROL =
  'h-[var(--button-sm)] min-w-0 rounded-sm border border-text-tertiary bg-text-primary px-200 text-caption text-surface-default focus-visible:outline-surface-default';

/**
 * The strip above the product. It is dark so that nobody mistakes it for part
 * of Sayva Studio, and it is the only place where states are switched by hand.
 */
export function PreviewBar({
  paneRule,
  onPaneRule,
  onHide,
}: {
  paneRule: PaneRule;
  onPaneRule: (rule: PaneRule) => void;
  onHide: () => void;
}) {
  const { screen, state, go, setState, isLarge } = usePreview();
  const [notesOpen, setNotesOpen] = useState(false);
  const notesId = useId();

  return (
    <aside
      aria-label="Prototype controls"
      className="relative z-30 flex shrink-0 flex-wrap items-center gap-x-300 gap-y-100 bg-text-primary px-300 py-100 text-caption text-surface-default"
    >
      <PreviewLink
        to=""
        className="text-body-strong underline-offset-4 hover:underline focus-visible:outline-surface-default"
      >
        UI prototype
      </PreviewLink>
      <span className="max-lg:hidden">Sample data. Nothing is saved.</span>

      <Labelled label="Screen">
        <select
          className={cn(CONTROL, 'max-md:w-32')}
          value={screen.path}
          onChange={(event) => go(event.target.value)}
        >
          {AREAS.map((area) => (
            <optgroup key={area} label={area}>
              {SCREENS.filter((candidate) => candidate.area === area).map((candidate) => (
                <option key={candidate.path} value={candidate.path}>
                  {candidate.title}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </Labelled>

      <Labelled label="State">
        <select
          className={cn(CONTROL, 'max-md:w-28')}
          value={state}
          onChange={(event) => setState(event.target.value)}
        >
          {screen.states.map((candidate) => (
            <option key={candidate.id} value={candidate.id}>
              {candidate.label}
            </option>
          ))}
        </select>
      </Labelled>

      {isLarge ? (
        <Labelled label="Details pane docks from">
          <select
            className={CONTROL}
            value={paneRule}
            onChange={(event) => onPaneRule(event.target.value as PaneRule)}
          >
            <option value="1280">1280px</option>
            <option value="1560">1560px</option>
          </select>
        </Labelled>
      ) : null}

      <span className="ms-auto flex items-center gap-200">
        <button
          type="button"
          className={CONTROL}
          aria-expanded={notesOpen}
          aria-controls={notesId}
          onClick={() => setNotesOpen((open) => !open)}
        >
          <span className="max-md:hidden">Design notes</span>
          <span className="md:hidden">Notes</span>
          {screen.open.length > 0 ? ` (${screen.open.length} open)` : ''}
        </button>
        <button type="button" className={cn(CONTROL, 'max-md:hidden')} onClick={onHide}>
          Hide bar
        </button>
      </span>

      {notesOpen ? <Notes id={notesId} /> : null}
    </aside>
  );
}

function Labelled({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex min-w-0 items-center gap-200">
      <span className="max-md:sr-only">{label}</span>
      {children}
    </label>
  );
}

function Notes({ id }: { id: string }) {
  const { screen } = usePreview();
  return (
    <div
      id={id}
      className="absolute end-0 top-full z-30 flex max-h-96 w-full max-w-md flex-col gap-300 overflow-auto bg-text-primary p-400 text-body text-surface-default shadow-elev-3"
    >
      <h2 className="text-heading-sm">{screen.title}: design notes</h2>
      <Note term="Purpose">{screen.purpose}</Note>
      <Note term="Design basis">{screen.basis}</Note>
      <Note term="Source">{screen.source}</Note>
      <Note term="In the product today">
        {screen.built ? 'Working. This is a visual proposal for it.' : 'Not built.'}
      </Note>
      <div>
        <h3 className="text-caption opacity-75">Needs your decision</h3>
        {screen.open.length === 0 ? (
          <p>Nothing specific to this screen.</p>
        ) : (
          <ul className="flex list-disc flex-col gap-100 ps-400">
            {screen.open.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function Note({ term, children }: { term: string; children: ReactNode }) {
  return (
    <div>
      <h3 className="text-caption opacity-75">{term}</h3>
      <p>{children}</p>
    </div>
  );
}
