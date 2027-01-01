import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import type { LanguageConflict, LanguageView, UpdateLanguageResult } from '@sayva/application';
import { axe } from '@sayva/vitest-config/axe';
import { clearOpenArrival, isOpenArrival, markOpenArrival } from '../workspace-entry/open-arrival';
import { draftOf } from './language-draft';
import { draftId, languageDrafts } from './language-editor';
import { LanguagePage, type LanguageResult } from './language-page';
import { follow, stubWindowWidth } from './test-stand-ins';
import { errorSaidByItsButton } from '../said-by-its-button';

/** One Language, to look at and to change — frames L6 to L14. */

const { refresh, push, update, activate, archive, restore } = vi.hoisted(() => ({
  refresh: vi.fn(),
  push: vi.fn(),
  update: vi.fn(),
  activate: vi.fn(),
  archive: vi.fn(),
  restore: vi.fn(),
}));
const router = { refresh, push };
vi.mock('next/navigation', () => ({ useRouter: () => router }));
vi.mock('next/link', () => import('./test-stand-ins'));
vi.mock('./language-actions', () => ({
  updateLanguageAction: update,
  activateLanguageAction: activate,
  archiveLanguageAction: archive,
  restoreLanguageAction: restore,
}));

const PROJECT = { id: '3f2504e0-4f89-41d3-9a0c-0305e82c3301', name: 'ArSL Curriculum' };
const ID = '9b1d2c3e-0000-4000-8000-000000004e27';
const LIST = `/workspace/${PROJECT.id}/languages`;
const DRAFT = draftId(PROJECT.id, ID);
const TRACE = '9b2c1e7a-5d3f-4a8e-9c61-0f4e2d7b8a13';
const ARABIC = 'لغة الإشارة الإماراتية';

const locale = (code: string, name: string | null) => ({ code, name });
const aLanguage = (changes: Partial<LanguageView> = {}): LanguageView => ({
  id: ID,
  code: 'esl',
  name: 'Emirati Sign Language',
  baseLocale: locale('en', 'English'),
  // The base locale isn't always the first one in the file.
  supportedLocales: [locale('ar', 'Arabic'), locale('en', 'English'), locale('qaa', null)],
  translations: [
    { locale: 'ar', text: ARABIC, inUse: true },
    { locale: 'fr', text: 'Langue des signes émiratie', inUse: false },
  ],
  state: 'Draft',
  createdAgo: 'yesterday',
  updatedAgo: '2 hours ago',
  createdAt: '2026-12-27T10:00:00.000Z',
  updatedAt: '2026-12-28T08:00:00.000Z',
  ...changes,
});

const page = (result: LanguageResult) => (
  <LanguagePage projectId={PROJECT.id} languageId={ID} result={result} />
);
const found = (
  language: LanguageView,
  changesUnavailable: Extract<LanguageResult, { status: 'found' }>['changesUnavailable'] = null,
): LanguageResult => ({ status: 'found', project: PROJECT, language, changesUnavailable });
const show = (language = aLanguage()) => render(page(found(language)));

let widen: (isWide: boolean) => void;
beforeEach(() => {
  widen = stubWindowWidth();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.resetAllMocks();
  clearOpenArrival();
  languageDrafts.keep(DRAFT, null);
});

const heading = () => screen.getByRole('heading', { level: 1 });
const field = (name: string | RegExp) => screen.getByRole('textbox', { name }) as HTMLInputElement;
const code = () => field(/^Code/);
const type = (input: HTMLInputElement, value: string) =>
  fireEvent.change(input, { target: { value } });
/** The first one with this name is the wide form's. */
const button = (name: string | RegExp) =>
  screen.getAllByRole('button', { name })[0] as HTMLButtonElement;
const press = async (name: string | RegExp) => act(async () => fireEvent.click(button(name)));
const has = (name: string) => screen.queryAllByRole('button', { name }).length > 0;
const said = (how: 'polite' | 'assertive') =>
  [...document.querySelectorAll(`.sr-only > [aria-live="${how}"]`)].map((it) => it.textContent);
const text = () => screen.getByRole('main').textContent;
const saves = (language: Partial<LanguageView>): UpdateLanguageResult => ({
  status: 'saved',
  language: aLanguage(language),
});

describe('a Language — L6', () => {
  it('is one page, with the list above it, its state and its facts', async () => {
    const { container } = show();
    expect(screen.getByRole('main', { name: 'Emirati Sign Language' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Languages' }).getAttribute('href')).toBe(LIST);
    expect(text()).toContain('○Draft');
    expect(text()).toContain('esl · created yesterday · updated 2 hours ago');
    expect(has('Save changes')).toBe(false);
    expect(has('Delete')).toBe(false);
    expect(await axe(container)).toHaveNoViolations();
  });

  it('has a name for every locale, the base locale first, each in its own language', () => {
    show();
    const names = screen.getAllByRole('textbox', { name: /^Name in/ }) as HTMLInputElement[];
    expect(names.map(({ value, lang, dir }) => [value, lang, dir])).toEqual([
      ['Emirati Sign Language', 'en', 'auto'],
      [ARABIC, 'ar', 'auto'],
      ['', 'qaa', 'auto'],
    ]);
    expect(field(/^Name in English \(en\)/).getAttribute('aria-required')).toBe('true');
    expect(field(/^Name in unknown language \(qaa\)/)).toBeTruthy();
    expect(text()).toContain(
      'Studio doesn’t know this locale. Check the spelling. You can keep it.',
    );
  });

  it('can’t remove or change the base locale, and says so (P12)', () => {
    show();
    const removes = screen.getAllByRole('button', { name: /^Remove/ });
    expect(removes.map((remove) => remove.textContent)).toEqual([
      'Remove Arabic (ar)',
      'Remove unknown language (qaa)',
    ]);
    expect(text()).toContain('Base locale. It can’t be changed or removed.');
  });

  it('takes focus to its heading after a link, and nowhere after a page load', () => {
    show().unmount();
    expect(document.activeElement).toBe(document.body);
    markOpenArrival(`${LIST}/${ID}`);
    show();
    expect(document.activeElement).toBe(heading());
  });
});

describe('unsaved changes — L7', () => {
  it('appear with the first one, and go when it is undone', () => {
    show();
    type(code(), 'uae-sl');
    expect(has('Save changes') && has('Discard changes')).toBe(true);
    expect(text()).toContain('You have unsaved changes.');
    expect(said('polite')).toEqual(['You have unsaved changes.']);
    type(code(), 'esl');
    expect(has('Save changes')).toBe(false);
    expect(languageDrafts.read(DRAFT)).toBeNull();
  });

  it('block the lifecycle command, with the reason', () => {
    show();
    type(code(), 'uae-sl');
    expect(button('Activate').disabled).toBe(true);
    expect(text()).toContain('Save or discard your changes first.');
  });

  it('are sent alone, with what the author started from (P18)', async () => {
    update.mockResolvedValueOnce(saves({ code: 'uae-sl' }));
    show();
    type(code(), 'uae-sl');
    type(field(/^Name in Arabic/), '');
    await press('Save changes');
    expect(update).toHaveBeenCalledWith({
      projectId: PROJECT.id,
      languageId: ID,
      code: { from: 'esl', to: 'uae-sl' },
      names: [{ locale: 'ar', from: ARABIC, to: null }],
    });
  });

  it('are over once saved: the new facts, "Saved", and focus on the heading', async () => {
    update.mockResolvedValueOnce(
      saves({ code: 'uae-sl', name: 'UAE Sign Language', updatedAgo: 'just now' }),
    );
    show();
    type(code(), 'uae-sl');
    await press('Save changes');
    expect(heading().textContent).toBe('UAE Sign Language');
    expect(text()).toContain('uae-sl · created yesterday · updated just now');
    expect(document.activeElement).toBe(heading());
    expect(said('polite')).toEqual(['Saved']);
    expect(languageDrafts.read(DRAFT)).toBeNull();
    expect(has('Save changes')).toBe(false);
    // The list that Back shows is read again.
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('that were typed during a save stay, on top of what was saved', async () => {
    let answer!: (result: UpdateLanguageResult) => void;
    update.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
    show();
    type(code(), 'uae-sl');
    await press('Save changes');
    await press('Save changes');
    expect(update).toHaveBeenCalledTimes(1);
    type(field(/^Name in Arabic/), 'أخرى');
    await act(async () => answer(saves({ code: 'uae-sl' })));
    expect(field(/^Name in Arabic/).value).toBe('أخرى');
    update.mockResolvedValueOnce(saves({ code: 'uae-sl' }));
    await press('Save changes');
    expect(update.mock.calls[1]![0]).toEqual({
      projectId: PROJECT.id,
      languageId: ID,
      names: [{ locale: 'ar', from: ARABIC, to: 'أخرى' }],
    });
  });

  it('are gone when discarded, and focus is on the heading', async () => {
    show();
    type(code(), 'uae-sl');
    await press('Discard changes');
    expect(code().value).toBe('esl');
    expect(document.activeElement).toBe(heading());
    expect(update).not.toHaveBeenCalled();
  });

  it('that are refused show why at their field, and take focus there', async () => {
    update.mockResolvedValueOnce({
      status: 'invalid',
      problems: [
        { field: 'code', problem: 'malformed' },
        { field: 'supportedLocales', problem: 'malformed', value: 'b@d' },
        { field: 'name', problem: 'unsupported', value: 'b@d' },
        { field: 'name', problem: 'required', value: 'en' },
      ],
    });
    show();
    type(field(/^Add a locale/), 'b@d');
    await press('Add');
    type(field(/^Name in unknown language \(b@d\)/), 'x');
    type(field(/^Name in English/), '  ');
    type(code(), '!');
    await press('Save changes');
    expect(document.activeElement).toBe(code());
    expect(said('assertive')).toEqual(['3 fields need your attention']);
    expect(document.querySelectorAll('[aria-invalid="true"]')).toHaveLength(3);
    expect(text()).toContain(
      'Use 2–32 ASCII letters (A–Z or a–z), digits, and single hyphens. Start with a letter.',
    );
    expect(text()).toContain('Write a name. Spaces alone aren’t a name.');
    expect(text()).toContain('“b@d” isn’t a language tag. Write one like ar or en-GB.');
    // One field, one reason.
    expect(text()).not.toContain('removed somewhere else');
  });

  it.each([
    [{ status: 'write-failed', traceId: TRACE, location: 'x.json' }, 'couldn’t write x'],
    [{ status: 'cant-read', traceId: TRACE, location: 'y.json' }, 'couldn’t read y.json'],
    [{ status: 'unfinished-deletion', traceId: TRACE }, 'Part of this project is already deleted'],
  ] as [UpdateLanguageResult, string][])(
    'that can’t be saved stay, with an error and Retry: %o',
    async (failure, reason) => {
      update.mockResolvedValue(failure);
      const { container } = show();
      type(code(), 'uae-sl');
      await press('Save changes');
      const error = errorSaidByItsButton();
      expect(error.textContent).toContain('Can’t save the changes');
      expect(error.textContent).toContain(reason);
      expect(document.activeElement).toBe(button('Retry'));
      expect(code().value).toBe('uae-sl');
      expect(await axe(container)).toHaveNoViolations();
      await press('Retry');
      expect(update).toHaveBeenCalledTimes(2);
      expect(update.mock.calls[1]).toEqual(update.mock.calls[0]);
    },
  );

  it('in a copy that isn’t settled are refused, with where to look', async () => {
    update.mockResolvedValueOnce({ status: 'unsettled-copy' });
    show();
    type(code(), 'uae-sl');
    await press('Save changes');
    expect(screen.getByRole('alert').textContent).toContain('“Needs your attention”');
    expect(code().value).toBe('uae-sl');
  });

  it('wait for Restore when the Language was archived meanwhile (P15)', async () => {
    update.mockResolvedValueOnce({ status: 'not-allowed', state: 'Archived' });
    const { rerender } = show();
    type(code(), 'uae-sl');
    await press('Save changes');
    expect(refresh).toHaveBeenCalledTimes(1);
    rerender(page(found(aLanguage({ state: 'Archived' }))));
    expect(text()).toContain(
      'Your unsaved changes are still here. Restore this language to save them.',
    );
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(has('Discard changes')).toBe(true);
    expect(button('Restore').disabled).toBe(false);

    restore.mockResolvedValueOnce(saves({ state: 'Active' }));
    button('Restore').focus();
    await press('Restore');
    expect(code().value).toBe('uae-sl');
    // `Archive` takes its place, but waits for the changes, so it can't have focus.
    expect(button('Archive').disabled).toBe(true);
    expect(document.activeElement).toBe(heading());
  });

  it('are asked about by the browser when the tab closes, and only then', () => {
    const leaves = () => {
      const event = new Event('beforeunload', { cancelable: true });
      window.dispatchEvent(event);
      return event.defaultPrevented;
    };
    show();
    expect(leaves()).toBe(false);
    type(code(), 'uae-sl');
    expect(leaves()).toBe(true);
    type(code(), 'esl');
    expect(leaves()).toBe(false);
  });
});

describe('Back and Forward — requirement 1, L13', () => {
  it('find the changes again, and say so', async () => {
    const first = show();
    type(code(), 'uae-sl');
    first.unmount();
    vi.useFakeTimers();
    show();
    expect(code().value).toBe('uae-sl');
    expect(text()).toContain('Your unsaved changes are still here.');
    act(() => vi.advanceTimersByTime(200));
    expect(said('polite')).toEqual(['Your unsaved changes are still here.']);
    act(() => vi.advanceTimersByTime(3000));
    expect(said('polite')).toEqual(['']);
  });

  it('still know what the author started from, so nothing is overwritten silently', async () => {
    const first = show();
    type(code(), 'uae-sl');
    first.unmount();
    // Somebody else saved meanwhile, and the page shows it.
    show(aLanguage({ code: 'emsl' }));
    update.mockResolvedValueOnce(saves({ code: 'uae-sl' }));
    await press('Save changes');
    expect(update.mock.calls[0]![0].code).toEqual({ from: 'esl', to: 'uae-sl' });
  });

  it('still know it when more is typed after somebody else saved', async () => {
    const { rerender } = show();
    type(code(), 'uae-sl');
    rerender(page(found(aLanguage({ code: 'emsl', updatedAt: '2026-12-28T10:00:00.000Z' }))));
    type(code(), 'uae-sl2');
    update.mockResolvedValueOnce(saves({ code: 'uae-sl2' }));
    await press('Save changes');
    expect(update.mock.calls[0]![0].code).toEqual({ from: 'esl', to: 'uae-sl2' });
  });

  it('are sent once, however fast the button is pressed', async () => {
    update.mockResolvedValue(saves({ code: 'uae-sl' }));
    show();
    type(code(), 'uae-sl');
    const save = button('Save changes');
    await act(async () => {
      save.click();
      save.click();
    });
    expect(update).toHaveBeenCalledTimes(1);
    update.mockReset();
  });

  it('find a draft per Language', () => {
    languageDrafts.keep(draftId(PROJECT.id, 'another'), {
      from: draftOf(aLanguage()),
      to: { ...draftOf(aLanguage()), code: 'other' },
    });
    show();
    expect(code().value).toBe('esl');
    languageDrafts.keep(draftId(PROJECT.id, 'another'), null);
  });
});

describe('locales — P3, P4b', () => {
  const add = async (value: string) => {
    type(field(/^Add a locale/), value);
    await press('Add');
  };

  it('are added with a name field of their own', async () => {
    show();
    await add(' de ');
    expect(field('Name in German (de)').value).toBe('');
    expect(field(/^Add a locale/).value).toBe('');
    expect(said('polite')).toEqual(['German (de) was added.']);
    update.mockResolvedValueOnce(saves({}));
    await press('Save changes');
    expect(update.mock.calls[0]![0].supportedLocales).toEqual({
      from: ['ar', 'en', 'qaa'],
      to: ['ar', 'en', 'qaa', 'de'],
    });
  });

  it('are shown at once in the spelling they will have', async () => {
    show();
    await add(' en-gb ');
    expect(field('Name in British English (en-GB)').value).toBe('');
    expect(said('polite')).toEqual(['British English (en-GB) was added.']);
  });

  it('aren’t added twice, in whatever spelling', async () => {
    show();
    await add('AR');
    expect(text()).toContain('This language already has “AR”.');
    expect(has('Save changes')).toBe(false);
  });

  it('are removed without a question, and their name is kept', async () => {
    show();
    type(field(/^Name in Arabic/), 'changed');
    await press('Remove Arabic (ar)');
    expect(screen.queryByRole('textbox', { name: /Arabic/ })).toBeNull();
    expect(text()).toContain(`ar — ${ARABIC}`);
    expect(document.activeElement).toBe(button('Remove unknown language (qaa)'));
    await press('Remove unknown language (qaa)');
    expect(document.activeElement).toBe(field(/^Add a locale/));
    await press('Add again ar');
    expect(field(/^Name in Arabic/).value).toBe(ARABIC);
    expect(document.activeElement).toBe(button('Add again fr'));
  });

  it('that were removed before are listed with their names, and come back with them', async () => {
    show();
    expect(text()).toContain('Kept from removed locales:');
    await press('Add again fr');
    expect(field('Name in French (fr)').value).toBe('Langue des signes émiratie');
    expect(text()).not.toContain('Kept from removed locales:');
  });
});

describe('leaving with unsaved changes — L8, P17b', () => {
  const up = () => fireEvent.click(screen.getByRole('link', { name: 'Languages' }));

  it('isn’t asked about without any', () => {
    show();
    up();
    expect(follow).toHaveBeenCalledWith(LIST);
    expect(isOpenArrival(LIST)).toBe(true);
  });

  it('asks, and Stay changes nothing', async () => {
    const { container } = show();
    type(code(), 'uae-sl');
    screen.getByRole('link', { name: 'Languages' }).focus();
    up();
    const dialog = screen.getByRole('dialog', { name: 'Leave without saving?' });
    expect(dialog.textContent).toContain('Your changes to “Emirati Sign Language” aren’t saved.');
    expect(follow).not.toHaveBeenCalled();
    expect(await axe(container)).toHaveNoViolations();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Stay' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(code().value).toBe('uae-sl');
    expect(isOpenArrival(LIST)).toBe(false);
  });

  it('ends the draft when the author leaves without saving', async () => {
    show();
    type(code(), 'uae-sl');
    up();
    await press('Leave without saving');
    expect(push).toHaveBeenCalledWith(LIST);
    expect(languageDrafts.read(DRAFT)).toBeNull();
    expect(isOpenArrival(LIST)).toBe(true);
  });
});

describe('a conflict — L9, P18', () => {
  const conflicts: LanguageConflict[] = [
    { field: 'code', yours: 'uae-sl', stored: 'emsl' },
    { field: 'name', locale: 'ar', yours: 'أخرى', stored: null },
  ];
  const stored = aLanguage({
    code: 'emsl',
    translations: [],
    state: 'Active',
    updatedAgo: '1 minute ago',
  });
  async function meet() {
    update.mockResolvedValueOnce({ status: 'conflict', conflicts, language: stored });
    const rendered = show();
    type(code(), 'uae-sl');
    type(field(/^Name in Arabic/), 'أخرى');
    type(field(/^Name in unknown/), 'mine alone');
    await press('Save changes');
    return rendered;
  }
  const group = (name: string) => screen.getByRole('group', { name });
  const choose = (name: string, choice: RegExp) =>
    fireEvent.click(within(group(name)).getByRole('radio', { name: choice }));

  it('says that nothing was saved, and shows both values with none chosen', async () => {
    const { container } = await meet();
    const title = screen.getByRole('heading', {
      level: 2,
      name: 'This language was changed somewhere else',
    });
    expect(document.activeElement).toBe(title);
    expect(said('assertive')).toEqual([
      'This language was changed somewhere else. Nothing was saved.',
    ]);
    expect(text()).toContain('Changed somewhere else 1 minute ago');
    expect(group('Code').textContent).toContain('Yours: uae-slSaved now: emsl');
    expect(group('Name in Arabic (ar)').textContent).toContain('Saved now: No translation');
    for (const radio of screen.getAllByRole('radio')) {
      expect((radio as HTMLInputElement).checked).toBe(false);
    }
    expect(await axe(container)).toHaveNoViolations();
  });

  it('waits for every choice, then saves exactly those and the other changes', async () => {
    await meet();
    expect(button('Save these choices').disabled).toBe(true);
    choose('Code', /^Yours/);
    expect(button('Save these choices').disabled).toBe(true);
    choose('Name in Arabic (ar)', /^Saved now/);
    update.mockResolvedValueOnce(saves({ code: 'uae-sl' }));
    await press('Save these choices');
    expect(update.mock.calls[1]![0]).toEqual({
      projectId: PROJECT.id,
      languageId: ID,
      code: { from: 'emsl', to: 'uae-sl' },
      names: [{ locale: 'qaa', from: null, to: 'mine alone' }],
    });
    expect(document.activeElement).toBe(heading());
    expect(languageDrafts.read(DRAFT)).toBeNull();
  });

  it('asks again when it changed again meanwhile', async () => {
    await meet();
    choose('Code', /^Yours/);
    choose('Name in Arabic (ar)', /^Yours/);
    update.mockResolvedValueOnce({
      status: 'conflict',
      conflicts: [{ field: 'code', yours: 'uae-sl', stored: 'third' }],
      language: { ...stored, code: 'third' },
    });
    await press('Save these choices');
    expect(group('Code').textContent).toContain('Saved now: third');
    expect((screen.getAllByRole('radio')[0] as HTMLInputElement).checked).toBe(false);
    expect(button('Save these choices').disabled).toBe(true);
  });

  it('can end with what was saved somewhere else', async () => {
    await meet();
    await press('Discard my changes');
    expect(code().value).toBe('emsl');
    expect(update).toHaveBeenCalledTimes(1);
    expect(languageDrafts.read(DRAFT)).toBeNull();
    expect(document.activeElement).toBe(heading());
  });

  it('is settled in a narrow window too (requirement 2)', async () => {
    await meet();
    widen(false);
    choose('Code', /^Yours/);
    choose('Name in Arabic (ar)', /^Yours/);
    expect(button('Save these choices').disabled).toBe(false);
  });
});

describe('the lifecycle — P14, P15', () => {
  it.each([
    ['Draft', 'Activate', activate, 'Active', 'Archive'],
    ['Active', 'Archive', archive, 'Archived', 'Restore'],
    ['Archived', 'Restore', restore, 'Active', 'Archive'],
  ] as const)('%s: %s, and focus stays on what takes its place', async (...row) => {
    const [state, command, action, next, nextCommand] = row;
    action.mockResolvedValueOnce(saves({ state: next }));
    show(aLanguage({ state }));
    button(command).focus();
    await press(command);
    expect(action).toHaveBeenCalledWith(PROJECT.id, ID);
    expect(document.activeElement).toBe(button(nextCommand));
    expect(said('polite')).toEqual([`Emirati Sign Language is ${next.toLowerCase()}.`]);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('shows an archived Language as text (L10)', async () => {
    const { container } = show(aLanguage({ state: 'Archived' }));
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(text()).toContain(
      'This language is archived. Restore it to change it. Its code stays taken.',
    );
    const facts = [...container.querySelectorAll('dl > div')].map((fact) => fact.textContent);
    expect(facts).toEqual([
      'Codeesl',
      'Localesar, en (base), qaa',
      `Name in Arabic (ar)${ARABIC}`,
      'Name in English (en)Emirati Sign Language',
      'Name in unknown language (qaa)No translation',
      'Updated2 hours ago',
    ]);
    expect(await axe(container)).toHaveNoViolations();
  });

  it('keeps the state when the command fails, and Retry gives focus back', async () => {
    activate.mockResolvedValueOnce({ status: 'write-failed', traceId: TRACE, location: 'x.json' });
    show();
    await press('Activate');
    expect(errorSaidByItsButton().textContent).toContain('Can’t activate the language');
    expect(text()).toContain('○Draft');
    activate.mockResolvedValueOnce(saves({ state: 'Active' }));
    await press('Retry');
    expect(screen.queryByRole('button', { name: 'Retry' })).toBeNull();
    expect(document.activeElement).toBe(button('Archive'));
  });

  it('leaves focus on the heading when somebody else restored it before the changes are saved', async () => {
    languageDrafts.keep(DRAFT, {
      from: draftOf(aLanguage()),
      to: { ...draftOf(aLanguage()), code: 'uae-sl' },
    });
    restore.mockResolvedValueOnce({ status: 'not-allowed', state: 'Active' });
    const { rerender } = show(aLanguage({ state: 'Archived' }));
    button('Restore').focus();
    await press('Restore');
    rerender(page(found(aLanguage({ state: 'Active' }))));
    expect(document.activeElement).toBe(heading());
  });

  it('reads again when somebody else was first', async () => {
    activate.mockResolvedValueOnce({ status: 'not-allowed', state: 'Active' });
    const { rerender } = show();
    await press('Activate');
    expect(refresh).toHaveBeenCalledTimes(1);
    rerender(page(found(aLanguage({ state: 'Active' }))));
    expect(has('Archive')).toBe(true);
  });
});

describe('a narrow window — L12, L14, requirement 2', () => {
  const REASON = 'Changing a language needs a window at least 900px wide.';

  it('shows text when there is nothing unsaved, and the form is hidden', () => {
    show();
    expect(code().closest('.max-md\\:hidden')).toBeTruthy();
    expect(document.querySelector('dl')!.closest('.md\\:hidden')).toBeTruthy();
    const commands = screen.getAllByRole('button', { name: 'Activate' }) as HTMLButtonElement[];
    expect(commands.map((command) => command.disabled)).toEqual([false, true]);
    expect(commands[0]!.className).toContain('max-md:hidden');
    expect(text()).toContain(REASON);
  });

  it('keeps changes in fields that can only be read, and says what still works', async () => {
    const { container } = show();
    type(code(), 'uae-sl');
    widen(false);
    expect(code().closest('.max-md\\:hidden')).toBeNull();
    for (const input of screen.getAllByRole('textbox') as HTMLInputElement[]) {
      expect(input.readOnly).toBe(true);
    }
    expect(code().value).toBe('uae-sl');
    expect(text()).toContain(`${REASON} You can still save or discard what you changed.`);
    expect(screen.queryByRole('button', { name: /^(Add|Remove|Add again)/ })).toBeNull();
    for (const command of screen.getAllByRole('button', { name: 'Activate' })) {
      expect((command as HTMLButtonElement).disabled).toBe(true);
    }
    expect(await axe(container)).toHaveNoViolations();
    widen(true);
    expect(code().readOnly).toBe(false);
    expect(code().value).toBe('uae-sl');
  });

  it('saves them', async () => {
    update.mockResolvedValueOnce(saves({ code: 'uae-sl' }));
    show();
    type(code(), 'uae-sl');
    widen(false);
    await press('Save changes');
    expect(update).toHaveBeenCalledTimes(1);
    expect(code().closest('.max-md\\:hidden')).toBeTruthy();
    expect(document.querySelector('dl')!.textContent).toContain('uae-sl');
  });

  it('discards them', async () => {
    show();
    type(code(), 'uae-sl');
    widen(false);
    await press('Discard changes');
    expect(languageDrafts.read(DRAFT)).toBeNull();
    expect(document.querySelector('dl')!.textContent).toContain('esl');
  });

  it('asks before leaving too', () => {
    show();
    type(code(), 'uae-sl');
    widen(false);
    fireEvent.click(screen.getByRole('link', { name: 'Languages' }));
    expect(screen.getByRole('dialog', { name: 'Leave without saving?' })).toBeTruthy();
  });
});

describe('where nothing stored can be changed safely — ADR-006 WL-17', () => {
  const REASONS = {
    platform:
      'Changing a language is turned off because Studio can’t prevent other programs from changing its file while it’s being saved on this computer.',
    blocked:
      'Changing a language is turned off because the Windows component Studio needs for safe saving couldn’t start.',
  } as const;
  const buttons = (name: string) => screen.getAllByRole<HTMLButtonElement>('button', { name });
  /** There is one, it can't be pressed at any width, and it says why to everybody. */
  function expectUnavailable(name: string, reason: string) {
    const [only, ...others] = buttons(name);
    expect(others).toEqual([]);
    expect(only!.disabled).toBe(true);
    expect(only!.closest('.md\\:hidden, .max-md\\:hidden')).toBeNull();
    const described = document.getElementById(only!.getAttribute('aria-describedby')!);
    expect(described!.textContent).toBe(reason);
    expect(only!.parentElement!.querySelector('p[aria-hidden="true"]')!.textContent).toBe(reason);
  }

  it.each(['platform', 'blocked'] as const)(
    'shows the Language as text, with every command disabled and the reason beside it: %s',
    async (unavailable) => {
      const { container } = render(page(found(aLanguage(), unavailable)));
      expect(screen.queryByRole('textbox')).toBeNull();
      expect(document.querySelector('dl')!.closest('.md\\:hidden')).toBeNull();
      expect(document.querySelector('dl')!.textContent).toContain('esl');
      expectUnavailable('Save changes', REASONS[unavailable]);
      expectUnavailable('Activate', REASONS[unavailable]);
      expect(await axe(container)).toHaveNoViolations();
    },
  );

  it.each([
    ['Active', 'Archive'],
    ['Archived', 'Restore'],
  ] as const)('an %s Language’s command is disabled too: %s', (state, command) => {
    render(page(found(aLanguage({ state }), 'platform')));
    expectUnavailable(command, REASONS.platform);
  });

  it('keeps changes that were made before: they can be read and discarded, not saved', async () => {
    const { rerender } = show();
    type(code(), 'uae-sl');
    rerender(page(found(aLanguage(), 'blocked')));
    expect(code().value).toBe('uae-sl');
    expect(code().readOnly).toBe(true);
    expect(text()).not.toContain('needs a window');
    expectUnavailable('Save changes', REASONS.blocked);
    expect(update).not.toHaveBeenCalled();
    await press('Discard changes');
    expect(languageDrafts.read(DRAFT)).toBeNull();
    expect(screen.queryByRole('textbox')).toBeNull();
  });
});

describe('a Language that isn’t here or can’t be read — L11, L4', () => {
  it('is said in place, with the way to the others (P11)', async () => {
    const { container } = render(
      page({ status: 'not-here', missing: 'language', project: PROJECT }),
    );
    expect(screen.getByRole('main', { name: 'Can’t find that language' })).toBeTruthy();
    expect(text()).toContain(
      'It isn’t in “ArSL Curriculum”. Its file may have been moved or removed.',
    );
    const all = screen.getByRole('link', { name: 'Show all languages' });
    expect(all.getAttribute('href')).toBe(LIST);
    expect(await axe(container)).toHaveNoViolations();
  });

  it.each([
    ['a save', () => update.mockResolvedValueOnce({ status: 'not-here', missing: 'language' })],
    [
      'a command',
      () => activate.mockResolvedValueOnce({ status: 'not-here', missing: 'language' }),
    ],
  ])('is found out by %s, and then the heading has focus', async (how, answer) => {
    answer();
    const { rerender } = show();
    if (how === 'a save') type(code(), 'uae-sl');
    await press(how === 'a save' ? 'Save changes' : 'Activate');
    expect(refresh).toHaveBeenCalledTimes(1);
    rerender(page({ status: 'not-here', missing: 'language', project: PROJECT }));
    expect(document.activeElement).toBe(heading());
  });

  it('names the file, and offers Retry', async () => {
    const { container } = render(
      page({
        status: 'cant-read-languages',
        project: PROJECT,
        traceId: TRACE,
        location: 'x.json',
      }),
    );
    expect(screen.getByRole('alert').textContent).toContain('Studio couldn’t read x.json.');
    await press('Retry');
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(await axe(container)).toHaveNoViolations();
  });

  it('describes a Project that can’t be opened as the Workspace Entry does', () => {
    render(page({ status: 'unfinished-deletion', traceId: TRACE }));
    expect(screen.getByRole('heading', { name: 'Can’t open the project' })).toBeTruthy();
  });
});
