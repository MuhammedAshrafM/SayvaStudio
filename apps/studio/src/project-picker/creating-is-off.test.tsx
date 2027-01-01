import type { ComponentProps } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import type { UnavailableResult } from '@sayva/application';
import { axe } from '@sayva/vitest-config/axe';
import { ProjectPickerBody, ProjectPickerFrame } from './project-picker';
import { FRAME, ROOT, settled } from './test-stand-ins';
import { whyNothingIsCreated } from '../workspace-unavailable-copy';

/**
 * Where a Project or a copy can't be made — ADR-006 WL-09 and WL-17, and T21. Every control
 * that would only fail is off before it is used, and says why.
 */

const router = { refresh: vi.fn(), push: vi.fn() };
vi.mock('next/navigation', () => ({ useRouter: () => router }));
vi.mock('./create-project-action', () => ({ createProjectAction: vi.fn() }));
vi.mock('./confirm-duplicate-action', () => ({ confirmDuplicateAction: vi.fn() }));
vi.mock('./delete-project-action', () => ({ deleteProjectAction: vi.fn() }));
vi.mock('./dismiss-copy-action', () => ({ dismissCopyAction: vi.fn() }));
vi.mock('./duplicate-project-action', () => ({ duplicateProjectAction: vi.fn() }));
vi.mock('./keep-copy-action', () => ({ keepCopyAction: vi.fn() }));
vi.mock('./open-project-action', () => ({ openProjectAction: vi.fn() }));
vi.mock('./preview-deletion-action', () => ({ previewDeletionAction: vi.fn() }));
vi.mock('./resume-deletion-action', () => ({ resumeDeletionAction: vi.fn() }));
vi.mock('./review-deletion-action', () => ({ reviewDeletionAction: vi.fn() }));

const CREATING_IS_OFF =
  'Creating projects and languages is turned off because Studio’s required Windows component couldn’t start.';
const LANGUAGES_CANT_BE_COPIED =
  'Duplicating a project with languages is turned off because Studio can’t safely save the copied language files on this computer.';
const PROJECTS_CANT_BE_CREATED =
  'Creating a project is turned off because Studio can’t safely save a new project file on this computer.';
const PROJECTS_CANT_BE_COPIED =
  'Duplicating a project is turned off because Studio can’t safely save the copied project file on this computer.';

type BodyProps = ComponentProps<typeof ProjectPickerBody>;
const row = (id: string, name: string) => ({
  id,
  name,
  updatedAt: '2026-12-26T08:00:00.000Z',
  updatedAgo: '1d ago',
});
const listed: BodyProps['view'] = {
  status: 'listed',
  projects: [row('id-1', 'BSL Pilot'), row('id-2', 'ArSL Curriculum')],
};

const picker = (creationOff: Promise<string | null>, props: Partial<BodyProps> = {}) => (
  <ProjectPickerFrame {...FRAME} creationOff={creationOff}>
    <ProjectPickerBody root={ROOT} view={listed} writingUnavailable={null} {...props} />
  </ProjectPickerFrame>
);
/** As the layout and the page render one answer. */
function answered({ view = listed, writingUnavailable = null, ...props }: Partial<BodyProps>) {
  const off = whyNothingIsCreated({ list: view, writingUnavailable });
  return picker(settled(off), { view, writingUnavailable, ...props });
}
const off = (props: Partial<BodyProps> = {}) =>
  answered({ writingUnavailable: 'component', deletionUnavailable: 'blocked', ...props });

const buttons = (name: string, within_: HTMLElement = document.body) =>
  within(within_).getAllByRole<HTMLButtonElement>('button', { name });
const reasonOf = (button: HTMLElement) =>
  document.getElementById(button.getAttribute('aria-describedby')!)?.textContent;

/** One button, off at every width: neither of the two forms that a width would hide. */
function expectOff([only, ...others]: HTMLButtonElement[], reason: string) {
  expect(others).toEqual([]);
  expect(only!.disabled).toBe(true);
  expect(only!.closest('.md\\:hidden, .max-md\\:hidden')).toBeNull();
  expect(reasonOf(only!)).toBe(reason);
  fireEvent.click(only!);
  expect(screen.queryByRole('dialog')).toBeNull();
}

describe('without the Windows component', () => {
  it.each([
    ['a list', listed],
    ['no Projects yet', { status: 'first-run' }],
    ['a folder that can’t be read', { status: 'error', traceId: 't', location: 'projects' }],
  ] as const)('New Project is off, with its reason beside it: %s', async (_what, view) => {
    const { container } = render(off({ view }));
    expectOff(buttons('New Project'), CREATING_IS_OFF);
    const beside = buttons('New Project')[0]!.closest('header')!.lastElementChild!;
    expect(beside.textContent).toBe(CREATING_IS_OFF);
    expect(beside.className).not.toContain('hidden');
    expect(await axe(container)).toHaveNoViolations();
  });

  it('first-run is said once, and offers nothing', () => {
    render(off({ view: { status: 'first-run' } }));
    const [only, ...others] = screen.getAllByRole('status');
    expect(others).toEqual([]);
    expect(only!.className).not.toContain('hidden');
    expect(within(only!).queryByRole('button')).toBeNull();
  });

  it('Duplicate is off in every row, and Open still works', () => {
    render(off({ notDuplicable: ['id-2'] }));
    for (const item of screen.getAllByRole('listitem')) {
      expectOff(buttons('Duplicate', item), CREATING_IS_OFF);
      expect(buttons('Open', item)[0]!.disabled).toBe(false);
    }
    // To the eye, both reasons are above the rows, each once.
    const above = document.querySelectorAll('main p[aria-hidden="true"]');
    expect([...above].map((p) => p.textContent)).toEqual([
      CREATING_IS_OFF,
      expect.stringMatching(/^Deleting is turned off/),
    ]);
  });
});

describe('a workspace that can’t be used', () => {
  const unavailable = (reason: UnavailableResult['reason']) =>
    ({ status: 'unavailable', reason, traceId: 't-1', location: 'projects' }) as const;

  it.each([
    [unavailable('in-use'), 'Another Studio is already using projects. Close it, then retry.'],
    [
      unavailable('synced'),
      'Studio can’t safely use projects because it’s synced. Choose a local folder that isn’t synced.',
    ],
    [
      unavailable('unsupported-place'),
      'Studio can’t work safely in projects. Choose a folder on a local drive of this computer.',
    ],
    [
      unavailable('replaced'),
      'projects was moved or replaced while Studio was using it. Retry, and restart Studio if this stays.',
    ],
    [
      { status: 'error', traceId: 't-1', location: 'projects' } as const,
      'Can’t read the projects folder',
    ],
  ])('New Project is off, and the cause is beside it: %o', async (view, cause) => {
    const { container } = render(answered({ view, writingUnavailable: 'workspace' }));
    expectOff(buttons('New Project'), cause);
    const beside = buttons('New Project')[0]!.closest('header')!.lastElementChild!;
    expect(beside.textContent).toBe(cause);
    expect(beside.className).not.toContain('hidden');
    expect(buttons('Retry')[0]!.disabled).toBe(false);
    expect(await axe(container)).toHaveNoViolations();
  });

  it('Retry finds out again, and New Project comes back', () => {
    const { rerender } = render(
      answered({ view: unavailable('in-use'), writingUnavailable: 'workspace' }),
    );
    fireEvent.click(buttons('Retry')[0]!);
    expect(router.refresh).toHaveBeenCalledOnce();
    rerender(answered({}));
    fireEvent.click(buttons('New Project')[0]!);
    expect(screen.getByRole('dialog')).toBeTruthy();
  });

  it('a notice can’t be dismissed while the folder can’t be read', () => {
    const finding = { kind: 'uncertain-copy', operationId: 'op-1', name: 'Summer' } as const;
    render(
      answered({
        view: { status: 'error', traceId: 't-1', location: 'projects' },
        writingUnavailable: 'workspace',
        findings: [{ ...finding, dismissed: false }],
      }),
    );
    expectOff(buttons('Dismiss'), 'Can’t read the projects folder');
    expect(buttons('Check again')[0]!.disabled).toBe(false);
  });
});

describe('where no file can be stored safely — T21', () => {
  const unsafe = (props: Partial<BodyProps> = {}) =>
    answered({ writingUnavailable: 'platform', deletionUnavailable: 'platform', ...props });
  const above = () =>
    [...document.querySelectorAll('main p[aria-hidden="true"]')].map((p) => p.textContent);

  it('New Project is off, with its own reason beside it', async () => {
    const { container } = render(unsafe());
    expectOff(buttons('New Project'), PROJECTS_CANT_BE_CREATED);
    const beside = buttons('New Project')[0]!.closest('header')!.lastElementChild!;
    expect(beside.textContent).toBe(PROJECTS_CANT_BE_CREATED);
    expect(beside.className).not.toContain('hidden');
    expect(await axe(container)).toHaveNoViolations();
  });

  it('Duplicate is off in every row, each with what stands in its own way', () => {
    render(unsafe({ notDuplicable: ['id-2'] }));
    const [without, withLanguages] = screen.getAllByRole('listitem');
    expectOff(buttons('Duplicate', without), PROJECTS_CANT_BE_COPIED);
    expectOff(buttons('Duplicate', withLanguages), LANGUAGES_CANT_BE_COPIED);
    for (const item of [without, withLanguages]) {
      expect(buttons('Open', item)[0]!.disabled).toBe(false);
    }
    // Each reason once, New Project's in the header first.
    expect(above()).toEqual([
      PROJECTS_CANT_BE_CREATED,
      LANGUAGES_CANT_BE_COPIED,
      PROJECTS_CANT_BE_COPIED,
      expect.stringMatching(/^Deleting is turned off/),
    ]);
  });

  it.each([
    ['none has Languages', [], PROJECTS_CANT_BE_COPIED],
    ['every one has', ['id-1', 'id-2'], LANGUAGES_CANT_BE_COPIED],
  ])('gives only the reason that some row has: %s', (_what, notDuplicable, reason) => {
    render(unsafe({ notDuplicable }));
    expect(above()).toEqual([
      PROJECTS_CANT_BE_CREATED,
      reason,
      expect.stringMatching(/^Deleting is turned off/),
    ]);
  });

  it('first-run offers nothing', () => {
    render(unsafe({ view: { status: 'first-run' } }));
    const [only, ...others] = screen.getAllByRole('status');
    expect(others).toEqual([]);
    expect(within(only!).queryByRole('button')).toBeNull();
    expectOff(buttons('New Project'), PROJECTS_CANT_BE_CREATED);
  });

  it('what is wrong with the folder comes first: it has to be put right anyway', () => {
    const view = { status: 'error', traceId: 't-1', location: 'projects' } as const;
    render(unsafe({ view, writingUnavailable: 'workspace' }));
    expectOff(buttons('New Project'), 'Can’t read the projects folder');
  });

  it('every notice is still there to read, and none can be answered', async () => {
    const operation = (operationId: string, name: string) => ({ operationId, name });
    const { container } = render(
      unsafe({
        findings: [
          { kind: 'uncertain-copy', ...operation('op-1', 'Summer'), dismissed: false },
          { kind: 'uncertain-copy', ...operation('op-2', 'Spring'), dismissed: true },
          { kind: 'changed-copy', ...operation('op-3', 'Autumn'), canKeep: true },
          {
            kind: 'unfinished-deletion',
            ...operation('op-4', 'Winter'),
            projectId: 'id-9',
            languages: { gone: 1, of: 2 },
          },
        ],
      }),
    );
    expect(container.querySelectorAll('[data-notice]')).toHaveLength(4);
    expectOff(
      buttons('Keep this copy'),
      'Keeping a copy is turned off because Studio can’t safely save your choice on this computer.',
    );
    expectOff(
      buttons('Dismiss'),
      'Dismissing a notice is turned off because Studio can’t safely save your choice on this computer.',
    );
    expectOff(buttons('Review and finish…'), 'Studio can’t delete safely on this computer.');
    // Looking again writes nothing.
    for (const button of buttons('Check again')) expect(button.disabled).toBe(false);
    expect(await axe(container)).toHaveNoViolations();
  });
});

describe('while Studio doesn’t know yet', () => {
  it('shows the header at once, with New Project busy, and then as it turns out', async () => {
    for (const answer of [null, CREATING_IS_OFF]) {
      let settle!: (creationOff: string | null) => void;
      const { unmount } = await act(async () =>
        render(picker(new Promise((resolve) => (settle = resolve)))),
      );
      expect(screen.getByRole('heading', { level: 1, name: 'Sayva Studio' })).toBeTruthy();
      expect(screen.getByText(`Studio is looking in ${ROOT}`)).toBeTruthy();
      const [wide] = buttons('New Project');
      expect(wide!.getAttribute('aria-busy')).toBe('true');
      fireEvent.click(wide!);
      expect(screen.queryByRole('dialog')).toBeNull();

      await act(async () => settle(answer));
      if (answer === null) {
        expect(buttons('New Project')[0]!.getAttribute('aria-busy')).toBeNull();
        fireEvent.click(buttons('New Project')[0]!);
        expect(screen.getByRole('dialog')).toBeTruthy();
      } else {
        expectOff(buttons('New Project'), CREATING_IS_OFF);
      }
      unmount();
    }
  });
});

describe('where no Language can be stored', () => {
  it('Duplicate is off for exactly the Projects that have Languages', async () => {
    const { container } = render(
      picker(settled(null), { notDuplicable: ['id-2'], deletionUnavailable: 'platform' }),
    );
    const [without, withLanguages] = screen.getAllByRole('listitem');
    expect(buttons('Duplicate', without)[0]!.disabled).toBe(false);
    expectOff(buttons('Duplicate', withLanguages), LANGUAGES_CANT_BE_COPIED);
    expect(screen.getAllByText(LANGUAGES_CANT_BE_COPIED)[0]!.className).toBe('');
    expect(await axe(container)).toHaveNoViolations();
  });

  it('says nothing about it when no listed Project has any', () => {
    render(picker(settled(null), { deletionUnavailable: 'platform' }));
    expect(screen.queryByText(LANGUAGES_CANT_BE_COPIED)).toBeNull();
  });
});
