import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { axe } from '@sayva/vitest-config/axe';
import type {
  DeletionReviewResult,
  ProjectFinding,
  ProjectListView,
  ResumeDeletionResult,
} from '@sayva/application';
import { ProjectPickerBody, ProjectPickerFrame } from './project-picker.js';
import { resumeDeletionAction } from './resume-deletion-action';
import { reviewDeletionAction } from './review-deletion-action';
import { FOLDER, FRAME, ROOT } from './test-stand-ins';

/**
 * Finishing an interrupted deletion — ADR-006 WL-21, frames R2 and R3 of the
 * approved recovery design (P9c) — through the real frame, body and dialog. The
 * Server Actions are recorders and `useRouter` is replaced.
 */

const { refresh } = vi.hoisted(() => ({ refresh: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh, push: vi.fn() }) }));
vi.mock('./create-project-action', () => ({ createProjectAction: vi.fn() }));
vi.mock('./open-project-action', () => ({ openProjectAction: vi.fn() }));
vi.mock('./duplicate-project-action', () => ({ duplicateProjectAction: vi.fn() }));
vi.mock('./confirm-duplicate-action', () => ({ confirmDuplicateAction: vi.fn() }));
vi.mock('./delete-project-action', () => ({ deleteProjectAction: vi.fn() }));
vi.mock('./preview-deletion-action', () => ({ previewDeletionAction: vi.fn() }));
vi.mock('./keep-copy-action', () => ({ keepCopyAction: vi.fn() }));
vi.mock('./review-deletion-action', () => ({ reviewDeletionAction: vi.fn() }));
vi.mock('./resume-deletion-action', () => ({ resumeDeletionAction: vi.fn() }));
vi.mock('./dismiss-copy-action', () => ({ dismissCopyAction: vi.fn() }));
const review = vi.mocked(reviewDeletionAction);
const resume = vi.mocked(resumeDeletionAction);

/** Next's `refresh` keeps its transition pending until the new list has arrived. */
let arrived = () => {};
beforeEach(() => {
  refresh.mockImplementation(() => new Promise<void>((resolve) => (arrived = resolve)));
});
afterEach(async () => {
  // React waits for every pending re-scan together, also those of the next test.
  await act(async () => arrived());
  refresh.mockReset();
  review.mockReset();
  resume.mockReset();
});

const listed: ProjectListView = {
  status: 'listed',
  projects: [
    { id: 'id-1', name: 'BSL Pilot', updatedAt: '2026-12-26T08:00:00.000Z', updatedAgo: '1d ago' },
  ],
};
const stopped = (operationId: string, name: string, gone: number): ProjectFinding => ({
  kind: 'unfinished-deletion',
  operationId,
  name,
  projectId: 'id-9',
  languages: { gone, of: 3 },
});
const picker = (findings: ProjectFinding[]) => (
  <ProjectPickerFrame {...FRAME}>
    <ProjectPickerBody writingUnavailable={null} root={ROOT} view={listed} findings={findings} />
  </ProjectPickerFrame>
);
const WINTER = stopped('op-1', 'Winter', 1);

type Ready = Extract<DeletionReviewResult, { status: 'ready' }>;
const ready = (over: Partial<Ready> = {}): Ready => ({
  status: 'ready',
  name: 'Winter',
  gone: ['First'],
  left: ['Second', 'Third'],
  projectGone: false,
  confirmation: 'seal-1',
  ...over,
});

const opener = (name = 'Winter') =>
  within(screen.getByRole('group', { name: new RegExp(`“${name}”`) })).getAllByRole('button', {
    name: 'Review and finish…',
  })[0]!;
const dialog = () => document.querySelector<HTMLElement>('[role="dialog"], [role="alertdialog"]')!;
const anyDialog = () => dialog();
const confirm = () => within(dialog()).getAllByRole('button').at(-1)!;
const list = (name: string) => {
  const found = within(dialog()).queryByRole('list', { name });
  return (
    found &&
    within(found)
      .getAllByRole('listitem')
      .map(({ textContent }) => textContent)
  );
};
const alertText = () => within(dialog()).queryByRole('alert')?.textContent ?? null;

async function open(name?: string) {
  await act(async () => {
    opener(name).focus();
    fireEvent.click(opener(name));
  });
}
const press = () => act(async () => fireEvent.click(confirm()));

/** Renders one stopped deletion, whose review answers `result`, and opens it. */
async function openWith(result: DeletionReviewResult, findings = [WINTER]) {
  review.mockResolvedValue(result);
  const view = render(picker(findings));
  await open();
  return {
    ...view,
    rescan: (next: ProjectFinding[]) =>
      act(async () => {
        view.rerender(picker(next));
        arrived();
      }),
  };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => (resolve = done));
  return { promise, resolve };
}

describe('reviewing what is left', () => {
  it('looks first, politely, with nothing to confirm yet', async () => {
    const answer = deferred<DeletionReviewResult>();
    review.mockReturnValue(answer.promise);
    render(picker([WINTER]));
    await open();
    expect(review).toHaveBeenCalledWith('op-1');
    expect(document.activeElement).toBe(dialog());
    expect(dialog().getAttribute('role')).toBe('dialog');
    const checking = within(dialog()).getByText('Checking what is left.');
    expect(checking.closest('[aria-live="polite"]')).not.toBeNull();
    expect(confirm().getAttribute('aria-busy')).toBe('true');
    await press();
    expect(resume).not.toHaveBeenCalled();

    await act(async () => answer.resolve(ready()));
    expect(dialog().getAttribute('role')).toBe('alertdialog');
    // It never moves to the red button by itself.
    expect(document.activeElement).toBe(dialog());
  });

  it('names what is gone and what goes now, and who confirms it (T6, C2)', async () => {
    await openWith(ready());
    expect(within(dialog()).getByRole('heading').textContent).toBe('Finish deleting “Winter”?');
    expect(list('Deleted already')).toEqual(['First']);
    expect(list('Will be deleted now')).toEqual(['Second', 'Third', 'The project “Winter”']);
    expect(dialog().textContent).toContain(
      `This can’t be undone. By continuing, you confirm that you look after the projects in ${FOLDER} on this computer.`,
    );
    expect(confirm().textContent).toBe('Delete 2 languages and the project');
    expect(await axe(dialog())).toHaveNoViolations();
  });

  it.each([
    ['one language', ready({ left: ['Second'] }), 'Delete 1 language and the project'],
    ['no language', ready({ left: [] }), 'Delete the project'],
    ['only languages', ready({ projectGone: true }), 'Delete 2 languages'],
  ])('its button names exactly what it deletes: %s', async (_name, result, label) => {
    await openWith(result);
    expect(confirm().textContent).toBe(label);
  });

  it('says that the project itself is gone, when it is', async () => {
    await openWith(ready({ projectGone: true }));
    expect(list('Deleted already')).toEqual(['First', 'The project “Winter”']);
    expect(list('Will be deleted now')).toEqual(['Second', 'Third']);
  });

  it('shows no empty list', async () => {
    await openWith(ready({ gone: [] }));
    expect(list('Deleted already')).toBeNull();
    expect(within(dialog()).queryByText('Deleted already')).toBeNull();
  });

  it('Cancel and Esc change nothing, and give focus back', async () => {
    await openWith(ready());
    await act(async () => within(dialog()).getByRole('button', { name: 'Cancel' }).click());
    expect(anyDialog()).toBeNull();
    expect(document.activeElement).toBe(opener());
    await open();
    await act(async () => fireEvent.keyDown(dialog(), { key: 'Escape' }));
    expect(anyDialog()).toBeNull();
    expect(resume).not.toHaveBeenCalled();
    expect(refresh).not.toHaveBeenCalled();
  });
});

describe('nothing can be confirmed — R3', () => {
  it.each([
    [
      { languages: ['Second'], projectChanged: false, appeared: [] },
      'A file was changed after the deletion began: Second. Nothing was deleted. Move that file somewhere else, or put the old content back, then check again.',
    ],
    [
      { languages: ['Second'], projectChanged: true, appeared: [] },
      'Files were changed after the deletion began: Second, The project “Winter”. Nothing was deleted. Move those files somewhere else, or put the old content back, then check again.',
    ],
    [
      { languages: [], projectChanged: false, appeared: [{ displayText: 'new.json' }] },
      'A file appeared after the deletion began: new.json. Nothing was deleted. Move that file somewhere else, then check again.',
    ],
  ])('names the file, and only offers to check again: %#', async (what, says) => {
    await openWith({ status: 'changed', name: 'Winter', ...what });
    expect(alertText()).toBe(`⚠ ${says}`);
    expect(confirm().textContent).toBe('Check again');
    // It isn't a red button, and there is nothing that it could delete.
    expect(dialog().getAttribute('role')).toBe('dialog');

    review.mockResolvedValue(ready());
    await press();
    expect(review).toHaveBeenCalledTimes(2);
    expect(resume).not.toHaveBeenCalled();
    expect(alertText()).toBeNull();
    expect(confirm().textContent).toBe('Delete 2 languages and the project');
  });

  it.each([
    [{ status: 'cant-read', traceId: 'trace-1', location: 'id-9' }, 'id-9'],
    [
      { status: 'unavailable', reason: 'in-use', traceId: 'trace-1', location: FOLDER },
      'Another Studio is already using',
    ],
  ] as const)('says why it couldn’t look, with the trace ID: %#', async (result, says) => {
    await openWith(result);
    expect(alertText()).toContain('Can’t delete the project.');
    expect(alertText()).toContain(says);
    expect(alertText()).toContain('Trace ID trace-1');
    expect(confirm().textContent).toBe('Check again');
  });

  it('closes, and reads the list again, when somebody else finished it', async () => {
    const { rescan } = await openWith({ status: 'nothing-to-review' });
    expect(refresh).toHaveBeenCalledTimes(1);
    await rescan([]);
    expect(anyDialog()).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole('heading', { level: 1 }));
    expect(screen.queryByText('Deleted Winter')).toBeNull();
  });

  it('stays, and stays busy, until the list has been read again', async () => {
    const { rescan } = await openWith({ status: 'nothing-to-review' });
    expect(confirm().getAttribute('aria-busy')).toBe('true');
    await rescan([]);
    expect(dialog()).toBeNull();
  });
});

describe('finishing it', () => {
  it('sends back exactly the review’s confirmation, once', async () => {
    const answer = deferred<ResumeDeletionResult>();
    resume.mockReturnValue(answer.promise);
    await openWith(ready());
    // In the same moment, so before the button can say that it is busy.
    const button = confirm();
    act(() => {
      button.click();
      button.click();
    });
    await press();
    expect(resume).toHaveBeenCalledTimes(1);
    expect(resume).toHaveBeenCalledWith('op-1', 'seal-1');
    expect(confirm().getAttribute('aria-busy')).toBe('true');
    await act(async () => answer.resolve({ status: 'deleted', name: 'Winter' }));
  });

  it('says that it is deleted once the notice is gone, and focus goes to the next one', async () => {
    resume.mockResolvedValue({ status: 'deleted', name: 'Winter' });
    const other = stopped('op-2', 'Spring', 0);
    const { rescan } = await openWith(ready(), [WINTER, other]);
    await press();
    expect(refresh).toHaveBeenCalledTimes(1);
    await rescan([{ ...other }]);
    expect(anyDialog()).toBeNull();
    expect(screen.getByText('Deleted Winter').closest('[aria-live="polite"]')).not.toBeNull();
    expect(document.activeElement).toBe(opener('Spring'));
  });

  it('shows the new list, to be confirmed again, when something changed since the review', async () => {
    resume.mockResolvedValue({ status: 'review-again' });
    await openWith(ready());
    review.mockResolvedValue(ready({ left: ['Third'], confirmation: 'seal-2' }));
    await press();
    expect(dialog().textContent).toContain(
      'Something changed, so nothing more was deleted. This is what is left now.',
    );
    expect(list('Will be deleted now')).toEqual(['Third', 'The project “Winter”']);
    await press();
    expect(resume).toHaveBeenLastCalledWith('op-1', 'seal-2');
  });

  it('names the file that was changed since the review', async () => {
    resume.mockResolvedValue({ status: 'refused', reason: 'changed', traceId: 'trace-1' });
    await openWith(ready());
    review.mockResolvedValue({
      status: 'changed',
      name: 'Winter',
      languages: ['Third'],
      projectChanged: false,
      appeared: [],
    });
    await press();
    expect(alertText()).toContain('A file was changed after the deletion began: Third.');
    expect(confirm().textContent).toBe('Check again');
  });

  it.each([
    [{ status: 'refused', reason: 'in-use', traceId: 'trace-5' }, /another program/i],
    [
      { status: 'refused', reason: 'unavailable', traceId: 'trace-5' },
      /can’t delete safely on this computer/,
    ],
    [{ status: 'delete-failed', traceId: 'trace-5', location: 'recovery' }, /recovery/],
  ] as const)('says why it was refused, with nothing left to confirm: %#', async (result, says) => {
    resume.mockResolvedValue(result);
    await openWith(ready());
    await press();
    expect(alertText()).toMatch(says);
    expect(alertText()).toContain('Trace ID trace-5');
    expect(confirm().textContent).toBe('Check again');
    expect(list('Will be deleted now')).toBeNull();
    expect(refresh).not.toHaveBeenCalled();
  });

  it('closes when it stopped again, and leaves the notice to say how far it got', async () => {
    resume.mockResolvedValue({ status: 'unfinished', name: 'Winter', traceId: 'trace-6' });
    const { rescan } = await openWith(ready());
    await press();
    await rescan([stopped('op-1', 'Winter', 2)]);
    expect(anyDialog()).toBeNull();
    expect(screen.getByRole('group', { name: /Winter/ }).textContent).toContain('2 of 3 languages');
    expect(screen.getByText('Deleting Winter stopped again')).toBeTruthy();
    expect(document.activeElement).toBe(opener());
  });

  it('runs on when the dialog is closed, and still says how it ended (WS-06)', async () => {
    const answer = deferred<ResumeDeletionResult>();
    resume.mockReturnValue(answer.promise);
    const { rescan } = await openWith(ready());
    await press();
    await act(async () => within(dialog()).getByRole('button', { name: 'Cancel' }).click());
    expect(anyDialog()).toBeNull();
    // One at a time: pressing it again does nothing while the first runs.
    await open();
    expect(anyDialog()).toBeNull();
    expect(review).toHaveBeenCalledTimes(1);

    await act(async () => answer.resolve({ status: 'deleted', name: 'Winter' }));
    await rescan([]);
    expect(screen.getByText('Deleted Winter')).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByRole('heading', { level: 1 }));
  });

  it('can be confirmed again after the Server Action itself failed', async () => {
    const lost = vi.fn();
    window.addEventListener('unhandledrejection', lost);
    process.on('unhandledRejection', lost);
    try {
      resume.mockRejectedValueOnce(new Error('the connection was lost'));
      await openWith(ready());
      await press();
      await new Promise((resolve) => setTimeout(resolve));
      expect(lost).toHaveBeenCalled();
      expect(confirm().getAttribute('aria-busy')).toBeNull();
      resume.mockResolvedValue({ status: 'deleted', name: 'Winter' });
      await press();
      expect(resume).toHaveBeenCalledTimes(2);
    } finally {
      window.removeEventListener('unhandledrejection', lost);
      process.off('unhandledRejection', lost);
    }
  });
});

describe('with the Picker’s other overlays', () => {
  it('no second dialog and no drawer opens while it is open', async () => {
    await openWith(ready());
    const row = document.querySelector('[data-project-row]')!;
    for (const name of ['Duplicate', 'Delete']) {
      await act(async () =>
        within(row as HTMLElement)
          .getAllByRole('button', { name })[0]!
          .click(),
      );
    }
    await act(async () => screen.getAllByRole('button', { name: 'New Project' })[0]!.click());
    expect(document.querySelectorAll('[role="dialog"], [role="alertdialog"]')).toHaveLength(1);
    expect(dialog()).toBeTruthy();
  });
});
