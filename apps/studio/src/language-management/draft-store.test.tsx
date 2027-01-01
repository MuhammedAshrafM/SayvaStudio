import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { createDraftStore, useKept } from './draft-store';

/** The draft that the tab keeps — requirement 1 of the approved design (P9b, B5). */

type Note = { text: string };
const parse = (value: unknown): Note | null =>
  typeof (value as Note | null)?.text === 'string' && (value as Note).text !== ''
    ? (value as Note)
    : null;
/** A new one reads the storage again, as a page does after a reload. */
const aStore = () => createDraftStore('note', parse);
const PLACE = 'sayva.note.one';

afterEach(() => {
  vi.restoreAllMocks();
  sessionStorage.clear();
});

describe('a kept draft', () => {
  it('is there again after a reload', () => {
    aStore().keep('one', { text: 'typed' });
    expect(aStore().read('one')).toEqual({ text: 'typed' });
  });

  it('belongs to one place, and to this tab only', () => {
    const store = aStore();
    store.keep('one', { text: 'typed' });
    expect(store.read('two')).toBeNull();
    expect(localStorage).toHaveLength(0);
    expect(sessionStorage).toHaveLength(1);
  });

  it('leaves nothing behind when it ends', () => {
    const store = aStore();
    store.keep('one', { text: 'typed' });
    store.keep('one', null);
    expect(store.read('one')).toBeNull();
    expect(sessionStorage).toHaveLength(0);
  });

  it.each(['{ not json', 'null', '{}', '{"text":""}'])('is dropped when it is %s', (stored) => {
    sessionStorage.setItem(PLACE, stored);
    expect(aStore().read('one')).toBeNull();
  });

  it('stays in memory when the browser refuses to store it', () => {
    const refuse = () => {
      throw new DOMException('Refused', 'QuotaExceededError');
    };
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(refuse);
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(refuse);
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(refuse);
    const store = aStore();
    expect(store.read('one')).toBeNull();
    store.keep('one', { text: 'typed' });
    expect(store.read('one')).toEqual({ text: 'typed' });
    store.keep('one', null);
    expect(store.read('one')).toBeNull();
  });
});

describe('a page that shows it', () => {
  const store = aStore();
  const Page = () => <p>{useKept(store, 'one')?.text ?? 'nothing'}</p>;

  it('follows it, also after it was away', () => {
    const { unmount } = render(<Page />);
    act(() => store.keep('one', { text: 'typed' }));
    expect(screen.getByText('typed')).toBeTruthy();
    unmount();
    render(<Page />);
    expect(screen.getByText('typed')).toBeTruthy();
  });

  it('has none on the server, so the page matches when it starts', () => {
    store.keep('one', { text: 'typed' });
    expect(renderToString(<Page />)).toBe('<p>nothing</p>');
  });
});
