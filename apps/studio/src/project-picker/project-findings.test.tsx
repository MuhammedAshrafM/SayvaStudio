import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, within } from '@testing-library/react';
import { axe } from '@sayva/vitest-config/axe';
import type { KeepCopyResult, ProjectFinding, UnavailableResult } from '@sayva/application';
import type { ComponentProps } from 'react';
import { dismissCopyAction } from './dismiss-copy-action';
import { keepCopyAction } from './keep-copy-action';
import { openProjectAction } from './open-project-action';
import { ProjectPickerBody, ProjectPickerFrame } from './project-picker.js';
import { FOLDER, FRAME, ROOT } from './test-stand-ins';
import { errorSaidByItsButton } from '../said-by-its-button';

/**
 * What the Picker says about the workspace itself — ADR-004 WS-07, as drawn in
 * the approved recovery design (P9c) — through the real frame, body and frozen
 * primitives. The Server Actions are recorders and `useRouter` is replaced, as
 * in the Picker's other component tests. The dialog that finishes a deletion is
 * in finish-deletion.test.tsx.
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
const keepAction = vi.mocked(keepCopyAction);
const dismissAction = vi.mocked(dismissCopyAction);
const openAction = vi.mocked(openProjectAction);

afterEach(() => {
  refresh.mockReset();
  keepAction.mockReset();
  dismissAction.mockReset();
  openAction.mockReset();
});

const OPERATION = '0b0c7a52-1c55-4e0f-9d0a-5f2f0b7c1a11';
const UNAVAILABLE: UnavailableResult = {
  status: 'unavailable',
  reason: 'in-use',
  traceId: 'trace-1',
  location: FOLDER,
};

type BodyProps = Omit<ComponentProps<typeof ProjectPickerBody>, 'root'>;
const listed: BodyProps['view'] = {
  status: 'listed',
  projects: [
    { id: 'id-1', name: 'BSL Pilot', updatedAt: '2026-12-26T08:00:00.000Z', updatedAgo: '1d ago' },
  ],
};
const picker = (props: Partial<BodyProps> = {}) => (
  <ProjectPickerFrame {...FRAME}>
    <ProjectPickerBody writingUnavailable={null} root={ROOT} view={listed} {...props} />
  </ProjectPickerFrame>
);

const changed: ProjectFinding = {
  kind: 'changed-copy',
  operationId: OPERATION,
  name: 'Spring',
  canKeep: true,
};
const uncertain = (operationId: string, name: string | null, dismissed = false) =>
  ({ kind: 'uncertain-copy', operationId, name, dismissed }) satisfies ProjectFinding;
const PROJECT_ID = '3f2504e0-4f89-41d3-9a0c-0305e82c3301';
const stopped = {
  kind: 'unfinished-deletion',
  operationId: 'op-4',
  name: 'Winter',
  projectId: PROJECT_ID,
  languages: { gone: 2, of: 5 },
} satisfies ProjectFinding;
const damaged: ProjectFinding = {
  kind: 'unreadable-project',
  entry: { displayText: `${PROJECT_ID}.sayva` },
  projectId: PROJECT_ID,
  traceId: 'trace-9',
};
const every: ProjectFinding[] = [
  damaged,
  stopped,
  { ...stopped, operationId: 'op-5', name: null, languages: null },
  { ...stopped, operationId: 'op-6', name: 'Autumn', languages: null },
  uncertain('op-1', 'Summer'),
  uncertain('op-2', null),
  changed,
  { kind: 'changed-copy', operationId: 'op-3', name: null, canKeep: false },
  { kind: 'unidentified-record', entry: { displayText: 'notes.txt' } },
  { kind: 'linked-entry', entry: { displayText: 'elsewhere' } },
  {
    kind: 'unclassified-files',
    entries: [{ displayText: 'notes.docx' }, { displayText: 'id-9/old.json' }],
    more: 3,
    blocks: ['BSL Pilot'],
  },
];
const unreadable: ProjectFinding = {
  kind: 'recovery-unreadable',
  traceId: 'trace-2',
  location: 'recovery',
};

const section = () => screen.getByRole('region', { name: 'Needs your attention' });
const notice = (title: string | RegExp) => screen.getByRole('group', { name: title });
/** Its buttons as an author sees them at 900px and above, which come first. */
const button = (within_: HTMLElement, name: string) =>
  within(within_).getAllByRole<HTMLButtonElement>('button', { name })[0]!;
const buttonNames = (within_: HTMLElement) => [
  ...new Set(
    within(within_)
      .queryAllByRole('button')
      .map(({ textContent }) => textContent),
  ),
];
const reasonOf = (target: HTMLElement) =>
  document.getElementById(target.getAttribute('aria-describedby')!)!.textContent;

const UNCERTAIN = 'The copy “Summer” may have been made';

const KEEPING_IS_UNSAFE =
  'Keeping a copy is turned off because Studio can’t safely save your choice on this computer.';
const DISMISSING_IS_UNSAFE =
  'Dismissing a notice is turned off because Studio can’t safely save your choice on this computer.';

describe('where no file can be written — ADR-006 WL-09 and T21', () => {
  const NO_COMPONENT =
    'This is turned off because Studio’s required Windows component couldn’t start.';

  it.each([
    ['component', NO_COMPONENT, NO_COMPONENT],
    ['platform', KEEPING_IS_UNSAFE, DISMISSING_IS_UNSAFE],
  ] as const)('turns off Keep and Dismiss at every width, with why: %s', (why, keep, dismiss) => {
    render(picker({ findings: [changed, uncertain('op-1', 'Summer')], writingUnavailable: why }));
    for (const [name, reason] of [
      ['Keep this copy', keep],
      ['Dismiss', dismiss],
    ] as const) {
      const [only, ...others] = screen.getAllByRole<HTMLButtonElement>('button', { name });
      expect(others).toEqual([]);
      expect(only!.disabled).toBe(true);
      expect(only!.closest('.md\\:hidden, .max-md\\:hidden')).toBeNull();
      expect(reasonOf(only!)).toBe(reason);
      expect(only!.closest('div')!.querySelector('p')!.textContent).toBe(reason);
    }
    // Looking again writes nothing.
    expect(button(notice(UNCERTAIN), 'Check again').disabled).toBe(false);
  });
});

describe('Needs your attention', () => {
  it('is absent when there is nothing to say', () => {
    render(picker());
    expect(screen.queryByRole('region')).toBeNull();
    expect(screen.queryByText('Needs your attention')).toBeNull();
    expect(document.querySelector('details')).toBeNull();
  });

  it('gives each thing a title, its meaning and its buttons, after the Projects', () => {
    render(picker({ findings: every }));
    const where = `The project can’t be used. The names of its files in the projects folder begin with ${PROJECT_ID}. Other projects aren’t affected.`;
    const notices = [...section().querySelectorAll<HTMLElement>('[data-notice]')];
    expect(
      notices.map((item) => [
        within(item).getByRole('heading', { level: 3 }).textContent,
        within(item).getByRole('heading').nextElementSibling!.textContent,
        ...buttonNames(item),
      ]),
    ).toEqual([
      [
        `Studio can’t read this file: ${PROJECT_ID}.sayva.`,
        'Studio can’t read this project file. Make a backup before repairing or moving it outside the Projects folder. Then select Check again. Other readable projects remain available.' +
          'Trace ID trace-9',
        'Check again',
      ],
      [
        'Deleting “Winter” stopped before it was done',
        '2 of 5 languages were deleted. The project can’t be used until this is finished.',
        'Review and finish…',
      ],
      [
        'Deleting a project stopped, and its record is damaged',
        `Studio can’t tell what you agreed to delete, so it can’t finish this. ${where}`,
        'Check again',
      ],
      [
        'Deleting “Autumn” stopped before it was done',
        `Studio can’t read what is left of it, so it can’t finish this yet. ${where}`,
        'Check again',
      ],
      [
        UNCERTAIN,
        'Studio can’t confirm it, and asks before copying that project again. If the copy is in the list above, open it to check.',
        'Check again',
        'Dismiss',
      ],
      [
        'A copy may have been made',
        'Studio can’t confirm it, and asks before copying that project again. If the copy is in the list above, open it to check.',
        'Check again',
        'Dismiss',
      ],
      [
        'The copy “Spring” isn’t what Studio wrote',
        'Something changed it. It can’t be duplicated until you keep it.',
        'Keep this copy',
      ],
      [
        'A copy isn’t what Studio wrote',
        'Something changed it. It can’t be duplicated, and it doesn’t open as a project.',
        'Check again',
      ],
      [
        'Studio can’t identify “notes.txt”',
        'It is in the recovery folder. No project can be duplicated until it is moved somewhere else.',
        'Check again',
      ],
      [
        '“elsewhere” is a link',
        'It is in the projects folder. Studio doesn’t follow links.',
        'Check again',
      ],
      [
        '5 files that Studio doesn’t recognise',
        'They are in the projects folder. Studio never deletes them. Look at them yourself, then move or remove them there.' +
          'notes.docxid-9/old.jsonand 3 more' +
          'Because of them, “BSL Pilot” can’t be deleted or duplicated.',
        'Check again',
      ],
    ]);
    const row = document.querySelector('[data-project-row]')!;
    expect(row.compareDocumentPosition(section())).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it('speaks of one file, and of one language, as one', () => {
    const [entry] = [{ displayText: 'notes.docx' }];
    render(
      picker({
        findings: [
          { ...stopped, languages: { gone: 1, of: 1 } },
          { kind: 'unclassified-files', entries: [entry!], more: 0, blocks: [] },
        ],
      }),
    );
    expect(notice(/Winter/).textContent).toContain('1 of 1 language was deleted.');
    const file = notice('1 file that Studio doesn’t recognise');
    expect(file.textContent).toContain('It is in the projects folder. Studio never deletes it.');
    expect(file.textContent).not.toContain('Because of');
  });

  it.each([
    ['first-run', { status: 'first-run' }],
    ['a list that can’t be read', { status: 'error', traceId: 'trace-1', location: FOLDER }],
  ] as const)('is shown with %s too', (_name, view) => {
    render(picker({ view, findings: [changed] }));
    expect(section()).toBeTruthy();
  });

  it('gives each file that can’t be read a notice of its own, beside the readable Projects — T29', () => {
    const other = { ...damaged, entry: { displayText: 'budget.sayva' }, projectId: null };
    render(picker({ findings: [damaged, { ...other, traceId: 'trace-10' }] }));
    expect(document.querySelectorAll('[data-project-row]')).toHaveLength(1);
    expect(screen.queryByText('Can’t read the projects folder')).toBeNull();
    expect(section().querySelectorAll('[data-notice]')).toHaveLength(2);
    expect(notice(/3f2504e0/).textContent).toContain('trace-9');
    expect(notice('Studio can’t read this file: budget.sayva.').textContent).toContain('trace-10');
  });

  it('is all there is when no Project can be read: no list, and no first run', () => {
    render(picker({ view: { status: 'listed', projects: [] }, findings: [damaged] }));
    expect(section()).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'No projects yet' })).toBeNull();
    expect(screen.getAllByRole('listitem')).toEqual([
      section().querySelector<HTMLElement>('[data-notice]'),
    ]);
  });

  it('keeps every notice and its way out when the list can’t be read — T12, T29', () => {
    const view = { status: 'error', traceId: 'trace-1', location: FOLDER } as const;
    render(picker({ view, findings: [unreadable, ...every, uncertain('op-7', 'Old', true)] }));
    expect(screen.getByText('Can’t read the projects folder')).toBeTruthy();
    expect(section().querySelectorAll('[data-notice]')).toHaveLength(every.length);
    expect(within(section()).getByText('Can’t read the recovery records')).toBeTruthy();
    expect(button(notice(/Winter/), 'Review and finish…').disabled).toBe(false);
    expect(
      button(notice('The copy “Spring” isn’t what Studio wrote'), 'Keep this copy').disabled,
    ).toBe(false);
    expect(document.querySelector('details')!.textContent).toContain('Dismissed notices (1)');
  });

  it('takes no focus and announces nothing when the page loads', () => {
    render(picker({ findings: [...every, uncertain('op-7', 'Old', true)] }));
    expect(document.activeElement).toBe(document.body);
    expect(section().querySelector('[role="alert"]')).toBeNull();
    for (const live of document.querySelectorAll('[role="status"], [aria-live]')) {
      expect(live.textContent).toBe('');
    }
  });

  it('never offers to delete, or to call a copy done', () => {
    render(picker({ findings: [...every, uncertain('op-7', 'Old', true)] }));
    expect(new Set(screen.getAllByRole('group').flatMap(buttonNames))).toEqual(
      new Set(['Review and finish…', 'Check again', 'Dismiss', 'Keep this copy']),
    );
  });

  it.each([
    [stopped, 'Review and finish…', 'Deleting a project needs a window at least 900px wide.'],
    [changed, 'Keep this copy', 'Keeping a copy needs a window at least 900px wide.'],
    [uncertain('op-1', null), 'Dismiss', 'Dismissing a notice needs a window at least 900px wide.'],
  ])('below bp.md, says why it is disabled: %#', (finding, name, reason) => {
    render(picker({ findings: [finding] }));
    const [wide, narrow] = within(section()).getAllByRole<HTMLButtonElement>('button', { name });
    expect(wide!.className.split(' ')).toContain('max-md:hidden');
    expect(narrow!.disabled).toBe(true);
    expect(narrow!.closest('.md\\:hidden')).not.toBeNull();
    expect(reasonOf(narrow!)).toBe(reason);
    expect(within(section()).getAllByText(reason)).toHaveLength(2);
  });

  it.each(['platform', 'blocked'] as const)(
    'T21: finishing is disabled at every width where nothing can be removed safely: %s',
    (deletionUnavailable) => {
      render(picker({ findings: every, deletionUnavailable }));
      const finish = within(section()).getAllByRole<HTMLButtonElement>('button', {
        name: 'Review and finish…',
      });
      expect(finish).toHaveLength(1);
      expect(finish[0]!.disabled).toBe(true);
      expect(finish[0]!.closest('.md\\:hidden')).toBeNull();
      expect(finish[0]!.className).not.toContain('max-md:hidden');
      expect(reasonOf(finish[0]!)).toBe('Studio can’t delete safely on this computer.');
      // The rest of what it says is about looking, so it stays.
      expect(button(notice(UNCERTAIN), 'Check again').disabled).toBe(false);
    },
  );

  it('passes an accessibility check with every finding', async () => {
    const { container } = render(
      picker({ findings: [unreadable, ...every, uncertain('op-7', 'Old', true)] }),
    );
    expect(await axe(container)).toHaveNoViolations();
  });
});

describe('recovery records that can’t be read — R5', () => {
  it('says what doesn’t work until they can, above the notices that don’t need them', async () => {
    const files = every.filter(({ kind }) => kind === 'unclassified-files');
    const { rerender } = render(picker({ findings: [unreadable, ...files] }));
    const heading = screen.getByRole('heading', { name: 'Can’t read the recovery records' });
    const alert = within(section()).getByRole('alert');
    expect(alert.textContent).toContain(
      `Studio couldn’t read recovery. Until it can, no project can be duplicated or deleted, and no languages can be shown or changed.`,
    );
    expect(alert.textContent).toContain('Trace ID trace-2');
    expect(heading.compareDocumentPosition(notice(/^5 files/))).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
    expect(document.activeElement).toBe(document.body);

    await act(async () => within(alert).getByRole('button', { name: 'Retry' }).click());
    expect(refresh).toHaveBeenCalledTimes(1);
    await act(async () =>
      rerender(picker({ findings: [{ ...unreadable, traceId: 'trace-3' }, ...files] })),
    );
    expect(document.activeElement).toBe(within(section()).getByRole('button', { name: 'Retry' }));
  });

  it('hands focus on when they can be read again', async () => {
    const { rerender } = render(picker({ findings: [unreadable] }));
    const retry = within(section()).getByRole('button', { name: 'Retry' });
    retry.focus();
    await act(async () => retry.click());
    await act(async () => rerender(picker({ findings: [] })));
    expect(document.activeElement).toBe(screen.getByRole('heading', { level: 1 }));
  });
});

describe('Check again', () => {
  it('says so when nothing has changed, each time', async () => {
    const { rerender } = render(picker({ findings: [uncertain('op-1', 'Summer')] }));
    const said = () => within(notice(UNCERTAIN)).getByRole('status').textContent;
    const checkAgain = async () => {
      await act(async () => button(notice(UNCERTAIN), 'Check again').click());
      // The re-scan answers with new values, even when they say the same.
      await act(async () => rerender(picker({ findings: [uncertain('op-1', 'Summer')] })));
    };
    await act(async () => button(notice(UNCERTAIN), 'Check again').click());
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(said()).toBe('');
    await act(async () => rerender(picker({ findings: [uncertain('op-1', 'Summer')] })));
    expect(said()).toBe('Nothing has changed.');
    await checkAgain();
    expect(said()).toBe('Nothing has changed.');

    // Something else read the list again: what was said is over.
    await act(async () => rerender(picker({ findings: [uncertain('op-1', 'Summer')] })));
    expect(said()).toBe('');
  });

  it('says nothing when something did, and hands focus to the next notice', async () => {
    const both = [uncertain('op-1', 'Summer'), changed];
    const { rerender } = render(picker({ findings: both }));
    const check = button(notice(UNCERTAIN), 'Check again');
    check.focus();
    await act(async () => check.click());
    await act(async () => rerender(picker({ findings: [{ ...changed }] })));
    expect(screen.queryByText('Nothing has changed.')).toBeNull();
    expect(document.activeElement).toBe(button(notice(/Spring/), 'Keep this copy'));
  });
});

describe('a file that can’t be read when its row is tried again — T29', () => {
  const none: BodyProps['view'] = { status: 'listed', projects: [] };
  const own = { ...damaged, projectId: 'id-1' };

  /** The row's `Open` found the file unreadable, and the author pressed `Retry`. */
  async function retried() {
    openAction.mockResolvedValue({ status: 'cant-read', traceId: 'trace-3', location: FOLDER });
    const view = render(picker());
    await act(async () => screen.getByRole('button', { name: 'Open' }).click());
    await act(async () => screen.getByRole('button', { name: 'Retry' }).click());
    return view;
  }

  it('gives way to its notice, which takes focus', async () => {
    const { rerender } = await retried();
    await act(async () => rerender(picker({ view: none, findings: [changed, own] })));
    expect(document.activeElement).toBe(button(notice(/Studio can’t read/), 'Check again'));
  });

  it('takes no focus from somebody who asked for something else', async () => {
    const { rerender } = render(picker());
    await act(async () => rerender(picker({ view: none, findings: [own] })));
    expect(document.activeElement).toBe(document.body);
  });

  it('comes back to the list from “Check again”, and the notice hands focus on', async () => {
    const { rerender } = render(picker({ view: none, findings: [own, changed] }));
    const check = button(notice(/Studio can’t read/), 'Check again');
    check.focus();
    await act(async () => check.click());
    expect(refresh).toHaveBeenCalledTimes(1);
    await act(async () => rerender(picker({ view: { ...listed }, findings: [{ ...changed }] })));
    expect(document.querySelectorAll('[data-project-row]')).toHaveLength(1);
    expect(document.activeElement).toBe(button(notice(/Spring/), 'Keep this copy'));
  });
});

describe('Dismiss — ADR-006 WL-24', () => {
  const dismiss = () => act(async () => button(notice(UNCERTAIN), 'Dismiss').click());
  const listed = () => document.querySelector('details');

  it('moves the notice to “Dismissed notices”, says so, and claims nothing', async () => {
    dismissAction.mockResolvedValue({ status: 'dismissed' });
    const { rerender } = render(picker({ findings: [uncertain('op-1', 'Summer'), changed] }));
    button(notice(UNCERTAIN), 'Dismiss').focus();
    await dismiss();
    expect(dismissAction).toHaveBeenCalledWith('op-1');
    expect(refresh).toHaveBeenCalledTimes(1);

    await act(async () =>
      rerender(picker({ findings: [uncertain('op-1', 'Summer', true), { ...changed }] })),
    );
    expect(document.activeElement).toBe(button(notice(/Spring/), 'Keep this copy'));
    const said = screen.getByText('Notice dismissed. The copy still isn’t confirmed.');
    expect(said.closest('[aria-live="polite"]')).not.toBeNull();
    expect(within(section()).queryByText(UNCERTAIN)).toBeNull();
    expect(listed()!.querySelector('summary')!.textContent).toBe('Dismissed notices (1)');
    expect(listed()!.textContent).toContain(
      'You dismissed this notice. Studio still can’t confirm the copy, and asks before copying that project again.',
    );
  });

  it('is there when nothing else is, closed, with Check again and no Dismiss', () => {
    render(
      picker({ findings: [uncertain('op-1', 'Summer', true), uncertain('op-2', null, true)] }),
    );
    expect(screen.queryByRole('region')).toBeNull();
    expect(listed()!.open).toBe(false);
    expect(listed()!.querySelector('summary')!.textContent).toBe('Dismissed notices (2)');
    const [first] = [...listed()!.querySelectorAll<HTMLElement>('[role="group"]')];
    expect(buttonNames(first!)).toEqual(['Check again']);
  });

  it('hands focus to the dismissed notices when none is left above', async () => {
    dismissAction.mockResolvedValue({ status: 'dismissed' });
    const { rerender } = render(picker({ findings: [uncertain('op-1', 'Summer')] }));
    button(notice(UNCERTAIN), 'Dismiss').focus();
    await dismiss();
    await act(async () => rerender(picker({ findings: [uncertain('op-1', 'Summer', true)] })));
    expect(document.activeElement).toBe(listed()!.querySelector('summary'));
  });

  it('shows a failure with its trace ID, and dismisses nothing', async () => {
    dismissAction.mockResolvedValue({
      status: 'dismiss-failed',
      traceId: 'trace-8',
      location: 'recovery',
    });
    render(picker({ findings: [uncertain('op-1', 'Summer')] }));
    await dismiss();
    const error = errorSaidByItsButton(section());
    expect(within(error).getByRole('heading').textContent).toBe('Can’t dismiss this notice');
    expect(error.textContent).toContain('Trace ID trace-8');
    expect(refresh).not.toHaveBeenCalled();
    expect(listed()).toBeNull();
  });

  it('gives the reason when the server refuses, as from a page that is out of date', async () => {
    dismissAction.mockResolvedValue({ status: 'unsafe-here', traceId: 'trace-8' });
    render(picker({ findings: [uncertain('op-1', 'Summer')] }));
    await dismiss();
    const error = errorSaidByItsButton(section());
    expect(error.textContent).toContain(DISMISSING_IS_UNSAFE);
    expect(error.textContent).toContain('Trace ID trace-8');
    expect(refresh).not.toHaveBeenCalled();
    expect(listed()).toBeNull();
  });
});

describe('Keep this copy', () => {
  const keepButton = () => button(section(), 'Keep this copy');
  const keep = () => act(async () => keepButton().click());

  it.each([['kept'], ['nothing-to-keep']] as const)(
    'sends its own id only, and scans again once %s',
    async (status) => {
      keepAction.mockResolvedValue({ status });
      render(picker({ findings: [changed] }));
      await keep();
      expect(keepAction).toHaveBeenCalledWith(OPERATION);
      expect(refresh).toHaveBeenCalledTimes(1);
    },
  );

  it('is sent once, however often it is pressed', async () => {
    let finish!: (result: KeepCopyResult) => void;
    keepAction.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    render(picker({ findings: [changed] }));
    await keep();
    await keep();
    expect(keepButton().getAttribute('aria-busy')).toBe('true');
    expect(keepAction).toHaveBeenCalledTimes(1);
    await act(async () => finish({ status: 'kept' }));
  });

  it.each([
    [{ status: 'keep-failed', traceId: 'trace-3', location: 'recovery' }, 'recovery'],
    [UNAVAILABLE, 'Another Studio is already using'],
    [{ status: 'unsafe-here', traceId: 'trace-4' }, KEEPING_IS_UNSAFE],
  ] as const)('shows a failure with its trace ID, and hands Retry focus', async (result, says) => {
    keepAction.mockResolvedValue(result);
    render(picker({ findings: [changed] }));
    await keep();
    const error = errorSaidByItsButton(section());
    expect(within(error).getByRole('heading').textContent).toBe('Can’t keep this copy');
    expect(error.textContent).toContain(says);
    expect(error.textContent).toContain(`Trace ID ${result.traceId}`);
    const retry = within(error).getByRole('button', { name: 'Retry' });
    expect(document.activeElement).toBe(retry);

    keepAction.mockResolvedValue({ status: 'kept' });
    await act(async () => retry.click());
    expect(keepAction).toHaveBeenCalledTimes(2);
    expect(refresh).toHaveBeenCalledTimes(1);
  });
});

describe('a folder Studio can’t use — ADR-006 WL-03', () => {
  it.each([
    ['in-use', `Another Studio is already using ${FOLDER}. Close it, then retry.`],
    [
      'unsupported-place',
      `Studio can’t work safely in ${FOLDER}. Choose a folder on a local drive of this computer.`,
    ],
    [
      'replaced',
      `${FOLDER} was moved or replaced while Studio was using it. Retry, and restart Studio if this stays.`,
    ],
  ] as const)('%s says so, with its trace ID and Retry, and lists nothing', (reason, says) => {
    render(picker({ view: { ...UNAVAILABLE, reason } }));
    const alert = screen.getByRole('alert');
    expect(within(alert).getByRole('heading').textContent).toBe('Studio can’t use this folder');
    expect(within(alert).getByText(says)).toBeTruthy();
    expect(alert.textContent).toContain('Trace ID trace-1');
    expect(screen.queryByRole('list')).toBeNull();
    within(alert).getByRole('button', { name: 'Retry' }).click();
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('takes no focus on first paint, and hands Retry focus when it comes back', async () => {
    const { rerender } = render(picker({ view: UNAVAILABLE }));
    expect(document.activeElement).toBe(document.body);
    await act(async () => screen.getByRole('button', { name: 'Retry' }).click());
    rerender(picker({ view: { ...UNAVAILABLE, traceId: 'trace-9' } }));
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Retry' }));
  });

  it('passes an accessibility check', async () => {
    const { container } = render(picker({ view: UNAVAILABLE }));
    expect(await axe(container)).toHaveNoViolations();
  });
});

describe('Delete where nothing can be removed safely — ADR-006 WL-08', () => {
  it.each([
    ['platform', /^Deleting is turned off. On this system, Studio/],
    ['blocked', /^Deleting is turned off. The Windows component/],
  ] as const)('%s: disabled on every row, for the reason stated once', (reason, says) => {
    render(picker({ deletionUnavailable: reason }));
    const row = screen.getByRole('listitem');
    const buttons = within(row).getAllByRole<HTMLButtonElement>('button', { name: 'Delete' });
    expect(buttons).toHaveLength(1);
    expect(buttons[0]!.disabled).toBe(true);
    // Visible at every width: the narrow and wide forms are one here.
    expect(buttons[0]!.className).not.toContain('md:hidden');
    const described = document.getElementById(buttons[0]!.getAttribute('aria-describedby')!)!;
    expect(described.textContent).toMatch(says);
    const stated = [...document.querySelectorAll('p')].filter(({ textContent }) =>
      says.test(textContent ?? ''),
    );
    expect(stated).toHaveLength(1);
    expect(stated[0]!.textContent).toBe(described.textContent);
    expect(stated[0]!.className).toBe('');
  });

  it('leaves Open and Duplicate as they were', () => {
    render(picker({ deletionUnavailable: 'platform' }));
    const row = screen.getByRole('listitem');
    expect(within(row).getByRole<HTMLButtonElement>('button', { name: 'Open' }).disabled).toBe(
      false,
    );
    expect(
      within(row).getAllByRole<HTMLButtonElement>('button', { name: 'Duplicate' })[0]!.disabled,
    ).toBe(false);
  });

  it('passes an accessibility check', async () => {
    const { container } = render(picker({ deletionUnavailable: 'platform' }));
    expect(await axe(container)).toHaveNoViolations();
  });
});
