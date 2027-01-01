import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { axe } from '@sayva/vitest-config/axe';
import type { DeleteProjectResult, OpenProjectResult, ProjectListView } from '@sayva/application';
import { deleteProjectAction } from './delete-project-action';
import { openProjectAction } from './open-project-action';
import { previewDeletionAction } from './preview-deletion-action';
import { ProjectPickerBody, ProjectPickerFrame } from './project-picker.js';
import { FRAME, ROOT } from './test-stand-ins';

const { refresh, deleteAction } = vi.hoisted(() => ({
  refresh: vi.fn(),
  deleteAction: vi.fn(),
}));

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh, push: vi.fn() }) }));
vi.mock('./create-project-action', () => ({ createProjectAction: vi.fn() }));
vi.mock('./open-project-action', () => ({ openProjectAction: vi.fn() }));
vi.mock('./duplicate-project-action', () => ({ duplicateProjectAction: vi.fn() }));
vi.mock('./delete-project-action', () => ({ deleteProjectAction: deleteAction }));
vi.mock('./preview-deletion-action', () => ({ previewDeletionAction: vi.fn() }));
vi.mock('./confirm-duplicate-action', () => ({ confirmDuplicateAction: vi.fn() }));
vi.mock('./keep-copy-action', () => ({ keepCopyAction: vi.fn() }));
vi.mock('./review-deletion-action', () => ({ reviewDeletionAction: vi.fn() }));
vi.mock('./resume-deletion-action', () => ({ resumeDeletionAction: vi.fn() }));
vi.mock('./dismiss-copy-action', () => ({ dismissCopyAction: vi.fn() }));
vi.mock('./create-project-drawer', async () => {
  const { createElement } = await import('react');
  return {
    CreateProjectDrawer: ({ onClose }: { onClose: () => void }) =>
      createElement(
        'div',
        { role: 'dialog', 'aria-label': 'New Project' },
        createElement('button', { onClick: onClose }, 'Close Create'),
      ),
  };
});
vi.mock('./duplicate-project-drawer', async () => {
  const { createElement } = await import('react');
  return {
    DuplicateProjectDrawer: ({ projectId, onClose }: { projectId: string; onClose: () => void }) =>
      createElement(
        'div',
        { role: 'dialog', 'aria-label': `Duplicate ${projectId}` },
        createElement('button', { onClick: onClose }, 'Close Duplicate'),
      ),
  };
});

const action = vi.mocked(deleteProjectAction);
const preview = vi.mocked(previewDeletionAction);
/** A Project without Languages, as the preview reads it. */
const nothingElse = { status: 'ready', languages: [], confirmation: 'confirmed' } as const;
const ID_1 = '3f2504e0-4f89-41d3-9a0c-0305e82c3301';
const ID_2 = '7c9e6679-7425-40de-944b-e07fc1f90ae7';
const ID_3 = 'd9428888-122b-4b5e-8b5a-004d3e2f8b2b';
const WHERE = `${ID_1}.sayva`;
const TRACE = '9b2c1e7a-5d3f-4a8e-9c61-0f4e2d7b8a13';

const listed: ProjectListView = {
  status: 'listed',
  projects: [
    {
      id: ID_1,
      name: 'ArSL Curriculum',
      updatedAt: '2026-09-28T08:00:00.000Z',
      updatedAgo: '1h ago',
    },
    { id: ID_2, name: 'BSL Pilot', updatedAt: '2026-09-25T09:00:00.000Z', updatedAgo: '3d ago' },
    {
      id: ID_3,
      name: 'ASL Foundations',
      updatedAt: '2026-09-14T09:00:00.000Z',
      updatedAgo: '2w ago',
    },
  ],
};

const without = (view: ProjectListView, id: string): ProjectListView => {
  if (view.status !== 'listed') return view;
  return { status: 'listed', projects: view.projects.filter((project) => project.id !== id) };
};

const picker = (view: ProjectListView) => (
  <ProjectPickerFrame {...FRAME}>
    <ProjectPickerBody writingUnavailable={null} root={ROOT} view={view} />
  </ProjectPickerFrame>
);

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

async function settle() {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
}

const row = (index: number) => screen.getAllByRole('listitem')[index]!;
const wideDeleteIn = (index: number) =>
  row(index).querySelector<HTMLButtonElement>('[data-delete-action="wide"]')!;
const openIn = (index: number) => within(row(index)).getByRole('button', { name: 'Open' });
const confirm = () => screen.getByRole('button', { name: 'Delete Project' });
const politeRegion = () => document.querySelector('[aria-live="polite"]')!;
const assertiveRegion = () => document.querySelector('[aria-live="assertive"]')!;

/**
 * The error block, found by its Retry. One that takes focus is not an alert —
 * Retry's description says it — so looking for the role would miss it, and
 * finding none would prove nothing.
 */
const queryErrorBlock = (scope: HTMLElement = document.body) =>
  within(scope).queryByRole('button', { name: 'Retry' })?.parentElement ?? null;
const errorBlock = (scope: HTMLElement = document.body) =>
  within(scope).getByRole('button', { name: 'Retry' }).parentElement!;

const pressEscape = () =>
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));

/**
 * Counts announcements added to a live region from now on. A mutation is
 * delivered to an observer in a microtask, so `added` also takes the ones
 * still waiting: a synchronous assertion sees everything that has happened.
 */
function watchRegion(region: Element) {
  let added = 0;
  const count = (records: MutationRecord[]) => {
    for (const record of records) added += record.addedNodes.length;
  };
  const observer = new MutationObserver(count);
  observer.observe(region, { childList: true, subtree: true });
  return {
    added: () => {
      count(observer.takeRecords());
      return added;
    },
    stop: () => observer.disconnect(),
  };
}

const watchPolite = () => watchRegion(politeRegion());

const priorMatchMedia = window.matchMedia;
let wide = true;

beforeEach(() => {
  wide = true;
  preview.mockResolvedValue(nothingElse);
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    value: () => ({ matches: wide }) as MediaQueryList,
  });
});

afterEach(() => {
  if (priorMatchMedia) {
    Object.defineProperty(window, 'matchMedia', { configurable: true, value: priorMatchMedia });
  } else {
    Reflect.deleteProperty(window, 'matchMedia');
  }
  action.mockReset();
  preview.mockReset();
  refresh.mockReset();
});

describe('Delete dialog and command', () => {
  it('uses the approved title, captured plain-text name, impact copy and wrapping override', async () => {
    render(picker(listed));
    fireEvent.click(wideDeleteIn(0));
    await settle();

    const dialog = screen.getByRole('alertdialog', { name: 'Delete Project?' });
    expect(dialog.textContent).toContain(
      'This permanently deletes the .sayva file for ArSL Curriculum. It can’t be undone.',
    );
    expect(dialog.className).toContain('min-w-0');
    expect(dialog.className).toContain('max-w-full');
    expect(dialog.className).toContain('break-words');
    expect(within(dialog).getByRole('button', { name: 'Delete Project' })).toBeTruthy();
    expect(within(dialog).getByRole('button', { name: 'Cancel' })).toBeTruthy();
    expect(dialog.getAttribute('aria-busy')).toBeNull();
  });

  it.each([
    [
      'owns-more',
      'It has files that Studio doesn’t recognise. See “Needs your attention” below the list of projects',
    ],
    ['changed', 'Its file changed after Studio read it'],
    ['in-use', 'Another program is using one of its files'],
    ['not-a-file', 'It isn’t an ordinary file directly in the projects folder'],
    ['unavailable', 'Studio can’t delete safely on this computer'],
  ] as const)(
    'a refusal (%s) keeps the dialog open, says why, and re-scans nothing',
    async (reason, says) => {
      action.mockResolvedValueOnce({ status: 'refused', reason, traceId: 'trace-1' });
      render(picker(listed));
      fireEvent.click(wideDeleteIn(0));
      await settle();
      fireEvent.click(confirm());
      await settle();
      expect(screen.getByRole('alertdialog').textContent).toContain(
        `Can’t delete the project. ${says} — Trace ID trace-1`,
      );
      expect(refresh).not.toHaveBeenCalled();
    },
  );

  it('keeps the dialog open on failure and confirming again reruns the full command', async () => {
    action
      .mockResolvedValueOnce({ status: 'cant-read', traceId: TRACE, location: WHERE })
      .mockResolvedValueOnce({ status: 'delete-failed', traceId: 'trace-2', location: WHERE });
    render(picker(listed));
    fireEvent.click(wideDeleteIn(0));

    await settle();
    fireEvent.click(confirm());
    await settle();
    expect(screen.getByRole('alertdialog')).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toContain(
      `Can’t delete the project. ${WHERE} — Trace ID ${TRACE}`,
    );
    expect(refresh).not.toHaveBeenCalled();

    await settle();
    fireEvent.click(confirm());
    await settle();
    expect(action).toHaveBeenCalledTimes(2);
    expect(action).toHaveBeenNthCalledWith(1, ID_1, 'confirmed');
    expect(action).toHaveBeenNthCalledWith(2, ID_1, 'confirmed');
    expect(screen.getByRole('alert').textContent).toContain(`Trace ID trace-2`);
  });

  it('closes on Cancel without cancelling the in-flight action and keeps the row busy', async () => {
    const pending = deferred<DeleteProjectResult>();
    action.mockReturnValueOnce(pending.promise);
    render(picker(listed));
    const trigger = wideDeleteIn(0);
    fireEvent.click(trigger);
    await settle();
    fireEvent.click(confirm());
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(trigger.getAttribute('aria-busy')).toBe('true');
    expect(action).toHaveBeenCalledTimes(1);
    fireEvent.click(wideDeleteIn(1));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(action).toHaveBeenCalledTimes(1);
    expect(openIn(1).hasAttribute('disabled')).toBe(false);
    expect(
      within(row(1)).getAllByRole('button', { name: 'Duplicate' })[0]!.hasAttribute('disabled'),
    ).toBe(false);

    await act(async () => pending.resolve({ status: 'deleted' }));
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('passes an accessibility check, open', async () => {
    render(picker(listed));
    fireEvent.click(wideDeleteIn(0));
    expect(screen.getByRole('alertdialog')).toBeTruthy();
    expect(await axe(document.body)).toHaveNoViolations();
  });

  it('passes an accessibility check, busy', async () => {
    action.mockReturnValueOnce(deferred<DeleteProjectResult>().promise);
    render(picker(listed));
    fireEvent.click(wideDeleteIn(0));
    await settle();
    fireEvent.click(confirm());
    expect(confirm().getAttribute('aria-busy')).toBe('true');
    expect(await axe(document.body)).toHaveNoViolations();
  });

  it('passes an accessibility check, showing a failure', async () => {
    action.mockResolvedValueOnce({ status: 'cant-read', traceId: TRACE, location: WHERE });
    render(picker(listed));
    fireEvent.click(wideDeleteIn(0));
    await settle();
    fireEvent.click(confirm());
    await settle();
    expect(within(screen.getByRole('alertdialog')).getByRole('alert')).toBeTruthy();
    expect(await axe(document.body)).toHaveNoViolations();
  });

  it('replaces an open Duplicate drawer before opening Delete', () => {
    render(picker(listed));
    fireEvent.click(within(row(0)).getAllByRole('button', { name: 'Duplicate' })[0]!);
    expect(screen.getByRole('dialog', { name: `Duplicate ${ID_1}` })).toBeTruthy();

    fireEvent.click(wideDeleteIn(1));
    expect(screen.queryByRole('dialog', { name: `Duplicate ${ID_1}` })).toBeNull();
    expect(screen.getByRole('alertdialog', { name: 'Delete Project?' })).toBeTruthy();
  });

  it('replaces an open Create drawer before opening Delete', () => {
    render(picker(listed));
    fireEvent.click(screen.getAllByRole('button', { name: 'New Project' })[0]!);
    expect(screen.getByRole('dialog', { name: 'New Project' })).toBeTruthy();

    fireEvent.click(wideDeleteIn(1));
    expect(screen.queryByRole('dialog', { name: 'New Project' })).toBeNull();
    expect(screen.getByRole('alertdialog', { name: 'Delete Project?' })).toBeTruthy();
  });
});

describe('late Delete results', () => {
  it('uses the result-arrival focus snapshot, then announces success after the re-scan', async () => {
    const pending = deferred<DeleteProjectResult>();
    action.mockReturnValueOnce(pending.promise);
    const { rerender } = render(picker(listed));
    const trigger = wideDeleteIn(0);
    fireEvent.click(trigger);
    await settle();
    fireEvent.click(confirm());
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    await act(async () => pending.resolve({ status: 'deleted' }));
    expect(politeRegion().textContent).toBe('');
    // The snapshot was already taken with focus on the affected row. This
    // later movement cannot replace it while the re-scan is pending.
    screen.getAllByRole('button', { name: 'New Project' })[0]!.focus();
    rerender(picker(without(listed, ID_1)));

    expect(document.activeElement).toBe(wideDeleteIn(0));
    expect(politeRegion().textContent).toBe('Deleted ArSL Curriculum');
    expect(assertiveRegion().textContent).toBe('');
  });

  it('preserves deliberate focus already elsewhere when late success arrives', async () => {
    const pending = deferred<DeleteProjectResult>();
    action.mockReturnValueOnce(pending.promise);
    const { rerender } = render(picker(listed));
    fireEvent.click(wideDeleteIn(0));
    await settle();
    fireEvent.click(confirm());
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    const newProject = screen.getAllByRole('button', { name: 'New Project' })[0]!;
    newProject.focus();

    await act(async () => pending.resolve({ status: 'deleted' }));
    rerender(picker(without(listed, ID_1)));

    expect(document.activeElement).toBe(newProject);
    expect(politeRegion().textContent).toBe('Deleted ArSL Curriculum');
  });

  it('uses the arrival-time snapshot for late not-here and announces assertively', async () => {
    const pending = deferred<DeleteProjectResult>();
    action.mockReturnValueOnce(pending.promise);
    const { rerender } = render(picker(listed));
    fireEvent.click(wideDeleteIn(0));
    await settle();
    fireEvent.click(confirm());
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    await act(async () => pending.resolve({ status: 'not-here' }));
    // The Delete trigger held focus at result arrival. This later movement
    // does not replace the U5 decision while the list re-scan is pending.
    screen.getAllByRole('button', { name: 'New Project' })[0]!.focus();
    rerender(picker(without(listed, ID_1)));

    expect(document.activeElement).toBe(wideDeleteIn(0));
    expect(assertiveRegion().textContent).toBe('Can’t find that project');
    expect(politeRegion().textContent).toBe('');
  });

  it('uses the next Delete when focus was lost at late-result arrival', async () => {
    const pending = deferred<DeleteProjectResult>();
    action.mockReturnValueOnce(pending.promise);
    const { rerender } = render(picker(listed));
    fireEvent.click(wideDeleteIn(0));
    await settle();
    fireEvent.click(confirm());
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    (document.activeElement as HTMLElement | null)?.blur();

    await act(async () => pending.resolve({ status: 'deleted' }));
    rerender(picker(without(listed, ID_1)));

    expect(document.activeElement).toBe(wideDeleteIn(0));
    expect(politeRegion().textContent).toBe('Deleted ArSL Curriculum');
  });

  it('protects an open overlay and defers New Project fallback until that overlay closes', async () => {
    const pending = deferred<DeleteProjectResult>();
    action.mockReturnValueOnce(pending.promise);
    const { rerender } = render(picker(listed));
    fireEvent.click(wideDeleteIn(0));
    await settle();
    fireEvent.click(confirm());
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    fireEvent.click(within(row(0)).getAllByRole('button', { name: 'Duplicate' })[0]!);
    const closeDuplicate = screen.getByRole('button', { name: 'Close Duplicate' });
    closeDuplicate.focus();

    await act(async () => pending.resolve({ status: 'deleted' }));
    rerender(picker(without(listed, ID_1)));

    expect(document.activeElement).toBe(closeDuplicate);
    expect(politeRegion().textContent).toBe('');
    fireEvent.click(closeDuplicate);
    expect(document.activeElement).toBe(screen.getAllByRole('button', { name: 'New Project' })[0]);
    expect(politeRegion().textContent).toBe('Deleted ArSL Curriculum');
  });

  it('does not move focus from an unrelated active overlay', async () => {
    const pending = deferred<DeleteProjectResult>();
    action.mockReturnValueOnce(pending.promise);
    const { rerender } = render(picker(listed));
    fireEvent.click(wideDeleteIn(0));
    await settle();
    fireEvent.click(confirm());
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    fireEvent.click(within(row(1)).getAllByRole('button', { name: 'Duplicate' })[0]!);
    const closeDuplicate = screen.getByRole('button', { name: 'Close Duplicate' });
    closeDuplicate.focus();

    await act(async () => pending.resolve({ status: 'deleted' }));
    rerender(picker(without(listed, ID_1)));

    expect(document.activeElement).toBe(closeDuplicate);
    expect(politeRegion().textContent).toBe('Deleted ArSL Curriculum');
  });

  it.each([
    ['cant-read', { status: 'cant-read', traceId: TRACE, location: WHERE }],
    ['delete-failed', { status: 'delete-failed', traceId: 'trace-delete', location: WHERE }],
  ] as const)(
    '%s shows a late row failure; Retry re-scans without repeating Delete',
    async (_name, result) => {
      const pending = deferred<DeleteProjectResult>();
      action.mockReturnValueOnce(pending.promise);
      const { rerender } = render(picker(listed));
      fireEvent.click(wideDeleteIn(0));
      await settle();
      fireEvent.click(confirm());
      fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

      await act(async () => pending.resolve(result));
      const failure = errorBlock(row(0));
      expect(
        within(failure).getByRole('heading', { name: 'Can’t delete the project' }),
      ).toBeTruthy();
      expect(failure.textContent).toContain(`Trace ID ${result.traceId}`);
      expect(
        within(row(0))
          .getAllByRole('button')
          .map((button) => button.textContent),
      ).toEqual(['Retry']);
      expect(document.activeElement).toBe(within(row(0)).getByRole('button', { name: 'Retry' }));
      // Said once, by Retry: not an alert as well.
      expect(screen.queryByRole('alert')).toBeNull();
      expect(
        within(row(0)).getByRole('button', {
          name: 'Retry',
          description: `Can’t delete the project ${WHERE} Trace ID ${result.traceId}`,
        }),
      ).toBeTruthy();
      expect(await axe(document.body)).toHaveNoViolations();
      expect(refresh).not.toHaveBeenCalled();

      fireEvent.click(within(row(0)).getByRole('button', { name: 'Retry' }));
      expect(refresh).toHaveBeenCalledTimes(1);
      expect(action).toHaveBeenCalledTimes(1);
      rerender(picker(structuredClone(listed)));

      expect(document.activeElement).toBe(wideDeleteIn(0));
      expect(queryErrorBlock()).toBeNull();
    },
  );

  it('leaves Retry undescribed when the late failure finds focus elsewhere: the alert says it', async () => {
    const pending = deferred<DeleteProjectResult>();
    action.mockReturnValueOnce(pending.promise);
    render(picker(listed));
    fireEvent.click(wideDeleteIn(0));
    await settle();
    fireEvent.click(confirm());
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    const newProject = screen.getAllByRole('button', { name: 'New Project' })[0]!;
    newProject.focus();

    await act(async () =>
      pending.resolve({ status: 'delete-failed', traceId: TRACE, location: WHERE }),
    );

    expect(document.activeElement).toBe(newProject);
    const failure = within(row(0)).getByRole('alert');
    expect(failure.textContent).toContain(`Trace ID ${TRACE}`);
    expect(
      within(failure).getByRole('button', { name: 'Retry' }).hasAttribute('aria-describedby'),
    ).toBe(false);
  });

  it('uses the U17 list-error Retry when the Delete Retry still cannot read the list', async () => {
    const pending = deferred<DeleteProjectResult>();
    action.mockReturnValueOnce(pending.promise);
    const { rerender } = render(picker(listed));
    fireEvent.click(wideDeleteIn(0));
    await settle();
    fireEvent.click(confirm());
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await act(async () =>
      pending.resolve({ status: 'cant-read', traceId: TRACE, location: WHERE }),
    );
    fireEvent.click(within(row(0)).getByRole('button', { name: 'Retry' }));
    rerender(
      picker({
        status: 'error',
        traceId: 'list-trace',
        location: 'ArSL Curriculum',
      }),
    );

    expect(screen.getByRole('heading', { name: 'Can’t read the projects folder' })).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Retry' }));
    expect(action).toHaveBeenCalledTimes(1);
  });

  it('uses the U17 U5 target when the failed row disappears on Retry', async () => {
    const pending = deferred<DeleteProjectResult>();
    action.mockReturnValueOnce(pending.promise);
    const { rerender } = render(picker(listed));
    fireEvent.click(wideDeleteIn(0));
    await settle();
    fireEvent.click(confirm());
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await act(async () =>
      pending.resolve({ status: 'delete-failed', traceId: TRACE, location: WHERE }),
    );
    fireEvent.click(within(row(0)).getByRole('button', { name: 'Retry' }));
    rerender(picker(without(listed, ID_1)));

    expect(document.activeElement).toBe(wideDeleteIn(0));
    expect(action).toHaveBeenCalledTimes(1);
  });

  it('does not update or announce in the Picker after navigation unmounts it', async () => {
    const pending = deferred<DeleteProjectResult>();
    action.mockReturnValueOnce(pending.promise);
    const view = render(picker(listed));
    fireEvent.click(wideDeleteIn(0));
    await settle();
    fireEvent.click(confirm());
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    view.unmount();

    await act(async () => pending.resolve({ status: 'deleted' }));
    expect(refresh).not.toHaveBeenCalled();
  });
});

describe('in-dialog not-here, and the U16 fallbacks', () => {
  it('closes an in-dialog not-here result after re-scan, then focuses and announces', async () => {
    const pending = deferred<DeleteProjectResult>();
    action.mockReturnValueOnce(pending.promise);
    const { rerender } = render(picker(listed));
    fireEvent.click(wideDeleteIn(0));
    await settle();
    fireEvent.click(confirm());

    await act(async () => pending.resolve({ status: 'not-here' }));
    expect(screen.getByRole('alertdialog')).toBeTruthy();
    expect(screen.getByRole('alertdialog').getAttribute('aria-busy')).toBe('true');
    expect(assertiveRegion().textContent).toBe('');
    rerender(picker(without(listed, ID_1)));

    await waitFor(() => {
      expect(screen.queryByRole('alertdialog')).toBeNull();
      expect(document.activeElement).toBe(wideDeleteIn(0));
      expect(assertiveRegion().textContent).toBe('Can’t find that project');
    });
  });

  it('uses U16 narrow fallbacks: next row Open, then the Picker h1 when no row remains', async () => {
    wide = false;
    const pending = deferred<DeleteProjectResult>();
    action.mockReturnValueOnce(pending.promise);
    const { rerender } = render(picker(listed));
    fireEvent.click(wideDeleteIn(0));
    await settle();
    fireEvent.click(confirm());
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await act(async () => pending.resolve({ status: 'deleted' }));
    rerender(picker(without(listed, ID_1)));
    expect(document.activeElement).toBe(openIn(0));

    const lastPending = deferred<DeleteProjectResult>();
    action.mockReturnValueOnce(lastPending.promise);
    fireEvent.click(wideDeleteIn(1));
    await settle();
    fireEvent.click(confirm());
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await act(async () => lastPending.resolve({ status: 'deleted' }));
    rerender(picker({ status: 'first-run' }));

    expect(document.activeElement).toBe(
      screen.getByRole('heading', { level: 1, name: 'Sayva Studio' }),
    );
  });
});

/**
 * U11a Case A: the success arrives while its dialog is open, and its re-scan
 * is still pending. The Owner's decision is Move-to-target: once the re-scan
 * lands, focus goes to the next row's Delete, or to New Project, whether the
 * dialog stayed open or the author closed it with Cancel or Escape meanwhile.
 *
 * Case B — the dialog closed before the result arrived — is 'late Delete
 * results' above. There the author's focus at arrival decides; here it does
 * not, because at arrival it was the dialog's.
 */
describe('U11a Case A: success arrives while the dialog is open', () => {
  const newProject = () => screen.getAllByRole('button', { name: 'New Project' })[0]!;
  const heading = () => screen.getByRole('heading', { level: 1, name: 'Sayva Studio' });
  const duplicateIn = (index: number) =>
    within(row(index)).getAllByRole('button', { name: 'Duplicate' })[0]!;

  const closings = [
    ['Cancel', () => fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))],
    ['Escape', () => act(() => void pressEscape())],
  ] as const;

  /** Deletes a row; its success has arrived, and its re-scan has not. */
  async function succeedWithDialogOpen(index = 0, view: ProjectListView = listed) {
    const pending = deferred<DeleteProjectResult>();
    action.mockReturnValueOnce(pending.promise);
    const rendered = render(picker(view));
    const trigger = wideDeleteIn(index);
    fireEvent.click(trigger);
    await settle();
    fireEvent.click(confirm());
    await act(async () => pending.resolve({ status: 'deleted' }));

    expect(refresh).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('alertdialog').getAttribute('aria-busy')).toBe('true');
    expect(politeRegion().textContent).toBe('');

    const polite = watchPolite();
    /** The re-scan lands: the list, first-run or an error it answered with. */
    const land = async (answer: ProjectListView) => {
      rendered.rerender(picker(answer));
      await settle();
    };
    return { trigger, polite, land };
  }

  /** Every element that takes focus from now on, in order. */
  function watchFocus() {
    const taken: EventTarget[] = [];
    const record = (event: FocusEvent) => taken.push(event.target!);
    document.addEventListener('focusin', record);
    return { taken, stop: () => document.removeEventListener('focusin', record) };
  }

  it("stays open and busy until the re-scan lands, then closes, focuses the next row's Delete and announces once", async () => {
    const { polite, land } = await succeedWithDialogOpen();
    await settle();
    expect(screen.getByRole('alertdialog').getAttribute('aria-busy')).toBe('true');
    expect(polite.added()).toBe(0);

    // U11c, focus first: read as each element takes focus, not afterwards.
    const announcedBeforeFocus: string[] = [];
    const record = () => announcedBeforeFocus.push(politeRegion().textContent ?? '');
    document.addEventListener('focusin', record);
    await land(without(listed, ID_1));
    document.removeEventListener('focusin', record);

    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(row(0).dataset.projectRow).toBe(ID_2);
    expect(document.activeElement).toBe(wideDeleteIn(0));
    expect(announcedBeforeFocus).toEqual(['']);
    expect(politeRegion().textContent).toBe('Deleted ArSL Curriculum');
    expect(polite.added()).toBe(1);
    expect(assertiveRegion().textContent).toBe('');

    // The operation is over: another Delete can start.
    fireEvent.click(wideDeleteIn(0));
    await settle();
    expect(screen.getByRole('alertdialog').textContent).toContain('BSL Pilot');
    polite.stop();
  });

  it.each(closings)(
    '%s while the re-scan is pending closes at once and cancels nothing: focus still moves and it is announced once',
    async (_how, close) => {
      const { trigger, polite, land } = await succeedWithDialogOpen();

      close();
      expect(screen.queryByRole('alertdialog')).toBeNull();
      // A07 has returned focus to the row; the deletion is still settling.
      expect(document.activeElement).toBe(trigger);
      expect(trigger.getAttribute('aria-busy')).toBe('true');
      await settle();
      expect(polite.added()).toBe(0);

      await land(without(listed, ID_1));
      expect(document.activeElement).toBe(wideDeleteIn(0));
      expect(row(0).dataset.projectRow).toBe(ID_2);
      expect(politeRegion().textContent).toBe('Deleted ArSL Curriculum');
      expect(polite.added()).toBe(1);
      expect(action).toHaveBeenCalledTimes(1);
      expect(refresh).toHaveBeenCalledTimes(1);

      // Settled once: a later re-scan neither moves focus nor announces.
      heading().focus();
      await land(structuredClone(without(listed, ID_1)));
      expect(document.activeElement).toBe(heading());
      expect(polite.added()).toBe(1);
      polite.stop();
    },
  );

  it.each(closings)(
    'focus moved after %s, during the re-scan, does not replace the decision made at arrival',
    async (_how, close) => {
      const { polite, land } = await succeedWithDialogOpen();
      close();
      heading().focus();

      await land(without(listed, ID_1));
      expect(document.activeElement).toBe(wideDeleteIn(0));
      expect(polite.added()).toBe(1);
      polite.stop();
    },
  );

  it.each([['the dialog open until then', () => undefined], ...closings] as const)(
    'A07 cannot take focus back from the target when the trigger outlives the re-scan (%s)',
    async (_how, close) => {
      const { trigger, polite, land } = await succeedWithDialogOpen();
      const focus = watchFocus();
      close();

      // The hard case for ordering: the re-scan still lists the Project, so
      // the trigger stays connected and A07 does restore focus to it.
      await land(structuredClone(listed));
      focus.stop();

      expect(trigger.isConnected).toBe(true);
      expect(focus.taken).toContain(trigger);
      expect(focus.taken.at(-1)).toBe(wideDeleteIn(1));
      expect(document.activeElement).toBe(wideDeleteIn(1));
      expect(polite.added()).toBe(1);
      polite.stop();
    },
  );

  it("targets the row that followed at arrival, not whatever took the deleted row's place", async () => {
    const { polite, land } = await succeedWithDialogOpen();
    const added = {
      id: '0b8f7c66-1c1e-4c39-9f0b-6a1d2f3e4c5d',
      name: 'Added meanwhile',
      updatedAt: '2026-09-29T08:00:00.000Z',
      updatedAgo: 'just now',
    };
    const rest = without(listed, ID_1);
    await land({
      status: 'listed',
      projects: rest.status === 'listed' ? [added, ...rest.projects] : [],
    });

    expect(row(1).dataset.projectRow).toBe(ID_2);
    expect(document.activeElement).toBe(wideDeleteIn(1));
    polite.stop();
  });

  it.each(
    ([['the dialog open', () => undefined], ...closings] as const).flatMap(([how, close]) => [
      { how, close, isWide: true, last: false, target: "the next row's Delete" },
      { how, close, isWide: true, last: true, target: 'New Project' },
      { how, close, isWide: false, last: false, target: "the next row's Open" },
      { how, close, isWide: false, last: true, target: "the Picker's h1" },
    ]),
  )(
    'with $how, wide: $isWide, last row: $last, focus goes to $target',
    async ({ close, isWide, last, target }) => {
      const { polite, land } = await succeedWithDialogOpen(last ? 2 : 0);
      close();
      // Narrowed, if at all, once the dialog was already open (U16).
      wide = isWide;
      await land(without(listed, last ? ID_3 : ID_1));

      const targets: Record<string, () => HTMLElement> = {
        "the next row's Delete": () => wideDeleteIn(0),
        'New Project': newProject,
        "the next row's Open": () => openIn(0),
        "the Picker's h1": heading,
      };
      expect(document.activeElement).toBe(targets[target]!());
      expect(politeRegion().textContent).toBe(
        `Deleted ${last ? 'ASL Foundations' : 'ArSL Curriculum'}`,
      );
      expect(polite.added()).toBe(1);
      polite.stop();
    },
  );

  it('deleting the only Project lands on first-run, with focus on New Project', async () => {
    const only: ProjectListView = {
      status: 'listed',
      projects: listed.status === 'listed' ? listed.projects.slice(0, 1) : [],
    };
    const { polite, land } = await succeedWithDialogOpen(0, only);
    await land({ status: 'first-run' });

    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(document.activeElement).toBe(newProject());
    expect(polite.added()).toBe(1);
    polite.stop();
  });

  // The decision moves focus out of the dialog, never out of another overlay
  // the author has opened since (U5 item 5; the plan, §7 Case A item 7).
  it.each([
    ['Create', () => fireEvent.click(newProject()), 'Close Create'],
    ["another row's Duplicate", () => fireEvent.click(duplicateIn(1)), 'Close Duplicate'],
  ] as const)(
    'takes no focus from %s opened during the re-scan, and still announces once',
    async (_name, open, closeName) => {
      const { polite, land } = await succeedWithDialogOpen();
      closings[0][1]();
      open();
      const inDrawer = screen.getByRole('button', { name: closeName });
      inDrawer.focus();

      await land(without(listed, ID_1));
      expect(document.activeElement).toBe(inDrawer);
      expect(politeRegion().textContent).toBe('Deleted ArSL Curriculum');
      expect(polite.added()).toBe(1);
      polite.stop();
    },
  );

  it("waits for the deleted row's own Duplicate drawer, then moves to New Project and announces once", async () => {
    const { polite, land } = await succeedWithDialogOpen();
    closings[0][1]();
    fireEvent.click(duplicateIn(0));
    const inDrawer = screen.getByRole('button', { name: 'Close Duplicate' });
    inDrawer.focus();

    await land(without(listed, ID_1));
    expect(document.activeElement).toBe(inDrawer);
    expect(polite.added()).toBe(0);

    fireEvent.click(inDrawer);
    expect(document.activeElement).toBe(newProject());
    expect(politeRegion().textContent).toBe('Deleted ArSL Curriculum');
    expect(polite.added()).toBe(1);
    polite.stop();
  });
});

/**
 * An overlay the author opens while a result's re-scan is pending. The result
 * arrived with no such overlay, so only the state when the re-scan lands can
 * show it — and by then it owns focus (U5 item 5).
 *
 * Two results settle here alike, and each keeps its own focus rule: a late one
 * (Case B), decided at arrival, and an in-dialog not-here (U11b), decided once
 * the re-scan has landed.
 */
describe('an overlay opened while the re-scan is pending keeps focus', () => {
  const newProject = () => screen.getAllByRole('button', { name: 'New Project' })[0]!;
  const heading = () => screen.getByRole('heading', { level: 1, name: 'Sayva Studio' });
  const duplicateIn = (index: number) =>
    within(row(index)).getAllByRole('button', { name: 'Duplicate' })[0]!;
  const cancel = () => fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

  type Arrival = {
    readonly status: 'deleted' | 'not-here';
    readonly dialog: 'closed before the result' | 'open when the result arrives';
  };
  const arrivals: readonly Arrival[] = [
    { status: 'deleted', dialog: 'closed before the result' },
    { status: 'not-here', dialog: 'closed before the result' },
    { status: 'not-here', dialog: 'open when the result arrives' },
  ];

  /** The first row's result is in, its dialog closed, and its re-scan pending. */
  async function rescanPending({ status, dialog }: Arrival, beforeResult?: () => void) {
    const pending = deferred<DeleteProjectResult>();
    action.mockReturnValueOnce(pending.promise);
    const rendered = render(picker(listed));
    fireEvent.click(wideDeleteIn(0));
    await settle();
    fireEvent.click(confirm());
    const late = dialog === 'closed before the result';
    if (late) cancel();
    beforeResult?.();
    await act(async () => pending.resolve({ status }));
    if (!late) cancel();
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(refresh).toHaveBeenCalledTimes(1);

    const region = status === 'deleted' ? politeRegion() : assertiveRegion();
    const announced = watchRegion(region);
    return {
      region,
      announced,
      words: status === 'deleted' ? 'Deleted ArSL Curriculum' : 'Can’t find that project',
      land: async (answer: ProjectListView = without(listed, ID_1)) => {
        rendered.rerender(picker(answer));
        await settle();
      },
    };
  }

  /** Opens a drawer and moves focus into it, as the real one does itself. */
  function openDrawer(control: HTMLElement, closeName: 'Close Create' | 'Close Duplicate') {
    fireEvent.click(control);
    const inside = screen.getByRole('button', { name: closeName });
    inside.focus();
    return inside;
  }

  /** What the region said each time something took focus: focus comes first. */
  function watchFocusOrder(region: Element) {
    const said: string[] = [];
    const record = () => said.push(region.textContent ?? '');
    document.addEventListener('focusin', record);
    return { said, stop: () => document.removeEventListener('focusin', record) };
  }

  describe.each(arrivals)('$status, dialog $dialog', (arrival) => {
    it.each([
      ['Create', () => openDrawer(newProject(), 'Close Create')],
      ["another row's Duplicate", () => openDrawer(duplicateIn(1), 'Close Duplicate')],
    ] as const)(
      '%s: focus stays in the drawer, the result is announced once, and closing moves nothing more',
      async (_name, open) => {
        const { region, announced, words, land } = await rescanPending(arrival);
        const inside = open();

        await land();
        expect(document.activeElement).toBe(inside);
        expect(region.textContent).toBe(words);
        expect(announced.added()).toBe(1);

        // Nothing was left waiting: the drawer's own close is only its own.
        const focusTaken = vi.fn();
        document.addEventListener('focusin', focusTaken);
        fireEvent.click(inside);
        await settle();
        document.removeEventListener('focusin', focusTaken);
        expect(focusTaken).not.toHaveBeenCalled();
        expect(announced.added()).toBe(1);
        announced.stop();
      },
    );

    it("another row's Duplicate, left open with focus on nothing: none is moved behind it", async () => {
      const { announced, land } = await rescanPending(arrival);
      openDrawer(duplicateIn(1), 'Close Duplicate').blur();
      expect(document.activeElement).toBe(document.body);

      const focusTaken = vi.fn();
      document.addEventListener('focusin', focusTaken);
      await land();
      document.removeEventListener('focusin', focusTaken);
      expect(focusTaken).not.toHaveBeenCalled();
      expect(announced.added()).toBe(1);
      announced.stop();
    });

    it("the row's own Duplicate: waits for it, then focuses New Project and announces once, in that order", async () => {
      const { region, announced, words, land } = await rescanPending(arrival);
      const inside = openDrawer(duplicateIn(0), 'Close Duplicate');

      await land();
      expect(document.activeElement).toBe(inside);
      expect(announced.added()).toBe(0);

      const order = watchFocusOrder(region);
      fireEvent.click(inside);
      order.stop();
      expect(document.activeElement).toBe(newProject());
      expect(order.said).toEqual(['']);
      expect(region.textContent).toBe(words);
      expect(announced.added()).toBe(1);
      announced.stop();
    });

    it("the row's own Duplicate, on the last row left: first-run, then New Project", async () => {
      const { announced, land } = await rescanPending(arrival);
      const inside = openDrawer(duplicateIn(0), 'Close Duplicate');
      await land({ status: 'first-run' });
      expect(document.activeElement).toBe(inside);

      fireEvent.click(inside);
      expect(document.activeElement).toBe(newProject());
      expect(announced.added()).toBe(1);
      announced.stop();
    });

    it("below 900px by the time the row's own Duplicate closes, focus goes to the h1 (U16)", async () => {
      const { announced, land } = await rescanPending(arrival);
      const inside = openDrawer(duplicateIn(0), 'Close Duplicate');
      await land();
      wide = false;
      fireEvent.click(inside);
      expect(document.activeElement).toBe(heading());
      expect(announced.added()).toBe(1);
      announced.stop();
    });

    it("the row's own Duplicate, replaced while it is waited for: the newer drawer keeps focus", async () => {
      const { region, announced, words, land } = await rescanPending(arrival);
      openDrawer(duplicateIn(0), 'Close Duplicate');
      await land();
      expect(announced.added()).toBe(0);

      fireEvent.click(newProject());
      expect(region.textContent).toBe(words);
      // Not even before the newer drawer has taken focus itself.
      expect(document.activeElement).not.toBe(newProject());
      const inside = screen.getByRole('button', { name: 'Close Create' });
      inside.focus();

      // The wait ended with its own drawer; this one's close resumes nothing.
      fireEvent.click(inside);
      await settle();
      expect(document.activeElement).not.toBe(newProject());
      expect(announced.added()).toBe(1);
      announced.stop();
    });

    it("the row's own Duplicate, closed and opened again: waits for the session that is open", async () => {
      const { announced, land } = await rescanPending(arrival);
      fireEvent.click(openDrawer(duplicateIn(0), 'Close Duplicate'));
      const inside = openDrawer(duplicateIn(0), 'Close Duplicate');

      await land();
      expect(document.activeElement).toBe(inside);
      expect(announced.added()).toBe(0);

      fireEvent.click(inside);
      expect(document.activeElement).toBe(newProject());
      expect(announced.added()).toBe(1);
      announced.stop();
    });

    it('focus the author has moved out of the waiting drawer is left where it is', async () => {
      const { announced, land } = await rescanPending(arrival);
      const inside = openDrawer(duplicateIn(0), 'Close Duplicate');
      await land();

      // A drawer does not contain focus (D14): it can be left while open.
      openIn(1).focus();
      fireEvent.click(inside);
      expect(document.activeElement).toBe(openIn(1));
      expect(announced.added()).toBe(1);
      announced.stop();
    });

    it.each([
      ['Create', newProject, 'Close Create'],
      ["another row's Duplicate", () => duplicateIn(1), 'Close Duplicate'],
    ] as const)(
      '%s, opened and closed before the re-scan lands: focus stays where its close returned it',
      async (_name, trigger, closeName) => {
        const { announced, land } = await rescanPending(arrival);
        const opener = trigger();
        fireEvent.click(openDrawer(opener, closeName));
        opener.focus(); // where A07 returns it

        await land();
        expect(opener.isConnected).toBe(true);
        expect(document.activeElement).toBe(opener);
        expect(announced.added()).toBe(1);
        announced.stop();
      },
    );

    it("the row's own Duplicate, replaced by another row's Delete dialog while it is waited for: the dialog keeps focus", async () => {
      const { region, announced, words, land } = await rescanPending(arrival);
      openDrawer(duplicateIn(0), 'Close Duplicate');
      await land();
      expect(announced.added()).toBe(0);

      const trigger = wideDeleteIn(0);
      fireEvent.click(trigger);
      expect(document.activeElement).toBe(screen.getByRole('alertdialog'));
      expect(region.textContent).toBe(words);

      act(() => void pressEscape());
      await settle();
      expect(document.activeElement).toBe(trigger);
      expect(announced.added()).toBe(1);
      announced.stop();
    });

    it("the row's own Duplicate, opened and closed before the re-scan lands: the next row's Delete", async () => {
      const { announced, land } = await rescanPending(arrival);
      const inside = openDrawer(duplicateIn(0), 'Close Duplicate');
      fireEvent.click(inside);
      duplicateIn(0).focus(); // where A07 returns it

      await land();
      expect(row(0).dataset.projectRow).toBe(ID_2);
      expect(document.activeElement).toBe(wideDeleteIn(0));
      expect(announced.added()).toBe(1);
      announced.stop();
    });
  });

  it('a late result that found focus elsewhere still waits for its own Duplicate, whose trigger is gone', async () => {
    const { announced, land } = await rescanPending(arrivals[0]!, () => heading().focus());
    const inside = openDrawer(duplicateIn(0), 'Close Duplicate');
    await land();
    expect(document.activeElement).toBe(inside);
    expect(announced.added()).toBe(0);

    fireEvent.click(inside);
    expect(document.activeElement).toBe(newProject());
    expect(announced.added()).toBe(1);
    announced.stop();
  });

  it('a late result that found focus elsewhere recovers it if its own Duplicate, opened and closed since, lost it', async () => {
    const { announced, land } = await rescanPending(arrivals[0]!, () => heading().focus());
    fireEvent.click(openDrawer(duplicateIn(0), 'Close Duplicate'));
    duplicateIn(0).focus(); // where A07 returns it, until the row goes

    await land();
    expect(document.activeElement).toBe(newProject());
    expect(announced.added()).toBe(1);
    announced.stop();
  });

  it('a drawer that was open at arrival and has closed since takes no focus the author has moved on', async () => {
    let inside!: HTMLElement;
    const { announced, land } = await rescanPending(arrivals[0]!, () => {
      inside = openDrawer(duplicateIn(0), 'Close Duplicate');
    });
    fireEvent.click(inside);
    openIn(1).focus();

    await land();
    expect(row(0).dataset.projectRow).toBe(ID_2);
    expect(document.activeElement).toBe(openIn(0));
    expect(announced.added()).toBe(1);
    announced.stop();
  });

  // U11b asks where focus is once the re-scan has landed; Case B does not.
  it('an in-dialog not-here leaves focus the author moved during the re-scan; a late one does not', async () => {
    const inDialog = await rescanPending(arrivals[2]!);
    heading().focus();
    await inDialog.land();
    expect(document.activeElement).toBe(heading());
    expect(inDialog.announced.added()).toBe(1);
    inDialog.announced.stop();
    cleanup();
    refresh.mockClear();

    const late = await rescanPending(arrivals[1]!);
    heading().focus();
    await late.land();
    expect(document.activeElement).toBe(wideDeleteIn(0));
    expect(late.announced.added()).toBe(1);
    late.announced.stop();
  });
});

/**
 * V3: the window is narrowed below 900px while the dialog is open. The row's
 * `Delete` — the trigger A07 returns focus to — is then hidden, so closing
 * without a successful deletion goes to that row's `Open` instead.
 *
 * jsdom has no layout: it would let the hidden trigger take focus. What is
 * asserted is where focus ends; that a real browser gives a hidden trigger
 * nothing is verified in the browser.
 */
describe('closing the dialog after the window has narrowed (V3)', () => {
  const heading = () => screen.getByRole('heading', { level: 1, name: 'Sayva Studio' });
  const closings = [
    ['Cancel', () => fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))],
    ['Escape', () => act(() => void pressEscape())],
  ] as const;

  /** Opens Delete for the second row while wide. */
  function openDialog() {
    const rendered = render(picker(listed));
    const trigger = wideDeleteIn(1);
    fireEvent.click(trigger);
    expect(document.activeElement).toBe(screen.getByRole('alertdialog'));
    return { trigger, ...rendered };
  }

  it.each(closings)("%s before deleting: the same row's Open", (_how, close) => {
    openDialog();
    wide = false;
    close();
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(document.activeElement).toBe(openIn(1));
    expect(action).not.toHaveBeenCalled();
  });

  it.each(closings)("%s after a failure: the same row's Open", async (_how, close) => {
    action.mockResolvedValueOnce({ status: 'delete-failed', traceId: TRACE, location: WHERE });
    openDialog();
    await settle();
    fireEvent.click(confirm());
    await settle();
    expect(within(screen.getByRole('alertdialog')).getByRole('alert')).toBeTruthy();
    wide = false;
    close();
    expect(document.activeElement).toBe(openIn(1));
  });

  it.each(closings)(
    "%s with the deletion in flight: the same row's Open, then the next row's once it succeeds (U16)",
    async (_how, close) => {
      const pending = deferred<DeleteProjectResult>();
      action.mockReturnValueOnce(pending.promise);
      const { rerender } = openDialog();
      await settle();
      fireEvent.click(confirm());
      wide = false;
      close();
      expect(document.activeElement).toBe(openIn(1));

      await act(async () => pending.resolve({ status: 'deleted' }));
      rerender(picker(without(listed, ID_2)));
      expect(row(1).dataset.projectRow).toBe(ID_3);
      expect(document.activeElement).toBe(openIn(1));
      expect(politeRegion().textContent).toBe('Deleted BSL Pilot');
      expect(action).toHaveBeenCalledTimes(1);
    },
  );

  it.each(closings)(
    "%s after the deletion succeeded is Case A's, not this: the deleted row's Open never takes focus",
    async (_how, close) => {
      const pending = deferred<DeleteProjectResult>();
      action.mockReturnValueOnce(pending.promise);
      const { rerender } = openDialog();
      await settle();
      fireEvent.click(confirm());
      await act(async () => pending.resolve({ status: 'deleted' }));
      const deletedOpen = openIn(1);
      const polite = watchPolite();
      wide = false;
      close();
      expect(document.activeElement).not.toBe(deletedOpen);

      rerender(picker(without(listed, ID_2)));
      await settle();
      expect(row(1).dataset.projectRow).toBe(ID_3);
      expect(document.activeElement).toBe(openIn(1));
      expect(polite.added()).toBe(1);
      polite.stop();
    },
  );

  it.each(closings)('%s once the row is gone: the h1', (_how, close) => {
    const { rerender } = openDialog();
    rerender(picker(without(listed, ID_2)));
    wide = false;
    close();
    expect(document.activeElement).toBe(heading());
  });

  it.each(closings)(
    "%s once an Open failure has replaced the row's actions: the h1",
    async (_how, close) => {
      const opening = deferred<OpenProjectResult>();
      vi.mocked(openProjectAction).mockReturnValueOnce(opening.promise);
      render(picker(listed));
      fireEvent.click(openIn(1));
      fireEvent.click(wideDeleteIn(1));
      await act(async () =>
        opening.resolve({ status: 'cant-read', traceId: TRACE, location: WHERE }),
      );
      expect(within(row(1)).queryByRole('button', { name: 'Open' })).toBeNull();
      wide = false;
      close();
      expect(document.activeElement).toBe(heading());
    },
  );

  it.each(closings)('%s after widening again: the Delete that opened it (A07)', (_how, close) => {
    const { trigger } = openDialog();
    wide = false;
    wide = true;
    close();
    expect(document.activeElement).toBe(trigger);
  });

  it("a cancelled dialog's row takes no focus from the close of a later one", async () => {
    openDialog();
    closings[0][1]();

    const pending = deferred<DeleteProjectResult>();
    action.mockReturnValueOnce(pending.promise);
    fireEvent.click(wideDeleteIn(0));
    await settle();
    fireEvent.click(confirm());
    await act(async () => pending.resolve({ status: 'deleted' }));
    wide = false;
    closings[0][1]();
    expect(document.activeElement).not.toBe(openIn(1));
  });

  it('decides once per close: a later dialog, closed while wide, still returns to its Delete', () => {
    openDialog();
    wide = false;
    closings[0][1]();
    expect(document.activeElement).toBe(openIn(1));

    wide = true;
    const second = wideDeleteIn(2);
    fireEvent.click(second);
    closings[1][1]();
    expect(document.activeElement).toBe(second);
  });
});

/**
 * A result can settle in the same turn as the event that changed the
 * overlays: its continuation then runs before React has rendered that change.
 * Each test resolves the action and performs the change in one synchronous
 * turn inside `act`, so the continuation deterministically runs first, with
 * no timer involved. What the result observes must already be the change.
 *
 * `settle()` comes first, every time: React also queues a real microtask for
 * each update, so one left over from an earlier synchronous `fireEvent`
 * would otherwise run ahead of the continuation and render the change early —
 * hiding the race instead of reproducing it.
 */
describe('results observe overlay changes made in the same turn', () => {
  const newProject = () => screen.getAllByRole('button', { name: 'New Project' })[0]!;
  const duplicateIn = (index: number) =>
    within(row(index)).getAllByRole('button', { name: 'Duplicate' })[0]!;

  /** Starts a Delete of the first row and leaves its result pending. */
  async function deleteFirstRow() {
    const pending = deferred<DeleteProjectResult>();
    action.mockReturnValueOnce(pending.promise);
    const view = render(picker(listed));
    fireEvent.click(wideDeleteIn(0));
    await settle();
    fireEvent.click(confirm());
    await settle();
    return { pending, ...view };
  }

  it.each([
    ['Cancel', () => screen.getByRole('button', { name: 'Cancel' }).click()],
    ['Escape', pressEscape],
  ] as const)(
    'a failure settling in the same turn as %s is a late failure, not an in-dialog one',
    async (_close, close) => {
      const { pending } = await deleteFirstRow();

      await act(async () => {
        pending.resolve({ status: 'delete-failed', traceId: TRACE, location: WHERE });
        close();
      });

      expect(screen.queryByRole('alertdialog')).toBeNull();
      const failure = errorBlock(row(0));
      expect(
        within(failure).getByRole('heading', { name: 'Can’t delete the project' }),
      ).toBeTruthy();
      expect(failure.textContent).toContain(`Trace ID ${TRACE}`);
      // Focus was on the closing dialog, which hands it to the row's Delete:
      // inside the affected row, so the late failure's Retry takes it (U5-C).
      expect(document.activeElement).toBe(within(row(0)).getByRole('button', { name: 'Retry' }));
      expect(action).toHaveBeenCalledTimes(1);
      expect(refresh).not.toHaveBeenCalled();
    },
  );

  it.each([
    ['Cancel', () => screen.getByRole('button', { name: 'Cancel' }).click()],
    ['Escape', pressEscape],
  ] as const)(
    'a success settling in the same turn as %s takes the late path',
    async (_close, close) => {
      const { pending, rerender } = await deleteFirstRow();

      await act(async () => {
        pending.resolve({ status: 'deleted' });
        close();
      });
      expect(screen.queryByRole('alertdialog')).toBeNull();
      expect(refresh).toHaveBeenCalledTimes(1);
      rerender(picker(without(listed, ID_1)));

      expect(politeRegion().textContent).toBe('Deleted ArSL Curriculum');
      expect(document.activeElement).toBe(wideDeleteIn(0));
      expect(action).toHaveBeenCalledTimes(1);
    },
  );

  it('Escape closes the dialog without cancelling: the action runs once and its row stays busy', async () => {
    const { pending } = await deleteFirstRow();
    const trigger = wideDeleteIn(0);

    act(() => pressEscape());
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(trigger.getAttribute('aria-busy')).toBe('true');
    expect(action).toHaveBeenCalledTimes(1);

    await act(async () => pending.resolve({ status: 'deleted' }));
    expect(action).toHaveBeenCalledTimes(1);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('a drawer closed in the same turn is closed for the result', async () => {
    const { pending, rerender } = await deleteFirstRow();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    fireEvent.click(duplicateIn(0));
    const closeDuplicate = screen.getByRole('button', { name: 'Close Duplicate' });
    closeDuplicate.focus();
    await settle();

    await act(async () => {
      pending.resolve({ status: 'deleted' });
      closeDuplicate.click();
    });
    rerender(picker(without(listed, ID_1)));

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(politeRegion().textContent).toBe('Deleted ArSL Curriculum');
    // The closed drawer's trigger was the deleted row's Duplicate: focus at
    // arrival was in that row, so it moves to the next row's Delete.
    expect(document.activeElement).toBe(wideDeleteIn(0));
  });

  it('a drawer replaced in the same turn: the result sees the replacing drawer', async () => {
    const { pending, rerender } = await deleteFirstRow();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    fireEvent.click(duplicateIn(0));
    screen.getByRole('button', { name: 'Close Duplicate' }).focus();
    await settle();

    await act(async () => {
      pending.resolve({ status: 'deleted' });
      newProject().click();
    });
    const closeCreate = screen.getByRole('button', { name: 'Close Create' });
    closeCreate.focus();
    rerender(picker(without(listed, ID_1)));

    // The open overlay is Create's, whose trigger survives: nothing is
    // deferred, the result is announced now, and no focus is taken.
    expect(document.activeElement).toBe(closeCreate);
    expect(politeRegion().textContent).toBe('Deleted ArSL Curriculum');
    fireEvent.click(closeCreate);
    expect(document.activeElement).not.toBe(newProject());
  });
});

/**
 * A late result whose arrival found a Duplicate drawer open on the deleted
 * row waits for that drawer (U5 item 5). The wait belongs to that drawer's
 * session: only its own close may release it, and a newer overlay ends it.
 */
describe('a deferred overlay result belongs to its drawer session', () => {
  const newProject = () => screen.getAllByRole('button', { name: 'New Project' })[0]!;

  /** A late Delete of the first row, arriving while its Duplicate drawer is open. */
  async function arriveWithDuplicateOpen() {
    const pending = deferred<DeleteProjectResult>();
    action.mockReturnValueOnce(pending.promise);
    const view = render(picker(listed));
    fireEvent.click(wideDeleteIn(0));
    await settle();
    fireEvent.click(confirm());
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    fireEvent.click(within(row(0)).getAllByRole('button', { name: 'Duplicate' })[0]!);
    const closeDuplicate = screen.getByRole('button', { name: 'Close Duplicate' });
    closeDuplicate.focus();
    await act(async () => pending.resolve({ status: 'deleted' }));
    return { ...view, closeDuplicate };
  }

  it('a newer drawer that replaces the session ends the wait: no focus is taken from it', async () => {
    const { rerender } = await arriveWithDuplicateOpen();
    rerender(picker(without(listed, ID_1)));
    expect(politeRegion().textContent).toBe('');

    fireEvent.click(newProject());
    const closeCreate = screen.getByRole('button', { name: 'Close Create' });
    closeCreate.focus();

    expect(politeRegion().textContent).toBe('Deleted ArSL Curriculum');
    expect(document.activeElement).toBe(closeCreate);

    const polite = watchPolite();
    fireEvent.click(closeCreate);
    expect(document.activeElement).not.toBe(newProject());
    expect(polite.added()).toBe(0);
    polite.stop();
  });

  it('a session closed before its deferral exists is not resumed by a later drawer', async () => {
    const { rerender, closeDuplicate } = await arriveWithDuplicateOpen();
    fireEvent.click(closeDuplicate);
    fireEvent.click(newProject());
    const closeCreate = screen.getByRole('button', { name: 'Close Create' });
    closeCreate.focus();

    rerender(picker(without(listed, ID_1)));

    expect(document.activeElement).toBe(closeCreate);
    expect(politeRegion().textContent).toBe('Deleted ArSL Curriculum');

    const polite = watchPolite();
    fireEvent.click(closeCreate);
    expect(document.activeElement).not.toBe(newProject());
    expect(polite.added()).toBe(0);
    polite.stop();
  });

  it('a session that closed with nothing newer is still settled when its re-scan answers', async () => {
    const { rerender, closeDuplicate } = await arriveWithDuplicateOpen();
    fireEvent.click(closeDuplicate);

    rerender(picker(without(listed, ID_1)));

    expect(document.activeElement).toBe(newProject());
    expect(politeRegion().textContent).toBe('Deleted ArSL Curriculum');
  });
});
