'use client';

import { type ReactNode } from 'react';
import { SyButton, SyStateBlock } from '@sayva/design-system';
import {
  ASSETS,
  COURSES,
  LANGUAGES,
  LESSONS,
  PROJECT_NAME,
  PROJECTS_FOLDER,
  SIGNS,
  TRACE_ID,
} from '../fixtures';
import { usePreview } from '../preview-context';
import { cn } from '../ui/cn';
import { Icon } from '../ui/icons';
import { Banner, EditButton, Facts, Panel, Progress, StepList, type StepState } from '../ui/parts';
import { Screen } from '../ui/shell';

const EXPORT_CONTENTS: [string, ReactNode][] = [
  ['Project', PROJECT_NAME],
  ['Languages', `${LANGUAGES.length}, including 1 archived`],
  ['Courses', COURSES.length],
  ['Lessons', LESSONS.length],
  ['Signs', SIGNS.length],
  ['Assets', `${ASSETS.length} files`],
];

export function ExportProject() {
  const { state, setState, notify } = usePreview();
  const run = () => {
    notify('Exporting isn’t built yet, so no file was written. This shows how it would look.');
    setState('exporting');
  };
  return (
    <Screen
      section="transfer"
      crumbs={[{ label: PROJECT_NAME, to: 'languages' }, { label: 'Export project' }]}
      title="Export project"
      description="Saves everything in this project, drafts included, so another Studio can open it. To send lessons to learners, build a pack instead."
      actions={
        state === 'default' ? (
          <EditButton doing="Exporting a project" onClick={run}>
            Export project
          </EditButton>
        ) : null
      }
    >
      <div className="flex max-w-3xl flex-col gap-400">
        {state === 'exporting' ? (
          <Panel
            title="Exporting"
            note="9 of 14 assets"
            actions={
              <SyButton variant="ghost" size="sm" onClick={() => setState('done')}>
                See a finished export
              </SyButton>
            }
          >
            <Progress label="Export progress" value={0.65} />
            <p className="mt-200 text-text-secondary">Copying assets. You can keep working.</p>
          </Panel>
        ) : null}
        {state === 'done' ? (
          <Panel title="Export finished">
            <Banner tone="success">
              {PROJECT_NAME} is exported with all {ASSETS.length} assets.
            </Banner>
            <div className="mt-300 flex gap-200">
              <SyButton variant="secondary" onClick={() => setState('default')}>
                Done
              </SyButton>
            </div>
          </Panel>
        ) : null}
        {state === 'failed' ? (
          <div className="border border-status-danger-border">
            <SyStateBlock
              state="error"
              size="panel"
              heading="Can't export the project"
              description="One asset couldn’t be read: market-stall.png. No file was left behind, and your project is unchanged."
              traceId={TRACE_ID}
              action={{ label: 'Retry', onAction: run }}
            />
          </div>
        ) : null}
        <Panel title="What’s included">
          <Facts items={EXPORT_CONTENTS} />
        </Panel>
        <Panel title="What’s left out">
          <p className="text-text-secondary">
            Packs you already built. Anyone with the project can build them again.
          </p>
        </Panel>
      </div>
    </Screen>
  );
}

const IMPORT_STEPS = ['Choose a file', 'Review', 'Import'];

/**
 * Import makes a project appear in the folder, so it is laid out like the
 * Picker rather than inside an open project. Where it is reached from is open.
 */
export function ImportProject() {
  const { state, setState, go, notify, canEdit } = usePreview();
  const at = {
    default: 0,
    checking: 0,
    invalid: 0,
    newer: 0,
    review: 1,
    importing: 2,
    done: 2,
    failed: 2,
  }[state]!;
  const start = () => {
    notify(
      'Importing isn’t built yet, so nothing was read or added. This shows how it would look.',
    );
    setState('importing');
  };
  const chooser = !canEdit || state === 'default' || state === 'invalid' || state === 'newer';

  return (
    <main className="h-full overflow-y-auto bg-surface-canvas md:py-800">
      <div className="mx-auto flex w-full max-w-3xl flex-col bg-surface-default max-md:min-h-full md:border md:border-border-default">
        <header className="flex flex-wrap items-center gap-x-400 gap-y-300 border-b border-border-default p-400 md:p-600">
          <div className="min-w-0 flex-1 basis-48">
            <h1 data-page-heading tabIndex={-1} className="text-heading-lg outline-none">
              Import project
            </h1>
            <p className="break-words text-text-secondary">
              Adds a copy of an exported project to {PROJECTS_FOLDER}
            </p>
          </div>
          <SyButton variant="secondary" onClick={() => go('projects')}>
            {state === 'done' ? 'Close' : 'Cancel'}
          </SyButton>
        </header>

        <ol
          aria-label="Steps"
          className="flex flex-wrap gap-x-600 gap-y-100 border-b border-border-default px-400 py-300 md:px-600"
        >
          {IMPORT_STEPS.map((step, index) => (
            <li
              key={step}
              aria-current={index === at ? 'step' : undefined}
              className={cn(
                'flex items-center gap-200',
                index === at ? 'text-body-strong' : 'text-text-tertiary',
              )}
            >
              <span
                className={cn(
                  'flex size-[var(--icon-toolbar)] items-center justify-center rounded-full border text-caption',
                  index < at || state === 'done'
                    ? 'border-accent-default bg-accent-default text-surface-default'
                    : index === at
                      ? 'border-accent-default text-accent-default'
                      : 'border-border-strong',
                )}
              >
                {index < at || state === 'done' ? <Icon name="check" /> : index + 1}
              </span>
              {step}
            </li>
          ))}
        </ol>

        <div className="flex flex-col gap-400 p-400 md:p-600">
          {chooser ? (
            <>
              {state === 'invalid' ? (
                <Banner tone="danger">
                  <p className="text-body-strong">holiday-photos.zip isn’t a project export</p>
                  <p>Choose a file that Studio’s Export project made. Nothing was changed.</p>
                </Banner>
              ) : null}
              {state === 'newer' ? (
                <Banner tone="danger">
                  <p className="text-body-strong">This export was made by a newer Studio</p>
                  <p>Update Studio, then import it again. Nothing was changed.</p>
                </Banner>
              ) : null}
              <div className="flex flex-col items-center gap-300 rounded-sm border border-dashed border-border-strong bg-surface-subtle px-400 py-800 text-center">
                <Icon name="file" size="grid" className="text-icon-subtle" />
                <p>Drop a project export here</p>
                <EditButton
                  doing="Importing a project"
                  variant={state === 'default' ? 'primary' : 'secondary'}
                  onClick={() => setState('review')}
                >
                  {state === 'default' ? 'Choose file' : 'Choose another file'}
                </EditButton>
                {canEdit ? null : (
                  <p aria-hidden="true" className="text-text-secondary">
                    Importing a project needs a window at least 900px wide.
                  </p>
                )}
              </div>
            </>
          ) : state === 'checking' ? (
            <div role="status" className="flex flex-col gap-300">
              <p>Reading numbers-and-time, 8.2 MB</p>
              <Progress label="Checking the file" value={0.35} />
              <p className="text-text-secondary">Nothing is added until you confirm.</p>
            </div>
          ) : state === 'review' ? (
            <>
              <Panel title="Numbers and Time" note="8.2 MB">
                <Facts
                  items={[
                    ['Exported', 'Dec 20, 2026'],
                    ['Languages', '1: Arabic Sign Language'],
                    ['Courses', '2 with 7 lessons'],
                    ['Signs', '34'],
                    ['Assets', '41 files'],
                  ]}
                />
              </Panel>
              <Panel title="Checks" flush>
                <StepList
                  doneText="Passed"
                  steps={[
                    { label: 'This Studio can read the file', state: 'done' },
                    { label: 'Every asset is in the export', state: 'done' },
                    { label: 'Everything inside links up', state: 'done' },
                  ]}
                />
              </Panel>
              <div className="flex flex-wrap justify-end gap-200">
                <SyButton variant="secondary" onClick={() => setState('default')}>
                  Choose another file
                </SyButton>
                <SyButton onClick={start}>Import project</SyButton>
              </div>
            </>
          ) : state === 'importing' ? (
            <>
              <Progress label="Import progress" value={0.6} />
              <div className="border border-border-default">
                <StepList steps={importSteps('done', 'current', 'waiting')} />
              </div>
              <div className="flex justify-end">
                <SyButton variant="ghost" onClick={() => setState('done')}>
                  See a finished import
                </SyButton>
              </div>
            </>
          ) : state === 'done' ? (
            <>
              <Banner tone="success">
                Numbers and Time is in your projects folder: 1 language, 7 lessons, 34 signs and 41
                assets.
              </Banner>
              <div className="flex justify-end">
                <SyButton onClick={() => go('projects')}>Go to projects</SyButton>
              </div>
            </>
          ) : (
            <>
              <div className="border border-status-danger-border">
                <SyStateBlock
                  state="error"
                  size="panel"
                  heading="Can't import the project"
                  description="There isn’t enough free space on this disk. Nothing was added to your projects folder."
                  traceId={TRACE_ID}
                  action={{ label: 'Retry', onAction: start }}
                />
              </div>
              <div className="border border-border-default">
                <StepList steps={importSteps('done', 'failed', 'waiting')} />
              </div>
            </>
          )}
        </div>
      </div>
    </main>
  );
}

const importSteps = (...states: [StepState, StepState, StepState]) =>
  ['Create the project', 'Copy 41 assets', 'Check the result'].map((label, index) => ({
    label,
    state: states[index]!,
  }));
