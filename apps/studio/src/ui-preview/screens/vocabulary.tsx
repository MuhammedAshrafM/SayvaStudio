'use client';

import { useState, type ReactNode } from 'react';
import { SyButton, SyMenu, SyStateBlock } from '@sayva/design-system';
import {
  assetById,
  lessonsUsingSign,
  signById,
  SIGNS,
  TRACE_ID,
  type SignFixture,
} from '../fixtures';
import { PreviewLink, usePreview } from '../preview-context';
import { AssetThumb } from '../ui/art';
import { cn } from '../ui/cn';
import { Icon } from '../ui/icons';
import {
  Banner,
  ConfirmDialog,
  EditButton,
  EntityLink,
  Facts,
  FilterChip,
  FormDrawer,
  HIT,
  Input,
  InspectorSection,
  LINK,
  LoadingRows,
  LocalizedField,
  MENU_AT_END,
  menuItem,
  Panel,
  SearchInput,
  Segmented,
  StateBadge,
  Table,
  Td,
  Th,
  Tr,
} from '../ui/parts';
import { AssetPicker } from '../ui/pickers';
import { Screen } from '../ui/shell';
import { contentSidebar, signSidebar } from '../ui/sidebars';

const STATES = ['Draft', 'Active', 'Deprecated'] as const;

/** What would show up in validation because of this sign. */
function gapsIn(sign: SignFixture): { level: 'BLOCK' | 'WARN'; text: string }[] {
  const gaps: { level: 'BLOCK' | 'WARN'; text: string }[] = [];
  const teaching = lessonsUsingSign(sign.id).filter((lesson) => lesson.state === 'Published');
  if (sign.state !== 'Active' && teaching.length > 0) {
    gaps.push({
      level: 'BLOCK',
      text: 'A published lesson teaches this sign, but it isn’t active.',
    });
  }
  if (!sign.name.ar) gaps.push({ level: 'WARN', text: 'No ar-SA display name.' });
  return gaps;
}

export function Vocabulary() {
  const { state, setState, closeOverlay, go, language, hasContent, notBuilt } = usePreview();
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('all');
  const [asset, setAsset] = useState('all');
  const [grouped, setGrouped] = useState(false);
  const [dense, setDense] = useState<'default' | 'relaxed'>('default');
  const [closedGroups, setClosedGroups] = useState<string[]>([]);
  const [selectedId, setSelectedId] = useState(SIGNS[0]!.id);

  const empty = state === 'empty' || !hasContent;
  const bare = empty || state === 'loading' || state === 'error';
  const search = state === 'no-matches' && !query ? 'airport' : query;
  const shown = SIGNS.filter(
    (sign) =>
      (status === 'all' || sign.state === status) &&
      (asset === 'all' || (asset === 'with') === (sign.asset !== null)) &&
      [sign.name.en, sign.name.ar ?? '', sign.label].some((field) =>
        field.toLowerCase().includes(search.trim().toLowerCase()),
      ),
  );
  const isGrouped = grouped || state === 'grouped';
  const selected =
    (state === 'delete-blocked' ? signById('peace') : signById(selectedId)) ?? SIGNS[0]!;

  const clear = () => {
    setQuery('');
    setStatus('all');
    setAsset('all');
    if (state === 'no-matches') closeOverlay();
  };

  const row = (sign: SignFixture) => (
    <SignRow
      key={sign.id}
      sign={sign}
      relaxed={dense === 'relaxed'}
      selected={sign.id === selected.id}
      onSelect={() => setSelectedId(sign.id)}
      onDelete={() => {
        setSelectedId(sign.id);
        if (lessonsUsingSign(sign.id).length > 0) setState('delete-blocked');
        else notBuilt('Deleting a sign');
      }}
    />
  );

  return (
    <Screen
      section="content"
      crumbs={[{ label: language.name, to: 'language' }, { label: 'Vocabulary' }]}
      title="Vocabulary"
      meta={bare ? undefined : `${SIGNS.length} signs · ${shown.length} shown`}
      sidebar={contentSidebar('vocabulary', !empty, language.code)}
      actions={
        empty || state === 'error' ? null : (
          <EditButton doing="Creating a sign" onClick={() => setState('new')}>
            New sign
          </EditButton>
        )
      }
      toolbar={
        bare ? null : (
          <div className="flex flex-wrap items-center gap-200">
            <SearchInput
              label="Search signs"
              value={search}
              onChange={(next) => {
                setQuery(next);
                if (state === 'no-matches') closeOverlay();
              }}
            />
            <FilterChip
              label="State"
              value={status}
              onChange={setStatus}
              options={[
                { value: 'all', label: 'All' },
                ...STATES.map((value) => ({ value, label: value })),
              ]}
            />
            <FilterChip
              label="Reference asset"
              value={asset}
              onChange={setAsset}
              options={[
                { value: 'all', label: 'All' },
                { value: 'with', label: 'Chosen' },
                { value: 'without', label: 'Missing' },
              ]}
            />
            <FilterChip
              label="Group by"
              value={isGrouped ? 'state' : 'none'}
              onChange={(next) => {
                setGrouped(next === 'state');
                if (state === 'grouped') closeOverlay();
              }}
              options={[
                { value: 'none', label: 'Nothing' },
                { value: 'state', label: 'State' },
              ]}
            />
          </div>
        )
      }
      inspector={
        bare || shown.length === 0
          ? undefined
          : {
              title: selected.name.en,
              body: <SignSummary sign={selected} />,
              footer: (
                <SyButton
                  variant="secondary"
                  onClick={() => go('vocabulary/sign', { id: selected.id })}
                >
                  Open sign
                </SyButton>
              ),
            }
      }
      footer={
        bare ? null : (
          <>
            <span className="text-mono text-text-tertiary">
              {shown.length} of {SIGNS.length} signs
            </span>
            <span className="ms-auto flex items-center gap-200 max-md:hidden">
              <span className="text-text-tertiary">Density</span>
              <Segmented
                label="Density"
                value={dense}
                onChange={setDense}
                options={[
                  { value: 'default', label: 'Default' },
                  { value: 'relaxed', label: 'Relaxed' },
                ]}
              />
            </span>
          </>
        )
      }
      flush
    >
      {state === 'loading' ? (
        <LoadingRows label="Loading signs" rows={10} />
      ) : state === 'error' ? (
        <SyStateBlock
          state="error"
          heading="Can't read the vocabulary"
          description="Studio couldn't read this project's file."
          traceId={TRACE_ID}
          action={{ label: 'Retry', onAction: () => setState('default') }}
        />
      ) : empty ? (
        <SyStateBlock
          state="first-run"
          heading="No signs yet"
          description={`Add the first sign to ${language.name}. Lessons can only teach signs that are here.`}
          action={{ label: 'New sign', onAction: () => setState('new'), tone: 'primary' }}
        />
      ) : shown.length === 0 ? (
        <SyStateBlock
          state="filtered-empty"
          heading="No signs match"
          description="Try part of the name or the label, or clear the filters."
          action={{ label: 'Clear filters', onAction: clear }}
        />
      ) : (
        <Table label="Signs">
          <thead className="sticky top-0 z-1">
            <tr>
              <Th>Display name</Th>
              <Th className="w-48 @max-xl:hidden">Label</Th>
              <Th className="w-28">State</Th>
              <Th className="w-28 @max-4xl:hidden">Asset</Th>
              <Th className="w-20 @max-xl:hidden">Lessons</Th>
              <Th className="w-24 @max-4xl:hidden">Updated</Th>
              <Th className="w-16">
                <span className="sr-only">Actions</span>
              </Th>
            </tr>
          </thead>
          {isGrouped ? (
            STATES.map((group) => {
              const members = shown.filter((sign) => sign.state === group);
              if (members.length === 0) return null;
              const open = !closedGroups.includes(group);
              return (
                <tbody key={group}>
                  <tr className="border-b border-border-default bg-surface-subtle">
                    <th colSpan={3} scope="rowgroup" className="px-300 text-start">
                      <button
                        type="button"
                        aria-expanded={open}
                        onClick={() =>
                          setClosedGroups((previous) =>
                            open ? [...previous, group] : previous.filter((id) => id !== group),
                          )
                        }
                        className={cn('flex w-full items-center gap-200', HIT)}
                      >
                        <Icon name={open ? 'chevron-down' : 'chevron-right'} />
                        <span className="text-body-strong">{group}</span>
                        <span className="text-mono text-text-tertiary">{members.length} signs</span>
                      </button>
                    </th>
                    {/* These hide with the columns below them, so the row never runs wide. */}
                    <td colSpan={2} className="@max-xl:hidden" />
                    <td colSpan={2} className="@max-4xl:hidden" />
                  </tr>
                  {open ? members.map(row) : null}
                </tbody>
              );
            })
          ) : (
            <tbody>{shown.map(row)}</tbody>
          )}
        </Table>
      )}

      {state === 'new' || state === 'new-invalid' ? (
        <NewSign
          key={state}
          taken={state === 'new-invalid'}
          onClose={closeOverlay}
          onCreate={() => notBuilt('Creating a sign')}
        />
      ) : null}
      {state === 'delete-blocked' ? <SignInUse sign={selected} onClose={closeOverlay} /> : null}
    </Screen>
  );
}

function SignRow({
  sign,
  relaxed,
  selected,
  onSelect,
  onDelete,
}: {
  sign: SignFixture;
  relaxed: boolean;
  selected: boolean;
  onSelect: () => void;
  onDelete: () => void;
}) {
  const { go, notBuilt, canEdit } = usePreview();
  const uses = lessonsUsingSign(sign.id).length;
  const reason = canEdit ? null : 'Changing a sign needs a window at least 900px wide.';
  return (
    <Tr selected={selected} dense={!relaxed} onSelect={onSelect}>
      <Td>
        <PreviewLink
          to="vocabulary/sign"
          id={sign.id}
          state={sign.state === 'Draft' ? 'draft' : undefined}
          className={cn(HIT, 'flex items-center underline-offset-4 hover:underline')}
        >
          <span className="truncate">{sign.name.en}</span>
        </PreviewLink>
      </Td>
      <Td className="truncate text-mono text-text-secondary @max-xl:hidden">{sign.label}</Td>
      <Td>
        <StateBadge state={sign.state} />
      </Td>
      <Td className="@max-4xl:hidden">
        {sign.asset ? (
          <span className="flex items-center gap-200">
            <AssetThumb asset={assetById(sign.asset)} className="h-600 w-800 rounded-xs" />
            <span className="sr-only">Chosen</span>
          </span>
        ) : (
          <span className="text-mono text-text-tertiary">none</span>
        )}
      </Td>
      <Td className="text-mono text-text-secondary @max-xl:hidden">{uses}</Td>
      <Td className="text-mono text-text-secondary @max-4xl:hidden">{sign.updated}</Td>
      <Td className="text-end">
        <SyMenu
          triggerLabel={`Actions for ${sign.name.en}`}
          triggerIcon={<Icon name="more" />}
          className={MENU_AT_END}
          groups={[
            {
              id: 'sign',
              items: [
                {
                  id: 'open',
                  label: 'Open',
                  onSelect: () => go('vocabulary/sign', { id: sign.id }),
                },
                ...(sign.state === 'Active'
                  ? [
                      menuItem(
                        {
                          id: 'deprecate',
                          label: 'Deprecate',
                          onSelect: () => notBuilt('Deprecating a sign'),
                        },
                        reason,
                      ),
                    ]
                  : []),
              ],
            },
            {
              id: 'delete',
              items: [
                menuItem(
                  { id: 'delete', label: 'Delete', tone: 'destructive', onSelect: onDelete },
                  reason,
                ),
              ],
            },
          ]}
        />
      </Td>
    </Tr>
  );
}

function SignSummary({ sign }: { sign: SignFixture }) {
  const gaps = gapsIn(sign);
  const lessons = lessonsUsingSign(sign.id);
  return (
    <>
      <InspectorSection title="Sign">
        <Facts
          items={[
            ['State', <StateBadge key="state" state={sign.state} />],
            [
              'Label',
              <span key="label" className="text-mono">
                {sign.label}
              </span>,
            ],
            ['en-US', sign.name.en],
            [
              'ar-SA',
              sign.name.ar ? (
                <bdi key="ar" lang="ar">
                  {sign.name.ar}
                </bdi>
              ) : (
                <span key="ar" className="text-status-warning-fg">
                  Not translated
                </span>
              ),
            ],
          ]}
        />
      </InspectorSection>
      <InspectorSection title="Checks">
        <GapList gaps={gaps} />
      </InspectorSection>
      <InspectorSection title="Reference asset">
        {sign.asset ? (
          <AssetThumb asset={assetById(sign.asset)} className="h-32 w-full" />
        ) : (
          <p className="text-text-secondary">None chosen.</p>
        )}
      </InspectorSection>
      <InspectorSection title="Used in">
        <UsedIn lessons={lessons} />
      </InspectorSection>
    </>
  );
}

function GapList({ gaps }: { gaps: ReturnType<typeof gapsIn> }) {
  if (gaps.length === 0) return <p className="text-text-secondary">Nothing to fix.</p>;
  return (
    <ul className="flex flex-col gap-200">
      {gaps.map((gap) => (
        <li key={gap.text} className="flex gap-300">
          <span
            className={cn(
              'w-1200 shrink-0 text-mono',
              gap.level === 'BLOCK' ? 'text-status-danger-fg' : 'text-status-warning-fg',
            )}
          >
            {gap.level === 'BLOCK' ? 'Error' : 'Warning'}
          </span>
          <span className="min-w-0 flex-1">{gap.text}</span>
        </li>
      ))}
    </ul>
  );
}

function UsedIn({ lessons }: { lessons: ReturnType<typeof lessonsUsingSign> }) {
  if (lessons.length === 0) {
    return <p className="text-text-secondary">No lesson teaches this sign yet.</p>;
  }
  return (
    <ul className="flex flex-col gap-200">
      {lessons.map((lesson) => (
        <li key={lesson.id}>
          <EntityLink type="Lesson" name={lesson.title.en} to="lesson" id={lesson.id} />
        </li>
      ))}
    </ul>
  );
}

function SignInUse({ sign, onClose }: { sign: SignFixture; onClose: () => void }) {
  const { notBuilt } = usePreview();
  const lessons = lessonsUsingSign(sign.id);
  return (
    <ConfirmDialog
      title="This sign is in use"
      cancelLabel="Close"
      confirm={{ label: 'Deprecate instead', onSelect: () => notBuilt('Deprecating a sign') }}
      onCancel={onClose}
    >
      <p>
        “{sign.name.en}” can’t be deleted while a lesson uses it. You can take it out of these
        lessons, or deprecate it so no new lesson picks it up.
      </p>
      <ul className="mt-200 list-disc ps-400">
        {lessons.map((lesson) => (
          <li key={lesson.id}>{lesson.title.en}</li>
        ))}
      </ul>
    </ConfirmDialog>
  );
}

function NewSign({
  taken,
  onClose,
  onCreate,
}: {
  taken: boolean;
  onClose: () => void;
  onCreate: () => void;
}) {
  const [label, setLabel] = useState(taken ? 'SHUKRAN' : '');
  const [name, setName] = useState({ en: taken ? 'Thanks a lot' : '', ar: '' });
  const [tried, setTried] = useState(taken);
  const existing = SIGNS.find((sign) => sign.label === label.trim().toUpperCase());

  return (
    <FormDrawer
      title="New sign"
      wide
      confirmLabel="Create sign"
      onClose={onClose}
      onConfirm={() => {
        setTried(true);
        if (label.trim() && name.en.trim() && !existing) onCreate();
      }}
    >
      <LocalizedField
        label="Display name"
        required
        value={name}
        onChange={(next) => setName({ en: next.en, ar: next.ar ?? '' })}
        invalid={tried && !name.en.trim() ? 'Give the sign a display name.' : undefined}
      />
      <Input
        label="Label"
        variant="mono"
        required
        value={label}
        onChange={setLabel}
        invalid={
          !tried
            ? undefined
            : !label.trim()
              ? 'Give the sign a label.'
              : existing
                ? `“${existing.name.en}” already uses this label.`
                : undefined
        }
        helper="A stable key, unique in this language, that links the sign to recognition models. Changing it later can break that link."
      />
      <p className="text-text-secondary">
        New signs start as drafts. Add a description and a reference asset next, then make the sign
        active so lessons can teach it.
      </p>
    </FormDrawer>
  );
}

export function SignEditor() {
  const { state, id } = usePreview();
  const fallback = state === 'draft' ? 'night' : 'peace';
  const requested = signById(id);
  const sign =
    (state === 'draft' && requested?.state !== 'Draft' ? null : requested) ?? signById(fallback)!;
  return <SignForm key={sign.id} sign={sign} />;
}

function SignForm({ sign }: { sign: SignFixture }) {
  const { state, setState, closeOverlay, language, notBuilt } = usePreview();
  const [name, setName] = useState(sign.name);
  const [description, setDescription] = useState(sign.description);
  const [label, setLabel] = useState(sign.label);
  const [assetId, setAssetId] = useState(sign.asset);
  const [saved, setSaved] = useState(true);

  const invalid = state === 'invalid';
  const shownName = invalid && name.en === sign.name.en ? { ...name, en: '' } : name;
  const asset = assetById(assetId);
  const gaps = gapsIn(sign);
  const lessons = lessonsUsingSign(sign.id);
  const change = (apply: () => void) => {
    apply();
    setSaved(false);
    if (invalid) closeOverlay();
  };

  const crumbs = [
    { label: language.name, to: 'language' },
    { label: 'Vocabulary', to: 'vocabulary' },
    { label: sign.name.en },
  ];
  const sidebar = signSidebar(sign.id);

  if (state === 'loading' || state === 'error') {
    return (
      <Screen section="content" crumbs={crumbs} title={sign.name.en} sidebar={sidebar} flush>
        {state === 'loading' ? (
          <LoadingRows label="Loading the sign" />
        ) : (
          <SyStateBlock
            state="error"
            heading="Can't read this sign"
            description="Studio couldn't read this project's file."
            traceId={TRACE_ID}
            action={{ label: 'Retry', onAction: () => setState('default') }}
          />
        )}
      </Screen>
    );
  }

  const lifecycle: ReactNode =
    sign.state === 'Active' ? (
      <EditButton
        doing="Deprecating a sign"
        variant="secondary"
        onClick={() => setState('deprecate')}
      >
        Deprecate
      </EditButton>
    ) : (
      <EditButton
        doing="Making a sign active"
        variant="secondary"
        onClick={() => notBuilt('Making a sign active')}
      >
        Make active
      </EditButton>
    );

  return (
    <Screen
      section="content"
      crumbs={crumbs}
      title={sign.name.en}
      badge={<StateBadge state={sign.state} />}
      meta={saved ? `Updated ${sign.updated}` : 'Unsaved changes'}
      sidebar={sidebar}
      actions={
        <>
          {lifecycle}
          <EditButton
            doing="Saving changes"
            onClick={() =>
              shownName.en.trim() && label.trim() ? notBuilt('Saving a sign') : setState('invalid')
            }
          >
            Save changes
          </EditButton>
        </>
      }
      inspector={{
        title: 'About this sign',
        body: (
          <>
            <InspectorSection title="State">
              <Facts
                items={[
                  ['State', sign.state],
                  ['Updated', sign.updated],
                ]}
              />
            </InspectorSection>
            <InspectorSection title="Checks">
              <GapList gaps={gaps} />
            </InspectorSection>
            <InspectorSection title="Used in">
              <UsedIn lessons={lessons} />
            </InspectorSection>
          </>
        ),
      }}
    >
      <div className="flex max-w-5xl flex-col gap-400">
        {gaps
          .filter((gap) => gap.level === 'BLOCK')
          .map((gap) => (
            <Banner
              key={gap.text}
              tone="danger"
              action={
                <PreviewLink to="validation" className={cn(LINK, HIT, 'inline-flex items-center')}>
                  Open validation
                </PreviewLink>
              }
            >
              {gap.text}
            </Banner>
          ))}
        <LocalizedField
          label="Display name"
          required
          value={shownName}
          onChange={(next) => change(() => setName(next))}
          invalid={shownName.en.trim() ? undefined : 'Give the sign a display name.'}
        />
        <Input
          label="Label"
          variant="mono"
          required
          value={label}
          onChange={(next) => change(() => setLabel(next))}
          invalid={label.trim() ? undefined : 'Give the sign a label.'}
          helper="A stable key, unique in this language, that links the sign to recognition models. Changing it can break that link."
        />
        <LocalizedField
          label="Description"
          multiline
          value={description}
          onChange={(next) => change(() => setDescription(next))}
          helper="How the sign is made, and when it is used."
        />
        <Panel
          title="Reference asset"
          note={asset ? asset.file : 'none chosen'}
          actions={
            <>
              {asset ? (
                <EditButton
                  doing="Removing the asset"
                  variant="ghost"
                  size="sm"
                  onClick={() => change(() => setAssetId(null))}
                >
                  Remove
                </EditButton>
              ) : null}
              <EditButton
                doing="Choosing an asset"
                variant="secondary"
                size="sm"
                onClick={() => setState('picker')}
              >
                {asset ? 'Change' : 'Choose from assets'}
              </EditButton>
            </>
          }
        >
          {asset ? (
            <div className="flex flex-wrap gap-400">
              <AssetThumb asset={asset} className="h-40 w-54 shrink-0" />
              <div className="min-w-0 flex-1 basis-48">
                <Facts
                  items={[
                    ['Type', asset.type],
                    [asset.type === 'Audio' ? 'Length' : 'Size', asset.measure],
                    ['Alt text', asset.alt],
                  ]}
                />
              </div>
            </div>
          ) : (
            <p className="text-text-secondary">
              Choose an image or audio file that helps learners recognise this sign.
            </p>
          )}
        </Panel>
      </div>

      {state === 'picker' ? (
        <AssetPicker
          title="Choose a reference asset"
          initial={assetId}
          onClose={closeOverlay}
          onChoose={(next) => {
            change(() => setAssetId(next));
            closeOverlay();
          }}
        />
      ) : null}
      {state === 'deprecate' ? (
        <ConfirmDialog
          title="Deprecate this sign?"
          confirm={{ label: 'Deprecate sign', onSelect: () => notBuilt('Deprecating a sign') }}
          onCancel={closeOverlay}
        >
          Lessons can no longer pick “{sign.name.en}”.{' '}
          {lessons.length > 0
            ? `${lessons.length === 1 ? 'One lesson teaches' : `${lessons.length} lessons teach`} it now, and validation will show each as an error until you replace it.`
            : 'No lesson teaches it now.'}
        </ConfirmDialog>
      ) : null}
    </Screen>
  );
}
