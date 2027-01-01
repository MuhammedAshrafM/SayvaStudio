// @vitest-environment node
import { describe, expect, it } from 'vitest';
import type { LanguageConflict, LanguageView } from '@sayva/application';
import {
  addLocale,
  draftOf,
  editsOf,
  hasLocale,
  keptNames,
  localeKey,
  parseKeptDraft,
  removeLocale,
  settleConflicts,
  type ConflictChoice,
  type LanguageDraft,
} from './language-draft';

const locale = (code: string) => ({ code, name: code });

function view(changes: Partial<LanguageView> = {}): LanguageView {
  return {
    id: 'language-1',
    code: 'esl',
    name: 'Emirati Sign Language',
    baseLocale: locale('en'),
    supportedLocales: [locale('en'), locale('ar')],
    translations: [
      { locale: 'ar', text: 'لغة الإشارة الإماراتية', inUse: true },
      { locale: 'fr', text: 'Langue des signes émiratie', inUse: false },
    ],
    state: 'Draft',
    createdAgo: 'just now',
    updatedAgo: 'just now',
    createdAt: '2026-12-28T08:00:00.000Z',
    updatedAt: '2026-12-28T08:00:00.000Z',
    ...changes,
  };
}

const edited = (changes: Partial<LanguageDraft>, from = view()): LanguageDraft => ({
  ...draftOf(from),
  ...changes,
});
const named = (names: Record<string, string>, from = view()) =>
  edited({ names: { ...draftOf(from).names, ...names } }, from);

describe('what a save sends — P17a', () => {
  it('is nothing until something is changed, and nothing again once it is undone', () => {
    expect(editsOf(draftOf(view()), draftOf(view()))).toBeNull();
    expect(editsOf(draftOf(view()), edited({ code: 'uae' }))).not.toBeNull();
    expect(editsOf(draftOf(view()), edited({ code: 'esl' }))).toBeNull();
  });

  it('is only the fields that were changed, each with what it was', () => {
    expect(editsOf(draftOf(view()), edited({ code: 'uae' }))).toEqual({
      code: { from: 'esl', to: 'uae' },
    });
    expect(editsOf(draftOf(view()), named({ en: 'UAE Sign Language' }))).toEqual({
      names: [{ locale: 'en', from: 'Emirati Sign Language', to: 'UAE Sign Language' }],
    });
    expect(editsOf(draftOf(view()), edited({ supportedLocales: ['en', 'ar', 'de'] }))).toEqual({
      supportedLocales: { from: ['en', 'ar'], to: ['en', 'ar', 'de'] },
    });
  });

  it('says that a translation was taken out, and keeps an empty one out of it', () => {
    expect(editsOf(draftOf(view()), named({ ar: '' }))).toEqual({
      names: [{ locale: 'ar', from: 'لغة الإشارة الإماراتية', to: null }],
    });
    expect(editsOf(draftOf(view()), named({ de: '' }))).toBeNull();
  });

  it('leaves the translation of a removed locale alone, even an edited one (P3)', () => {
    const draft = { ...named({ ar: 'changed' }), supportedLocales: ['en'] };
    expect(editsOf(draftOf(view()), draft)).toEqual({
      supportedLocales: { from: ['en', 'ar'], to: ['en'] },
    });
  });

  it('brings a kept translation back with its locale, without sending it', () => {
    const draft = edited({ supportedLocales: ['en', 'ar', 'fr'] });
    expect(draft.names.fr).toBe('Langue des signes émiratie');
    expect(editsOf(draftOf(view()), draft)).toEqual({
      supportedLocales: { from: ['en', 'ar'], to: ['en', 'ar', 'fr'] },
    });
  });

  it('doesn’t take another order or spelling for a change', () => {
    expect(editsOf(draftOf(view()), edited({ supportedLocales: ['AR', 'en'] }))).toBeNull();
    expect(localeKey(' en-us ')).toBe(localeKey('en-US'));
    expect(localeKey('not a locale')).toBe('not a locale');
  });
});

describe('settling a conflict — P18', () => {
  const stored = view({
    code: 'theirs',
    name: 'Their name',
    supportedLocales: [locale('en'), locale('ar'), locale('de')],
    translations: [{ locale: 'ar', text: 'their translation', inUse: true }],
  });
  const conflicts: LanguageConflict[] = [
    { field: 'code', yours: 'mine', stored: 'theirs' },
    { field: 'name', locale: 'en', yours: 'My name', stored: 'Their name' },
  ];
  const draft = { ...named({ en: 'My name' }), code: 'mine' };
  const settle = (...choices: (ConflictChoice | undefined)[]) =>
    settleConflicts({ from: draftOf(view()), to: draft, stored, conflicts, choices });

  it('waits until every field has a choice', () => {
    expect(settle()).toBeNull();
    expect(settle('yours')).toBeNull();
    expect(settle(undefined, 'stored')).toBeNull();
    expect(settle('yours', 'stored')).not.toBeNull();
  });

  it('keeps exactly what was chosen, field by field', () => {
    expect(settle('yours', 'stored')).toMatchObject({ code: 'mine', names: { en: 'Their name' } });
    expect(settle('stored', 'yours')).toMatchObject({ code: 'theirs', names: { en: 'My name' } });
  });

  it('takes what only someone else changed, without asking', () => {
    expect(settle('yours', 'yours')).toMatchObject({
      supportedLocales: ['en', 'ar', 'de'],
      names: { ar: 'their translation' },
    });
  });

  it('keeps what only the author changed', () => {
    const settled = settleConflicts({
      from: draftOf(view()),
      to: { ...draft, supportedLocales: ['en'] },
      stored: view({ code: 'theirs' }),
      conflicts: [conflicts[0]!],
      choices: ['stored'],
    });
    expect(settled).toMatchObject({
      code: 'theirs',
      supportedLocales: ['en'],
      names: { en: 'My name' },
    });
  });

  it('starts the next save from what is stored now, so it isn’t a conflict again', () => {
    expect(editsOf(draftOf(stored), settle('yours', 'yours')!)).toEqual({
      code: { from: 'theirs', to: 'mine' },
      names: [{ locale: 'en', from: 'Their name', to: 'My name' }],
    });
    expect(editsOf(draftOf(stored), settle('stored', 'stored')!)).toBeNull();
  });

  it('settles the locales, and a translation in another spelling of its locale', () => {
    const added = { ...named({ [localeKey('en-US')]: 'Mine' }), supportedLocales: ['en', 'en-us'] };
    const theirs = view({
      supportedLocales: [locale('en'), locale('en-US')],
      translations: [{ locale: 'en-US', text: 'Theirs', inUse: true }],
    });
    const settled = settleConflicts({
      from: draftOf(view()),
      to: added,
      stored: theirs,
      conflicts: [
        { field: 'supportedLocales', yours: ['en', 'en-us'], stored: ['en', 'en-US'] },
        { field: 'name', locale: 'en-us', yours: 'Mine', stored: 'Theirs' },
      ],
      choices: ['stored', 'yours'],
    })!;
    expect(settled.supportedLocales).toEqual(['en', 'en-US']);
    expect(editsOf(draftOf(theirs), settled)).toEqual({
      names: [{ locale: 'en-US', from: 'Theirs', to: 'Mine' }],
    });
  });
});

describe('adding and removing a locale — P3', () => {
  const from = draftOf(view());
  const french = 'Langue des signes émiratie';

  it('keeps the stored name of a removed locale, and lists it', () => {
    const to = removeLocale({ from, to: named({ ar: 'changed' }) }, 'AR');
    expect(to.supportedLocales).toEqual(['en']);
    // What was typed isn't what is kept, and the page must not say so.
    expect(keptNames({ from, to })).toEqual([
      ['ar', 'لغة الإشارة الإماراتية'],
      ['fr', french],
    ]);
  });

  it('brings a kept name back with its locale', () => {
    const to = addLocale(from, ' fr ');
    expect(hasLocale(to, 'FR')).toBe(true);
    expect(to.names.fr).toBe(french);
    expect(keptNames({ from, to })).toEqual([]);
  });

  it('is no change to add a locale and remove it again, whatever was typed', () => {
    const added = addLocale(from, 'de');
    const typed = { ...added, names: { ...added.names, de: 'Emiratische Gebärdensprache' } };
    const to = removeLocale({ from, to: typed }, 'de');
    expect(to).toEqual(from);
    expect(editsOf(from, to)).toBeNull();
  });
});

describe('a draft that the tab kept — requirement 1', () => {
  const from = draftOf(view());
  const again = (value: unknown) => parseKeptDraft(JSON.parse(JSON.stringify(value)));

  it('is what it was, with what the author started from', () => {
    const kept = { from, to: edited({ code: 'uae' }) };
    expect(again(kept)).toEqual(kept);
  });

  it('is dropped when it changes nothing', () => {
    expect(again({ from, to: from })).toBeNull();
  });

  it.each([
    null,
    'text',
    [],
    {},
    { from },
    { from, to: { code: 'uae' } },
    { from, to: { ...from, code: 7 } },
    { from, to: { ...from, supportedLocales: ['en', null] } },
    { from, to: { ...from, code: 'uae', names: { en: 1 } } },
    { from, to: { ...from, code: 'uae', names: null } },
  ])('is dropped when it isn’t one: %#', (value) => {
    expect(again(value)).toBeNull();
  });
});
