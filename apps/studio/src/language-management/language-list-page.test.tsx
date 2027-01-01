import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { CreateLanguageResult, LanguageView } from '@sayva/application';
import { axe } from '@sayva/vitest-config/axe';
import { clearOpenArrival, isOpenArrival, markOpenArrival } from '../workspace-entry/open-arrival';
import { LanguageListPage, type LanguagesResult } from './language-list-page';
import { LanguagesLoading } from './languages-area';
import { newLanguages } from './new-language-drawer';
import { follow, stubWindowWidth } from './test-stand-ins';
import { errorSaidByItsButton } from '../said-by-its-button';

/** The list of Languages and the New language drawer — frames L1 to L5 and L12. */

const { refresh, push, create } = vi.hoisted(() => ({
  refresh: vi.fn(),
  push: vi.fn(),
  create: vi.fn(),
}));
const router = { refresh, push };
vi.mock('next/navigation', () => ({ useRouter: () => router }));
vi.mock('next/link', () => import('./test-stand-ins'));
vi.mock('./language-actions', () => ({ createLanguageAction: create }));

const PROJECT = { id: '3f2504e0-4f89-41d3-9a0c-0305e82c3301', name: 'ArSL Curriculum' };
const PLACE = `/workspace/${PROJECT.id}/languages`;
const TRACE = '9b2c1e7a-5d3f-4a8e-9c61-0f4e2d7b8a13';

const aLanguage = (changes: Partial<LanguageView> = {}): LanguageView => ({
  id: 'id-esl',
  code: 'esl',
  name: 'Emirati Sign Language',
  baseLocale: { code: 'en', name: 'English' },
  supportedLocales: [
    { code: 'en', name: 'English' },
    { code: 'ar', name: 'Arabic' },
  ],
  translations: [],
  state: 'Draft',
  createdAgo: '3 days ago',
  updatedAgo: 'yesterday',
  createdAt: '2026-12-25T10:00:00.000Z',
  updatedAt: '2026-12-27T10:00:00.000Z',
  ...changes,
});
const THREE = [
  aLanguage({ id: 'id-arsl', code: 'arsl', name: 'Arabic Sign Language', state: 'Active' }),
  aLanguage(),
  aLanguage({
    id: 'id-ssl',
    code: 'ssl',
    name: 'لغة الإشارة السعودية',
    state: 'Archived',
    baseLocale: { code: 'ar', name: 'Arabic' },
    supportedLocales: [{ code: 'ar', name: 'Arabic' }],
  }),
];
const listed = (
  languages: readonly LanguageView[],
  changesUnavailable: 'platform' | 'blocked' | null = null,
): LanguagesResult => ({ status: 'listed', project: PROJECT, languages, changesUnavailable });
const show = (result: LanguagesResult) =>
  render(<LanguageListPage projectId={PROJECT.id} result={result} />);

let widen: (isWide: boolean) => void;
beforeEach(() => {
  widen = stubWindowWidth();
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
  clearOpenArrival();
  newLanguages.keep(PROJECT.id, null);
});

const newLanguage = () => screen.getAllByRole('button', { name: 'New language' })[0]!;
const heading = () => screen.getByRole('heading', { level: 1 });

describe('where no Language can be stored — ADR-006 WL-17', () => {
  const REASONS = {
    platform:
      'Creating a language is turned off because Studio can’t safely save a new language file on this computer.',
    blocked:
      'Creating projects and languages is turned off because Studio’s required Windows component couldn’t start.',
  } as const;

  it.each([
    ['platform', THREE],
    ['platform', []],
    ['blocked', THREE],
    ['blocked', []],
  ] as const)(
    'turns New language off before it is used, with the reason beside it: %s',
    async (unavailable, languages) => {
      const { container } = show(listed(languages, unavailable));
      const [only, ...others] = screen.getAllByRole<HTMLButtonElement>('button', {
        name: 'New language',
      });
      expect(others).toEqual([]);
      expect(only!.disabled).toBe(true);
      // At every width: neither of the two forms that a width would hide.
      expect(only!.closest('.md\\:hidden, .max-md\\:hidden')).toBeNull();
      const described = document.getElementById(only!.getAttribute('aria-describedby')!);
      expect(described!.textContent).toBe(REASONS[unavailable]);
      const beside = only!.parentElement!.querySelector('p[aria-hidden="true"]')!;
      expect(beside.textContent).toBe(REASONS[unavailable]);

      fireEvent.click(only!);
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(container.querySelectorAll('a[href]').length).toBeGreaterThan(languages.length);
      expect(await axe(container)).toHaveNoViolations();
    },
  );
});

describe('the list — L1', () => {
  it('is one page, named by its heading, with the Project above it', () => {
    show(listed(THREE));
    expect(screen.getByRole('main', { name: 'Languages' })).toBeTruthy();
    const up = screen.getByRole('link', { name: 'ArSL Curriculum' });
    expect(up.getAttribute('href')).toBe(`/workspace/${PROJECT.id}`);
    expect(screen.getByText('3 sign languages')).toBeTruthy();
    expect(screen.queryByText(/all projects/i)).toBeNull();
  });

  it('is a table with a name and real headers, in the order it was given', () => {
    show(listed(THREE));
    const table = screen.getByRole('table', { name: 'Languages' });
    expect(
      within(table)
        .getAllByRole('columnheader')
        .map((cell) => cell.textContent),
    ).toEqual(['Name', 'State', 'Code', 'Locales', 'Updated']);
    const rows = within(table).getAllByRole('row').slice(1);
    expect(rows.map((row) => row.textContent)).toEqual([
      'Arabic Sign Language●Activearslen, aryesterday',
      'Emirati Sign Language○Drafteslen, aryesterday',
      'لغة الإشارة السعودية▣Archivedsslaryesterday',
    ]);
    expect(rows[1]!.querySelector('time')?.dateTime).toBe('2026-12-27T10:00:00.000Z');
  });

  it('opens a Language by its name, and reads none before that', () => {
    show(listed(THREE));
    const link = within(screen.getByRole('table')).getByRole('link', { name: /Emirati/ });
    expect(link.getAttribute('href')).toBe(`${PLACE}/id-esl`);
    expect(link.dataset.prefetch).toBe('false');
    fireEvent.click(link);
    expect(follow).toHaveBeenCalledWith(`${PLACE}/id-esl`);
    expect(isOpenArrival(`${PLACE}/id-esl`)).toBe(true);
  });

  it('marks the arrival at the Workspace Entry as that page expects it', () => {
    show(listed(THREE));
    fireEvent.click(screen.getByRole('link', { name: 'ArSL Curriculum' }));
    expect(isOpenArrival(PROJECT.id)).toBe(true);
  });

  it('says which language a name is in, and lets it decide its direction', () => {
    show(listed(THREE));
    const name = within(screen.getByRole('table')).getByText('لغة الإشارة السعودية');
    expect([name.lang, name.dir]).toEqual(['ar', 'auto']);
  });

  it('counts one in the singular', () => {
    show(listed([aLanguage()]));
    expect(screen.getByText('1 sign language')).toBeTruthy();
  });

  it('has the same in a narrow window: name, code and state, and why it can’t create (L12)', () => {
    show(listed(THREE));
    const narrow = screen.getByRole('list');
    expect(narrow.className).toContain('md:hidden');
    expect(
      within(narrow)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual([
      'Arabic Sign Languagearsl●Active',
      'Emirati Sign Languageesl○Draft',
      'لغة الإشارة السعوديةssl▣Archived',
    ]);
    const [wide, disabled] = screen.getAllByRole('button', { name: 'New language' });
    expect(wide!.className).toContain('max-md:hidden');
    expect((disabled as HTMLButtonElement).disabled).toBe(true);
    expect(disabled!.closest('.md\\:hidden')).toBeTruthy();
    expect(
      screen.getAllByText('Creating a language needs a window at least 900px wide.').length,
    ).toBeGreaterThan(0);
  });

  it('passes an accessibility check', async () => {
    const { container } = show(listed(THREE));
    expect(await axe(container)).toHaveNoViolations();
  });
});

describe('without Languages, loading, and unreadable — L2 to L4', () => {
  it('offers the first one, and counts nothing', async () => {
    const { container } = show(listed([]));
    expect(screen.getAllByRole('heading', { name: 'No languages yet' }).length).toBeGreaterThan(0);
    expect(screen.queryByText(/0 sign languages/)).toBeNull();
    expect(screen.queryByRole('table')).toBeNull();
    fireEvent.click(newLanguage());
    expect(screen.getByRole('dialog', { name: 'New language' })).toBeTruthy();
    expect(await axe(container)).toHaveNoViolations();
  });

  it('says that it is loading', () => {
    render(<LanguagesLoading />);
    expect(screen.getByRole('main').getAttribute('aria-busy')).toBe('true');
    expect(screen.getByRole('status', { name: 'Loading languages' })).toBeTruthy();
  });

  const unreadable: LanguagesResult = {
    status: 'cant-read-languages',
    project: PROJECT,
    traceId: TRACE,
    location: 'x.json',
  };

  it('replaces the whole list with one error, and offers no New language (T4)', async () => {
    const { container } = show(unreadable);
    const error = screen.getByRole('alert');
    expect(error.textContent).toContain('Can’t read the languages');
    expect(error.textContent).toContain(
      'Studio couldn’t read x.json. Repair the file, or move it out of the folder, then try again. Your other projects aren’t affected.',
    );
    expect(error.textContent).toContain(TRACE);
    expect(screen.queryByRole('button', { name: 'New language' })).toBeNull();
    expect(screen.getByRole('link', { name: 'ArSL Curriculum' })).toBeTruthy();
    expect(await axe(container)).toHaveNoViolations();
  });

  it('reads again on Retry, and then the heading has focus', () => {
    const { rerender } = show(unreadable);
    expect(document.activeElement).toBe(document.body);
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(refresh).toHaveBeenCalledTimes(1);
    rerender(<LanguageListPage projectId={PROJECT.id} result={listed(THREE)} />);
    expect(document.activeElement).toBe(heading());
  });

  it('describes a Project that can’t be opened as the Workspace Entry does', () => {
    show({ status: 'cant-read', traceId: TRACE, location: 'p.sayva' });
    const main = screen.getByRole('main');
    expect(within(main).getByRole('heading').textContent).toBe('Can’t open the project');
    expect(main.textContent).toContain('Studio couldn’t read p.sayva.');
  });
});

describe('where focus goes on arrival', () => {
  it('is the heading after a link', () => {
    markOpenArrival(PLACE);
    show(listed(THREE));
    expect(document.activeElement).toBe(heading());
    expect(isOpenArrival(PLACE)).toBe(false);
  });

  it('is nowhere after a page load, Back or Forward', () => {
    show(listed(THREE));
    expect(document.activeElement).toBe(document.body);
  });
});

describe('the New language drawer — L5', () => {
  const field = (name: RegExp) => screen.getByRole('textbox', { name }) as HTMLInputElement;
  const type = (name: RegExp, value: string) =>
    fireEvent.change(field(name), { target: { value } });
  const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
  const settle = (result: CreateLanguageResult) => create.mockResolvedValueOnce(result);
  const drawer = () => screen.queryByRole('dialog');

  function open() {
    const page = show(listed(THREE));
    newLanguage().focus();
    fireEvent.click(newLanguage());
    return page;
  }
  function fill() {
    type(/^Name/, 'Omani Sign Language');
    type(/^Code/, 'omsl');
    type(/^Base locale/, 'en');
    type(/^Other locales/, 'ar, qaa,');
  }

  it('starts in Name, and Esc returns to the button', () => {
    open();
    expect(document.activeElement).toBe(field(/^Name/));
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(drawer()).toBeNull();
    expect(document.activeElement).toBe(newLanguage());
  });

  it('says before it is chosen that the base locale can’t be changed (P12)', () => {
    open();
    expect(
      screen.getByText('Every text must exist in it. It can’t be changed later.'),
    ).toBeTruthy();
  });

  it('sends what was typed, once', async () => {
    let answer!: (result: CreateLanguageResult) => void;
    create.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
    open();
    fill();
    // In the same moment, so before the button can say that it is busy.
    const button = screen.getByRole('button', { name: 'Create language' });
    act(() => {
      button.click();
      button.click();
    });
    press('Create language');
    expect(create).toHaveBeenCalledTimes(1);
    expect(create).toHaveBeenCalledWith({
      projectId: PROJECT.id,
      operationId: expect.stringMatching(/^[0-9a-f-]{36}$/),
      name: 'Omani Sign Language',
      code: 'omsl',
      baseLocale: 'en',
      otherLocales: ['ar', 'qaa'],
    });
    await act(async () => answer({ status: 'unsettled-copy' }));
  });

  it('opens the new Language once the list was read again, and keeps no draft', async () => {
    const steps: string[] = [];
    refresh.mockImplementationOnce(() => steps.push('refresh'));
    push.mockImplementationOnce((href: string) => steps.push(href));
    settle({ status: 'created', language: aLanguage({ id: 'id-new' }) });
    open();
    fill();
    await act(async () => press('Create language'));
    await waitFor(() => expect(push).toHaveBeenCalled());
    expect(steps).toEqual(['refresh', `${PLACE}/id-new`]);
    expect(isOpenArrival(`${PLACE}/id-new`)).toBe(true);
    expect(newLanguages.read(PROJECT.id)).toBeNull();
    // Still what was sent, not an empty form, until the page changes.
    expect(field(/^Code/).value).toBe('omsl');
  });

  it('opens nothing while the list is still being read (CO-6)', async () => {
    let arrived!: () => void;
    refresh.mockImplementationOnce(() => new Promise<void>((resolve) => (arrived = resolve)));
    settle({ status: 'created', language: aLanguage({ id: 'id-new' }) });
    open();
    fill();
    await act(async () => press('Create language'));
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(push).not.toHaveBeenCalled();
    await act(async () => arrived());
    expect(push).toHaveBeenCalledExactlyOnceWith(`${PLACE}/id-new`);
  });

  it('says to look at the list when the attempt can’t be recognised, and then trying again works', async () => {
    settle({ status: 'invalid', problems: [{ field: 'operationId', problem: 'malformed' }] });
    settle({ status: 'created', language: aLanguage({ id: 'id-new' }) });
    open();
    fill();
    // Whatever damaged it, only a kept draft can hold one like this.
    const draft = newLanguages.read(PROJECT.id)!;
    act(() => newLanguages.keep(PROJECT.id, { ...draft, operationId: 'damaged' }));
    await act(async () => press('Create language'));
    expect(create.mock.calls[0]![0].operationId).toBe('damaged');
    expect(drawer()!.textContent).toContain(
      'Studio couldn’t confirm whether the language was created. Check the language list before trying again.',
    );
    await act(async () => press('Create language'));
    expect(create.mock.calls[1]![0]).toMatchObject({
      operationId: expect.stringMatching(/^[0-9a-f-]{36}$/),
      name: 'Omani Sign Language',
      code: 'omsl',
    });
    await waitFor(() => expect(push).toHaveBeenCalledWith(`${PLACE}/id-new`));
  });

  it('checks nothing while typing, then shows every problem at its field', async () => {
    settle({
      status: 'invalid',
      problems: [
        { field: 'code', problem: 'taken', value: 'esl' },
        { field: 'supportedLocales', problem: 'malformed', value: 'b@d' },
        { field: 'supportedLocales', problem: 'repeated', value: 'en' },
      ],
    });
    open();
    type(/^Name/, 'x');
    type(/^Code/, '!');
    type(/^Code/, 'ESL');
    type(/^Other locales/, 'b@d, en, qaa');
    expect(document.querySelector('[aria-invalid="true"]')).toBeNull();
    await act(async () => press('Create language'));

    expect(document.activeElement).toBe(field(/^Code/));
    expect(document.querySelectorAll('[aria-invalid="true"]')).toHaveLength(2);
    const text = drawer()!.textContent!;
    expect(text).toContain(
      'Another language in this project already uses “esl”. Archived languages keep their code.',
    );
    expect(text).toContain(
      '“b@d” isn’t a language tag. Write one like ar or en-GB. You wrote “en” more than once.',
    );
    const said = [...document.querySelectorAll('[aria-live="assertive"]')].map(
      (region) => region.textContent,
    );
    expect(said).toContain('2 fields need your attention');
  });

  it('advises on a locale that nobody knows, and doesn’t refuse it (P4b)', async () => {
    settle({ status: 'invalid', problems: [{ field: 'code', problem: 'required' }] });
    open();
    type(/^Base locale/, 'en');
    type(/^Other locales/, 'ar, qaa');
    await act(async () => press('Create language'));
    expect(drawer()!.textContent).toContain(
      'Studio doesn’t know “qaa”. Check the spelling. You can keep it.',
    );
    expect(field(/^Other locales/).getAttribute('aria-invalid')).not.toBe('true');
  });

  it('keeps everything when it can’t be written, and tries again with the same id (N4)', async () => {
    settle({ status: 'write-failed', traceId: TRACE, location: 'x.json' });
    settle({ status: 'unsettled-copy' });
    open();
    fill();
    await act(async () => press('Create language'));
    const error = errorSaidByItsButton(drawer()!);
    expect(error.textContent).toContain('Can’t create the language');
    expect(error.textContent).toContain('Studio couldn’t write x.json.');
    expect(field(/^Code/).value).toBe('omsl');
    await act(async () => press('Retry'));
    const [first, second] = create.mock.calls.map(([sent]) => sent.operationId);
    expect(second).toBe(first);
    expect(screen.getByRole('alert').textContent).toContain('“Needs your attention”');
  });

  it('keeps what was typed when the page is left, with its id (requirement 1)', async () => {
    const { unmount } = open();
    fill();
    const { operationId } = newLanguages.read(PROJECT.id)!;
    unmount();
    open();
    expect(field(/^Other locales/).value).toBe('ar, qaa,');
    expect(within(drawer()!).getByText('What you typed before is still here.')).toBeTruthy();
    settle({ status: 'unsettled-copy' });
    await act(async () => press('Create language'));
    expect(create.mock.calls[0]![0].operationId).toBe(operationId);
  });

  it.each([
    ['Cancel', () => press('Cancel')],
    ['Esc', () => fireEvent.keyDown(document, { key: 'Escape' })],
  ])('%s discards it', (_, discard) => {
    open();
    fill();
    act(discard);
    expect(newLanguages.read(PROJECT.id)).toBeNull();
    fireEvent.click(newLanguage());
    expect(field(/^Name/).value).toBe('');
    expect(screen.queryByText('What you typed before is still here.')).toBeNull();
  });

  it('opens nothing when it was closed before the answer', async () => {
    let answer!: (result: CreateLanguageResult) => void;
    create.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
    open();
    fill();
    press('Create language');
    press('Cancel');
    await act(async () => answer({ status: 'created', language: aLanguage({ id: 'id-new' }) }));
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(push).not.toHaveBeenCalled();
  });

  it('can be finished but not typed in when the window is narrow', async () => {
    open();
    fill();
    widen(false);
    for (const input of within(drawer()!).getAllByRole('textbox')) {
      expect((input as HTMLInputElement).readOnly).toBe(true);
    }
    settle({ status: 'unsettled-copy' });
    await act(async () => press('Create language'));
    expect(create).toHaveBeenCalledTimes(1);
    widen(true);
    expect(field(/^Name/).readOnly).toBe(false);
    expect(field(/^Name/).value).toBe('Omani Sign Language');
  });

  it('is created with Ctrl+Enter', async () => {
    settle({ status: 'unsettled-copy' });
    open();
    fill();
    await act(async () => fireEvent.keyDown(field(/^Name/), { key: 'Enter', ctrlKey: true }));
    expect(create).toHaveBeenCalledTimes(1);
  });

  it('passes an accessibility check with problems shown', async () => {
    settle({
      status: 'invalid',
      problems: [
        { field: 'name', problem: 'required' },
        { field: 'code', problem: 'required' },
        { field: 'baseLocale', problem: 'required' },
      ],
    });
    const { container } = open();
    await act(async () => press('Create language'));
    expect(document.activeElement).toBe(field(/^Name/));
    expect(await axe(container)).toHaveNoViolations();
  });
});
