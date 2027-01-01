'use client';

import { useState } from 'react';
import { SyButton, SyField, SyStateBlock } from '@sayva/design-system';
import { PROJECTS, PROJECTS_FOLDER, TRACE_ID, type ProjectFixture } from '../fixtures';
import { usePreview } from '../preview-context';
import { cn } from '../ui/cn';
import { ConfirmDialog, FormDrawer, HIT, LoadingRows } from '../ui/parts';

/*
 * Wording, order and behaviour on both screens come from the accepted Phase 2
 * design and match what ships. Only spacing, alignment, widths and the page
 * frame are proposed here; they were never drawn (G-01, G-02).
 */

const LOOKING_IN = `Studio is looking in ${PROJECTS_FOLDER}`;
const REASON = {
  create: 'Creating a project needs a window at least 900px wide.',
  duplicate: 'Duplicating a project needs a window at least 900px wide.',
  delete: 'Deleting a project needs a window at least 900px wide.',
};

const REAL_ONE =
  'This is a picture of a feature that already works in Studio. Nothing was changed here.';

export function ProjectPicker() {
  const { state, setState, closeOverlay, go, notify, canEdit } = usePreview();
  const [target, setTarget] = useState<ProjectFixture>(PROJECTS[0]!);
  const [name, setName] = useState('');
  const creating = state === 'create' || state === 'create-invalid' || state === 'create-failed';
  const deleting = state === 'delete' || state === 'delete-failed';

  const open = (project: ProjectFixture) => go(project.empty ? 'workspace' : 'languages');
  const act = (project: ProjectFixture, next: string) => {
    setTarget(project);
    setState(next);
  };

  return (
    <main className="h-full overflow-y-auto bg-surface-canvas md:py-800">
      <div className="mx-auto flex w-full max-w-4xl flex-col bg-surface-default max-md:min-h-full md:border md:border-border-default">
        <header className="flex flex-wrap items-center gap-x-400 gap-y-300 border-b border-border-default p-400 md:p-600">
          <span
            aria-hidden="true"
            className="size-[var(--icon-grid)] shrink-0 rounded-xs bg-accent-default"
          />
          <div className="min-w-0 flex-1 basis-48">
            <h1 data-page-heading tabIndex={-1} className="text-heading-lg outline-none">
              Sayva Studio
            </h1>
            <p className="break-words text-text-secondary">{LOOKING_IN}</p>
          </div>
          <NewProject onOpen={() => setState('create')} />
        </header>

        {state === 'loading' ? (
          <LoadingRows label={LOOKING_IN} rows={5} />
        ) : state === 'first-run' ? (
          <SyStateBlock
            state="first-run"
            heading="No projects yet"
            description={`${LOOKING_IN}. A project is one .sayva file.`}
            action={
              canEdit ? { label: 'New Project', onAction: () => setState('create') } : undefined
            }
          />
        ) : state === 'error' ? (
          <SyStateBlock
            state="error"
            heading="Can't read the projects folder"
            description={PROJECTS_FOLDER}
            traceId={TRACE_ID}
            action={{ label: 'Retry', onAction: () => setState('default') }}
          />
        ) : (
          <>
            {canEdit ? null : (
              <div
                aria-hidden="true"
                className="border-b border-border-default px-400 py-300 text-text-secondary"
              >
                <p>{REASON.duplicate}</p>
                <p>{REASON.delete}</p>
              </div>
            )}
            <ul aria-label="Projects" className="divide-y divide-border-default">
              {PROJECTS.map((project, index) =>
                state === 'row-error' && index === 1 ? (
                  <li key={project.id} className="px-100 md:px-300">
                    <SyStateBlock
                      state="error"
                      size="inline"
                      className="flex-wrap gap-y-100"
                      heading="Can't open the project"
                      description={`${PROJECTS_FOLDER}\\${project.name}.sayva`}
                      traceId={TRACE_ID}
                      action={{ label: 'Retry', onAction: () => setState('default') }}
                    />
                  </li>
                ) : (
                  <li
                    key={project.id}
                    className="flex flex-wrap items-center gap-x-400 gap-y-200 px-400 py-300 md:px-600"
                  >
                    <div className="min-w-0 flex-1 basis-64">
                      <p className="text-body-strong wrap-anywhere">{project.name}</p>
                      <p className="text-mono text-text-tertiary">{project.ago}</p>
                    </div>
                    <div className="flex items-center gap-200 max-md:min-h-[var(--hit-touch)]">
                      <SyButton variant="secondary" onClick={() => open(project)}>
                        Open
                      </SyButton>
                      <RowAction
                        label="Duplicate"
                        reason={REASON.duplicate}
                        onClick={() => act(project, 'duplicate')}
                      />
                      <RowAction
                        label="Delete"
                        reason={REASON.delete}
                        onClick={() => act(project, 'delete')}
                      />
                    </div>
                  </li>
                ),
              )}
            </ul>
          </>
        )}
      </div>

      {creating ? (
        <FormDrawer
          title="New Project"
          confirmLabel="Create Project"
          onClose={closeOverlay}
          onConfirm={() =>
            name.trim() || state === 'create-failed' ? notify(REAL_ONE) : setState('create-invalid')
          }
        >
          <SyField
            label="Project name"
            value={state === 'create-failed' && !name ? 'Hospital Phrases' : name}
            onValueChange={(next) => {
              setName(next);
              if (state !== 'create') setState('create');
            }}
            invalid={
              state === 'create-invalid' && !name.trim() ? 'Give the project a name.' : undefined
            }
          />
          {state === 'create-failed' ? (
            <SyStateBlock
              state="error"
              size="panel"
              headingLevel={3}
              heading="Can't create the project"
              description={PROJECTS_FOLDER}
              traceId={TRACE_ID}
              action={{ label: 'Retry', onAction: () => notify(REAL_ONE) }}
            />
          ) : null}
        </FormDrawer>
      ) : null}

      {state === 'duplicate' ? (
        <DuplicateDrawer
          key={target.id}
          onClose={closeOverlay}
          onConfirm={() => notify(REAL_ONE)}
        />
      ) : null}

      {deleting ? (
        <ConfirmDialog
          variant="destructive"
          title="Delete Project?"
          confirm={{ label: 'Delete Project', onSelect: () => notify(REAL_ONE) }}
          onCancel={closeOverlay}
          error={
            state === 'delete-failed'
              ? `Can't delete the project. ${PROJECTS_FOLDER}\\${target.name}.sayva — Trace ID ${TRACE_ID}`
              : undefined
          }
        >
          This permanently deletes the .sayva file for {target.name}. It can&apos;t be undone.
        </ConfirmDialog>
      ) : null}
    </main>
  );
}

function NewProject({ onOpen }: { onOpen: () => void }) {
  const { canEdit } = usePreview();
  if (canEdit) return <SyButton onClick={onOpen}>New Project</SyButton>;
  return (
    <div className="flex w-full flex-wrap items-center gap-200">
      <SyButton size="lg" disabled disabledReason={REASON.create}>
        New Project
      </SyButton>
      <p aria-hidden="true" className="min-w-0 flex-1 text-text-secondary">
        {REASON.create}
      </p>
    </div>
  );
}

function RowAction({
  label,
  reason,
  onClick,
}: {
  label: string;
  reason: string;
  onClick: () => void;
}) {
  const { canEdit } = usePreview();
  const shared = { variant: 'ghost' as const, onClick };
  return canEdit ? (
    <SyButton {...shared}>{label}</SyButton>
  ) : (
    <SyButton {...shared} disabled disabledReason={reason}>
      {label}
    </SyButton>
  );
}

function DuplicateDrawer({ onClose, onConfirm }: { onClose: () => void; onConfirm: () => void }) {
  const [name, setName] = useState('');
  const [invalid, setInvalid] = useState(false);
  return (
    <FormDrawer
      title="Duplicate"
      confirmLabel="Duplicate Project"
      onClose={onClose}
      onConfirm={() => {
        setInvalid(!name.trim());
        if (name.trim()) onConfirm();
      }}
    >
      <SyField
        label="Project name"
        value={name}
        onValueChange={setName}
        invalid={invalid && !name.trim() ? 'Give the project a name.' : undefined}
      />
    </FormDrawer>
  );
}

/**
 * Exactly what the ruling allows: the project's name, that it has no
 * languages, and nothing to click. The prototype bar is the way out here.
 */
export function WorkspaceEntry() {
  const { state, setState } = usePreview();
  const name = 'Hospital Phrases';
  return (
    <main className="h-full overflow-y-auto bg-surface-canvas md:py-800">
      <div className="mx-auto flex w-full max-w-4xl flex-col bg-surface-default max-md:min-h-full md:border md:border-border-default">
        {state === 'loading' ? (
          <LoadingRows label="Opening the project" rows={3} />
        ) : state === 'error' ? (
          <SyStateBlock
            state="error"
            heading="Can't open the project"
            description={`Studio couldn't read ${PROJECTS_FOLDER}\\${name}.sayva.`}
            traceId={TRACE_ID}
            action={{ label: 'Retry', onAction: () => setState('default') }}
          />
        ) : (
          <>
            <header className={cn('border-b border-border-default p-400 md:p-600', HIT)}>
              <h1
                data-page-heading
                tabIndex={-1}
                className="text-heading-lg break-words outline-none"
              >
                {name}
              </h1>
            </header>
            <SyStateBlock
              state="first-run"
              heading="No languages yet"
              description="This project is open and has no sign languages."
            />
          </>
        )}
      </div>
    </main>
  );
}
