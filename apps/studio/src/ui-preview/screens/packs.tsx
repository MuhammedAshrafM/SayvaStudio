'use client';

import { useState } from 'react';
import { SyButton, SyStateBlock } from '@sayva/design-system';
import { ISSUES, PACKS, TRACE_ID } from '../fixtures';
import { PreviewLink, usePreview } from '../preview-context';
import { cn } from '../ui/cn';
import {
  Banner,
  EditButton,
  Facts,
  HIT,
  InspectorSection,
  LINK,
  Panel,
  Progress,
  StepList,
  Table,
  Td,
  Th,
  Tr,
  type StepState,
} from '../ui/parts';
import { Screen } from '../ui/shell';

const STEPS = [
  'Check the language',
  'Collect published courses and lessons',
  'Copy the assets they use',
  'Write the manifest',
  'Seal the pack',
];

const steps = (states: StepState[]) =>
  STEPS.map((label, index) => ({ label, state: states[index] ?? ('waiting' as const) }));

/** What the next version holds, from the Pack Specification's rules. */
const CONTENTS: { what: string; count: number; note: string }[] = [
  { what: 'Courses', count: 1, note: '1 draft and 1 hidden stay out' },
  { what: 'Lessons', count: 3, note: 'Published lessons in published courses' },
  { what: 'Signs', count: 8, note: 'Only the ones those lessons use' },
  { what: 'Assets', count: 9, note: 'Those in use, and the cover image' },
  { what: 'Locales', count: 2, note: 'en-US and ar-SA' },
];

export function PackBuilder() {
  const { state, setState, language, hasContent, go, notify } = usePreview();
  const errors = ISSUES.filter((issue) => issue.severity === 'Error');
  const empty = state === 'empty' || !hasContent;
  const first = !hasContent;
  const building = state === 'building';
  const showsNext = state === 'default' || state === 'ready' || (empty && !first);

  const build = () => {
    notify('Building isn’t built yet, so no file was written. This shows how it would look.');
    setState('building');
  };

  return (
    <Screen
      section="packs"
      crumbs={[{ label: language.name, to: 'language' }, { label: 'Packs' }]}
      title="Packs"
      meta={empty ? undefined : `latest ${PACKS[0]!.version}`}
      description="A pack is the file Sayva Mobile reads. Building one never changes your content."
    >
      <div className="flex max-w-4xl flex-col gap-400">
        {first ? (
          <SyStateBlock
            state="first-run"
            heading="Nothing to build yet"
            description="A pack needs at least one published lesson. Start with signs, then a course."
            action={{ label: 'Go to the language overview', onAction: () => go('language') }}
          />
        ) : null}

        {building || state === 'failed' || state === 'built' ? (
          <Panel
            title={
              building
                ? 'Building version 1.4.1'
                : state === 'built'
                  ? 'Version 1.4.1'
                  : 'Version 1.4.1 was not built'
            }
            note={building ? '3 of 5 steps' : undefined}
            flush
            actions={
              building ? (
                <>
                  <SyButton variant="ghost" size="sm" onClick={() => setState('built')}>
                    See a finished build
                  </SyButton>
                  <SyButton variant="ghost" size="sm" onClick={() => setState('failed')}>
                    See a failed build
                  </SyButton>
                </>
              ) : null
            }
          >
            {building ? (
              <div className="p-300">
                <Progress label="Build progress" value={0.5} />
              </div>
            ) : null}
            {state === 'built' ? (
              <div className="p-300">
                <Banner tone="success">
                  Version 1.4.1 is ready: 3 lessons, 8 signs and 9 assets.
                </Banner>
              </div>
            ) : null}
            {state === 'failed' ? (
              <SyStateBlock
                state="error"
                size="panel"
                headingLevel={3}
                heading="Can't write the pack"
                description="There isn’t enough free space on this disk. No file was left behind, and version 1.4.0 is untouched."
                traceId={TRACE_ID}
                action={{ label: 'Retry', onAction: build }}
              />
            ) : null}
            <div className="border-t border-border-default">
              <StepList
                steps={steps(
                  building
                    ? ['done', 'done', 'current']
                    : state === 'built'
                      ? ['done', 'done', 'done', 'done', 'done']
                      : ['done', 'done', 'done', 'done', 'failed'],
                )}
              />
            </div>
            {state === 'built' ? (
              <div className="flex flex-wrap gap-200 border-t border-border-default p-300">
                <SyButton onClick={() => go('packs/pack')}>Open pack</SyButton>
                <SyButton variant="secondary" onClick={() => setState('default')}>
                  Done
                </SyButton>
              </div>
            ) : null}
          </Panel>
        ) : null}

        {showsNext ? (
          <Panel
            title={empty ? 'First version' : 'Next version'}
            note={empty ? '1.0.0' : '1.4.1'}
            actions={
              <EditButton
                doing="Building a pack"
                blocked={
                  state === 'default' ? `Fix ${errors.length} errors before building.` : undefined
                }
                onClick={build}
              >
                Build pack
              </EditButton>
            }
          >
            <div className="flex flex-col gap-400">
              {state === 'default' ? (
                <Banner
                  tone="danger"
                  action={
                    <PreviewLink
                      to="validation"
                      className={cn(LINK, HIT, 'inline-flex items-center')}
                    >
                      Open validation
                    </PreviewLink>
                  }
                >
                  {errors.length} errors stop this version from being built. 2 warnings don’t.
                </Banner>
              ) : (
                <Banner tone="success">
                  Everything passed. 2 warnings are about missing translations.
                </Banner>
              )}
              <div className="grid gap-600 md:grid-cols-2">
                <div className="flex flex-col gap-200">
                  <h3 className="text-heading-sm">What goes in</h3>
                  <dl className="divide-y divide-border-default border-y border-border-default">
                    {CONTENTS.map((item) => (
                      <div key={item.what} className="flex items-baseline gap-300 py-200">
                        <dt className="w-16 shrink-0">{item.what}</dt>
                        <dd className="flex min-w-0 flex-1 items-baseline gap-300">
                          <span className="w-600 text-body-strong">{item.count}</span>
                          <span className="min-w-0 text-caption text-text-tertiary">
                            {item.note}
                          </span>
                        </dd>
                      </div>
                    ))}
                  </dl>
                </div>
                <div className="flex flex-col gap-200">
                  <h3 className="text-heading-sm">Why this version number</h3>
                  <p className="text-text-secondary">
                    {empty
                      ? 'This is the first pack for this language.'
                      : 'Two lessons were edited since 1.4.0, and none were added or removed. Edits raise the last number.'}
                  </p>
                  <ul className="flex flex-col gap-100 text-caption text-text-tertiary">
                    <li>First number: the pack format changed</li>
                    <li>Middle number: a course or lesson was added, removed or hidden</li>
                    <li>Last number: existing content was edited</li>
                  </ul>
                </div>
              </div>
            </div>
          </Panel>
        ) : null}

        {empty ? null : (
          <Panel title="Earlier packs" note={String(PACKS.length)} flush>
            <Table label="Earlier packs">
              <thead>
                <tr>
                  <Th className="w-28">Version</Th>
                  <Th>Why</Th>
                  <Th className="w-32">Built</Th>
                </tr>
              </thead>
              <tbody>
                {PACKS.map((pack) => (
                  <Tr key={pack.version}>
                    <Td>
                      {pack.current ? (
                        <PreviewLink
                          to="packs/pack"
                          className={cn(LINK, HIT, 'inline-flex items-center text-body-strong')}
                        >
                          {pack.version}
                        </PreviewLink>
                      ) : (
                        pack.version
                      )}
                    </Td>
                    <Td className="truncate">{pack.why}</Td>
                    <Td className="text-mono text-text-secondary">{pack.built}</Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
          </Panel>
        )}
      </div>
    </Screen>
  );
}

const PACK_FILES: [string, string, string][] = [
  ['manifest.json', 'Version, locales and checksums', '2 KB'],
  ['content.json', 'Courses, categories, lessons and quizzes', '18 KB'],
  ['vocabulary.json', 'The signs those lessons use', '7 KB'],
  ['assets/', '9 images and audio files', '3.1 MB'],
];

export function PackDetails() {
  const { language } = usePreview();
  const [locale, setLocale] = useState('en-US');
  return (
    <Screen
      section="packs"
      crumbs={[
        { label: language.name, to: 'language' },
        { label: 'Packs', to: 'packs' },
        { label: '1.4.0' },
      ]}
      title="Pack 1.4.0"
      meta="built Dec 12, 2026"
      description="A pack never changes after it is built. To change something, edit the content and build again."
      inspector={{
        title: 'Manifest',
        body: (
          <>
            <InspectorSection title="Version">
              <Facts
                items={[
                  ['Pack', '1.4.0'],
                  ['Format', '1'],
                  ['Built', 'Dec 12, 2026'],
                ]}
              />
            </InspectorSection>
            <InspectorSection title="Language">
              <Facts
                items={[
                  [
                    'Code',
                    <span key="code" className="text-mono">
                      {language.code}
                    </span>,
                  ],
                  ['Base', 'en-US'],
                  ['Also', 'ar-SA'],
                ]}
              />
            </InspectorSection>
            <InspectorSection title="Integrity">
              <Facts
                items={[
                  [
                    'Checksum',
                    <span key="sum" className="text-mono">
                      3ac7…f20e
                    </span>,
                  ],
                  ['Files', '11 checked'],
                ]}
              />
            </InspectorSection>
          </>
        ),
      }}
    >
      <div className="flex max-w-4xl flex-col gap-400">
        <Panel title="Files" note="3.1 MB" flush>
          <Table label="Files in the pack">
            <thead>
              <tr>
                <Th className="w-40">Name</Th>
                <Th>What it holds</Th>
                <Th className="w-24">Size</Th>
              </tr>
            </thead>
            <tbody>
              {PACK_FILES.map(([name, holds, size]) => (
                <Tr key={name}>
                  <Td className="text-mono text-text-secondary">{name}</Td>
                  <Td>{holds}</Td>
                  <Td className="text-mono text-text-secondary">{size}</Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        </Panel>
        <Panel
          title="Lessons in this pack"
          note="3"
          flush
          actions={
            <label className="flex items-center gap-200">
              <span className="text-text-tertiary">Titles in</span>
              <select
                value={locale}
                onChange={(event) => setLocale(event.target.value)}
                className={cn('rounded-sm border border-border-strong px-200', HIT)}
              >
                <option>en-US</option>
                <option>ar-SA</option>
              </select>
            </label>
          }
        >
          <ul className="divide-y divide-border-default">
            {[
              ['Saying hello', 'إلقاء التحية', 'Greetings'],
              ['Good morning, good night', 'صباح الخير، تصبح على خير', 'Greetings'],
              ['Please and thank you', '', 'Courtesy'],
            ].map(([en, ar, category]) => (
              <li key={en} className="flex min-h-[var(--row-relaxed)] items-center gap-300 px-300">
                <span className="min-w-0 flex-1 truncate">
                  {locale === 'ar-SA' && ar ? <bdi lang="ar">{ar}</bdi> : en}
                </span>
                {locale === 'ar-SA' && !ar ? (
                  <span className="text-mono text-status-warning-fg">shown in en-US</span>
                ) : null}
                <span className="text-text-tertiary">{category}</span>
              </li>
            ))}
          </ul>
        </Panel>
      </div>
    </Screen>
  );
}
