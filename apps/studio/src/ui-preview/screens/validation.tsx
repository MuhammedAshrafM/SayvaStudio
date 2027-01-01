'use client';

import { useState } from 'react';
import { SyButton, SyStateBlock } from '@sayva/design-system';
import { CHECKS, ISSUES, TRACE_ID, type IssueFixture } from '../fixtures';
import { PreviewLink, usePreview } from '../preview-context';
import { cn } from '../ui/cn';
import { Icon } from '../ui/icons';
import {
  Banner,
  Facts,
  FilterChip,
  HIT,
  InspectorSection,
  LINK,
  Progress,
  SeverityBadge,
} from '../ui/parts';
import { Screen } from '../ui/shell';

const LAST_RUN = 'Checked today at 14:20';

export function Validation() {
  const { state, setState, language, notify } = usePreview();
  const [severity, setSeverity] = useState('all');
  const [selectedId, setSelectedId] = useState(ISSUES[0]!.id);

  const found = state === 'default';
  const shown = ISSUES.filter((issue) => severity === 'all' || issue.severity === severity);
  const selected = shown.find((issue) => issue.id === selectedId) ?? shown[0]!;
  const errors = ISSUES.filter((issue) => issue.severity === 'Error').length;
  const warnings = ISSUES.length - errors;

  const run = () => {
    notify('Checking isn’t built yet. These results are part of the sample data.');
    if (state !== 'default') setState('default');
  };

  return (
    <Screen
      section="validate"
      crumbs={[{ label: language.name, to: 'language' }, { label: 'Validation' }]}
      title="Validation"
      meta={
        found
          ? `${errors} errors · ${warnings} warnings · ${LAST_RUN}`
          : state === 'clean'
            ? LAST_RUN
            : undefined
      }
      description="Errors stop a pack from being built. Warnings don’t."
      actions={
        found || state === 'clean' ? (
          <SyButton variant="secondary" onClick={run}>
            Check again
          </SyButton>
        ) : null
      }
      toolbar={
        found ? (
          <FilterChip
            label="Show"
            value={severity}
            onChange={setSeverity}
            options={[
              { value: 'all', label: `Everything (${ISSUES.length})` },
              { value: 'Error', label: `Errors (${errors})` },
              { value: 'Warning', label: `Warnings (${warnings})` },
            ]}
          />
        ) : null
      }
      inspector={
        found ? { title: 'Issue details', body: <IssueDetails issue={selected} /> } : undefined
      }
      flush={state !== 'clean'}
    >
      {state === 'running' ? (
        <div className="flex max-w-xl flex-col gap-300 p-400" role="status">
          <p>Checking {language.name}: lessons and exercises</p>
          <Progress label="Validation progress" value={0.45} />
          <p className="text-mono text-text-tertiary">4 of {CHECKS.length} checks done</p>
        </div>
      ) : state === 'not-run' ? (
        <SyStateBlock
          state="first-run"
          heading="Not checked yet"
          description={`Check ${language.name} to find anything that would stop a pack from being built.`}
          action={{ label: 'Check now', onAction: run, tone: 'primary' }}
        />
      ) : state === 'error' ? (
        <SyStateBlock
          state="error"
          heading="Can't finish checking"
          description="Studio couldn't read this project's file. Nothing was changed."
          traceId={TRACE_ID}
          action={{ label: 'Retry', onAction: () => setState('running') }}
        />
      ) : state === 'clean' ? (
        <div className="flex max-w-3xl flex-col gap-400">
          <Banner
            tone="success"
            action={
              <PreviewLink
                to="packs"
                state="ready"
                className={cn(LINK, HIT, 'inline-flex items-center')}
              >
                Go to packs
              </PreviewLink>
            }
          >
            Everything passed. {language.name} is ready to build.
          </Banner>
          <CheckList failing={{}} />
        </div>
      ) : (
        <>
          <ul aria-label="Issues" className="divide-y divide-border-default">
            {shown.map((issue) => (
              <li
                key={issue.id}
                className={cn(
                  'flex flex-wrap items-center gap-x-300 pe-400',
                  issue.id === selected.id && 'bg-surface-selected',
                )}
              >
                <button
                  type="button"
                  aria-pressed={issue.id === selected.id}
                  onClick={() => setSelectedId(issue.id)}
                  className="flex min-w-0 flex-1 basis-80 items-start gap-300 px-400 py-300 text-start -outline-offset-2"
                >
                  <span className="w-24 shrink-0">
                    <SeverityBadge severity={issue.severity} />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-body-strong">{issue.where}</span>
                    <span className="block text-text-secondary">{issue.detail}</span>
                  </span>
                </button>
                <PreviewLink
                  {...issue.target}
                  className={cn(
                    LINK,
                    HIT,
                    'inline-flex shrink-0 items-center gap-100 max-md:basis-full max-md:ps-400',
                  )}
                >
                  {issue.action}
                  <span className="sr-only">: {issue.where}</span>
                  <Icon name="chevron-right" />
                </PreviewLink>
              </li>
            ))}
          </ul>
          <section
            aria-labelledby="checks-heading"
            className="border-t border-border-default p-400"
          >
            <h2 id="checks-heading" className="pb-200 text-heading-sm">
              What was checked
            </h2>
            <CheckList
              failing={Object.fromEntries(
                CHECKS.map((check) => [
                  check.name,
                  ISSUES.filter((issue) => issue.rule === check.name),
                ]),
              )}
            />
          </section>
        </>
      )}
    </Screen>
  );
}

function CheckList({ failing }: { failing: Record<string, IssueFixture[]> }) {
  return (
    <ul className="divide-y divide-border-default border border-border-default">
      {CHECKS.map((check) => {
        const issues = failing[check.name] ?? [];
        const isError = issues.some((issue) => issue.severity === 'Error');
        const look =
          issues.length === 0
            ? { icon: 'check' as const, tone: 'text-status-success-fg', text: 'Passed' }
            : isError
              ? {
                  icon: 'error' as const,
                  tone: 'text-status-danger-fg',
                  text: `${issues.length} ${issues.length === 1 ? 'error' : 'errors'}`,
                }
              : {
                  icon: 'warning' as const,
                  tone: 'text-status-warning-fg',
                  text: `${issues.length} ${issues.length === 1 ? 'warning' : 'warnings'}`,
                };
        return (
          <li key={check.name} className="flex items-center gap-300 px-300 py-200">
            <Icon name={look.icon} className={look.tone} />
            <span className="min-w-0 flex-1">
              <span className="block">{check.name}</span>
              <span className="block text-caption text-text-tertiary">{check.explains}</span>
            </span>
            <span className={cn('shrink-0 text-mono', look.tone)}>{look.text}</span>
          </li>
        );
      })}
    </ul>
  );
}

function IssueDetails({ issue }: { issue: IssueFixture }) {
  return (
    <>
      <InspectorSection title="Issue">
        <Facts
          items={[
            ['Severity', <SeverityBadge key="severity" severity={issue.severity} />],
            ['Check', issue.rule],
            ['Where', issue.where],
          ]}
        />
      </InspectorSection>
      <InspectorSection title="What’s wrong">
        <p>{issue.detail}</p>
      </InspectorSection>
      <InspectorSection title="How to fix it">
        <p>{issue.fix}</p>
        <PreviewLink {...issue.target} className={cn(LINK, HIT, 'inline-flex items-center')}>
          {issue.action}
        </PreviewLink>
      </InspectorSection>
    </>
  );
}
