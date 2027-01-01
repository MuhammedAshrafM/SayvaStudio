'use client';

import { useState } from 'react';
import { SyStateBlock } from '@sayva/design-system';
import { ASSETS, SIGNS } from '../fixtures';
import { AssetThumb } from './art';
import { cn } from './cn';
import { Icon } from './icons';
import { CheckRow, FormDrawer, SearchInput, StateBadge } from './parts';

const matches = (query: string, ...fields: string[]) =>
  fields.some((field) => field.toLowerCase().includes(query.trim().toLowerCase()));

/** Choose one asset from the project library. */
export function AssetPicker({
  title = 'Choose an asset',
  type,
  initial,
  onChoose,
  onClose,
}: {
  title?: string;
  type?: 'Image' | 'Audio';
  initial?: string | null;
  onChoose: (id: string) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState('');
  const [chosen, setChosen] = useState(initial ?? '');
  const shown = ASSETS.filter(
    (asset) => (!type || asset.type === type) && matches(query, asset.file, asset.alt),
  );
  return (
    <FormDrawer
      title={title}
      wide
      onClose={onClose}
      confirmLabel="Use asset"
      onConfirm={() => (chosen ? onChoose(chosen) : undefined)}
    >
      <SearchInput label="Search assets" value={query} onChange={setQuery} />
      {shown.length === 0 ? (
        <SyStateBlock
          state="filtered-empty"
          size="panel"
          headingLevel={3}
          heading="No assets match"
          description="Try part of the file name or the alt text."
          action={{ label: 'Clear search', onAction: () => setQuery('') }}
        />
      ) : (
        <ul className="grid grid-cols-2 gap-300 md:grid-cols-3">
          {shown.map((asset) => (
            <li key={asset.id}>
              <button
                type="button"
                aria-pressed={asset.id === chosen}
                onClick={() => setChosen(asset.id)}
                className={cn(
                  'flex w-full flex-col overflow-hidden rounded-sm border text-start',
                  asset.id === chosen
                    ? 'border-accent-default bg-accent-subtle outline-1 outline-accent-default'
                    : 'border-border-default hover:border-border-strong',
                )}
              >
                <AssetThumb asset={asset} className="h-24 w-full" />
                <span className="flex w-full items-center gap-100 border-t border-border-default px-200 py-100">
                  <Icon name={asset.type === 'Audio' ? 'audio' : 'image'} />
                  <span className="min-w-0 truncate">{asset.file}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </FormDrawer>
  );
}

/** Choose signs. Only active ones can be taught, so others say why not. */
export function SignPicker({
  title = 'Choose signs',
  multiple = true,
  initial,
  onChoose,
  onClose,
}: {
  title?: string;
  multiple?: boolean;
  initial: string[];
  onChoose: (ids: string[]) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState('');
  const [chosen, setChosen] = useState(initial);
  const shown = SIGNS.filter((sign) =>
    matches(query, sign.name.en, sign.name.ar ?? '', sign.label),
  );
  return (
    <FormDrawer
      title={title}
      onClose={onClose}
      confirmLabel={
        !multiple || chosen.length === 1
          ? 'Use sign'
          : `Use ${chosen.length === 0 ? 'no' : chosen.length} signs`
      }
      onConfirm={() => onChoose(chosen)}
    >
      <SearchInput label="Search signs" value={query} onChange={setQuery} />
      {shown.length === 0 ? (
        <SyStateBlock
          state="filtered-empty"
          size="panel"
          headingLevel={3}
          heading="No signs match"
          description="Try part of the name or the label."
          action={{ label: 'Clear search', onAction: () => setQuery('') }}
        />
      ) : (
        <ul className="divide-y divide-border-default border-y border-border-default">
          {shown.map((sign) => {
            const active = sign.state === 'Active';
            const checked = chosen.includes(sign.id);
            return (
              <li key={sign.id} className="flex items-center gap-200 px-200 py-100">
                <div className="min-w-0 flex-1">
                  <CheckRow
                    type={multiple ? 'checkbox' : 'radio'}
                    name="sign-picker"
                    label={sign.name.en}
                    detail={
                      active ? sign.label : `${sign.label} · Lessons can use active signs only`
                    }
                    checked={checked}
                    disabled={!active && !checked}
                    onChange={(next) =>
                      setChosen((previous) =>
                        !multiple
                          ? [sign.id]
                          : next
                            ? [...previous, sign.id]
                            : previous.filter((id) => id !== sign.id),
                      )
                    }
                  />
                </div>
                {active ? null : <StateBadge state={sign.state} />}
              </li>
            );
          })}
        </ul>
      )}
    </FormDrawer>
  );
}
