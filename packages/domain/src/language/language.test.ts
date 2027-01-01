import { describe, expect, it } from 'vitest';
import {
  activateLanguage,
  archiveLanguage,
  assertLanguageSchemaVersion,
  copyLanguage,
  createLanguage,
  CURRENT_LANGUAGE_SCHEMA_VERSION,
  DomainError,
  editLanguage,
  isCodeTaken,
  nameIn,
  rebuildLanguage,
  restoreLanguage,
  toLanguageCode,
  toLanguageId,
  toLocaleCode,
  toOperationId,
  toProjectId,
  type Language,
} from '../index.js';

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const PROJECT = toProjectId(uuid(1));
const OPERATION = toOperationId(uuid(2));
const [EN, AR, ES] = ['en-US', 'ar', 'es'].map(toLocaleCode) as [never, never, never];
const at = (minute: number) => ({ now: () => new Date(Date.UTC(2026, 11, 28, 12, minute)) });

let ids = 100;
const deps = { ids: { newId: () => uuid(++ids) }, clock: at(0) };
const make = (input: Partial<Parameters<typeof createLanguage>[0]> = {}): Language =>
  createLanguage(
    {
      projectId: PROJECT,
      code: toLanguageCode('ase'),
      displayName: 'American Sign Language',
      baseLocale: EN,
      createdIn: OPERATION,
      ...input,
    },
    deps,
  );

describe('creating a Language', () => {
  it('makes a Draft that belongs to its Project and supports its base locale', () => {
    const language = make({ displayName: '  American Sign Language ' });
    expect(language).toMatchObject({
      projectId: PROJECT,
      code: 'ase',
      displayName: { base: { locale: 'en-US', text: 'American Sign Language' }, others: [] },
      baseLocale: 'en-US',
      supportedLocales: ['en-US'],
      state: 'Draft',
      createdIn: OPERATION,
    });
    expect(language.id).not.toBe(PROJECT);
    expect(language.metadata.createdAt).toEqual(language.metadata.updatedAt);
  });

  it('supports the base locale beside the others — P2', () => {
    expect(make({ otherLocales: [AR, ES] }).supportedLocales).toEqual(['en-US', 'ar', 'es']);
  });

  it.each([
    ['an empty name', { displayName: '' }],
    ['a name of only spaces', { displayName: ' \t ' }],
    ['the base locale twice', { otherLocales: [toLocaleCode('EN-us')] }],
    ['one locale twice', { otherLocales: [ES, toLocaleCode('ES')] }],
    ['one locale in two spellings', { otherLocales: ['he', 'iw'].map(toLocaleCode) }],
  ])('refuses %s', (_what, input) => {
    expect(() => make(input)).toThrow(DomainError);
  });
});

describe('the lifecycle — P14, P15', () => {
  const draft = make();
  const active = activateLanguage(draft, at(1));
  const archived = archiveLanguage(active, at(2));

  it('moves only along Draft → Active ⇄ Archived', () => {
    expect([active.state, archived.state]).toEqual(['Active', 'Archived']);
    expect(restoreLanguage(archived, at(3)).state).toBe('Active');
    expect(archived.metadata.updatedAt).toEqual(at(2).now());
    expect(archived.metadata.createdAt).toEqual(draft.metadata.createdAt);
  });

  it.each([
    ['archive a Draft', () => archiveLanguage(draft, at(1))],
    ['restore a Draft', () => restoreLanguage(draft, at(1))],
    ['activate it twice', () => activateLanguage(active, at(1))],
    ['restore one that is Active', () => restoreLanguage(active, at(1))],
    ['activate an archived one', () => activateLanguage(archived, at(1))],
    ['archive it twice', () => archiveLanguage(archived, at(1))],
  ])("doesn't %s", (_what, move) => {
    expect(move).toThrow(DomainError);
  });

  it('keeps an archived Language read-only until it is restored', () => {
    const rename = { names: [{ locale: EN, text: 'ASL' }] };
    expect(() => editLanguage(archived, rename, at(3))).toThrow(/read-only/);
    const restored = restoreLanguage(archived, at(3));
    expect(nameIn(editLanguage(restored, rename, at(4)), EN)).toBe('ASL');
  });
});

describe('editing a Language', () => {
  const language = make({ otherLocales: [AR] });

  it('applies every change at once, and changes nothing else', () => {
    const edited = editLanguage(
      language,
      {
        code: toLanguageCode('asl'),
        supportedLocales: [EN, AR, ES],
        names: [
          { locale: EN, text: ' ASL ' },
          { locale: ES, text: 'Lengua de señas' },
        ],
      },
      at(5),
    );
    expect(edited).toEqual({
      ...language,
      code: 'asl',
      supportedLocales: ['en-US', 'ar', 'es'],
      displayName: {
        base: { locale: 'en-US', text: 'ASL' },
        others: [{ locale: 'es', text: 'Lengua de señas' }],
      },
      metadata: { ...language.metadata, updatedAt: at(5).now() },
    });
  });

  it('keeps the translation of a removed locale, out of use until it is back — P3, P16', () => {
    const named = editLanguage(language, { names: [{ locale: AR, text: 'لغة' }] }, at(1));
    expect(nameIn(named, AR)).toBe('لغة');

    const removed = editLanguage(named, { supportedLocales: [EN] }, at(2));
    expect(removed.displayName.others).toEqual([{ locale: 'ar', text: 'لغة' }]);
    expect(nameIn(removed, AR)).toBe('American Sign Language');

    const back = editLanguage(removed, { supportedLocales: [EN, AR] }, at(3));
    expect(nameIn(back, AR)).toBe('لغة');
  });

  it('removes a translation, and never the base name', () => {
    const named = editLanguage(language, { names: [{ locale: AR, text: 'لغة' }] }, at(1));
    const cleared = editLanguage(named, { names: [{ locale: AR, text: null }] }, at(2));
    expect(cleared.displayName.others).toEqual([]);
    expect(() => editLanguage(named, { names: [{ locale: EN, text: null }] }, at(2))).toThrow(
      DomainError,
    );
  });

  it.each([
    ['removing the base locale — P12', { supportedLocales: [AR] }],
    ['a locale twice', { supportedLocales: [EN, AR, toLocaleCode('AR')] }],
    ['a name in an unsupported locale', { names: [{ locale: ES, text: 'x' }] }],
    ['an empty base name', { names: [{ locale: EN, text: '  ' }] }],
    ['an empty translation', { names: [{ locale: AR, text: ' ' }] }],
  ])('refuses %s', (_what, changes) => {
    expect(() => editLanguage(language, changes, at(1))).toThrow(DomainError);
  });

  it('offers no way to change the base locale — P12', () => {
    // @ts-expect-error `baseLocale` isn't one of the changes.
    const edited = editLanguage(language, { baseLocale: AR }, at(1));
    expect(edited.baseLocale).toBe('en-US');
  });
});

describe('a Code in its Project — P5b', () => {
  const draft = make();
  const archived = archiveLanguage(activateLanguage(make(), at(1)), at(2));

  it('is taken by a Language in any state', () => {
    for (const language of [draft, activateLanguage(draft, at(1)), archived]) {
      expect(isCodeTaken([language], toLanguageCode(' ASE '))).toBe(true);
      expect(isCodeTaken([language], toLanguageCode('bfi'))).toBe(false);
    }
  });

  it("isn't taken by the Language that has it", () => {
    expect(isCodeTaken([draft], draft.code, draft.id)).toBe(false);
    expect(isCodeTaken([draft, archived], draft.code, draft.id)).toBe(true);
  });
});

describe('copying a Language into another Project — P8a, P8b', () => {
  it('gives it a new identity, and keeps its content and state', () => {
    const source = archiveLanguage(
      activateLanguage(
        editLanguage(make({ otherLocales: [AR] }), { names: [{ locale: AR, text: 'لغة' }] }, at(1)),
        at(2),
      ),
      at(3),
    );
    const target = toProjectId(uuid(9));
    const copy = copyLanguage(source, target, { ...deps, clock: at(9) });
    expect(copy).toEqual({
      ...source,
      id: copy.id,
      projectId: target,
      metadata: { ...source.metadata, createdAt: at(9).now(), updatedAt: at(9).now() },
      createdIn: null,
    });
    expect(copy.id).not.toBe(source.id);
  });
});

describe('reading a Language back', () => {
  const language = make({ otherLocales: [AR] });

  it('returns what was stored', () => {
    expect(rebuildLanguage(language)).toEqual(language);
  });

  it.each<[string, Partial<Language>]>([
    ['an unknown state', { state: 'Deleted' as never }],
    ['no base locale in its list', { supportedLocales: [AR] }],
    ['a locale twice', { supportedLocales: [EN, AR, AR] }],
    ['another base locale than its name has', { baseLocale: AR }],
    [
      'an empty name',
      { displayName: { base: { locale: toLocaleCode('en-US'), text: ' ' }, others: [] } },
    ],
  ])('refuses %s', (_what, change) => {
    expect(() => rebuildLanguage({ ...language, ...change })).toThrow(DomainError);
  });

  it('accepts two spellings that only became one locale since', () => {
    // `Intl` data changes. A list that was fine when it was saved stays readable.
    const supportedLocales = [EN, ...['iw', 'he'].map(toLocaleCode)];
    expect(rebuildLanguage({ ...language, supportedLocales })).toMatchObject({ supportedLocales });
  });

  it('refuses a version from a newer Studio, and one that is no version', () => {
    expect(() => assertLanguageSchemaVersion(CURRENT_LANGUAGE_SCHEMA_VERSION)).not.toThrow();
    for (const version of [CURRENT_LANGUAGE_SCHEMA_VERSION + 1, 0, 1.5, Number.NaN]) {
      expect(() => assertLanguageSchemaVersion(version)).toThrow(DomainError);
    }
  });

  it('names a Language by its id, whatever its Code becomes', () => {
    const renamed = editLanguage(language, { code: toLanguageCode('bfi') }, at(1));
    expect(renamed.id).toBe(toLanguageId(language.id));
  });
});
