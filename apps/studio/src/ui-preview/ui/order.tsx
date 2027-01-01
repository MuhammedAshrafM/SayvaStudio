'use client';

import { useState } from 'react';
import { SyButton } from '@sayva/design-system';
import { usePreview } from '../preview-context';
import { Icon } from './icons';

let serial = 0;

/** An id for something added on screen. It never leaves the page. */
export function newId(): string {
  serial += 1;
  return `new-${serial}`;
}

/**
 * Local ordering. Buttons rather than dragging, because every list here must
 * also be ordered from a keyboard; dragging could be added on top.
 */
export function useOrder<Item extends { id: string }>(initial: Item[]) {
  const [items, setItems] = useState(initial);
  const [announcement, setAnnouncement] = useState('');

  function move(id: string, step: -1 | 1, name: string) {
    const from = items.findIndex((item) => item.id === id);
    const to = from + step;
    const moved = items[from];
    if (!moved || to < 0 || to >= items.length) return;
    const next = items.filter((item) => item.id !== id);
    next.splice(to, 0, moved);
    setItems(next);
    setAnnouncement(`${name}, now ${to + 1} of ${items.length}`);
  }

  const live = (
    <span aria-live="polite" className="sr-only">
      {announcement}
    </span>
  );

  return { items, setItems, move, live };
}

/** Without this, the arrow that can't be used is the one that stands out. */
const QUIET_WHEN_OFF =
  'disabled:border-transparent disabled:bg-transparent disabled:text-border-strong';

export function MoveButtons({
  name,
  index,
  count,
  onMove,
}: {
  name: string;
  index: number;
  count: number;
  onMove: (step: -1 | 1) => void;
}) {
  const { canEdit } = usePreview();
  const reason = (atEnd: boolean, end: string) =>
    !canEdit
      ? {
          disabled: true as const,
          disabledReason: 'Reordering needs a window at least 900px wide.',
        }
      : atEnd
        ? { disabled: true as const, disabledReason: `Already ${end}.` }
        : {};
  return (
    <span className="inline-flex gap-100 max-md:hidden">
      <SyButton
        variant="icon-only"
        size="sm"
        className={QUIET_WHEN_OFF}
        icon={<Icon name="up" />}
        label={`Move ${name} up`}
        onClick={() => onMove(-1)}
        {...reason(index === 0, 'first')}
      />
      <SyButton
        variant="icon-only"
        size="sm"
        className={QUIET_WHEN_OFF}
        icon={<Icon name="down" />}
        label={`Move ${name} down`}
        onClick={() => onMove(1)}
        {...reason(index === count - 1, 'last')}
      />
    </span>
  );
}
