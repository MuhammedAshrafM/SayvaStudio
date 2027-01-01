'use client';

import { useState } from 'react';
import { SyButton, SyMenu, SyStateBlock } from '@sayva/design-system';
import {
  assetById,
  ASSETS,
  PROJECT_NAME,
  TRACE_ID,
  usesOfAsset,
  type AssetFixture,
} from '../fixtures';
import { PreviewLink, usePreview } from '../preview-context';
import { AssetThumb } from '../ui/art';
import { cn } from '../ui/cn';
import { Icon } from '../ui/icons';
import {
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
  MENU_AT_END,
  menuItem,
  Panel,
  Progress,
  SearchInput,
  Segmented,
  Table,
  Td,
  Th,
  Tr,
} from '../ui/parts';
import { Screen } from '../ui/shell';

const PROJECT_CRUMB = { label: PROJECT_NAME, to: 'languages' };

const usageLabel = (count: number) =>
  count === 0 ? 'Not used' : count === 1 ? 'Used once' : `Used ${count} times`;

export function AssetLibrary() {
  const { state, setState, closeOverlay, go, notBuilt } = usePreview();
  const [view, setView] = useState<'grid' | 'list'>('grid');
  const [query, setQuery] = useState('');
  const [type, setType] = useState('all');
  const [usage, setUsage] = useState('all');
  const [selectedId, setSelectedId] = useState(ASSETS[0]!.id);

  const search = state === 'no-matches' && !query ? 'wedding' : query;
  const shown = ASSETS.filter((asset) => {
    const used = usesOfAsset(asset.id).length > 0;
    return (
      (type === 'all' || asset.type === type) &&
      (usage === 'all' || (usage === 'used') === used) &&
      `${asset.file} ${asset.alt}`.toLowerCase().includes(search.trim().toLowerCase())
    );
  });
  const layout = state === 'list' ? 'list' : view;
  const bare = state === 'empty' || state === 'loading' || state === 'error';
  // The two delete states each need an asset they can be true of.
  const selected =
    state === 'delete'
      ? assetById('old-badge')!
      : state === 'delete-blocked'
        ? assetById('peace-greeting')!
        : (assetById(selectedId) ?? ASSETS[0]!);

  const clear = () => {
    setQuery('');
    setType('all');
    setUsage('all');
    if (state === 'no-matches') closeOverlay();
  };
  const remove = (asset: AssetFixture) => {
    setSelectedId(asset.id);
    if (usesOfAsset(asset.id).length > 0) setState('delete-blocked');
    else if (asset.id === 'old-badge') setState('delete');
    else notBuilt('Deleting an asset');
  };

  return (
    <Screen
      section="assets"
      crumbs={[PROJECT_CRUMB, { label: 'Assets' }]}
      title="Assets"
      meta={bare ? undefined : `${ASSETS.length} files · ${shown.length} shown`}
      actions={
        state === 'empty' || state === 'error' ? null : (
          <EditButton doing="Uploading files" onClick={() => setState('upload')}>
            Upload
          </EditButton>
        )
      }
      toolbar={
        bare ? null : (
          <div className="flex flex-wrap items-center gap-200">
            <SearchInput
              label="Search assets"
              value={search}
              onChange={(next) => {
                setQuery(next);
                if (state === 'no-matches') closeOverlay();
              }}
            />
            <FilterChip
              label="Type"
              value={type}
              onChange={setType}
              options={[
                { value: 'all', label: 'All' },
                { value: 'Image', label: 'Images' },
                { value: 'Audio', label: 'Audio' },
              ]}
            />
            <FilterChip
              label="Use"
              value={usage}
              onChange={setUsage}
              options={[
                { value: 'all', label: 'All' },
                { value: 'used', label: 'Used' },
                { value: 'unused', label: 'Not used' },
              ]}
            />
            <span className="md:ms-auto">
              <Segmented
                label="View"
                value={layout}
                onChange={(next) => {
                  setView(next);
                  if (state === 'list') closeOverlay();
                }}
                options={[
                  { value: 'grid', label: 'Grid', icon: 'grid' },
                  { value: 'list', label: 'List', icon: 'list' },
                ]}
              />
            </span>
          </div>
        )
      }
      inspector={
        bare || shown.length === 0
          ? undefined
          : {
              title: 'Asset details',
              body: <AssetSummary asset={selected} />,
              footer: (
                <SyButton
                  variant="secondary"
                  onClick={() => go('assets/asset', { id: selected.id })}
                >
                  Open
                </SyButton>
              ),
            }
      }
      flush
    >
      {state === 'loading' ? (
        <LoadingRows label="Loading assets" />
      ) : state === 'error' ? (
        <SyStateBlock
          state="error"
          heading="Can't read the asset library"
          description="Studio couldn't read this project's Assets folder."
          traceId={TRACE_ID}
          action={{ label: 'Retry', onAction: () => setState('default') }}
        />
      ) : state === 'empty' ? (
        <SyStateBlock
          state="first-run"
          heading="No assets yet"
          description="Upload images and audio once, then use them in any language in this project."
          action={{ label: 'Upload', onAction: () => setState('upload'), tone: 'primary' }}
        />
      ) : shown.length === 0 ? (
        <SyStateBlock
          state="filtered-empty"
          heading="No assets match"
          description="Try another word, or clear the filters."
          action={{ label: 'Clear filters', onAction: clear }}
        />
      ) : layout === 'grid' ? (
        <ul className="grid grid-cols-2 gap-400 p-400 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
          {shown.map((asset) => (
            <li key={asset.id}>
              <AssetTile
                asset={asset}
                selected={asset.id === selected.id}
                onSelect={() => setSelectedId(asset.id)}
              />
            </li>
          ))}
        </ul>
      ) : (
        <Table label="Assets">
          <thead>
            <tr>
              <Th>File</Th>
              <Th className="w-20 @max-xl:hidden">Type</Th>
              <Th className="w-28 @max-xl:hidden">Size or length</Th>
              <Th className="w-28">Use</Th>
              <Th className="w-24 @max-4xl:hidden">Updated</Th>
              <Th className="w-16">
                <span className="sr-only">Actions</span>
              </Th>
            </tr>
          </thead>
          <tbody>
            {shown.map((asset) => (
              <Tr
                key={asset.id}
                selected={asset.id === selected.id}
                onSelect={() => setSelectedId(asset.id)}
              >
                <Td>
                  <span className="flex min-w-0 items-center gap-300">
                    <AssetThumb asset={asset} className="h-600 w-800 shrink-0 rounded-xs" />
                    <PreviewLink
                      to="assets/asset"
                      id={asset.id}
                      className={cn(LINK, HIT, 'flex min-w-0 items-center')}
                    >
                      <span className="truncate">{asset.file}</span>
                    </PreviewLink>
                  </span>
                </Td>
                <Td className="@max-xl:hidden">{asset.type}</Td>
                <Td className="text-mono text-text-secondary @max-xl:hidden">{asset.measure}</Td>
                <Td className={usesOfAsset(asset.id).length === 0 ? 'text-text-tertiary' : ''}>
                  {usageLabel(usesOfAsset(asset.id).length)}
                </Td>
                <Td className="text-mono text-text-secondary @max-4xl:hidden">{asset.updated}</Td>
                <Td className="text-end">
                  <AssetMenu asset={asset} onDelete={() => remove(asset)} />
                </Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      )}

      {state === 'upload' || state === 'upload-results' ? (
        <UploadDrawer
          results={state === 'upload-results'}
          onClose={closeOverlay}
          onUpload={() => setState('upload-results')}
        />
      ) : null}
      {state === 'delete' || state === 'delete-blocked' ? (
        <DeleteAsset asset={selected} onClose={closeOverlay} />
      ) : null}
    </Screen>
  );
}

function AssetTile({
  asset,
  selected,
  onSelect,
}: {
  asset: AssetFixture;
  selected: boolean;
  onSelect: () => void;
}) {
  const uses = usesOfAsset(asset.id).length;
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onSelect}
      className={cn(
        'flex w-full flex-col overflow-hidden rounded-sm border text-start',
        selected
          ? 'border-accent-default bg-accent-subtle outline-1 outline-accent-default'
          : 'border-border-default hover:border-border-strong',
      )}
    >
      <AssetThumb asset={asset} className="h-32 w-full" />
      <span className="flex w-full flex-col border-t border-border-default px-300 py-200">
        <span className="flex items-center gap-200">
          <Icon name={asset.type === 'Audio' ? 'audio' : 'image'} className="text-icon-subtle" />
          <span className="min-w-0 truncate">{asset.file}</span>
        </span>
        <span className="flex justify-between gap-200 text-mono text-text-tertiary">
          <span>{asset.measure}</span>
          <span>{usageLabel(uses)}</span>
        </span>
      </span>
    </button>
  );
}

function AssetMenu({ asset, onDelete }: { asset: AssetFixture; onDelete: () => void }) {
  const { go, canEdit } = usePreview();
  return (
    <SyMenu
      triggerLabel={`Actions for ${asset.file}`}
      triggerIcon={<Icon name="more" />}
      className={MENU_AT_END}
      groups={[
        {
          id: 'open',
          items: [
            { id: 'open', label: 'Open', onSelect: () => go('assets/asset', { id: asset.id }) },
          ],
        },
        {
          id: 'delete',
          items: [
            menuItem(
              { id: 'delete', label: 'Delete', tone: 'destructive', onSelect: onDelete },
              canEdit ? null : 'Deleting an asset needs a window at least 900px wide.',
            ),
          ],
        },
      ]}
    />
  );
}

function UsedBy({ asset }: { asset: AssetFixture }) {
  const uses = usesOfAsset(asset.id);
  if (uses.length === 0) {
    return <p className="text-text-secondary">Nothing uses this file, so it can be deleted.</p>;
  }
  return (
    <ul className="flex flex-col gap-200">
      {uses.map((use) => (
        <li key={`${use.type}-${use.id}`}>
          <EntityLink type={use.type} name={use.name} to={use.to} id={use.id} />
        </li>
      ))}
    </ul>
  );
}

function AssetSummary({ asset }: { asset: AssetFixture }) {
  return (
    <>
      <div className="border-b border-border-default p-400">
        <AssetThumb asset={asset} className="h-40 w-full" />
        <p className="mt-300 text-body-strong break-words">{asset.file}</p>
      </div>
      <InspectorSection title="File">
        <Facts
          items={[
            ['Type', asset.mime],
            [asset.type === 'Audio' ? 'Length' : 'Size', asset.measure],
            ['Updated', asset.updated],
          ]}
        />
      </InspectorSection>
      <InspectorSection title="Alt text">
        <p>{asset.alt}</p>
      </InspectorSection>
      <InspectorSection title={usageLabel(usesOfAsset(asset.id).length)}>
        <UsedBy asset={asset} />
      </InspectorSection>
    </>
  );
}

function DeleteAsset({ asset, onClose }: { asset: AssetFixture; onClose: () => void }) {
  const { notBuilt, go } = usePreview();
  const uses = usesOfAsset(asset.id);
  if (uses.length > 0) {
    const first = uses[0]!;
    return (
      <ConfirmDialog
        title="This asset is in use"
        cancelLabel="Close"
        confirm={{
          label: `Open ${first.type.toLowerCase()}`,
          onSelect: () => go(first.to, { id: first.id }),
        }}
        onCancel={onClose}
      >
        <p>{asset.file} can’t be deleted while something uses it. Replace it here first:</p>
        <ul className="mt-200 list-disc ps-400">
          {uses.map((use) => (
            <li key={`${use.type}-${use.id}`}>
              {use.type}: {use.name}
            </li>
          ))}
        </ul>
      </ConfirmDialog>
    );
  }
  return (
    <ConfirmDialog
      variant="destructive"
      title="Delete this asset?"
      confirm={{ label: 'Delete asset', onSelect: () => notBuilt('Deleting an asset') }}
      onCancel={onClose}
    >
      This permanently deletes {asset.file}. Nothing uses it. It can’t be undone.
    </ConfirmDialog>
  );
}

const UPLOADS = [
  { file: 'market-fruit.png', note: 'Added', tone: 'text-status-success-fg', share: 1 },
  { file: 'kam-audio.mp3', note: 'Uploading', tone: 'text-text-secondary', share: 0.6 },
  {
    file: 'sunrise-copy.png',
    note: 'Same file as sunrise.png. Studio will use the one you have.',
    tone: 'text-status-warning-fg',
    share: null,
  },
  {
    file: 'greeting.mov',
    note: 'Not added. Studio takes images and audio only.',
    tone: 'text-status-danger-fg',
    share: null,
  },
];

function UploadDrawer({
  results,
  onClose,
  onUpload,
}: {
  results: boolean;
  onClose: () => void;
  onUpload: () => void;
}) {
  return (
    <FormDrawer title="Upload assets" onClose={onClose}>
      <div className="flex flex-col items-center gap-300 rounded-sm border border-dashed border-border-strong bg-surface-subtle px-400 py-800 text-center">
        <Icon name="image" size="grid" className="text-icon-subtle" />
        <p>Drop images or audio here</p>
        <SyButton variant="secondary" onClick={onUpload}>
          Choose files
        </SyButton>
      </div>
      <p className="text-text-secondary">
        Every language in {PROJECT_NAME} can use what you upload here.
      </p>
      {results ? (
        <ul className="divide-y divide-border-default border border-border-default">
          {UPLOADS.map((upload) => (
            <li key={upload.file} className="flex flex-col gap-100 px-300 py-200">
              <span className="flex items-center gap-200">
                <Icon name="file" className="text-icon-subtle" />
                <span className="min-w-0 truncate">{upload.file}</span>
              </span>
              {upload.share !== null && upload.share < 1 ? (
                <Progress label={`Uploading ${upload.file}`} value={upload.share} />
              ) : null}
              <span className={cn('text-caption', upload.tone)}>{upload.note}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </FormDrawer>
  );
}

const WAVE = [3, 6, 10, 16, 12, 20, 26, 18, 24, 30, 22, 14, 19, 27, 21, 12, 16, 9, 6, 4, 7, 3];

/** What playing audio would look like. The sample library holds no sound. */
export function AudioPlayer({ asset }: { asset: AssetFixture }) {
  const { notify } = usePreview();
  return (
    <div className="flex items-center gap-400 bg-surface-canvas p-400">
      <SyButton
        variant="secondary"
        size="lg"
        icon={<Icon name="play" />}
        onClick={() => notify('The sample files have no sound, so there is nothing to play.')}
      >
        Play
      </SyButton>
      <svg
        aria-hidden="true"
        viewBox="0 0 220 40"
        preserveAspectRatio="none"
        className="h-1200 min-w-0 flex-1 fill-accent-default"
      >
        {WAVE.map((height, index) => (
          <rect
            key={index}
            x={index * 10 + 3}
            y={20 - height / 2}
            width="4"
            height={height}
            rx="2"
          />
        ))}
      </svg>
      <span className="text-mono text-text-tertiary">{asset.measure}</span>
    </div>
  );
}

export function AssetDetails() {
  const { state, id } = usePreview();
  const byState = { audio: 'good-morning-audio', unused: 'old-badge' }[state];
  const asset = assetById(byState ?? id) ?? ASSETS[0]!;
  return <AssetEditor key={asset.id} asset={asset} />;
}

function AssetEditor({ asset }: { asset: AssetFixture }) {
  const { notBuilt } = usePreview();
  const [file, setFile] = useState(asset.file);
  const [alt, setAlt] = useState(asset.alt);
  const [deleting, setDeleting] = useState(false);
  const uses = usesOfAsset(asset.id);

  return (
    <Screen
      section="assets"
      crumbs={[PROJECT_CRUMB, { label: 'Assets', to: 'assets' }, { label: asset.file }]}
      title={asset.file}
      meta={`${asset.type} · ${asset.measure}`}
      actions={
        <>
          <EditButton doing="Deleting an asset" variant="danger" onClick={() => setDeleting(true)}>
            Delete
          </EditButton>
          <EditButton
            doing="Saving changes"
            blocked={file.trim() ? undefined : 'Give the file a name first.'}
            onClick={() => notBuilt('Saving an asset')}
          >
            Save changes
          </EditButton>
        </>
      }
      inspector={{
        title: 'Asset details',
        body: (
          <>
            <InspectorSection title="File">
              <Facts
                items={[
                  ['Type', asset.mime],
                  [asset.type === 'Audio' ? 'Length' : 'Size', asset.measure],
                  [
                    'Checksum',
                    <span key="sum" className="text-mono">
                      {asset.checksum}
                    </span>,
                  ],
                  ['Updated', asset.updated],
                ]}
              />
            </InspectorSection>
            <InspectorSection title={usageLabel(uses.length)}>
              <UsedBy asset={asset} />
            </InspectorSection>
          </>
        ),
      }}
    >
      <div className="flex max-w-3xl flex-col gap-400">
        <Panel title="Preview" flush>
          {asset.type === 'Audio' ? (
            <AudioPlayer asset={asset} />
          ) : (
            <div className="flex justify-center bg-surface-canvas p-400">
              <AssetThumb asset={asset} className="h-80 w-full max-w-lg" />
            </div>
          )}
        </Panel>
        <Input
          label="File name"
          required
          value={file}
          onChange={setFile}
          invalid={file.trim() ? undefined : 'Give the file a name.'}
        />
        <Input
          label="Alt text"
          variant="textarea"
          value={alt}
          onChange={setAlt}
          helper={
            asset.type === 'Audio'
              ? 'Say what is heard, for learners who can’t hear it.'
              : 'Say what the image shows, for learners who can’t see it.'
          }
        />
      </div>
      {deleting ? <DeleteAsset asset={asset} onClose={() => setDeleting(false)} /> : null}
    </Screen>
  );
}
