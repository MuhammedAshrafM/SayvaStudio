import { Suspense, startTransition, use, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { axe } from '@sayva/vitest-config/axe';
import type {
  CreateProjectResult,
  DuplicateProjectResult,
  OpenProjectResult,
  ProjectListView,
} from '@sayva/application';
import { SyButton } from '@sayva/design-system';
import { clearOpenArrival, isOpenArrival } from '../workspace-entry/open-arrival';
import { confirmDuplicateAction } from './confirm-duplicate-action';
import { createProjectAction } from './create-project-action';
import { duplicateProjectAction } from './duplicate-project-action';
import { DuplicateProjectDrawer } from './duplicate-project-drawer';
import { openProjectAction } from './open-project-action';
import { ProjectPickerBody, ProjectPickerFrame } from './project-picker.js';
import { FOLDER, FRAME, ROOT } from './test-stand-ins';
import { errorSaidByItsButton } from '../said-by-its-button';

/**
 * The Duplicate slice — Screens §04 §7 as closed by the Duplicate closure
 * (D1–D10), driven through the real frame, drawer and frozen primitives.
 *
 * The seams are create-project.test.tsx's: each Server Action is replaced by
 * a recorder — its real body is one call into a use case that
 * @sayva/application tests against the real contract, and
 * duplicate-project-action.test.ts runs Duplicate's against a real
 * workspace — and `useRouter` is replaced, because there is no App Router
 * here. Where the order of a re-scan matters, `routed` gives `refresh()` and
 * `push()` the App Router's transition semantics.
 */

const { refresh, push } = vi.hoisted(() => ({ refresh: vi.fn(), push: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh, push, replace: push }) }));
vi.mock('./duplicate-project-action', () => ({ duplicateProjectAction: vi.fn() }));
vi.mock('./create-project-action', () => ({ createProjectAction: vi.fn() }));
vi.mock('./open-project-action', () => ({ openProjectAction: vi.fn() }));
vi.mock('./delete-project-action', () => ({ deleteProjectAction: vi.fn() }));
vi.mock('./preview-deletion-action', () => ({ previewDeletionAction: vi.fn() }));
vi.mock('./confirm-duplicate-action', () => ({ confirmDuplicateAction: vi.fn() }));
vi.mock('./keep-copy-action', () => ({ keepCopyAction: vi.fn() }));
vi.mock('./review-deletion-action', () => ({ reviewDeletionAction: vi.fn() }));
vi.mock('./resume-deletion-action', () => ({ resumeDeletionAction: vi.fn() }));
vi.mock('./dismiss-copy-action', () => ({ dismissCopyAction: vi.fn() }));
const action = vi.mocked(duplicateProjectAction);
const confirmAction = vi.mocked(confirmDuplicateAction);
const createAction = vi.mocked(createProjectAction);
const openAction = vi.mocked(openProjectAction);

const SOURCE = 'id-2';
const COPY_ID = '7c9e6679-7425-40de-944b-e07fc1f90ae7';
const READ_WHERE = `${SOURCE}.sayva`;
const WRITE_WHERE = `${COPY_ID}.sayva`;

const listed: ProjectListView = {
  status: 'listed',
  projects: [
    {
      id: 'id-1',
      name: 'ArSL Curriculum',
      updatedAt: '2026-09-28T08:00:00.000Z',
      updatedAgo: '1h ago',
    },
    { id: SOURCE, name: 'BSL Pilot', updatedAt: '2026-09-25T09:00:00.000Z', updatedAgo: '3d ago' },
    {
      id: 'id-3',
      name: 'ASL Foundations',
      updatedAt: '2026-09-14T09:00:00.000Z',
      updatedAgo: '2w ago',
    },
  ],
};
const projects = listed.status === 'listed' ? listed.projects : [];
const firstRun: ProjectListView = { status: 'first-run' };
const listFailed: ProjectListView = {
  status: 'error',
  traceId: '0d1e2f3a-4b5c-4d6e-8f70-9a8b7c6d5e4f',
  location: FOLDER,
};
/** What a re-scan finds once the copy is written: newest first, as PP-04 orders it. */
const listedWithCopy: ProjectListView = {
  status: 'listed',
  projects: [
    {
      id: COPY_ID,
      name: 'BSL Pilot — Spring',
      updatedAt: '2026-09-29T10:00:00.000Z',
      updatedAgo: '0m ago',
    },
    ...projects,
  ],
};
/** What a re-scan finds once a file is gone. */
const listedWithout = (id: string): ProjectListView => ({
  status: 'listed',
  projects: projects.filter((p) => p.id !== id),
});

const duplicated = (name = 'BSL Pilot — Spring'): DuplicateProjectResult => ({
  status: 'duplicated',
  project: {
    id: COPY_ID,
    name,
    schemaVersion: 1,
    state: 'Created',
    createdAt: '2026-09-29T10:00:00.000Z',
    updatedAt: '2026-09-29T10:00:00.000Z',
    tags: [],
  },
});
const invalidName: DuplicateProjectResult = { status: 'invalid-name' };
const notHere: DuplicateProjectResult = { status: 'not-here' };
const cantRead = (traceId: string): DuplicateProjectResult => ({
  status: 'cant-read',
  traceId,
  location: READ_WHERE,
});
const writeFailed = (traceId: string): DuplicateProjectResult => ({
  status: 'write-failed',
  traceId,
  location: WRITE_WHERE,
  leftovers: 'none',
});

const TOKEN = 'page-token-1';
const picker = (view: ProjectListView, copyToken = TOKEN) => (
  <ProjectPickerFrame {...FRAME}>
    <ProjectPickerBody writingUnavailable={null} root={ROOT} view={view} copyToken={copyToken} />
  </ProjectPickerFrame>
);

beforeEach(() => {
  action.mockReset();
  confirmAction.mockReset();
  createAction.mockReset();
  openAction.mockReset();
  refresh.mockReset();
  push.mockReset();
});
afterEach(() => {
  clearOpenArrival();
});

// --- the route, as the App Router serves it --------------------------------

type Deferred<T> = { promise: Promise<T>; resolve: (value: T) => void };

function deferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => (resolve = done));
  return { promise, resolve };
}

type Payload = { kind: 'picker'; view: ProjectListView } | { kind: 'workspace'; href: string };

/**
 * The route as the App Router serves it — create-project.test.tsx's harness.
 * `refresh()` and `push()` each start a transition that renders the route
 * from a deferred server payload, so the screen already shown stays until
 * the test resolves it. A `picker` payload keeps the frame, and the drawer in
 * it, mounted; a `workspace` payload replaces the whole Picker.
 */
async function routed(view: ProjectListView) {
  const rescans: Deferred<Payload>[] = [];
  const navigations: { href: string; payload: Deferred<Payload> }[] = [];
  let show!: (payload: Promise<Payload>) => void;

  function Screen({ payload }: { payload: Promise<Payload> }) {
    const shown = use(payload);
    return shown.kind === 'workspace' ? <main aria-label="Workspace Entry" /> : picker(shown.view);
  }
  function Route() {
    const [payload, setPayload] = useState(() =>
      Promise.resolve<Payload>({ kind: 'picker', view }),
    );
    show = setPayload;
    return (
      <Suspense fallback={null}>
        <Screen payload={payload} />
      </Suspense>
    );
  }

  refresh.mockImplementation(() => {
    const payload = deferred<Payload>();
    rescans.push(payload);
    startTransition(() => show(payload.promise));
  });
  push.mockImplementation((href: string) => {
    const payload = deferred<Payload>();
    navigations.push({ href, payload });
    startTransition(() => show(payload.promise));
  });

  await act(async () => {
    render(<Route />);
  });

  return {
    rescans,
    navigations,
    /** The pending re-scan answers with this list. */
    rescanned: (next: ProjectListView) =>
      act(async () => rescans.at(-1)!.resolve({ kind: 'picker', view: next })),
    /** The pending navigation lands on the Workspace Entry. */
    arrived: () =>
      act(async () =>
        navigations.at(-1)!.payload.resolve({ kind: 'workspace', href: navigations.at(-1)!.href }),
      ),
  };
}

// --- helpers -------------------------------------------------------------

const rowNamed = (name: string) =>
  screen.getAllByRole('listitem').find((item) => item.firstChild?.textContent === name)!;
/** A row's Duplicate from bp.md up — the enabled one. */
const duplicateOf = (name: string) =>
  within(rowNamed(name)).getAllByRole('button', { name: 'Duplicate' })[0]!;
const openOf = (name: string) => within(rowNamed(name)).getByRole('button', { name: 'Open' });
const headerNewProject = () =>
  within(screen.getByRole('heading', { level: 1 }).closest('header')!).getAllByRole('button', {
    name: 'New Project',
  })[0]!;

/** A real click moves focus to the button first, which jsdom's click does not. */
function press(button: HTMLElement) {
  button.focus();
  fireEvent.click(button);
}

const drawer = () => screen.getByRole('dialog', { name: 'Duplicate' });
const queryDrawer = () => screen.queryByRole('dialog', { name: 'Duplicate' });
const nameField = () => within(drawer()).getByRole('textbox', { name: 'Project name' });
const confirmButton = () => within(drawer()).getByRole('button', { name: 'Duplicate Project' });
const cancelButton = () => within(drawer()).getByRole('button', { name: 'Cancel' });
const retryButton = () => within(drawer()).getByRole('button', { name: 'Retry' });
const liveRegion = () => document.querySelector('[aria-live="assertive"]')!;

function openDuplicate(name = 'BSL Pilot') {
  press(duplicateOf(name));
  return drawer();
}

function type(value: string) {
  fireEvent.change(nameField(), { target: { value } });
}

/** Submits and lets the action's promise settle. */
async function submit(via: 'button' | 'cmd-enter' = 'button') {
  await act(async () => {
    if (via === 'button') press(confirmButton());
    else fireEvent.keyDown(drawer(), { key: 'Enter', metaKey: true });
  });
}

/** Resolves a held action result and lets what it starts run. */
const answer = <T,>(held: Deferred<T>, value: T) => act(async () => held.resolve(value));

/**
 * The error block, found by its Retry. One that takes focus is not an alert —
 * Retry's description says it — so looking for the role would miss it, and
 * finding none would prove nothing.
 */
const queryErrorBlock = (scope: HTMLElement = document.body) =>
  within(scope).queryByRole('button', { name: 'Retry' })?.parentElement ?? null;
const errorBlock = (scope: HTMLElement = document.body) =>
  within(scope).getByRole('button', { name: 'Retry' }).parentElement!;

function describedBy(element: Element): string {
  return (element.getAttribute('aria-describedby') ?? '')
    .split(/\s+/)
    .filter(Boolean)
    .map((id) => document.getElementById(id)?.textContent ?? '')
    .join(' ')
    .trim();
}

function classOf(node: React.ReactElement) {
  const { container, unmount } = render(node);
  const className = container.querySelector('button')!.className;
  unmount();
  return className;
}

// --- the row (D1) ----------------------------------------------------------

describe('the row — Open, then Duplicate (D1)', () => {
  it("opens the Duplicate drawer for that row's Project", async () => {
    action.mockResolvedValue(invalidName);
    render(picker(listed));
    openDuplicate('BSL Pilot');
    await submit();
    expect(action).toHaveBeenCalledWith(SOURCE, '', TOKEN, expect.any(String));
  });

  it('shows no Duplicate on a row Open found unreadable — the inline error replaces both', async () => {
    const unreadable: OpenProjectResult = {
      status: 'cant-read',
      traceId: 't-open',
      location: READ_WHERE,
    };
    openAction.mockResolvedValue(unreadable);
    render(picker(listed));

    await act(async () => press(openOf('BSL Pilot')));
    await act(async () => new Promise((resolve) => setTimeout(resolve, 0)));

    const row = screen.getAllByRole('listitem')[1]!;
    expect(errorBlock(row)).toBeTruthy();
    expect(within(row).queryByRole('button', { name: 'Duplicate' })).toBeNull();
    expect(within(row).queryByRole('button', { name: 'Open' })).toBeNull();
    // The other rows keep both actions.
    expect(
      within(rowNamed('ArSL Curriculum')).getAllByRole('button', { name: 'Duplicate' }),
    ).toHaveLength(2);
  });
});

// --- the drawer (D2) -------------------------------------------------------

describe('the drawer (D2)', () => {
  it('is SyDrawer: a non-modal dialog labelled by its title, "Duplicate"', () => {
    render(picker(listed));
    const dialog = openDuplicate();

    expect(dialog.getAttribute('aria-modal')).toBe('false');
    expect(within(dialog).getByRole('heading', { level: 2, name: 'Duplicate' })).toBeTruthy();
  });

  it('holds one field, "Project name", empty — never prefilled', () => {
    render(picker(listed));
    const dialog = openDuplicate();

    expect(within(dialog).getAllByRole('textbox')).toHaveLength(1);
    expect((nameField() as HTMLInputElement).value).toBe('');
  });

  it('never names the source inside the drawer', () => {
    render(picker(listed));
    const dialog = openDuplicate('BSL Pilot');
    expect(within(dialog).queryByText(/BSL Pilot/)).toBeNull();
  });

  it('has Cancel (secondary) and Duplicate Project (primary) as its footer actions', () => {
    render(picker(listed));
    openDuplicate();

    expect(cancelButton().className).toBe(classOf(<SyButton variant="secondary">x</SyButton>));
    expect(confirmButton().className).toBe(classOf(<SyButton>x</SyButton>));
    expect(
      within(drawer())
        .getAllByRole('button')
        .map((b) => b.textContent),
    ).toEqual(['Cancel', 'Duplicate Project']);
  });

  it('takes focus into its panel, not the name field', () => {
    render(picker(listed));
    const dialog = openDuplicate();
    expect(document.activeElement).toBe(dialog);
  });

  it('passes an accessibility check, open', async () => {
    const { container } = render(picker(listed));
    openDuplicate();
    expect(await axe(container)).toHaveNoViolations();
  });
});

// --- validation (D3) -------------------------------------------------------

describe('validation — Domain decides, on submission only (D3)', () => {
  it('shows nothing while the author types, and calls nothing', () => {
    render(picker(listed));
    openDuplicate();
    for (const value of ['', '   ', 'A', '']) type(value);

    expect(nameField().getAttribute('aria-invalid')).toBeNull();
    expect(screen.queryByText('Give the project a name.')).toBeNull();
    expect(action).not.toHaveBeenCalled();
  });

  it('sends the source and what was typed, untouched — Domain judges it', async () => {
    action.mockResolvedValue(invalidName);
    render(picker(listed));
    openDuplicate();
    type('   ');
    await submit();
    expect(action).toHaveBeenCalledWith(SOURCE, '   ', TOKEN, expect.any(String));
  });

  it('shows "Give the project a name." on the field when the name is refused, and stays open', async () => {
    action.mockResolvedValue(invalidName);
    render(picker(listed));
    openDuplicate();
    await submit();

    expect(nameField().getAttribute('aria-invalid')).toBe('true');
    expect(describedBy(nameField())).toContain('Give the project a name.');
    expect(drawer()).toBeTruthy();
    expect(refresh).not.toHaveBeenCalled();
  });

  it('submits on ⌘Enter too, per SyDrawer', async () => {
    action.mockResolvedValue(invalidName);
    render(picker(listed));
    openDuplicate();
    await submit('cmd-enter');

    expect(action).toHaveBeenCalledTimes(1);
    expect(nameField().getAttribute('aria-invalid')).toBe('true');
  });

  it('keeps the message while the author types, until the next result replaces it', async () => {
    action.mockResolvedValueOnce(invalidName).mockResolvedValueOnce(writeFailed('t-1'));
    render(picker(listed));
    openDuplicate();
    await submit();

    type('BSL Pilot — Spring');
    expect(nameField().getAttribute('aria-invalid')).toBe('true');

    await submit();
    expect(nameField().getAttribute('aria-invalid')).toBeNull();
    expect(errorBlock(drawer())).toBeTruthy();
  });

  it('passes an accessibility check, invalid', async () => {
    action.mockResolvedValue(invalidName);
    const { container } = render(picker(listed));
    openDuplicate();
    await submit();
    expect(await axe(container)).toHaveNoViolations();
  });
});

// --- busy (D4) ---------------------------------------------------------------

describe('busy — SyButton loading, the drawer open (D4)', () => {
  async function busy() {
    const held = deferred<DuplicateProjectResult>();
    action.mockReturnValue(held.promise);
    render(picker(listed));
    openDuplicate();
    type('BSL Pilot — Spring');
    await submit();
    return held;
  }

  it("keeps the drawer open and the name, with Duplicate Project in SyButton's loading state", async () => {
    await busy();

    expect(drawer()).toBeTruthy();
    expect((nameField() as HTMLInputElement).value).toBe('BSL Pilot — Spring');
    expect(confirmButton().getAttribute('aria-busy')).toBe('true');
    expect(confirmButton().textContent).toContain('Duplicate Project');
    // Loading, not disabled: focus stays on it (SyButton's contract).
    expect(confirmButton().hasAttribute('disabled')).toBe(false);
    expect(document.activeElement).toBe(confirmButton());
  });

  it('keeps Cancel available', async () => {
    await busy();
    expect(cancelButton().hasAttribute('disabled')).toBe(false);
    expect(cancelButton().getAttribute('aria-busy')).toBeNull();
  });

  it('refuses a second submission, by click and by ⌘Enter', async () => {
    await busy();
    await submit();
    await submit('cmd-enter');
    expect(action).toHaveBeenCalledTimes(1);
  });

  it('passes an accessibility check, busy', async () => {
    await busy();
    expect(await axe(document.body)).toHaveNoViolations();
  });
});

// --- duplicated (D5) ---------------------------------------------------------

describe('duplicated — close, re-scan, focus back, nothing opens (D5)', () => {
  it('closes the drawer without waiting for the re-scan it starts', async () => {
    const route = await routed(listed);
    action.mockResolvedValue(duplicated());
    openDuplicate();
    type('BSL Pilot — Spring');
    await submit();

    // Closed while the one re-scan is still unanswered — unlike D6.
    expect(queryDrawer()).toBeNull();
    expect(route.rescans).toHaveLength(1);
    expect(screen.getAllByRole('listitem')).toHaveLength(3);

    await route.rescanned(listedWithCopy);
    expect(screen.getAllByRole('listitem')).toHaveLength(4);
  });

  it("returns focus to the source row's Duplicate, and it stays there as the copy arrives first", async () => {
    const route = await routed(listed);
    action.mockResolvedValue(duplicated());
    const trigger = duplicateOf('BSL Pilot');
    openDuplicate('BSL Pilot');
    type('BSL Pilot — Spring');
    await submit();

    expect(document.activeElement).toBe(trigger);
    await route.rescanned(listedWithCopy);

    expect(screen.getAllByRole('listitem').map((item) => item.firstChild?.textContent)).toEqual([
      'BSL Pilot — Spring',
      'ArSL Curriculum',
      'BSL Pilot',
      'ASL Foundations',
    ]);
    expect(document.activeElement).toBe(trigger);
    expect(trigger.isConnected).toBe(true);
  });

  it('opens nothing, marks no arrival and announces nothing', async () => {
    action.mockResolvedValue(duplicated());
    render(picker(listed));
    openDuplicate();
    type('BSL Pilot — Spring');
    await submit();

    expect(push).not.toHaveBeenCalled();
    expect(isOpenArrival(COPY_ID)).toBe(false);
    expect(liveRegion().textContent).toBe('');
  });
});

// --- not here (D6) -----------------------------------------------------------

describe('the source is not here — busy until the re-scan settles (D6)', () => {
  async function missing() {
    const route = await routed(listed);
    action.mockResolvedValue(notHere);
    openDuplicate('BSL Pilot');
    type('BSL Pilot — Spring');
    await submit();
    return route;
  }

  it('stays open and busy while the list re-scans, and announces nothing yet', async () => {
    const route = await missing();

    expect(route.rescans).toHaveLength(1);
    expect(drawer()).toBeTruthy();
    expect(confirmButton().getAttribute('aria-busy')).toBe('true');
    expect(liveRegion().textContent).toBe('');
    // Still busy: a second submission is refused.
    await submit();
    expect(action).toHaveBeenCalledTimes(1);
  });

  it('closes once the re-scan has rendered, then announces exactly "Can’t find that project"', async () => {
    const route = await missing();
    await route.rescanned(listedWithout(SOURCE));

    expect(screen.queryByText('BSL Pilot')).toBeNull();
    expect(queryDrawer()).toBeNull();
    expect(liveRegion().textContent).toBe('Can’t find that project');
    expect(push).not.toHaveBeenCalled();
  });

  it('sends focus to no removed control — it is left where the drawer leaves it', async () => {
    const route = await missing();
    await route.rescanned(listedWithout(SOURCE));
    expect(document.activeElement).toBe(document.body);
  });

  it('settles on first-run too, when the source was the last Project', async () => {
    const route = await missing();
    await route.rescanned(firstRun);

    expect(screen.getAllByRole('heading', { name: 'No projects yet' }).length).toBeGreaterThan(0);
    expect(queryDrawer()).toBeNull();
    expect(liveRegion().textContent).toBe('Can’t find that project');
    expect(document.activeElement).toBe(document.body);
  });

  it("settles on the list's own error too, and its Retry takes no focus", async () => {
    const route = await missing();
    await route.rescanned(listFailed);

    expect(screen.getByRole('heading', { name: 'Can’t read the projects folder' })).toBeTruthy();
    expect(queryDrawer()).toBeNull();
    // Both are assertive: the list's alert and then this announcement — the
    // overlap risk is recorded, and no delay is added between them.
    expect(liveRegion().textContent).toBe('Can’t find that project');
    expect(document.activeElement).toBe(document.body);
  });

  it('returns focus to the source row by A07 when the re-scan still lists it', async () => {
    const route = await missing();
    await route.rescanned(listed);

    expect(queryDrawer()).toBeNull();
    expect(document.activeElement).toBe(duplicateOf('BSL Pilot'));
    expect(liveRegion().textContent).toBe('Can’t find that project');
  });

  it('announces nothing when the author closes the drawer during the wait — the re-scan stands', async () => {
    const route = await missing();
    press(cancelButton());
    expect(queryDrawer()).toBeNull();

    await route.rescanned(listedWithout(SOURCE));
    expect(liveRegion().textContent).toBe('');
    expect(route.rescans).toHaveLength(1);
  });
});

// --- can't read and write-failed (D7, D8) -----------------------------------

describe.each([
  ['the source cannot be read (D7)', cantRead, READ_WHERE],
  ['the copy cannot be written (D8)', writeFailed, WRITE_WHERE],
] as const)('%s', (_label, failure, where) => {
  async function failOnce(traceId = 't-1') {
    action.mockResolvedValueOnce(failure(traceId));
    render(picker(listed));
    openDuplicate();
    type('BSL Pilot — Spring');
    await submit();
  }

  it('keeps the drawer open and the typed name', async () => {
    await failOnce();
    expect(drawer()).toBeTruthy();
    expect((nameField() as HTMLInputElement).value).toBe('BSL Pilot — Spring');
  });

  it(`shows "Can’t duplicate the project", the location and the trace ID, below the field`, async () => {
    await failOnce('t-1');
    const panel = errorBlock(drawer());

    expect(
      within(panel).getByRole('heading', { level: 3, name: 'Can’t duplicate the project' }),
    ).toBeTruthy();
    expect(panel.textContent).toContain(where);
    expect(panel.textContent).toContain('t-1');
    // Never on the field: its invalid state is the name's alone.
    expect(nameField().getAttribute('aria-invalid')).toBeNull();
  });

  it("hands Retry focus, because the author's submission caused the state", async () => {
    await failOnce();
    expect(document.activeElement).toBe(retryButton());
  });

  it('describes Retry by what failed, where, and the trace ID', async () => {
    await failOnce('t-1');
    const says = errorSaidByItsButton(drawer()).textContent;
    expect(says).toMatch(/^Can’t duplicate the project/);
    expect(says).toContain(`${where}Trace ID t-1`);
  });

  it('does not re-scan the list, and opens and announces nothing', async () => {
    await failOnce();
    expect(refresh).not.toHaveBeenCalled();
    expect(push).not.toHaveBeenCalled();
    expect(liveRegion().textContent).toBe('');
  });

  it('passes an accessibility check', async () => {
    await failOnce();
    expect(await axe(document.body)).toHaveNoViolations();
  });
});

// --- Retry (D9) --------------------------------------------------------------

describe('Retry — the whole command again, with the name now in the field (D9)', () => {
  async function failed() {
    action.mockResolvedValueOnce(cantRead('t-1'));
    render(picker(listed));
    openDuplicate();
    type('BSL Pilot — Spring');
    await submit();
  }

  it('sends the source and the current field value, not the one that failed', async () => {
    await failed();
    action.mockResolvedValueOnce(writeFailed('t-2'));
    type('BSL Pilot — Autumn');
    await act(async () => press(retryButton()));

    expect(action).toHaveBeenNthCalledWith(
      2,
      SOURCE,
      'BSL Pilot — Autumn',
      TOKEN,
      expect.any(String),
    );
  });

  it('shows a refused name on the field, replacing the panel', async () => {
    await failed();
    action.mockResolvedValueOnce(invalidName);
    type('');
    await act(async () => press(retryButton()));

    expect(nameField().getAttribute('aria-invalid')).toBe('true');
    expect(queryErrorBlock(drawer())).toBeNull();
  });

  it('gives a second failure its own panel, which hands Retry focus again', async () => {
    await failed();
    action.mockResolvedValueOnce(writeFailed('t-2'));
    await act(async () => press(retryButton()));

    const panel = errorBlock(drawer());
    expect(panel.textContent).toContain('t-2');
    expect(panel.textContent).not.toContain('t-1');
    expect(document.activeElement).toBe(retryButton());
  });

  it('closes and re-scans when it succeeds', async () => {
    await failed();
    action.mockResolvedValueOnce(duplicated());
    await act(async () => press(retryButton()));

    expect(queryDrawer()).toBeNull();
    expect(refresh).toHaveBeenCalledTimes(1);
  });
});

// --- sessions (DP-6) ---------------------------------------------------------

describe('one drawer at a time — sessions', () => {
  describe('the same trigger does nothing', () => {
    it("keeps the open Duplicate drawer and what was typed when that row's Duplicate is pressed again", () => {
      render(picker(listed));
      const first = openDuplicate('BSL Pilot');
      type('Draft');
      press(duplicateOf('BSL Pilot'));

      expect(drawer()).toBe(first);
      expect((nameField() as HTMLInputElement).value).toBe('Draft');
    });

    it("keeps the open Create drawer and what was typed when the header's New Project is pressed again", () => {
      render(picker(listed));
      press(headerNewProject());
      const first = screen.getByRole('dialog', { name: 'New Project' });
      fireEvent.change(within(first).getByRole('textbox', { name: 'Project name' }), {
        target: { value: 'Draft' },
      });
      press(headerNewProject());

      const again = screen.getByRole('dialog', { name: 'New Project' });
      expect(again).toBe(first);
      expect((within(again).getByRole('textbox') as HTMLInputElement).value).toBe('Draft');
    });

    it("treats first-run's New Project and the header's as the same drawer", () => {
      render(picker(firstRun));
      const [wide] = screen.getAllByRole('status');
      press(within(wide!).getByRole('button', { name: 'New Project' }));
      const first = screen.getByRole('dialog', { name: 'New Project' });
      fireEvent.change(within(first).getByRole('textbox'), { target: { value: 'Draft' } });

      press(within(wide!).getByRole('button', { name: 'New Project' }));
      press(headerNewProject());
      expect(screen.getByRole('dialog', { name: 'New Project' })).toBe(first);
      expect((within(first).getByRole('textbox') as HTMLInputElement).value).toBe('Draft');
    });
  });

  describe('another trigger replaces the drawer, with a fresh SyDrawer', () => {
    it("mounts a new drawer for another row's Duplicate: empty, and focus in its panel", () => {
      render(picker(listed));
      const first = openDuplicate('BSL Pilot');
      type('Draft');
      press(duplicateOf('ASL Foundations'));

      const second = drawer();
      expect(second).not.toBe(first);
      expect(first.isConnected).toBe(false);
      expect((nameField() as HTMLInputElement).value).toBe('');
      expect(document.activeElement).toBe(second);
      expect(screen.getAllByRole('dialog')).toHaveLength(1);
    });

    it("sends the new drawer's submissions for its own row", async () => {
      action.mockResolvedValue(invalidName);
      render(picker(listed));
      openDuplicate('BSL Pilot');
      press(duplicateOf('ASL Foundations'));
      await submit();
      expect(action).toHaveBeenCalledWith('id-3', '', TOKEN, expect.any(String));
    });

    it("returns focus to the new drawer's own trigger when it closes", () => {
      render(picker(listed));
      openDuplicate('BSL Pilot');
      press(duplicateOf('ASL Foundations'));
      press(cancelButton());
      expect(document.activeElement).toBe(duplicateOf('ASL Foundations'));
    });

    it('replaces Duplicate with Create when New Project is pressed', () => {
      render(picker(listed));
      openDuplicate();
      press(headerNewProject());

      expect(queryDrawer()).toBeNull();
      const create = screen.getByRole('dialog', { name: 'New Project' });
      expect(document.activeElement).toBe(create);
    });

    it('replaces Create with Duplicate when a row’s Duplicate is pressed', () => {
      render(picker(listed));
      press(headerNewProject());
      openDuplicate();

      expect(screen.queryByRole('dialog', { name: 'New Project' })).toBeNull();
      expect(document.activeElement).toBe(drawer());
    });
  });

  describe('Cancel and Escape end the session', () => {
    it.each([
      ['Cancel', () => press(cancelButton())],
      ['Escape', () => fireEvent.keyDown(drawer(), { key: 'Escape' })],
    ] as const)('%s closes the drawer and returns focus to its Duplicate', (_label, close) => {
      render(picker(listed));
      openDuplicate('BSL Pilot');
      close();

      expect(queryDrawer()).toBeNull();
      expect(document.activeElement).toBe(duplicateOf('BSL Pilot'));
    });
  });

  describe('a late result from an ended session', () => {
    async function heldThenClosed(end: 'cancel' | 'escape' | 'replace') {
      const held = deferred<DuplicateProjectResult>();
      action.mockReturnValueOnce(held.promise);
      render(picker(listed));
      openDuplicate('BSL Pilot');
      type('BSL Pilot — Spring');
      await submit();
      if (end === 'cancel') press(cancelButton());
      if (end === 'escape') fireEvent.keyDown(drawer(), { key: 'Escape' });
      if (end === 'replace') press(duplicateOf('ASL Foundations'));
      return held;
    }

    it.each(['cancel', 'escape'] as const)(
      'a copy written after %s still re-scans — and shows, announces and focuses nothing',
      async (end) => {
        const held = await heldThenClosed(end);
        const focused = document.activeElement;
        await answer(held, duplicated());

        expect(refresh).toHaveBeenCalledTimes(1);
        expect(queryDrawer()).toBeNull();
        expect(liveRegion().textContent).toBe('');
        expect(document.activeElement).toBe(focused);
        expect(push).not.toHaveBeenCalled();
      },
    );

    it('a source gone after Cancel re-scans, and announces nothing', async () => {
      const held = await heldThenClosed('cancel');
      await answer(held, notHere);

      expect(refresh).toHaveBeenCalledTimes(1);
      expect(liveRegion().textContent).toBe('');
    });

    it.each([
      ['a refused name', invalidName],
      ['an unreadable source', cantRead('t-late')],
      ['a failed write', writeFailed('t-late')],
    ] as const)('%s after Cancel changes nothing at all', async (_label, late) => {
      const held = await heldThenClosed('cancel');
      await answer(held, late);

      expect(refresh).not.toHaveBeenCalled();
      expect(queryDrawer()).toBeNull();
      expect(queryErrorBlock()).toBeNull();
    });

    it.each([
      ['a copy written', duplicated()],
      ['a source gone', notHere],
      ['a refused name', invalidName],
      ['a failed write', writeFailed('t-late')],
    ] as const)(
      '%s after replacement leaves the new drawer exactly as it was',
      async (_label, late) => {
        const held = await heldThenClosed('replace');
        const replacement = drawer();
        type('Second draft');
        nameField().focus();
        await answer(held, late);

        expect(drawer()).toBe(replacement);
        expect((nameField() as HTMLInputElement).value).toBe('Second draft');
        expect(nameField().getAttribute('aria-invalid')).toBeNull();
        expect(queryErrorBlock(drawer())).toBeNull();
        expect(confirmButton().getAttribute('aria-busy')).toBeNull();
        expect(document.activeElement).toBe(nameField());
        expect(liveRegion().textContent).toBe('');
      },
    );
  });

  /**
   * The drawer's own guard, apart from the frame. Through the frame an ended
   * session's drawer is also unmounted and its close is bound to its session,
   * so either of those alone hides whether the drawer itself refuses a late
   * result. Here its parent ignores `onClose` and keeps it mounted, so only
   * the drawer's guard stands between a late result and the screen.
   */
  describe('the drawer itself ignores a result that arrives after its session ended', () => {
    function standalone() {
      const onClose = vi.fn();
      const onNotHere = vi.fn();
      render(
        <DuplicateProjectDrawer
          projectId={SOURCE}
          copyToken={TOKEN}
          onClose={onClose}
          onNotHere={onNotHere}
          triggerRef={{ current: null }}
        />,
      );
      return { onClose, onNotHere };
    }

    it.each([
      ['a copy written', duplicated(), 1],
      ['a source gone', notHere, 1],
      ['a refused name', invalidName, 0],
      ['an unreadable source', cantRead('t-late'), 0],
      ['a failed write', writeFailed('t-late'), 0],
    ] as const)(
      '%s after Cancel: closes nothing again, announces and shows nothing',
      async (_label, late, rescans) => {
        const held = deferred<DuplicateProjectResult>();
        action.mockReturnValueOnce(held.promise);
        const { onClose, onNotHere } = standalone();
        type('BSL Pilot — Spring');
        await submit();
        press(cancelButton());
        expect(onClose).toHaveBeenCalledTimes(1);

        await answer(held, late);

        expect(onClose).toHaveBeenCalledTimes(1);
        expect(onNotHere).not.toHaveBeenCalled();
        expect(refresh).toHaveBeenCalledTimes(rescans);
        expect(queryErrorBlock(drawer())).toBeNull();
        expect(nameField().getAttribute('aria-invalid')).toBeNull();
      },
    );
  });

  describe("Create's sessions keep Create-then-Open's rules when replaced (CO-4)", () => {
    const created: CreateProjectResult = {
      status: 'created',
      project: { ...(duplicated() as { project: never }).project, name: 'ArSL Curriculum' },
    };

    it('a Create replaced during its write re-scans and opens nothing', async () => {
      const held = deferred<CreateProjectResult>();
      createAction.mockReturnValueOnce(held.promise);
      render(picker(listed));
      press(headerNewProject());
      fireEvent.change(screen.getByRole('textbox', { name: 'Project name' }), {
        target: { value: 'ArSL Curriculum' },
      });
      await act(async () => press(screen.getByRole('button', { name: 'Create Project' })));
      openDuplicate();

      await answer(held, created);
      expect(refresh).toHaveBeenCalledTimes(1);
      expect(push).not.toHaveBeenCalled();
      expect(isOpenArrival(COPY_ID)).toBe(false);
      expect(drawer()).toBeTruthy();
    });

    it('a Create replaced while its list re-scans never navigates', async () => {
      const route = await routed(listed);
      createAction.mockResolvedValueOnce(created);
      press(headerNewProject());
      fireEvent.change(screen.getByRole('textbox', { name: 'Project name' }), {
        target: { value: 'ArSL Curriculum' },
      });
      await act(async () => press(screen.getByRole('button', { name: 'Create Project' })));
      expect(route.rescans).toHaveLength(1);

      openDuplicate();
      await route.rescanned(listedWithCopy);

      expect(push).not.toHaveBeenCalled();
      expect(isOpenArrival(COPY_ID)).toBe(false);
      expect(drawer()).toBeTruthy();
    });
  });
});

// --- Open during a Duplicate -------------------------------------------------

describe('Open during an in-flight Duplicate', () => {
  it('navigates as usual; the late copy only re-scans, on whatever route is shown', async () => {
    const route = await routed(listed);
    const held = deferred<DuplicateProjectResult>();
    action.mockReturnValueOnce(held.promise);
    const opened: OpenProjectResult = {
      status: 'opened',
      project: { ...(duplicated() as { project: never }).project, id: 'id-1' },
    };
    openAction.mockResolvedValueOnce(opened);

    openDuplicate('BSL Pilot');
    type('BSL Pilot — Spring');
    await submit();
    await act(async () => press(openOf('ArSL Curriculum')));
    await act(async () => new Promise((resolve) => setTimeout(resolve, 0)));
    expect(route.navigations.map((n) => n.href)).toEqual(['/workspace/id-1']);
    await route.arrived();
    expect(screen.getByRole('main', { name: 'Workspace Entry' })).toBeTruthy();

    await answer(held, duplicated());
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(route.navigations).toHaveLength(1);
  });
});

// --- ADR-006: a copy may already exist, and refusals -----------------------

describe('a copy may already exist — ADR-006 WL-15', () => {
  const OPERATION = '0b0c7a52-1c55-4e0f-9d0a-5f2f0b7c1a11';
  const question: DuplicateProjectResult = {
    status: 'confirm',
    operationId: OPERATION,
    mayExist: [{ name: 'BSL Pilot — Spring' }, { name: null }],
    copies: [{ name: 'BSL Pilot — Autumn' }],
    sourceChanged: false,
    leftovers: 'none',
  };
  const alert = () => within(drawer()).getByRole('alert');
  const anyway = () => within(drawer()).getByRole('button', { name: 'Duplicate anyway' });

  async function asked() {
    action.mockResolvedValueOnce(question);
    const view = render(picker(listed));
    openDuplicate();
    type('Mine');
    confirmButton().focus();
    await submit();
    return view;
  }

  it('asks in the drawer, says what is known, and copies nothing', async () => {
    await asked();
    expect(within(alert()).getByRole('heading', { level: 3 }).textContent).toBe(
      'This project may already have been copied',
    );
    expect(
      within(alert())
        .getAllByRole('listitem')
        .map(({ textContent }) => textContent),
    ).toEqual([
      'Studio can’t confirm whether the copy “BSL Pilot — Spring” was made.',
      'Studio can’t confirm whether an earlier copy was made.',
      'The copy “BSL Pilot — Autumn” was made after this list was loaded.',
    ]);
    expect(confirmAction).not.toHaveBeenCalled();
    expect(refresh).not.toHaveBeenCalled();
  });

  it('is as wide as New Language’s, and lets a long text wrap there', async () => {
    await asked();
    expect(drawer().classList).toContain('max-w-lg');
    expect(drawer().classList).toContain('min-w-0');
    expect(drawer().classList).toContain('wrap-anywhere');
    // SyDrawer's own rule would keep every sentence on one line.
    expect(drawer().classList).not.toContain('min-w-max');
  });

  it('is not an error: it has no trace ID, and takes no focus', async () => {
    await asked();
    expect(drawer().textContent).not.toContain('Trace ID');
    expect(document.activeElement).toBe(confirmButton());
  });

  it('answers with the question’s id only, then closes and re-scans', async () => {
    confirmAction.mockResolvedValue(duplicated('Mine'));
    await asked();
    await act(async () => press(anyway()));
    expect(confirmAction).toHaveBeenCalledWith(OPERATION);
    expect(action).toHaveBeenCalledTimes(1);
    expect(queryDrawer()).toBeNull();
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('answers once, however often it is pressed while busy', async () => {
    const held = deferred<DuplicateProjectResult>();
    confirmAction.mockReturnValue(held.promise);
    await asked();
    press(anyway());
    press(anyway());
    await submit();
    expect(anyway().getAttribute('aria-busy')).toBe('true');
    expect(confirmAction).toHaveBeenCalledTimes(1);
    expect(action).toHaveBeenCalledTimes(1);
    await answer(held, duplicated('Mine'));
  });

  it('drops the question when the name is edited: it was about the submitted one', async () => {
    await asked();
    type('Another name');
    expect(within(drawer()).queryByRole('button', { name: 'Duplicate anyway' })).toBeNull();
  });

  it('drops the question when the drawer closes', async () => {
    await asked();
    press(cancelButton());
    openDuplicate();
    expect(within(drawer()).queryByRole('alert')).toBeNull();
  });

  it('asks again on Duplicate Project — only the answer goes past a question', async () => {
    await asked();
    action.mockResolvedValueOnce(question);
    await submit();
    expect(action).toHaveBeenCalledTimes(2);
    expect(confirmAction).not.toHaveBeenCalled();
    expect(anyway()).toBeTruthy();
  });

  it('hands focus to Duplicate Project, never to an answer, when the question is renewed', async () => {
    await asked();
    confirmAction.mockResolvedValueOnce({ ...question, operationId: COPY_ID, copies: [] });
    anyway().focus();
    await act(async () => press(anyway()));
    expect(within(alert()).getAllByRole('listitem')).toHaveLength(2);
    expect(document.activeElement).toBe(confirmButton());
  });

  it('returns focus to the row though the author had left the drawer and come back', async () => {
    confirmAction.mockResolvedValue(duplicated('Mine'));
    await asked();
    act(() => headerNewProject().focus());
    act(() => anyway().focus());
    await act(async () => press(anyway()));
    expect(queryDrawer()).toBeNull();
    expect(document.activeElement).toBe(duplicateOf('BSL Pilot'));
  });

  it('leaves focus alone on closing when the author is elsewhere', async () => {
    const held = deferred<DuplicateProjectResult>();
    confirmAction.mockReturnValue(held.promise);
    await asked();
    press(anyway());
    act(() => openOf('ASL Foundations').focus());
    await answer(held, duplicated('Mine'));
    expect(queryDrawer()).toBeNull();
    expect(document.activeElement).toBe(openOf('ASL Foundations'));
  });

  it('keeps the page token from when the drawer opened, though the list refreshes', async () => {
    action.mockResolvedValue(invalidName);
    const { rerender } = render(picker(listed));
    openDuplicate();
    rerender(picker(listedWithCopy, 'page-token-2'));
    await submit();
    expect(action).toHaveBeenCalledWith(SOURCE, '', TOKEN, expect.any(String));
  });

  it('passes an accessibility check', async () => {
    const { container } = await asked();
    expect(await axe(container)).toHaveNoViolations();
  });
});

describe('the project changed while it was being copied — ADR-006 WL-20', () => {
  const changed = (more: Partial<Extract<DuplicateProjectResult, { status: 'confirm' }>> = {}) =>
    ({
      status: 'confirm',
      operationId: COPY_ID,
      mayExist: [],
      copies: [],
      sourceChanged: true,
      leftovers: 'none',
      ...more,
    }) as const;

  async function asked(question: DuplicateProjectResult) {
    action.mockResolvedValueOnce(question);
    render(picker(listed));
    openDuplicate();
    await submit();
    return within(drawer()).getByRole('alert');
  }

  it('says so, says that there is no copy, and claims no earlier one', async () => {
    const alert = await asked(changed());
    expect(
      within(alert)
        .getAllByRole('heading')
        .map(({ textContent }) => textContent),
    ).toEqual(['This project changed while it was being copied']);
    expect(within(alert).getByRole('paragraph').textContent).toBe(
      'No project copy was created. “Duplicate anyway” copies the project as it is now.',
    );
    expect(within(alert).queryByRole('list')).toBeNull();
    expect(await axe(document.body)).toHaveNoViolations();

    confirmAction.mockResolvedValueOnce(duplicated());
    await act(async () => press(within(alert).getByRole('button', { name: 'Duplicate anyway' })));
    expect(confirmAction).toHaveBeenCalledExactlyOnceWith(COPY_ID);
  });

  it.each([
    ['some', 'The copy wasn’t finished. Some of its files remain in the Projects folder.'],
    ['unknown', 'The copy wasn’t finished. Some of its files may remain in the Projects folder.'],
  ] as const)('says what Studio saw of its files, %s — WL-25', async (leftovers, words) => {
    const alert = await asked(changed({ leftovers }));
    expect(within(alert).getByRole('paragraph').textContent).toBe(
      `${words} “Duplicate anyway” copies the project as it is now.`,
    );
    expect(within(alert).getByRole('button', { name: 'Duplicate anyway' })).toBeTruthy();
    expect(await axe(document.body)).toHaveNoViolations();
  });

  it('says both when an earlier copy may exist too, and not that there is none', async () => {
    const alert = await asked(changed({ copies: [{ name: 'Autumn' }] }));
    expect(within(alert).getAllByRole('heading')).toHaveLength(2);
    expect(within(alert).getAllByRole('listitem')).toHaveLength(1);
    expect(within(alert).getByRole('paragraph').textContent).toBe(
      '“Duplicate anyway” copies the project as it is now.',
    );
  });

  it('says what is left beside a question about other copies, too', async () => {
    const other = { sourceChanged: false, copies: [{ name: 'Autumn' }] };
    const alert = await asked(changed({ ...other, leftovers: 'some' }));
    expect(within(alert).getAllByRole('heading')).toHaveLength(1);
    expect(within(alert).getByRole('paragraph').textContent).toBe(
      'The copy wasn’t finished. Some of its files remain in the Projects folder.',
    );
    cleanup();
    expect(within(await asked(changed(other))).queryByRole('paragraph')).toBeNull();
  });
});

describe('one attempt, one copy — ADR-006 WL-19', () => {
  const attempts = () => action.mock.calls.map(([, , , operationId]) => operationId);

  it('keeps its id when the answer is lost, though the name was changed meanwhile', async () => {
    const lost = vi.fn();
    process.on('unhandledRejection', lost);
    action.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(duplicated());
    render(picker(listed));
    openDuplicate();
    type('Spring');
    await act(async () => {
      press(confirmButton());
      await new Promise((done) => setTimeout(done, 0));
    });
    type('Another name');
    await submit();
    process.off('unhandledRejection', lost);

    expect(lost).toHaveBeenCalledTimes(1);
    expect(attempts()).toHaveLength(2);
    expect(attempts()[1]).toBe(attempts()[0]);
  });

  it.each<[string, DuplicateProjectResult]>([
    ['a refused name', invalidName],
    ['a failure', writeFailed('t-1')],
    [
      'an attempt that ended before',
      { status: 'blocked', reason: 'made-nothing', traceId: 't-1', location: null },
    ],
  ])('is a new attempt after an answer: %s', async (_what, result) => {
    action.mockResolvedValue(result);
    render(picker(listed));
    openDuplicate();
    await submit();
    await submit();
    expect(new Set(attempts()).size).toBe(2);
  });

  it('is a new attempt in every drawer', async () => {
    action.mockResolvedValue(invalidName);
    render(picker(listed));
    for (let index = 0; index < 2; index += 1) {
      openDuplicate();
      await submit();
      press(cancelButton());
    }
    expect(new Set(attempts()).size).toBe(2);
  });
});

const refused = async (result: DuplicateProjectResult) => {
  action.mockResolvedValueOnce(result);
  render(picker(listed));
  openDuplicate();
  await submit();
  return errorSaidByItsButton(drawer());
};

describe('what a failed attempt left, in the drawer itself — ADR-006 WL-25', () => {
  const WORDS = {
    none: 'No project copy was created.',
    some: 'The copy wasn’t finished. Some of its files remain in the Projects folder.',
    unknown: 'The copy wasn’t finished. Some of its files may remain in the Projects folder.',
  };
  /** The lines between the heading and the trace ID. */
  const lines = (block: HTMLElement) =>
    [...within(block).getAllByRole('paragraph')[0]!.children].map((line) => {
      expect(line.classList).toContain('block');
      return line.textContent;
    });
  const says = Object.entries(WORDS) as [keyof typeof WORDS, string][];

  it.each(says)('write-failed: %s', async (leftovers, words) => {
    const failed = { status: 'write-failed', traceId: 't-1', location: WRITE_WHERE } as const;
    const block = await refused({ ...failed, leftovers });
    // The location is a line of its own: it isn't where the leftover files are.
    expect(lines(block)).toEqual([words, WRITE_WHERE]);
    expect(document.activeElement).toBe(retryButton());
    // It is all here. Nobody has to load the list again to see it.
    expect(refresh).not.toHaveBeenCalled();
    expect(await axe(document.body)).toHaveNoViolations();
  });

  it.each(says)('cant-read, after an attempt: %s', async (leftovers, words) => {
    const block = await refused({ ...cantRead('t-1'), leftovers } as DuplicateProjectResult);
    expect(lines(block)).toEqual([words, READ_WHERE]);
  });

  it('a refusal, after an attempt', async () => {
    const block = await refused({
      status: 'blocked',
      reason: 'recovery-unreadable',
      traceId: 't-1',
      location: 'recovery',
      leftovers: 'some',
    });
    expect(lines(block)).toEqual([WORDS.some, 'Studio can’t read its recovery records. recovery']);
  });

  it('says nothing about files where nothing was tried', async () => {
    expect(lines(await refused(cantRead('t-1')))).toEqual([READ_WHERE]);
  });

  it('Retry shows what the next attempt found, and only that', async () => {
    await refused({
      status: 'write-failed',
      traceId: 't-1',
      location: WRITE_WHERE,
      leftovers: 'some',
    });
    action.mockResolvedValueOnce(writeFailed('t-2'));
    await act(async () => press(retryButton()));
    expect(lines(errorSaidByItsButton(drawer()))).toEqual([WORDS.none, WRITE_WHERE]);
  });
});

describe('refused, or not known — ADR-006 WL-13 and WL-16', () => {
  it.each([
    ['recovery-unreadable', 'recovery', 'Retry'],
    ['made-nothing', null, 'Retry'],
    ['left-files', null, 'Retry'],
    ['may-have-left-files', null, 'Retry'],
    ['stale-question', null, 'Refresh the list'],
    ['outcome-unknown', null, 'Refresh the list'],
    ['has-languages', null, 'Refresh the list'],
    ['unsafe-here', null, 'Refresh the list'],
    ['unfinished-deletion', null, 'Refresh the list'],
    ['unidentified-record', null, 'Refresh the list'],
    ['unsettled-source', null, 'Refresh the list'],
    ['owns-more', null, 'Refresh the list'],
    ['stale-page', null, 'Refresh the list'],
  ] as const)('%s says why, with its trace ID and what helps', async (reason, location, helps) => {
    const block = await refused({ status: 'blocked', reason, traceId: 't-1', location });
    expect(within(block).getByRole('heading').textContent).toBe('Can’t duplicate the project');
    expect(block.textContent).toContain('Trace ID t-1');
    expect(block.textContent).not.toMatch(/null|undefined/);
    if (location) expect(block.textContent).toContain(location);
    expect(document.activeElement).toBe(within(block).getByRole('button', { name: helps }));
  });

  it.each([
    [
      'stale-question',
      'This confirmation is no longer available. Check the project’s current status before starting a new operation.',
    ],
    [
      'outcome-unknown',
      'Studio can’t confirm whether this Duplicate operation created a copy. Check the Projects list and “Needs your attention” before starting another Duplicate operation.',
    ],
    ['made-nothing', 'No project copy was created.'],
    ['left-files', 'The copy wasn’t finished. Some of its files remain in the Projects folder.'],
    [
      'may-have-left-files',
      'The copy wasn’t finished. Some of its files may remain in the Projects folder.',
    ],
    [
      'has-languages',
      'Duplicating a project with languages is turned off because Studio can’t safely save the copied language files on this computer.',
    ],
    [
      'unsafe-here',
      'Duplicating a project is turned off because Studio can’t safely save the copied project file on this computer.',
    ],
  ] as const)('%s, in the exact words', async (reason, words) => {
    const block = await refused({ status: 'blocked', reason, traceId: 't-1', location: null });
    expect(within(block).getByText(words)).toBeTruthy();
    // Neither a copy nor a completed operation is claimed.
    expect(words).not.toMatch(/completed|was made|(?<!^No project copy )was created/);
  });

  it('an unknown outcome is not called a failure, and offers no Retry', async () => {
    const block = await refused({ status: 'uncertain', traceId: 't-1', location: null });
    expect(within(block).getByRole('heading').textContent).toBe('Studio can’t confirm the copy');
    expect(within(block).queryByRole('button', { name: 'Retry' })).toBeNull();
  });

  it('Refresh the list closes the drawer and re-scans', async () => {
    const block = await refused({
      status: 'blocked',
      reason: 'stale-page',
      traceId: 't-1',
      location: null,
    });
    press(within(block).getByRole('button', { name: 'Refresh the list' }));
    expect(queryDrawer()).toBeNull();
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(duplicateOf('BSL Pilot'));
  });

  it('says which folder another Studio is using', async () => {
    const block = await refused({
      status: 'unavailable',
      reason: 'in-use',
      traceId: 't-1',
      location: FOLDER,
    });
    expect(block.textContent).toContain(`Another Studio is already using ${FOLDER}.`);
  });

  it('re-scans for an unknown outcome that arrives after the drawer closed', async () => {
    const held = deferred<DuplicateProjectResult>();
    action.mockReturnValue(held.promise);
    render(picker(listed));
    openDuplicate();
    await submit();
    press(cancelButton());
    await answer(held, { status: 'uncertain', traceId: 't-1', location: null });
    expect(refresh).toHaveBeenCalledTimes(1);
  });
});
