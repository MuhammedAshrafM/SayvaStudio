import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { axe } from '@sayva/vitest-config/axe';
import type {
  DeleteProjectResult,
  DeletionPreviewResult,
  ProjectFinding,
  ProjectListView,
} from '@sayva/application';
import { deleteProjectAction } from './delete-project-action';
import { previewDeletionAction } from './preview-deletion-action';
import { ProjectPickerBody, ProjectPickerFrame } from './project-picker.js';
import { FOLDER, FRAME, ROOT } from './test-stand-ins';
import { errorSaidByItsButton } from '../said-by-its-button';

/**
 * What the Delete dialog shows before anything can be deleted — ADR-004 WS-08.
 * Where focus and announcements go afterwards is in delete-project.test.tsx.
 */

const { refresh } = vi.hoisted(() => ({ refresh: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh, push: vi.fn() }) }));
vi.mock('./create-project-action', () => ({ createProjectAction: vi.fn() }));
vi.mock('./open-project-action', () => ({ openProjectAction: vi.fn() }));
vi.mock('./duplicate-project-action', () => ({ duplicateProjectAction: vi.fn() }));
vi.mock('./confirm-duplicate-action', () => ({ confirmDuplicateAction: vi.fn() }));
vi.mock('./keep-copy-action', () => ({ keepCopyAction: vi.fn() }));
vi.mock('./review-deletion-action', () => ({ reviewDeletionAction: vi.fn() }));
vi.mock('./resume-deletion-action', () => ({ resumeDeletionAction: vi.fn() }));
vi.mock('./dismiss-copy-action', () => ({ dismissCopyAction: vi.fn() }));
vi.mock('./delete-project-action', () => ({ deleteProjectAction: vi.fn() }));
vi.mock('./preview-deletion-action', () => ({ previewDeletionAction: vi.fn() }));
const remove = vi.mocked(deleteProjectAction);
const preview = vi.mocked(previewDeletionAction);

const project = (id: string, name: string) => ({
  id,
  name,
  updatedAt: '2026-12-27T08:00:00.000Z',
  updatedAgo: '1d ago',
});
const listed: ProjectListView = {
  status: 'listed',
  projects: [project('id-1', 'ArSL Curriculum'), project('id-2', 'BSL Pilot')],
};
const picker = (view: ProjectListView = listed, findings: ProjectFinding[] = []) => (
  <ProjectPickerFrame {...FRAME}>
    <ProjectPickerBody writingUnavailable={null} root={ROOT} view={view} findings={findings} />
  </ProjectPickerFrame>
);

const ready = (languages: string[], confirmation = 'seal-1'): DeletionPreviewResult => ({
  status: 'ready',
  languages,
  confirmation,
});

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((done, fail) => {
    resolve = done;
    reject = fail;
  });
  return { promise, resolve, reject };
}
const settle = () => act(async () => {});

const deleteIn = (index: number) =>
  document
    .querySelectorAll('[data-project-row]')
    [index]!.querySelector<HTMLButtonElement>('[data-delete-action="wide"]')!;
const dialog = () => screen.getByRole('alertdialog', { name: 'Delete Project?' });
const confirm = () => within(dialog()).getByRole('button', { name: 'Delete Project' });
const names = () =>
  within(dialog())
    .queryAllByRole('listitem')
    .map(({ textContent }) => textContent);

async function open(index = 0) {
  fireEvent.click(deleteIn(index));
  await settle();
}
async function press() {
  fireEvent.click(confirm());
  await settle();
}

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
});
afterEach(() => {
  vi.unstubAllGlobals();
  refresh.mockReset();
  remove.mockReset();
  preview.mockReset();
});

describe('what would be deleted is shown first', () => {
  it('names every Language, and sends back exactly the confirmation it was given', async () => {
    const languages = Array.from({ length: 30 }, (_, index) => `Language ${index + 1}`);
    preview.mockResolvedValue(ready(languages));
    remove.mockResolvedValue({ status: 'deleted' });
    render(picker());
    await open();

    expect(preview).toHaveBeenCalledExactlyOnceWith('id-1');
    expect(names()).toEqual(languages);
    expect(dialog().textContent).toContain(
      'This permanently deletes the .sayva file for ArSL Curriculum and its 30 languages. It can’t be undone.',
    );
    await press();
    expect(remove).toHaveBeenCalledExactlyOnceWith('id-1', 'seal-1');
  });

  it('says it in the singular for one, and as before for none', async () => {
    preview
      .mockResolvedValueOnce(ready(['Emirati Sign Language']))
      .mockResolvedValueOnce(ready([]));
    render(picker());
    await open();
    expect(dialog().textContent).toContain('ArSL Curriculum and its language. It');
    expect(names()).toEqual(['Emirati Sign Language']);
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Cancel' }));

    await open(1);
    expect(dialog().textContent).toContain(
      'This permanently deletes the .sayva file for BSL Pilot. It can’t be undone.',
    );
    expect(names()).toEqual([]);
  });

  it('is busy until then, and deletes nothing', async () => {
    const reading = deferred<DeletionPreviewResult>();
    preview.mockReturnValue(reading.promise);
    render(picker());
    await open();

    expect(dialog().getAttribute('aria-busy')).toBe('true');
    expect(confirm().getAttribute('aria-busy')).toBe('true');
    expect(dialog().textContent).toContain('Checking what will be deleted.');
    await press();
    expect(remove).not.toHaveBeenCalled();
    expect(preview).toHaveBeenCalledTimes(1);

    await act(async () => reading.resolve(ready(['One'])));
    expect(dialog().getAttribute('aria-busy')).toBeNull();
    expect(names()).toEqual(['One']);
  });

  it('announces what was found, and leaves the focus on the dialog', async () => {
    const reading = deferred<DeletionPreviewResult>();
    preview.mockReturnValue(reading.promise);
    render(picker());
    await open();
    const region = dialog().querySelector('[aria-live="polite"]')!;
    await act(async () => reading.resolve(ready(['One'])));

    expect(dialog().querySelector('[aria-live="polite"]')).toBe(region);
    expect(region.textContent).toContain('One');
    expect(document.activeElement).toBe(dialog());
  });

  it('stays inside the window, and scrolls a long list', async () => {
    preview.mockResolvedValue(ready(['One']));
    render(picker());
    await open();
    expect(dialog().className).toContain('max-h-full');
    expect(dialog().className).toContain('overflow-y-auto');
  });

  it('passes an accessibility check, with Languages and while busy', async () => {
    const reading = deferred<DeletionPreviewResult>();
    preview.mockReturnValue(reading.promise);
    render(picker());
    await open();
    expect(await axe(document.body)).toHaveNoViolations();
    await act(async () => reading.resolve(ready(['One', 'Two'])));
    expect(await axe(document.body)).toHaveNoViolations();
  });
});

describe('when it can’t be shown, nothing is deleted', () => {
  it.each<[string, DeletionPreviewResult, string]>([
    [
      'can’t be read',
      { status: 'cant-read', traceId: 't-1', location: 'id-1/languages/x.json' },
      `Can’t delete the project. id-1/languages/x.json — Trace ID t-1`,
    ],
    [
      'holds something Studio doesn’t know',
      { status: 'refused', reason: 'owns-more', traceId: 't-2' },
      'It has files that Studio doesn’t recognise. See “Needs your attention” below the list of projects — Trace ID t-2',
    ],
    [
      'is partly deleted already',
      { status: 'refused', reason: 'unfinished', traceId: 't-3' },
      'An earlier deletion of it didn’t finish. See “Needs your attention” below the list of projects — Trace ID t-3',
    ],
    [
      'is in a folder that another Studio took over',
      { status: 'unavailable', reason: 'in-use', traceId: 't-4', location: FOLDER },
      `Another Studio is already using ${FOLDER}.`,
    ],
  ])('a Project that %s', async (_what, result, says) => {
    preview.mockResolvedValueOnce(result).mockResolvedValueOnce(ready(['One'], 'seal-2'));
    render(picker());
    await open();
    expect(within(dialog()).getByRole('alert').textContent).toContain(says);
    expect(dialog().textContent).toContain('nothing was deleted');

    // The button looks again. It can't delete what nobody was shown.
    await press();
    expect(remove).not.toHaveBeenCalled();
    expect(names()).toEqual(['One']);
    expect(within(dialog()).queryByRole('alert')).toBeNull();
    remove.mockResolvedValue({ status: 'deleted' });
    await press();
    expect(remove).toHaveBeenCalledExactlyOnceWith('id-1', 'seal-2');
  });

  it('a Project that isn’t here any more: re-scans, closes and says so', async () => {
    preview.mockResolvedValue({ status: 'not-here' });
    const { rerender } = render(picker());
    await open();
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(confirm().getAttribute('aria-busy')).toBe('true');

    rerender(picker({ status: 'listed', projects: [project('id-2', 'BSL Pilot')] }));
    await settle();
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(document.querySelector('[aria-live="assertive"]')!.textContent).toBe(
      'Can’t find that project',
    );
    expect(document.activeElement).toBe(deleteIn(0));

    // Nothing is left behind that would stop the next one.
    preview.mockResolvedValue(ready([]));
    await open();
    expect(dialog().textContent).toContain('BSL Pilot');
  });
});

describe('an answer for a dialog that isn’t open any more', () => {
  it('changes nothing in the next one', async () => {
    const first = deferred<DeletionPreviewResult>();
    preview.mockReturnValueOnce(first.promise).mockResolvedValueOnce(ready(['Two'], 'seal-2'));
    render(picker());
    await open(0);
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Cancel' }));
    await open(1);
    await act(async () => first.resolve(ready(['One'], 'seal-1')));

    expect(names()).toEqual(['Two']);
    remove.mockResolvedValue({ status: 'deleted' });
    await press();
    expect(remove).toHaveBeenCalledExactlyOnceWith('id-2', 'seal-2');
  });

  it('re-scans nothing when it says that the Project isn’t here', async () => {
    const reading = deferred<DeletionPreviewResult>();
    preview.mockReturnValue(reading.promise);
    render(picker());
    await open();
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Cancel' }));
    await act(async () => reading.resolve({ status: 'not-here' }));
    expect(refresh).not.toHaveBeenCalled();
    expect(deleteIn(0).getAttribute('aria-busy')).toBeNull();
  });
});

describe('a Project that changed after it was confirmed', () => {
  it('is shown again with what it has now, and needs a new answer', async () => {
    preview
      .mockResolvedValueOnce(ready(['One'], 'seal-1'))
      .mockResolvedValueOnce(ready(['One', 'Two'], 'seal-2'));
    remove
      .mockResolvedValueOnce({ status: 'review-again', traceId: 't-1' })
      .mockResolvedValueOnce({ status: 'deleted' });
    render(picker());
    await open();
    await press();

    expect(names()).toEqual(['One', 'Two']);
    expect(dialog().textContent).toContain(
      'The project changed, so nothing was deleted. This is what it has now.',
    );
    expect(remove).toHaveBeenCalledTimes(1);
    await press();
    expect(remove).toHaveBeenNthCalledWith(2, 'id-1', 'seal-2');
  });

  it('says so in its row when the dialog was closed meanwhile', async () => {
    const removing = deferred<DeleteProjectResult>();
    preview.mockResolvedValue(ready(['One']));
    remove.mockReturnValue(removing.promise);
    render(picker());
    await open();
    await press();
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Cancel' }));
    await act(async () => removing.resolve({ status: 'review-again', traceId: 't-1' }));

    expect(screen.queryByRole('alertdialog')).toBeNull();
    const row = document.querySelector<HTMLElement>('[data-project-row="id-1"]')!;
    expect(errorSaidByItsButton(row).textContent).toContain(
      'It changed after you confirmed. Nothing was deleted',
    );
  });
});

describe('a deletion that stopped part of the way — ADR-006 WL-21', () => {
  const stopped: DeleteProjectResult = {
    status: 'unfinished',
    traceId: 't-9',
    location: 'id-1/languages/two.json',
  };

  it('says what couldn’t be deleted, and re-scans so that the Picker shows it', async () => {
    preview.mockResolvedValue(ready(['One', 'Two']));
    remove.mockResolvedValue(stopped);
    render(picker());
    await open();
    await press();
    expect(within(dialog()).getByRole('alert').textContent).toContain(
      `Part of it was deleted, and then Studio couldn’t delete id-1/languages/two.json.`,
    );
    expect(refresh).toHaveBeenCalledTimes(1);
  });
});

describe('a request that never got an answer', () => {
  it('leaves the dialog usable, and nothing confirmed', async () => {
    const lost = deferred<DeletionPreviewResult>();
    const unhandled = vi.fn();
    process.on('unhandledRejection', unhandled);
    preview.mockReturnValueOnce(lost.promise).mockResolvedValueOnce(ready(['One']));
    render(picker());
    await open();
    await act(async () => {
      lost.reject(new Error('offline'));
      await new Promise((done) => setTimeout(done, 0));
    });
    process.off('unhandledRejection', unhandled);

    expect(unhandled).toHaveBeenCalledTimes(1);
    expect(dialog().getAttribute('aria-busy')).toBeNull();
    expect(dialog().textContent).toContain('nothing was deleted');
    await press();
    expect(remove).not.toHaveBeenCalled();
    expect(names()).toEqual(['One']);
  });
});
