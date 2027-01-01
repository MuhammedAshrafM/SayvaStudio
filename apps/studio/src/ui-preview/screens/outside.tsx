'use client';

import type { ReactNode } from 'react';
import { SyButton, SyStateBlock, SyStatusBadge } from '@sayva/design-system';
import { TRACE_ID } from '../fixtures';
import { PreviewLink, usePreview } from '../preview-context';
import { AREAS, SCREENS, type DesignBasis } from '../screens';
import { cn } from '../ui/cn';
import { EYEBROW, HIT, LINK, Panel } from '../ui/parts';

const BASIS_TONE: Record<DesignBasis, 'success' | 'info' | 'neutral'> = {
  'Adapted from an approved drawing': 'success',
  'Approved wording, proposed look': 'info',
  Proposal: 'neutral',
};

const TOUR: { label: string; to: string; id?: string; why: string }[] = [
  { label: 'Projects', to: 'projects', why: 'Find a project' },
  { label: 'Languages', to: 'languages', why: 'Pick a sign language' },
  { label: 'Vocabulary', to: 'vocabulary', why: 'Build its signs' },
  { label: 'Course', to: 'courses/course', id: 'first-conversations', why: 'Arrange lessons' },
  { label: 'Lesson', to: 'lesson', id: 'saying-hello', why: 'Teach the signs' },
  { label: 'Quiz', to: 'lesson/quiz', id: 'saying-hello', why: 'Check them' },
  { label: 'Validation', to: 'validation', why: 'Fix what’s wrong' },
  { label: 'Packs', to: 'packs', why: 'Build for mobile' },
];

/** The prototype's own front page. Not a product screen. */
export function Start() {
  return (
    <main className="h-full overflow-y-auto bg-surface-canvas">
      <div className="mx-auto flex max-w-6xl flex-col gap-600 p-400 md:p-800">
        <header className="flex max-w-3xl flex-col gap-200">
          <h1 data-page-heading tabIndex={-1} className="text-display outline-none">
            Sayva Studio, end to end
          </h1>
          <p className="text-text-secondary">
            Every screen of version 1, with sample data. Buttons and menus respond, but nothing is
            saved and no file is read or written. The dark bar at the top switches screens and
            states, and its design notes say what still needs your decision.
          </p>
        </header>

        <section aria-labelledby="tour" className="flex flex-col gap-300">
          <h2 id="tour" className="text-heading-md">
            Follow one project from start to finish
          </h2>
          <ol className="grid border-s border-t border-border-default bg-surface-default md:grid-cols-4">
            {TOUR.map((stop, index) => (
              <li key={stop.to} className="border-e border-b border-border-default">
                <PreviewLink
                  to={stop.to}
                  id={stop.id}
                  className="flex h-full items-center gap-300 px-400 py-300 -outline-offset-2 hover:bg-accent-subtle"
                >
                  <span aria-hidden="true" className="text-heading-lg text-accent-default">
                    {index + 1}
                  </span>
                  <span>
                    <span className="block text-body-strong">{stop.label}</span>
                    <span className="block text-text-secondary">{stop.why}</span>
                  </span>
                </PreviewLink>
              </li>
            ))}
          </ol>
        </section>

        <section aria-labelledby="all" className="flex flex-col gap-300">
          <h2 id="all" className="text-heading-md">
            All screens
          </h2>
          {AREAS.filter((area) => area !== 'Start').map((area) => (
            <Panel key={area} title={area} flush>
              <ul className="divide-y divide-border-default">
                {SCREENS.filter((screen) => screen.area === area).map((screen) => (
                  <li
                    key={screen.path}
                    className="flex flex-wrap items-center gap-x-400 gap-y-100 px-300 py-200"
                  >
                    <PreviewLink
                      to={screen.path}
                      className={cn(LINK, HIT, 'flex w-40 items-center text-body-strong')}
                    >
                      {screen.title}
                    </PreviewLink>
                    <span className="min-w-0 flex-1 basis-64 text-text-secondary">
                      {screen.purpose}
                    </span>
                    <span className="text-mono text-text-tertiary max-lg:hidden">
                      {screen.states.length === 1 ? '1 state' : `${screen.states.length} states`}
                    </span>
                    <span className="md:flex md:w-56 md:justify-end">
                      <SyStatusBadge label={screen.basis} tone={BASIS_TONE[screen.basis]} />
                    </span>
                  </li>
                ))}
              </ul>
            </Panel>
          ))}
        </section>
      </div>
    </main>
  );
}

/** Pages outside every frame: a wrong address, a crash, a missing setting. */
export function System() {
  const { state, notify, go } = usePreview();
  return (
    <main className="flex h-full items-center justify-center bg-surface-canvas p-400">
      <div className="w-full max-w-xl border border-border-default bg-surface-default">
        <h1 className="sr-only">Sayva Studio</h1>
        {state === 'crash' ? (
          <SyStateBlock
            state="error"
            heading="Something went wrong"
            description="Studio couldn’t show this page. Your project file is unchanged."
            traceId={TRACE_ID}
            action={{
              label: 'Try again',
              onAction: () => notify('In the product this would load the page again.'),
            }}
          />
        ) : state === 'setup' ? (
          <SyStateBlock
            state="error"
            heading="Studio doesn’t know where your projects are"
            description="Set the projects folder in Studio’s settings file, then start Studio again."
            traceId={TRACE_ID}
            action={{
              label: 'Try again',
              onAction: () => notify('In the product this would read the setting again.'),
            }}
          />
        ) : (
          <SyStateBlock
            state="first-run"
            heading="There’s nothing at this address"
            description="The link may be old, or the project may have been deleted."
            action={{ label: 'Go to projects', onAction: () => go('projects') }}
          />
        )}
      </div>
    </main>
  );
}

const CONCEPTS: { title: string; what: string; why: string; picture: ReactNode }[] = [
  {
    title: 'Review and approval',
    what: 'Signs move from draft to review to approved, with a queue for each reviewer.',
    why: 'v1 has one author and no accounts, so there is nobody to approve (DL-08).',
    picture: (
      <div className="flex flex-wrap gap-200">
        <SyStatusBadge label="In review" tone="info" glyph="◐" />
        <SyStatusBadge label="Changes requested" tone="warning" glyph="↩" />
        <SyStatusBadge label="Approved" tone="success" glyph="✓" />
      </div>
    ),
  },
  {
    title: 'Video clips and landmark tracks',
    what: 'Clips with frame-by-frame tracks that train recognition models.',
    why: 'Assets are images and audio only in v1.',
    picture: (
      <div className="flex flex-col gap-100">
        {['w-2/3', 'w-1/2', 'w-full'].map((width) => (
          <div key={width} className="h-200 bg-viz-track">
            <div className={cn('h-full border border-accent-border bg-accent-subtle', width)} />
          </div>
        ))}
      </div>
    ),
  },
  {
    title: 'Search or jump to',
    what: 'One box, open from anywhere, that finds any sign, lesson or action.',
    why: 'Drawn in the scope bar, but not in the v1 roadmap.',
    picture: (
      <div className="flex items-center justify-between rounded-sm border border-border-strong px-300 py-200 text-text-tertiary">
        Search or jump to…
        <kbd className="text-mono">Ctrl K</kbd>
      </div>
    ),
  },
  {
    title: 'Activity',
    what: 'A tray of long-running jobs, such as uploads and builds.',
    why: 'Studio runs on one machine and shows progress on the page that started it.',
    picture: (
      <div className="flex items-center gap-200">
        <span className="size-200 rounded-full bg-status-info-fg" />
        Building version 1.4.1
        <span className="ms-auto text-mono text-text-tertiary">50%</span>
      </div>
    ),
  },
  {
    title: 'Models, health and admin',
    what: 'Pages for recognition models, project health and user roles.',
    why: 'Nothing in the v1 domain model stands behind them.',
    picture: (
      <div className="flex gap-200 text-mono text-text-tertiary">
        <span>Models</span>
        <span>Health</span>
        <span>Admin</span>
      </div>
    ),
  },
  {
    title: 'Releases',
    what: 'Group several packs, roll them out in stages and roll them back.',
    why: 'v1 builds one pack for one language. Handing it to learners happens elsewhere.',
    picture: (
      <div className="flex items-center gap-200">
        <span className="h-200 flex-1 rounded-full bg-accent-default" />
        <span className="h-200 flex-1 rounded-full bg-accent-border" />
        <span className="h-200 flex-1 rounded-full bg-viz-track" />
      </div>
    ),
  },
];

export function Exploratory() {
  const { go } = usePreview();
  return (
    <main className="h-full overflow-y-auto bg-surface-canvas">
      <div className="mx-auto flex max-w-5xl flex-col gap-600 p-400 md:p-800">
        <header className="flex max-w-3xl flex-col items-start gap-200">
          <SyStatusBadge label="Not approved, not in version 1" tone="warning" variant="detail" />
          <h1 data-page-heading tabIndex={-1} className="text-heading-lg outline-none">
            Exploratory concepts
          </h1>
          <p className="text-text-secondary">
            The approved drawings show these ideas, but version 1 has nothing behind them. They
            appear nowhere else in this prototype. They are here so you can decide about each one.
          </p>
        </header>
        <ul className="grid gap-400 md:grid-cols-2">
          {CONCEPTS.map((concept) => (
            <li
              key={concept.title}
              className="flex flex-col gap-300 border border-dashed border-border-strong bg-surface-default p-400"
            >
              <h2 className="text-heading-sm">{concept.title}</h2>
              <div aria-hidden="true">{concept.picture}</div>
              <p>{concept.what}</p>
              <p className="text-text-secondary">
                <span className={cn(EYEBROW, 'block')}>Why it’s left out</span>
                {concept.why}
              </p>
            </li>
          ))}
        </ul>
        <div>
          <SyButton variant="secondary" onClick={() => go('')}>
            Back to all screens
          </SyButton>
        </div>
      </div>
    </main>
  );
}
