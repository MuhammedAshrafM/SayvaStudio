'use client';

import { useState } from 'react';
import { SyButton, SyMenu, SyMetric, SyStateBlock } from '@sayva/design-system';
import {
  assetById,
  COURSES,
  ISSUES,
  LANGUAGES,
  LESSONS,
  LOCALES,
  PROJECT_NAME,
  SIGNS,
  TRACE_ID,
  type LanguageFixture,
} from '../fixtures';
import { PreviewLink, usePreview } from '../preview-context';
import { AssetThumb } from '../ui/art';
import { cn } from '../ui/cn';
import { Icon } from '../ui/icons';
import {
  Banner,
  CheckRow,
  ConfirmDialog,
  EditButton,
  FormDrawer,
  HIT,
  Input,
  LINK,
  LoadingRows,
  MENU_AT_END,
  Panel,
  Select,
  StateBadge,
  Table,
  Td,
  Th,
  Tr,
} from '../ui/parts';
import { AssetPicker } from '../ui/pickers';
import { Screen } from '../ui/shell';
import { contentSidebar, ProjectSidebarContent } from '../ui/sidebars';

const PROJECT_CRUMB = { label: PROJECT_NAME, to: 'languages' };

export function Languages() {
  const { state, setState, closeOverlay, go, notBuilt } = usePreview();
  const newLanguage = (
    <EditButton doing="Creating a language" onClick={() => setState('new')}>
      New language
    </EditButton>
  );
  const listed = state === 'default' || state.startsWith('new');

  return (
    <Screen
      section="languages"
      crumbs={[PROJECT_CRUMB, { label: 'Languages' }]}
      title="Languages"
      meta={listed ? `${LANGUAGES.length} sign languages` : undefined}
      description="Each sign language has its own vocabulary and courses, and becomes its own pack. Assets are shared by all of them."
      actions={state === 'empty' || state === 'error' ? null : newLanguage}
      sidebar={
        listed
          ? { label: 'Project', content: <ProjectSidebarContent current="languages" /> }
          : undefined
      }
      flush
    >
      {state === 'loading' ? (
        <LoadingRows label="Loading languages" rows={3} />
      ) : state === 'error' ? (
        <SyStateBlock
          state="error"
          heading="Can't read the languages"
          description="Studio couldn't read this project's file."
          traceId={TRACE_ID}
          action={{ label: 'Retry', onAction: () => setState('default') }}
        />
      ) : state === 'empty' ? (
        <SyStateBlock
          state="first-run"
          heading="No languages yet"
          description="Add the first sign language to start on its vocabulary and courses."
          action={{ label: 'New language', onAction: () => setState('new'), tone: 'primary' }}
        />
      ) : (
        <Table label="Sign languages">
          <thead>
            <tr>
              <Th>Name</Th>
              <Th className="w-28">State</Th>
              <Th className="w-20 @max-xl:hidden">Code</Th>
              <Th className="w-36 @max-4xl:hidden">Locales</Th>
              <Th className="w-20 @max-xl:hidden">Courses</Th>
              <Th className="w-16 @max-xl:hidden">Signs</Th>
              <Th className="w-24 @max-xl:hidden">Last pack</Th>
              <Th className="w-24 @max-4xl:hidden">Updated</Th>
              <Th className="w-16">
                <span className="sr-only">Actions</span>
              </Th>
            </tr>
          </thead>
          <tbody>
            {LANGUAGES.map((language) => (
              <Tr key={language.id}>
                <Td>
                  <PreviewLink
                    to="language"
                    lang={language.id}
                    state={language.state === 'Archived' ? 'archived' : undefined}
                    className={cn(
                      LINK,
                      HIT,
                      'inline-flex max-w-full items-center text-body-strong',
                    )}
                  >
                    <span className="truncate">{language.name}</span>
                  </PreviewLink>
                </Td>
                <Td>
                  <StateBadge state={language.state} />
                </Td>
                <Td className="text-mono text-text-secondary @max-xl:hidden">{language.code}</Td>
                <Td className="truncate text-mono text-text-secondary @max-4xl:hidden">
                  {language.locales.join(', ')}
                </Td>
                <Td className="text-mono text-text-secondary @max-xl:hidden">{language.courses}</Td>
                <Td className="text-mono text-text-secondary @max-xl:hidden">{language.signs}</Td>
                <Td className="text-mono text-text-secondary @max-xl:hidden">
                  {language.pack ?? 'none'}
                </Td>
                <Td className="text-mono text-text-secondary @max-4xl:hidden">
                  {language.updated}
                </Td>
                <Td className="text-end">
                  <LanguageMenu
                    language={language}
                    onSettings={() => go('language/settings', { lang: language.id })}
                    onRestore={() => notBuilt('Restoring a language')}
                  />
                </Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      )}
      {state.startsWith('new') ? (
        <NewLanguage
          taken={state === 'new-invalid'}
          onClose={closeOverlay}
          onCreate={() => notBuilt('Creating a language')}
        />
      ) : null}
    </Screen>
  );
}

function LanguageMenu({
  language,
  onSettings,
  onRestore,
}: {
  language: LanguageFixture;
  onSettings: () => void;
  onRestore: () => void;
}) {
  return (
    <SyMenu
      triggerLabel={`Actions for ${language.name}`}
      triggerIcon={<Icon name="more" />}
      className={MENU_AT_END}
      groups={[
        {
          id: 'language',
          items:
            language.state === 'Archived'
              ? [{ id: 'restore', label: 'Restore', onSelect: onRestore }]
              : [{ id: 'settings', label: 'Language settings', onSelect: onSettings }],
        },
      ]}
    />
  );
}

const LOCALE_OPTIONS = LOCALES.map(({ code, name }) => ({
  value: code,
  label: `${code} — ${name}`,
}));

function NewLanguage({
  taken,
  onClose,
  onCreate,
}: {
  taken: boolean;
  onClose: () => void;
  onCreate: () => void;
}) {
  const [name, setName] = useState(taken ? 'Arabic Sign Language (Egypt)' : '');
  const [code, setCode] = useState(taken ? 'arsl' : '');
  const [base, setBase] = useState('en-US');
  const [others, setOthers] = useState<string[]>([]);
  const [tried, setTried] = useState(taken);
  const codeTaken = LANGUAGES.some((language) => language.code === code.trim().toLowerCase());

  return (
    <FormDrawer
      title="New language"
      confirmLabel="Create language"
      onClose={onClose}
      onConfirm={() => {
        setTried(true);
        if (name.trim() && code.trim() && !codeTaken) onCreate();
      }}
    >
      <Input
        label="Name"
        required
        value={name}
        onChange={setName}
        invalid={tried && !name.trim() ? 'Give the language a name.' : undefined}
      />
      <Input
        label="Code"
        variant="mono"
        required
        value={code}
        onChange={setCode}
        invalid={
          !tried
            ? undefined
            : !code.trim()
              ? 'Give the language a code.'
              : codeTaken
                ? `Another language in this project already uses “${code.trim()}”.`
                : undefined
        }
        helper="A short name that is unique in this project, such as arsl. It goes into every pack."
      />
      <Select
        label="Base locale"
        value={base}
        options={LOCALE_OPTIONS}
        onChange={(next) => {
          setBase(next);
          setOthers((previous) => previous.filter((locale) => locale !== next));
        }}
        helper="Every text must exist in this locale. Learners see it when a translation is missing."
      />
      <fieldset>
        <legend className="text-caption">Other locales</legend>
        {LOCALES.filter((locale) => locale.code !== base).map((locale) => (
          <CheckRow
            key={locale.code}
            label={locale.name}
            detail={locale.code}
            checked={others.includes(locale.code)}
            onChange={(checked) =>
              setOthers((previous) =>
                checked
                  ? [...previous, locale.code]
                  : previous.filter((code) => code !== locale.code),
              )
            }
          />
        ))}
      </fieldset>
    </FormDrawer>
  );
}

export function LanguageOverview() {
  const { state, language, go, hasContent, notBuilt } = usePreview();
  const archived = state === 'archived' || language.state === 'Archived';
  const empty = !archived && (state === 'empty' || !hasContent);
  const errors = ISSUES.filter((issue) => issue.severity === 'Error');
  const drafts = SIGNS.filter((sign) => sign.state === 'Draft').length;
  const active = SIGNS.filter((sign) => sign.state === 'Active').length;
  const published = LESSONS.filter((lesson) => lesson.state === 'Published').length;

  return (
    <Screen
      section="content"
      crumbs={[PROJECT_CRUMB, { label: language.name }]}
      title={language.name}
      badge={<StateBadge state={archived ? 'Archived' : language.state} />}
      meta={`${language.code} · ${language.locales.join(', ')}`}
      sidebar={contentSidebar('overview', !empty && !archived, language.code)}
    >
      {state === 'loading' ? (
        <LoadingRows label="Loading the language" />
      ) : archived ? (
        <Banner
          tone="info"
          action={
            <EditButton
              doing="Restoring a language"
              variant="secondary"
              onClick={() => notBuilt('Restoring a language')}
            >
              Restore
            </EditButton>
          }
        >
          This language is archived. Restore it to work on its content or build a pack.
        </Banner>
      ) : empty ? (
        <div className="flex max-w-3xl flex-col gap-400">
          <p className="text-text-secondary">
            Nothing here yet. A good order is signs first, then the lessons that teach them.
          </p>
          <ol className="divide-y divide-border-default border border-border-default">
            {[
              {
                title: 'Add signs',
                text: 'The vocabulary every lesson draws on.',
                to: 'vocabulary',
              },
              {
                title: 'Create a course',
                text: 'Courses hold categories, and categories hold lessons.',
                to: 'courses',
              },
              {
                title: 'Build a pack',
                text: 'The file Sayva Mobile reads. It needs one published lesson.',
                to: 'packs',
              },
            ].map((step, index) => (
              <li key={step.to} className="flex items-center gap-400 px-400 py-300">
                <span aria-hidden="true" className="text-heading-md text-text-tertiary">
                  {index + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <h2 className="text-body-strong">{step.title}</h2>
                  <p className="text-text-secondary">{step.text}</p>
                </div>
                <SyButton variant="secondary" onClick={() => go(step.to)}>
                  {/* SyButton drops an aria-label on a text button. */}
                  <span>
                    Open<span className="sr-only">: {step.title}</span>
                  </span>
                </SyButton>
              </li>
            ))}
          </ol>
        </div>
      ) : (
        <div className="flex max-w-6xl flex-col gap-600">
          <Banner
            tone="danger"
            action={
              <PreviewLink to="validation" className={cn(LINK, HIT, 'inline-flex items-center')}>
                Open validation
              </PreviewLink>
            }
          >
            {errors.length} errors stop the next pack from being built.
          </Banner>

          <div className="grid divide-border-default border border-border-default max-md:divide-y md:grid-cols-3 md:divide-x">
            <SyMetric
              label="Signs ready to teach"
              figure={active}
              denominator={`of ${SIGNS.length} signs · ${drafts} drafts`}
              bar={{ fraction: active / SIGNS.length }}
              onOpen={() => go('vocabulary')}
            />
            <SyMetric
              label="Lessons published"
              figure={published}
              denominator={`of ${LESSONS.length} lessons`}
              bar={{ fraction: published / LESSONS.length }}
              onOpen={() => go('courses')}
            />
            <SyMetric
              label="Latest pack"
              figure={language.pack ?? 'None'}
              denominator="built Dec 12, 2026"
              onOpen={() => go('packs')}
            />
          </div>

          <div className="grid gap-400 lg:grid-cols-2">
            <Panel title="Fix next" note={`${errors.length} errors`} noteTone="danger" flush>
              <ul className="divide-y divide-border-default">
                {errors.map((issue) => (
                  <li key={issue.id} className="flex items-center gap-300 px-300 py-200">
                    <div className="min-w-0 flex-1">
                      <p className="text-body-strong">{issue.where}</p>
                      <p className="text-text-secondary">{issue.detail}</p>
                    </div>
                    <PreviewLink
                      {...issue.target}
                      aria-label={`${issue.action}: ${issue.where}`}
                      className={cn(LINK, HIT, 'inline-flex shrink-0 items-center')}
                    >
                      Open
                    </PreviewLink>
                  </li>
                ))}
              </ul>
            </Panel>
            <Panel title="Recently changed" flush>
              <ul className="divide-y divide-border-default">
                {[
                  ...LESSONS.slice(0, 2).map((lesson) => ({
                    type: 'Lesson',
                    to: 'lesson',
                    id: lesson.id,
                    name: lesson.title.en,
                    when: lesson.updated,
                  })),
                  ...SIGNS.slice(0, 3).map((sign) => ({
                    type: 'Sign',
                    to: 'vocabulary/sign',
                    id: sign.id,
                    name: sign.name.en,
                    when: sign.updated,
                  })),
                ].map((item) => (
                  <li key={`${item.type}-${item.id}`}>
                    <PreviewLink
                      to={item.to}
                      id={item.id}
                      className="flex min-h-[var(--row-relaxed)] items-center gap-300 px-300 -outline-offset-2 hover:bg-surface-subtle max-md:min-h-[var(--hit-touch)]"
                    >
                      <span className="w-14 shrink-0 text-mono text-text-tertiary">
                        {item.type}
                      </span>
                      <span className="min-w-0 flex-1 truncate">{item.name}</span>
                      <span className="text-mono text-text-tertiary">{item.when}</span>
                    </PreviewLink>
                  </li>
                ))}
              </ul>
            </Panel>
          </div>

          <Panel title="Courses" note={`${COURSES.length}`} flush>
            <ul className="divide-y divide-border-default">
              {COURSES.map((course) => (
                <li key={course.id}>
                  <PreviewLink
                    to="courses/course"
                    id={course.id}
                    className="flex min-h-[var(--row-relaxed)] items-center gap-300 px-300 -outline-offset-2 hover:bg-surface-subtle max-md:min-h-[var(--hit-touch)]"
                  >
                    <span className="min-w-0 flex-1 truncate">{course.title.en}</span>
                    <StateBadge state={course.state} />
                  </PreviewLink>
                </li>
              ))}
            </ul>
          </Panel>
        </div>
      )}
    </Screen>
  );
}

export function LanguageSettings() {
  const { state, setState, closeOverlay, language, hasContent, notBuilt, canEdit } = usePreview();
  const [name, setName] = useState(language.name);
  const [code, setCode] = useState(language.code);
  const [locales, setLocales] = useState(language.locales);
  const [cover, setCover] = useState<string | null>(hasContent ? 'cover' : null);
  const [choosing, setChoosing] = useState(false);
  const shownName = state === 'invalid' && name === language.name ? '' : name;
  const coverAsset = assetById(cover);

  return (
    <Screen
      section="content"
      crumbs={[
        PROJECT_CRUMB,
        { label: language.name, to: 'language' },
        { label: 'Language settings' },
      ]}
      title="Language settings"
      sidebar={contentSidebar('settings', hasContent, language.code)}
      actions={
        <EditButton
          doing="Saving changes"
          onClick={() => (shownName.trim() ? notBuilt('Saving a language') : setState('invalid'))}
        >
          Save changes
        </EditButton>
      }
    >
      <div className="flex max-w-3xl flex-col gap-400">
        <Panel title="Identity">
          <div className="grid gap-400 md:grid-cols-2">
            <Input
              label="Name"
              required
              value={shownName}
              onChange={(next) => {
                setName(next);
                if (state === 'invalid') closeOverlay();
              }}
              invalid={shownName.trim() ? undefined : 'Give the language a name.'}
            />
            <Input
              label="Code"
              variant="mono"
              required
              value={code}
              onChange={setCode}
              invalid={code.trim() ? undefined : 'Give the language a code.'}
              helper="Unique in this project. It goes into every pack."
            />
          </div>
        </Panel>

        <Panel title="Locales" note={`base ${language.locales[0]}`}>
          <p className="text-text-secondary">
            Titles, notes and questions can be written in each of these. A missing translation is a
            warning, never an error.
          </p>
          <div className="mt-200 grid md:grid-cols-2">
            {LOCALES.map((locale) => {
              const base = locale.code === language.locales[0];
              return (
                <CheckRow
                  key={locale.code}
                  label={locale.name}
                  detail={base ? `${locale.code} · base locale, always on` : locale.code}
                  checked={locales.includes(locale.code)}
                  disabled={base || !canEdit}
                  onChange={(checked) =>
                    setLocales((previous) =>
                      checked
                        ? [...previous, locale.code]
                        : previous.filter((code) => code !== locale.code),
                    )
                  }
                />
              );
            })}
          </div>
        </Panel>

        <Panel
          title="Cover image"
          note={coverAsset ? coverAsset.file : 'none'}
          actions={
            <EditButton
              doing="Choosing a cover"
              variant="secondary"
              size="sm"
              onClick={() => setChoosing(true)}
            >
              {coverAsset ? 'Change' : 'Choose from assets'}
            </EditButton>
          }
        >
          {coverAsset ? (
            <AssetThumb asset={coverAsset} className="h-36 w-60 max-w-full" />
          ) : (
            <p className="text-text-secondary">
              Sayva Mobile shows this image beside the language.
            </p>
          )}
        </Panel>

        <Panel title="Archive or delete" flush>
          <div className="divide-y divide-border-default">
            <div className="flex flex-wrap items-center gap-300 p-300">
              <p className="min-w-0 flex-1 basis-64 text-text-secondary">
                Archiving hides the language and stops new packs. You can restore it at any time.
              </p>
              <EditButton
                doing="Archiving a language"
                variant="secondary"
                onClick={() => setState('archive')}
              >
                Archive language
              </EditButton>
            </div>
            <div className="flex flex-wrap items-center gap-300 p-300">
              <p className="min-w-0 flex-1 basis-64 text-text-secondary">
                Deleting removes the language with its signs and courses. It can’t be undone.
              </p>
              <EditButton
                doing="Deleting a language"
                variant="danger"
                onClick={() => setState('delete')}
              >
                Delete language
              </EditButton>
            </div>
          </div>
        </Panel>
      </div>

      {choosing ? (
        <AssetPicker
          title="Choose a cover image"
          type="Image"
          initial={cover}
          onClose={() => setChoosing(false)}
          onChoose={(id) => {
            setCover(id);
            setChoosing(false);
          }}
        />
      ) : null}
      {state === 'archive' ? (
        <ConfirmDialog
          title="Archive this language?"
          confirm={{
            label: 'Archive language',
            onSelect: () => notBuilt('Archiving a language'),
          }}
          onCancel={closeOverlay}
        >
          {language.name} moves out of the way and can’t be built into a pack until you restore it.
          Packs you already built keep working.
        </ConfirmDialog>
      ) : null}
      {state === 'delete' ? (
        <ConfirmDialog
          variant="destructive"
          title="Delete this language?"
          confirm={{ label: 'Delete language', onSelect: () => notBuilt('Deleting a language') }}
          onCancel={closeOverlay}
        >
          This permanently deletes {language.name} with its {language.signs} signs and{' '}
          {language.courses} courses. Assets stay in the project library. It can’t be undone.
        </ConfirmDialog>
      ) : null}
    </Screen>
  );
}
