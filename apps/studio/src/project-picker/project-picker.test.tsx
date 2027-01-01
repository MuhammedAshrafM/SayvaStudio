import type { ComponentProps, RefObject } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { axe } from '@sayva/vitest-config/axe';
import type {
  DeleteProjectResult,
  DuplicateProjectResult,
  OpenProjectResult,
  ProjectListView,
} from '@sayva/application';
import { SyButton, SyStateBlock } from '@sayva/design-system';
import { clearOpenArrival, isOpenArrival, markOpenArrival } from '../workspace-entry/open-arrival';
import { deleteProjectAction } from './delete-project-action';
import { duplicateProjectAction } from './duplicate-project-action';
import { openProjectAction } from './open-project-action';
import { ProjectPickerBody, ProjectPickerFrame, ProjectPickerLoading } from './project-picker.js';
import { FRAME, ROOT } from './test-stand-ins';
import { errorSaidByItsButton } from '../said-by-its-button';

/**
 * The read-only Project Picker, tested against the canonical design (Screens
 * §04) and the frozen `SyStateBlock` contract it renders through.
 *
 * `useRouter` is the one thing jsdom cannot provide — there is no App Router
 * here — so it is replaced by a recorder. Retry's contract is "re-scans",
 * which on a per-request page is exactly `router.refresh()`.
 */

const { refresh, push } = vi.hoisted(() => ({ refresh: vi.fn(), push: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh, push }) }));
// Every Server Action reaches the server-only Composition Root, so each is
// replaced here. create-project.test.tsx exercises Create,
// duplicate-project.test.tsx Duplicate; open-project-action.test.ts runs
// Open's against a real workspace.
vi.mock('./create-project-action', () => ({ createProjectAction: vi.fn() }));
vi.mock('./open-project-action', () => ({ openProjectAction: vi.fn() }));
vi.mock('./duplicate-project-action', () => ({ duplicateProjectAction: vi.fn() }));
vi.mock('./delete-project-action', () => ({ deleteProjectAction: vi.fn() }));
vi.mock('./preview-deletion-action', () => ({
  previewDeletionAction: vi.fn(() =>
    Promise.resolve({ status: 'ready', languages: [], confirmation: 'confirmed' }),
  ),
}));
vi.mock('./confirm-duplicate-action', () => ({ confirmDuplicateAction: vi.fn() }));
vi.mock('./keep-copy-action', () => ({ keepCopyAction: vi.fn() }));
vi.mock('./review-deletion-action', () => ({ reviewDeletionAction: vi.fn() }));
vi.mock('./resume-deletion-action', () => ({ resumeDeletionAction: vi.fn() }));
vi.mock('./dismiss-copy-action', () => ({ dismissCopyAction: vi.fn() }));
const openAction = vi.mocked(openProjectAction);

/**
 * The real drawers and the real `SyDialog`, each also recording what the
 * frame handed it when its session mounted. Nothing they do changes; the
 * record lets a test keep a session's callbacks past the session's end.
 */
type OverlaySession = {
  readonly close: () => void;
  readonly confirm?: () => void;
  readonly triggerRef: RefObject<HTMLElement | null> | undefined;
};
const { overlaySessions } = vi.hoisted(() => ({ overlaySessions: [] as OverlaySession[] }));
vi.mock('./create-project-drawer', async (importOriginal) => {
  const { createElement, useState } = await import('react');
  const actual = await importOriginal<typeof import('./create-project-drawer')>();
  return {
    CreateProjectDrawer: (props: ComponentProps<typeof actual.CreateProjectDrawer>) => {
      useState(() => overlaySessions.push({ close: props.onClose, triggerRef: props.triggerRef }));
      return createElement(actual.CreateProjectDrawer, props);
    },
  };
});
vi.mock('./duplicate-project-drawer', async (importOriginal) => {
  const { createElement, useState } = await import('react');
  const actual = await importOriginal<typeof import('./duplicate-project-drawer')>();
  return {
    DuplicateProjectDrawer: (props: ComponentProps<typeof actual.DuplicateProjectDrawer>) => {
      useState(() => overlaySessions.push({ close: props.onClose, triggerRef: props.triggerRef }));
      return createElement(actual.DuplicateProjectDrawer, props);
    },
  };
});
vi.mock('@sayva/design-system', async (importOriginal) => {
  const { createElement, useState } = await import('react');
  const actual = await importOriginal<typeof import('@sayva/design-system')>();
  return {
    ...actual,
    SyDialog: (props: ComponentProps<typeof actual.SyDialog>) => {
      useState(() =>
        overlaySessions.push({
          close: props.onCancel,
          confirm: props.confirm.onSelect,
          triggerRef: props.triggerRef,
        }),
      );
      return createElement(actual.SyDialog, props);
    },
  };
});

afterEach(() => {
  overlaySessions.length = 0;
  refresh.mockClear();
  push.mockClear();
  openAction.mockReset();
  clearOpenArrival();
});

const WHERE = `3f2504e0-4f89-41d3-9a0c-0305e82c3301.sayva`;
const TRACE = '9b2c1e7a-5d3f-4a8e-9c61-0f4e2d7b8a13';

const listed: ProjectListView = {
  status: 'listed',
  projects: [
    {
      id: 'id-1',
      name: 'ArSL Curriculum',
      updatedAt: '2026-09-28T08:00:00.000Z',
      updatedAgo: '1h ago',
    },
    { id: 'id-2', name: 'BSL Pilot', updatedAt: '2026-09-25T09:00:00.000Z', updatedAgo: '3d ago' },
    {
      id: 'id-3',
      name: 'ASL Foundations',
      updatedAt: '2026-09-14T09:00:00.000Z',
      updatedAgo: '2w ago',
    },
  ],
};
const firstRun: ProjectListView = { status: 'first-run' };

/** The page as the route renders it: the layout's frame around the page's body. */
const picker = (view: ProjectListView) => (
  <ProjectPickerFrame {...FRAME}>
    <ProjectPickerBody writingUnavailable={null} root={ROOT} view={view} />
  </ProjectPickerFrame>
);
/**
 * The error block, found by its Retry. One that takes focus is not an alert —
 * Retry's description says it — so looking for the role would miss it, and
 * finding none would prove nothing.
 */
const queryErrorBlock = (scope: HTMLElement = document.body) =>
  within(scope).queryByRole('button', { name: 'Retry' })?.parentElement ?? null;
const errorBlock = (scope: HTMLElement = document.body) =>
  within(scope).getByRole('button', { name: 'Retry' }).parentElement!;

/** The text an element's `aria-describedby` points at — its accessible description. */
function describedBy(element: Element): string {
  return (element.getAttribute('aria-describedby') ?? '')
    .split(/\s+/)
    .filter(Boolean)
    .map((id) => document.getElementById(id)?.textContent ?? '')
    .join(' ')
    .trim();
}

/** The class list the frozen SyButton gives its secondary variant. */
function classOfSecondaryButton(): string {
  const { container, unmount } = render(<SyButton variant="secondary">x</SyButton>);
  const className = container.querySelector('button')!.className;
  unmount();
  return className;
}

/** The class list the frozen SyButton gives its ghost variant. */
function classOfGhostButton(): string {
  const { container, unmount } = render(<SyButton variant="ghost">x</SyButton>);
  const className = container.querySelector('button')!.className;
  unmount();
  return className;
}

/** The loading boundary inside the same frame. */
const loadingPicker = () => (
  <ProjectPickerFrame {...FRAME}>
    <ProjectPickerLoading root={ROOT} />
  </ProjectPickerFrame>
);
const failed: ProjectListView = { status: 'error', traceId: TRACE, location: WHERE };

describe('the header — every state', () => {
  it.each([
    ['listed', listed],
    ['first-run', firstRun],
    ['error', failed],
  ] as const)('names the product and the location being listed (%s)', (_label, view) => {
    render(picker(view));

    expect(screen.getByRole('heading', { level: 1, name: 'Sayva Studio' })).toBeTruthy();
    // RB-4: the canonical line, verbatim.
    expect(screen.getByText(`Studio is looking in ${ROOT}`)).toBeTruthy();
  });

  it.each([
    ['listed', () => render(picker(listed))],
    ['first-run', () => render(picker(firstRun))],
    ['error', () => render(picker(failed))],
    ['loading', () => render(loadingPicker())],
  ] as const)('carries New Project in every state (B15) — %s', (_label, show) => {
    show();
    const header = screen.getByRole('heading', { level: 1 }).closest('header')!;
    const [wide, narrow] = within(header).getAllByRole('button', { name: 'New Project' });

    // From bp.md up: the enabled primary action.
    expect(wide!.hasAttribute('disabled')).toBe(false);
    expect(wide!.className).toContain('max-md:hidden');
    // Below it: the same action, disabled, inside the narrow-only wrapper.
    expect(narrow!.hasAttribute('disabled')).toBe(true);
    expect(narrow!.closest('.md\\:hidden')).not.toBeNull();
  });

  it('states the narrow reason beside the disabled New Project, and to assistive technology', () => {
    render(picker(listed));
    const narrow = screen.getAllByRole('button', { name: 'New Project' })[1]!;
    const reason = 'Creating a project needs a window at least 900px wide.';

    // B6, verbatim: the button's description, and the visible statement
    // SyButton leaves to the screen ("an adjacent stated reason").
    expect(describedBy(narrow)).toBe(reason);
    const wrapper = narrow.closest('.md\\:hidden')!;
    const visible = [...wrapper.querySelectorAll('p')].find((p) => p.textContent === reason);
    expect(visible).toBeTruthy();
    // Said once to a screen reader, not twice: the description carries it.
    expect(visible!.getAttribute('aria-hidden')).toBe('true');
  });

  it('is one main landmark, named by its heading', () => {
    render(picker(listed));

    expect(screen.getAllByRole('main')).toHaveLength(1);
    expect(screen.getByRole('main', { name: 'Sayva Studio' })).toBeTruthy();
  });

  it('shows the location as plain text, not as a control', () => {
    // SR-09: the author sees the root and cannot change it.
    render(picker(listed));

    expect(screen.queryByRole('textbox')).toBeNull();
    expect(screen.queryByRole('link')).toBeNull();
  });
});

describe('listed', () => {
  it('lists every Project as a list item — not a grid', () => {
    render(picker(listed));

    expect(screen.getByRole('list')).toBeTruthy();
    expect(screen.getAllByRole('listitem')).toHaveLength(3);
    // role=grid is SyCollection's, which this surface does not use (WS-03).
    expect(screen.queryByRole('grid')).toBeNull();
  });

  it('keeps the order the query decided (PP-04)', () => {
    render(picker(listed));

    // Each row begins with its Project's name; its actions follow (D1).
    const names = screen.getAllByRole('listitem').map((item) => item.firstChild?.textContent);
    expect(names).toEqual(['ArSL Curriculum', 'BSL Pilot', 'ASL Foundations']);
  });

  it('shows updatedAt as RB-3 relative time, with the machine value in <time datetime>', () => {
    const { container } = render(picker(listed));

    const times = [...container.querySelectorAll('time')];
    expect(times.map((time) => time.textContent)).toEqual(['1h ago', '3d ago', '2w ago']);
    expect(times.map((time) => time.getAttribute('datetime'))).toEqual([
      '2026-09-28T08:00:00.000Z',
      '2026-09-25T09:00:00.000Z',
      '2026-09-14T09:00:00.000Z',
    ]);
  });

  it('gives each row Open, Duplicate, then Delete in the approved button tones', () => {
    const { container } = render(picker(listed));
    const secondary = classOfSecondaryButton();
    const ghost = classOfGhostButton();

    for (const item of screen.getAllByRole('listitem')) {
      const [open, duplicateWide, duplicateNarrow, deleteWide, deleteNarrow, ...rest] =
        within(item).getAllByRole('button');
      expect(rest).toEqual([]);
      expect(open!.textContent).toBe('Open');
      expect(open!.className).toBe(secondary);
      // Duplicate in both of §8's forms, as New Project has them (D10): the
      // enabled one from bp.md up, the disabled one below it.
      expect(duplicateWide!.textContent).toBe('Duplicate');
      expect(duplicateWide!.className.startsWith(ghost)).toBe(true);
      expect(duplicateWide!.className).toContain('max-md:hidden');
      expect(duplicateWide!.hasAttribute('disabled')).toBe(false);
      expect(duplicateNarrow!.textContent).toBe('Duplicate');
      expect(duplicateNarrow!.hasAttribute('disabled')).toBe(true);
      expect(duplicateNarrow!.closest('.md\\:hidden')).not.toBeNull();
      expect(deleteWide!.textContent).toBe('Delete');
      expect(deleteWide!.className.startsWith(ghost)).toBe(true);
      expect(deleteWide!.className).toContain('max-md:hidden');
      expect(deleteWide!.hasAttribute('disabled')).toBe(false);
      expect(deleteNarrow!.textContent).toBe('Delete');
      expect(deleteNarrow!.hasAttribute('disabled')).toBe(true);
      expect(deleteNarrow!.closest('.md\\:hidden')).not.toBeNull();
      expect(within(item).queryByRole('link')).toBeNull();
    }
    expect(container.querySelectorAll('h1[tabindex="-1"]')).toHaveLength(1);
    expect(container.querySelectorAll('[tabindex]:not(h1)')).toHaveLength(0);
  });

  it('orders the row actions Open, Duplicate, Delete', () => {
    render(picker(listed));
    const order = screen
      .getAllByRole('button')
      .filter((button) => button.closest('li') && !button.hasAttribute('disabled'))
      .map((button) => `${button.closest('li')!.firstChild?.textContent} ${button.textContent}`);

    expect(order).toEqual([
      'ArSL Curriculum Open',
      'ArSL Curriculum Duplicate',
      'ArSL Curriculum Delete',
      'BSL Pilot Open',
      'BSL Pilot Duplicate',
      'BSL Pilot Delete',
      'ASL Foundations Open',
      'ASL Foundations Duplicate',
      'ASL Foundations Delete',
    ]);
  });

  it('keeps Duplicate’s visible label and adds no aria-label (blocked item 13)', () => {
    render(picker(listed));
    for (const duplicate of screen.getAllByRole('button', { name: 'Duplicate' })) {
      expect(duplicate.hasAttribute('aria-label')).toBe(false);
      expect(duplicate.textContent).toBe('Duplicate');
    }
  });

  it('keeps Delete’s visible label and adds no aria-label', () => {
    render(picker(listed));
    for (const button of screen.getAllByRole('button', { name: 'Delete' })) {
      expect(button.hasAttribute('aria-label')).toBe(false);
      expect(button.textContent).toBe('Delete');
    }
  });

  it('puts the Delete narrow reason once after Duplicate’s line and above the list', () => {
    render(picker(listed));
    const duplicate = 'Duplicating a project needs a window at least 900px wide.';
    const deletion = 'Deleting a project needs a window at least 900px wide.';
    const lines = [...document.querySelectorAll('p')];
    const duplicateLine = lines.findIndex((line) => line.textContent === duplicate);
    const deleteLine = lines.findIndex((line) => line.textContent === deletion);

    expect(duplicateLine).toBeGreaterThanOrEqual(0);
    expect(deleteLine).toBeGreaterThan(duplicateLine);
    expect(lines[deleteLine]!.getAttribute('aria-hidden')).toBe('true');
    expect(lines[deleteLine]!.nextElementSibling).toBe(screen.getByRole('list'));
    const narrow = screen
      .getAllByRole('button', { name: 'Delete' })
      .filter((button) => button.hasAttribute('disabled'));
    expect(narrow).toHaveLength(3);
    for (const button of narrow) {
      expect(describedBy(button)).toBe(deletion);
    }
  });

  /**
   * One long unbroken name made its row, and the page, 1842px wide in a 480px
   * window. jsdom has no layout, so what is pinned here is the rule that
   * prevents it and the reach of that rule; the widths are verified in a
   * browser.
   */
  describe('a long unbroken name', () => {
    const LONG_NAME = 'UnbrokenProjectName'.repeat(12).slice(0, 218);

    const row = (index: number) => screen.getAllByRole('listitem')[index]!;

    function renderLongName() {
      const [first, ...rest] = listed.projects;
      render(picker({ ...listed, projects: [{ ...first!, name: LONG_NAME }, ...rest] }));
      return { name: screen.getByText(LONG_NAME), item: row(0) };
    }

    it('may break anywhere, and is shown whole', () => {
      const { name } = renderLongName();
      expect(name.className.split(/\s+/)).toEqual(['wrap-anywhere']);
      expect(name.textContent).toBe(LONG_NAME);
    });

    it('is the only thing in its row that the rule reaches: no action breaks inside its label', () => {
      const { name, item } = renderLongName();
      expect(name.querySelector('button, time')).toBeNull();
      expect(item.closest('.wrap-anywhere')).toBeNull();
      for (const button of item.querySelectorAll('button')) {
        expect(button.closest('.wrap-anywhere')).toBeNull();
      }
    });

    it('leaves the row reading as every other does', () => {
      const { name, item } = renderLongName();
      expect(name.tagName).toBe('SPAN');
      expect(name.attributes).toHaveLength(1);
      expect(item.textContent!.startsWith(`${LONG_NAME} `)).toBe(true);
      const labels = (index: number) =>
        [...row(index).querySelectorAll('button')].map((button) => button.textContent);
      expect(labels(0)).toEqual(labels(1));
    });
  });

  describe('below bp.md (D10)', () => {
    const REASON = 'Duplicating a project needs a window at least 900px wide.';

    it("gives every row's disabled Duplicate the stated reason, through SyButton", () => {
      render(picker(listed));
      const narrow = screen
        .getAllByRole('button', { name: 'Duplicate' })
        .filter((button) => button.hasAttribute('disabled'));

      expect(narrow).toHaveLength(3);
      for (const button of narrow) {
        expect(describedBy(button)).toBe(REASON);
        // The reason's node leaves the accessibility tree with its button from bp.md up.
        const reasonNode = document.getElementById(button.getAttribute('aria-describedby')!)!;
        expect(reasonNode.closest('.md\\:hidden')).not.toBeNull();
      }
    });

    it('states the reason once, above the list, hidden from assistive technology', () => {
      render(picker(listed));
      const lines = [...document.querySelectorAll('p')].filter((p) => p.textContent === REASON);

      expect(lines).toHaveLength(1);
      const [line] = lines;
      expect(line!.getAttribute('aria-hidden')).toBe('true');
      expect(line!.className).toBe('md:hidden');
      // Delete's shared line follows Duplicate's and sits directly above the list.
      expect(line!.nextElementSibling?.textContent).toBe(
        'Deleting a project needs a window at least 900px wide.',
      );
      expect(line!.nextElementSibling?.nextElementSibling).toBe(screen.getByRole('list'));
    });

    it.each([
      ['first-run', () => render(picker(firstRun))],
      ['error', () => render(picker(failed))],
      ['loading', () => render(loadingPicker())],
    ] as const)('states it only while Projects are listed — not in %s', (_label, show) => {
      show();
      expect(screen.queryByText(REASON)).toBeNull();
    });
  });

  it('passes an accessibility check', async () => {
    const { container } = render(picker(listed));
    expect(await axe(container)).toHaveNoViolations();
  });
});

describe('first-run', () => {
  /**
   * First-run renders in the two forms §8 gives it: with New Project from
   * `bp.md` up, and without any action below it (B6). Only one is ever
   * displayed — `md:` / `max-md:` decide which, from the `--breakpoint-md`
   * token — but jsdom applies no stylesheet, so both are in the tree here
   * and are told apart by the class that hides each. The real widths are
   * verified in a browser.
   */
  const blocks = () => {
    const [wide, narrow] = screen.getAllByRole('status');
    return { wide: wide!, narrow: narrow! };
  };

  it('is its own state with the canonical heading and line, in both forms', () => {
    render(picker(firstRun));

    expect(screen.getAllByRole('heading', { level: 2, name: 'No projects yet' })).toHaveLength(2);
    expect(
      screen.getAllByText(`Studio is looking in ${ROOT}. A project is one .sayva file.`),
    ).toHaveLength(2);
  });

  it('is never a bare empty list', () => {
    render(picker(firstRun));

    expect(screen.queryByRole('list')).toBeNull();
    expect(screen.getAllByRole('status')).toHaveLength(2);
  });

  it('offers New Project as its action from bp.md up — RB-6 ends with Create', () => {
    render(picker(firstRun));
    const { wide } = blocks();

    expect(wide.className).toContain('max-md:hidden');
    expect(
      within(wide)
        .getAllByRole('button')
        .map((b) => b.textContent),
    ).toEqual(['New Project']);
  });

  it('renders no action below bp.md, and nothing in its place (B6)', () => {
    render(picker(firstRun));
    const { narrow } = blocks();

    expect(narrow.className).toContain('md:hidden');
    expect(narrow.className).not.toContain('max-md:hidden');
    expect(within(narrow).queryAllByRole('button')).toHaveLength(0);
    expect(within(narrow).queryAllByRole('link')).toHaveLength(0);
  });

  it('passes an accessibility check', async () => {
    const { container } = render(picker(firstRun));
    expect(await axe(container)).toHaveNoViolations();
  });
});

describe('error', () => {
  it('uses the canonical heading and names the affected location', () => {
    render(picker(failed));

    expect(
      screen.getByRole('heading', { level: 2, name: 'Can’t read the projects folder' }),
    ).toBeTruthy();
    // SR-10: the line is the location.
    expect(screen.getByText(WHERE)).toBeTruthy();
  });

  it('shows the trace ID through the frozen SyStateBlock label', () => {
    render(picker(failed));

    const alert = screen.getByRole('alert');
    expect(alert.textContent).toContain(`Trace ID ${TRACE}`);
  });

  it('keeps the location and the trace ID apart', () => {
    // SR-10 and SR-11 are separate contracts: the path is never shown as
    // the trace ID, nor the trace ID as the location.
    render(picker(failed));

    const alert = screen.getByRole('alert');
    expect(alert.textContent).not.toContain(`Trace ID ${WHERE}`);
    expect(within(alert).getByText(WHERE).textContent).toBe(WHERE);
  });

  it('is announced assertively', () => {
    // A16: assertive for errors. The contract gives errors role=alert.
    render(picker(failed));
    expect(screen.getByRole('alert')).toBeTruthy();
  });

  it('offers Retry, which re-scans', () => {
    render(picker(failed));

    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));

    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('does not take focus on first paint', () => {
    render(picker(failed));
    expect(document.activeElement).not.toBe(screen.getByRole('button', { name: 'Retry' }));
  });

  it('hands focus to Retry when a failure comes back after the author retried', () => {
    const { rerender } = render(picker(failed));

    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    (document.activeElement as HTMLElement | null)?.blur();
    // The re-scan failed again: a new occurrence, so a new trace ID.
    rerender(picker({ ...failed, traceId: 'a-new-occurrence' }));

    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Retry' }));
    expect(errorBlock().textContent).toContain('Trace ID a-new-occurrence');
  });

  it('describes Retry by the failure that came back, and never by the one it answered', () => {
    const { rerender } = render(picker(failed));
    const first = screen.getByRole('button', { name: 'Retry' });
    first.focus();
    // On first paint the alert says it; described too, it would be said twice.
    expect(describedBy(first)).toBe('');

    // Pressing Retry marks the error still on screen as the author's. A
    // description arriving on the focused button would read it out again.
    fireEvent.click(first);
    expect(document.activeElement).toBe(first);
    expect(describedBy(first)).toBe('');
    expect(screen.getByRole('alert')).toBeTruthy();

    rerender(picker({ ...failed, traceId: 'a-new-occurrence' }));
    expect(describedBy(screen.getByRole('button', { name: 'Retry' }))).toBe(
      `Can’t read the projects folder ${WHERE} Trace ID a-new-occurrence`,
    );
    // Said once, by Retry: not an alert as well.
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('offers nothing but Retry', () => {
    render(picker(failed));
    const alert = screen.getByRole('alert');
    expect(
      within(alert)
        .getAllByRole('button')
        .map((button) => button.textContent),
    ).toEqual(['Retry']);
  });

  it('passes an accessibility check', async () => {
    const { container } = render(picker(failed));
    expect(await axe(container)).toHaveNoViolations();
  });
});

describe('loading', () => {
  it('is a skeleton named by the canonical label', () => {
    render(loadingPicker());

    // RB-5: the region's accessible name.
    expect(screen.getByRole('status', { name: `Studio is looking in ${ROOT}` })).toBeTruthy();
  });

  it('is not a spinner', () => {
    const { container } = render(loadingPicker());

    expect(container.querySelector('svg')).toBeNull();
    expect(container.querySelector('.animate-spin')).toBeNull();
  });

  it('keeps the header while the scan is in flight', () => {
    render(loadingPicker());
    expect(screen.getByRole('heading', { level: 1, name: 'Sayva Studio' })).toBeTruthy();
  });

  it('passes an accessibility check', async () => {
    const { container } = render(loadingPicker());
    expect(await axe(container)).toHaveNoViolations();
  });
});

describe('what this slice must not show — any state', () => {
  const every = [
    ['listed', () => render(picker(listed))],
    ['first-run', () => render(picker(firstRun))],
    ['error', () => render(picker(failed))],
    ['loading', () => render(loadingPicker())],
  ] as const;

  it.each(every)('offers no Archive or Rename action (%s)', (_label, show) => {
    show();
    // Checked on the controls, not on all text: a Project's name is the
    // author's content and may contain any of these words. New Project,
    // Open and Duplicate are no longer on this list — their slices bring them.
    const controls = [...screen.queryAllByRole('button'), ...screen.queryAllByRole('link')];
    for (const control of controls) {
      expect(control.textContent).not.toMatch(/archive|rename/i);
    }
  });

  it.each(every)('offers Delete only on listed rows (%s)', (label, show) => {
    show();
    const deletes = screen.queryAllByRole('button', { name: 'Delete' });
    expect(deletes).toHaveLength(label === 'listed' ? 6 : 0);
    for (const button of deletes) expect(button.closest('li')).not.toBeNull();
  });

  it.each(every)('offers Duplicate only on a listed row (%s)', (label, show) => {
    show();
    const duplicates = screen.queryAllByRole('button', { name: 'Duplicate' });

    // Each listed row carries both of D10's forms.
    expect(duplicates).toHaveLength(label === 'listed' ? 6 : 0);
    for (const duplicate of duplicates) expect(duplicate.closest('li')).not.toBeNull();
  });

  it.each(every)('offers Open only on a listed row (%s)', (label, show) => {
    show();
    const opens = screen.queryAllByRole('button', { name: 'Open' });

    expect(opens).toHaveLength(label === 'listed' ? 3 : 0);
    for (const open of opens) expect(open.closest('li')).not.toBeNull();
  });

  it.each(every)(
    "disables nothing but the narrow New Project and the rows' narrow Duplicates, each stating its reason (%s)",
    (label, show) => {
      const { container } = show();
      const disabled = [...container.querySelectorAll('[disabled], [aria-disabled="true"]')];

      // B6 and D10 are the canonical disabled controls; nothing else stands in for anything.
      expect(disabled.map((control) => control.textContent)).toEqual(
        label === 'listed'
          ? ['New Project', 'Duplicate', 'Delete', 'Duplicate', 'Delete', 'Duplicate', 'Delete']
          : ['New Project'],
      );
      expect(describedBy(disabled[0]!)).toBe(
        'Creating a project needs a window at least 900px wide.',
      );
      for (const duplicate of disabled.slice(1)) {
        if (duplicate.textContent === 'Delete') {
          expect(describedBy(duplicate)).toBe(
            'Deleting a project needs a window at least 900px wide.',
          );
          continue;
        }
        expect(describedBy(duplicate)).toBe(
          'Duplicating a project needs a window at least 900px wide.',
        );
      }
    },
  );

  it.each(every)('never shows the PP-02 proof label (%s)', (_label, show) => {
    show();
    expect(screen.queryByText(/Workspace root:/)).toBeNull();
  });
});

describe('Open — ADR-005 OP-08, the approved Picker Open rulings', () => {
  const IDS = ['id-1', 'id-2', 'id-3'] as const;

  const openButtons = () => screen.getAllByRole('button', { name: 'Open' });
  const row = (index: number) => screen.getAllByRole('listitem')[index]!;
  const openIn = (index: number) => within(row(index)).getByRole('button', { name: 'Open' });
  const liveRegion = () => document.querySelector('[aria-live="assertive"]')!;

  /** Lets the action's promise and the transitions it starts run to the end. */
  const settle = () => act(async () => new Promise((resolve) => setTimeout(resolve, 0)));

  function deferred() {
    let resolve!: (result: OpenProjectResult) => void;
    const promise = new Promise<OpenProjectResult>((done) => (resolve = done));
    return { promise, resolve };
  }

  const opened = (id: string): OpenProjectResult => ({
    status: 'opened',
    project: {
      id,
      name: 'ArSL Curriculum',
      schemaVersion: 1,
      state: 'Created',
      createdAt: '2026-09-11T10:00:00.000Z',
      updatedAt: '2026-09-28T08:00:00.000Z',
      tags: [],
    },
  });
  const notHere: OpenProjectResult = { status: 'not-here' };
  const unreadable = (traceId = TRACE): OpenProjectResult => ({
    status: 'cant-read',
    traceId,
    location: WHERE,
  });

  /** The same list without one row — what a re-scan returns once its file is gone. */
  const listedWithout = (id: string): ProjectListView =>
    listed.status === 'listed'
      ? { status: 'listed', projects: listed.projects.filter((p) => p.id !== id) }
      : listed;

  it('says that a Project is partly deleted, in its row — ADR-006 WL-21', async () => {
    openAction.mockResolvedValue({ status: 'unfinished-deletion', traceId: TRACE });
    render(picker(listed));
    fireEvent.click(openIn(0));
    await settle();
    const error = errorSaidByItsButton();
    expect(within(error).getByRole('heading').textContent).toBe('Can’t open the project');
    expect(error.textContent).toContain(
      'Part of it was deleted already. See “Needs your attention” below the list of projects',
    );
    expect(error.textContent).toContain(`Trace ID ${TRACE}`);
    expect(push).not.toHaveBeenCalled();
  });

  describe('the control', () => {
    it.each(IDS.map((id, index) => [id, index] as const))(
      "reads the row's own ProjectId (%s)",
      async (id, index) => {
        openAction.mockResolvedValue(notHere);
        render(picker(listed));

        fireEvent.click(openIn(index));
        await settle();

        expect(openAction).toHaveBeenCalledTimes(1);
        expect(openAction).toHaveBeenCalledWith(id);
      },
    );

    it('is a native button, so Enter and Space activate it — no tabindex, no role override', () => {
      render(picker(listed));
      for (const open of openButtons()) {
        expect(open.tagName).toBe('BUTTON');
        expect(open.getAttribute('type')).toBe('button');
        expect(open.hasAttribute('tabindex')).toBe(false);
        expect(open.hasAttribute('role')).toBe(false);
      }
    });

    it("puts the Open buttons in the rows' visual order, which is the Tab order", () => {
      render(picker(listed));
      const order = openButtons().map((open) => open.closest('li')!.textContent);
      expect(order).toEqual(screen.getAllByRole('listitem').map((item) => item.textContent));
    });

    it('stays available below bp.md: never disabled, never hidden by a breakpoint (§8)', () => {
      render(picker(listed));
      for (const open of openButtons()) {
        expect(open.hasAttribute('disabled')).toBe(false);
        expect(open.closest('.md\\:hidden, .max-md\\:hidden')).toBeNull();
      }
    });

    it('keeps its visible label and adds no aria-label (blocked item 13)', () => {
      render(picker(listed));
      for (const open of openButtons()) {
        expect(open.textContent).toBe('Open');
        expect(open.hasAttribute('aria-label')).toBe(false);
      }
    });
  });

  describe('one Open in flight (Ruling 4)', () => {
    it('shows SyButton loading while the read is in flight: label kept, aria-busy, focus kept', async () => {
      const pending = deferred();
      openAction.mockReturnValue(pending.promise);
      render(picker(listed));
      const open = openIn(1);
      open.focus();

      fireEvent.click(open);

      expect(open.getAttribute('aria-busy')).toBe('true');
      expect(open.textContent).toBe('Open');
      expect(document.activeElement).toBe(open);
      expect(openIn(0).getAttribute('aria-busy')).toBeNull();
      expect(openIn(2).getAttribute('aria-busy')).toBeNull();

      await act(async () => pending.resolve(notHere));
    });

    it('ignores a second activation of the same Open', async () => {
      const pending = deferred();
      openAction.mockReturnValue(pending.promise);
      render(picker(listed));

      fireEvent.click(openIn(0));
      fireEvent.click(openIn(0));
      fireEvent.click(openIn(0));

      expect(openAction).toHaveBeenCalledTimes(1);
      await act(async () => pending.resolve(notHere));
    });

    it("ignores every other row's Open until the first one finishes", async () => {
      const pending = deferred();
      openAction.mockReturnValue(pending.promise);
      render(picker(listed));

      fireEvent.click(openIn(0));
      fireEvent.click(openIn(1));
      fireEvent.click(openIn(2));

      expect(openAction).toHaveBeenCalledTimes(1);
      expect(openAction).toHaveBeenCalledWith('id-1');

      await act(async () => pending.resolve(notHere));
      await settle();

      // Finished: Open works again.
      openAction.mockResolvedValue(notHere);
      fireEvent.click(openIn(1));
      await settle();
      expect(openAction).toHaveBeenLastCalledWith('id-2');
    });

    it('does not stay stuck when a navigation completes without leaving the Picker', async () => {
      openAction.mockResolvedValue(opened('id-1'));
      render(picker(listed));

      fireEvent.click(openIn(0));
      await settle();
      expect(push).toHaveBeenCalledTimes(1);

      // Here `push` returns and nothing unmounts — an interrupted navigation.
      expect(openIn(0).getAttribute('aria-busy')).toBeNull();
      openAction.mockResolvedValue(notHere);
      fireEvent.click(openIn(1));
      await settle();
      expect(openAction).toHaveBeenCalledTimes(2);
    });
  });

  describe('opened', () => {
    it("marks the arrival as Open's, then navigates to the workspace URL", async () => {
      openAction.mockResolvedValue(opened('id-2'));
      render(picker(listed));

      fireEvent.click(openIn(1));
      await settle();

      expect(isOpenArrival('id-2')).toBe(true);
      expect(push).toHaveBeenCalledTimes(1);
      expect(push).toHaveBeenCalledWith('/workspace/id-2');
      expect(refresh).not.toHaveBeenCalled();
    });

    it('encodes the ProjectId into the URL', async () => {
      const odd = 'a b/c?d#e';
      openAction.mockResolvedValue(opened(odd));
      render(
        picker({
          status: 'listed',
          projects: [
            { id: odd, name: 'Odd', updatedAt: '2026-09-28T08:00:00.000Z', updatedAgo: '1h ago' },
          ],
        }),
      );

      fireEvent.click(openIn(0));
      await settle();

      expect(push).toHaveBeenCalledWith('/workspace/a%20b%2Fc%3Fd%23e');
      expect(isOpenArrival(odd)).toBe(true);
    });

    it('still navigates when the list changed while the read was in flight', async () => {
      const pending = deferred();
      openAction.mockReturnValue(pending.promise);
      const { rerender } = render(picker(listed));

      fireEvent.click(openIn(0));
      rerender(picker(listedWithout('id-1')));
      await act(async () => pending.resolve(opened('id-1')));
      await settle();

      // The read was clean; the workspace route resolves it again (OP-02).
      expect(push).toHaveBeenCalledWith('/workspace/id-1');
    });
  });

  describe('not here (Rulings 5 and 6)', () => {
    it('never navigates, re-scans, and announces exactly "Can’t find that project"', async () => {
      openAction.mockResolvedValue(notHere);
      render(picker(listed));

      fireEvent.click(openIn(0));
      await settle();

      expect(push).not.toHaveBeenCalled();
      expect(refresh).toHaveBeenCalledTimes(1);
      expect(liveRegion().textContent).toBe('Can’t find that project');
      expect(isOpenArrival('id-1')).toBe(false);
    });

    it('uses an assertive, atomic, visually hidden live region present before any announcement', () => {
      render(picker(listed));
      const region = liveRegion();

      expect(region.getAttribute('aria-atomic')).toBe('true');
      expect(region.className).toBe('sr-only');
      expect(region.textContent).toBe('');
      expect(region.closest('main')).not.toBeNull();
    });

    it('announces each occurrence afresh, as a new node', async () => {
      openAction.mockResolvedValue(notHere);
      render(picker(listed));

      fireEvent.click(openIn(0));
      await settle();
      const first = liveRegion().firstElementChild;

      fireEvent.click(openIn(1));
      await settle();
      const second = liveRegion().firstElementChild;

      expect(first).not.toBeNull();
      expect(second).not.toBe(first);
      expect(liveRegion().textContent).toBe('Can’t find that project');
    });

    describe('once delivered, the words are cleared', () => {
      // The clearing is timed, so these tests own the clock. `settle` waits
      // on a real timer, so they settle by advancing the fake one instead.
      const settleOnFakeTimers = () => act(() => vi.advanceTimersByTimeAsync(0));
      const elapse = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

      /** Every announcement the region makes: each node added with words in it. */
      function recordAnnouncements(region: Element): string[] {
        const said: string[] = [];
        new MutationObserver((changes) => {
          for (const change of changes)
            for (const node of change.addedNodes) if (node.textContent) said.push(node.textContent);
        }).observe(region, { childList: true, subtree: true, characterData: true });
        return said;
      }

      afterEach(() => {
        vi.useRealTimers();
      });

      async function notFoundOnce(index = 0) {
        fireEvent.click(openIn(index));
        await settleOnFakeTimers();
      }

      it('keeps the words long enough to be announced, then empties the region', async () => {
        vi.useFakeTimers();
        openAction.mockResolvedValue(notHere);
        render(picker(listed));

        await notFoundOnce();
        expect(liveRegion().textContent).toBe('Can’t find that project');
        await elapse(1000);
        expect(liveRegion().textContent).toBe('Can’t find that project');

        await elapse(1000);
        expect(liveRegion().textContent).toBe('');
        expect(liveRegion().childElementCount).toBe(0);
        // The region itself stays, ready for the next occurrence.
        expect(liveRegion().getAttribute('aria-live')).toBe('assertive');
      });

      it('announces the same words again after clearing, from an empty region', async () => {
        vi.useFakeTimers();
        openAction.mockResolvedValue(notHere);
        render(picker(listed));
        const said = recordAnnouncements(liveRegion());

        await notFoundOnce(0);
        await elapse(2000);
        expect(liveRegion().textContent).toBe('');

        await notFoundOnce(1);
        expect(liveRegion().textContent).toBe('Can’t find that project');
        expect(said).toEqual(['Can’t find that project', 'Can’t find that project']);
      });

      it('announces nothing when it clears — one announcement per occurrence', async () => {
        vi.useFakeTimers();
        openAction.mockResolvedValue(notHere);
        render(picker(listed));
        const said = recordAnnouncements(liveRegion());

        await notFoundOnce();
        await elapse(5000);

        expect(said).toEqual(['Can’t find that project']);
        expect(liveRegion().textContent).toBe('');
      });

      it('gives an occurrence that arrives while the last is shown its own node and full time', async () => {
        vi.useFakeTimers();
        openAction.mockResolvedValue(notHere);
        render(picker(listed));
        const said = recordAnnouncements(liveRegion());

        await notFoundOnce(0);
        const first = liveRegion().firstElementChild;
        await elapse(1500);
        await notFoundOnce(1);

        expect(liveRegion().firstElementChild).not.toBe(first);
        expect(liveRegion().childElementCount).toBe(1);
        expect(said).toEqual(['Can’t find that project', 'Can’t find that project']);
        // The second occurrence's words outlast the first one's lifetime.
        await elapse(1000);
        expect(liveRegion().textContent).toBe('Can’t find that project');
        await elapse(1000);
        expect(liveRegion().textContent).toBe('');
      });

      it('neither navigates nor shows a trace ID while announcing or after clearing', async () => {
        vi.useFakeTimers();
        openAction.mockResolvedValue(notHere);
        render(picker(listed));

        await notFoundOnce();
        await elapse(2000);

        expect(push).not.toHaveBeenCalled();
        expect(isOpenArrival('id-1')).toBe(false);
        expect(screen.queryByText(/Trace ID/)).toBeNull();
        expect(queryErrorBlock()).toBeNull();
      });
    });

    it('shows no trace ID and adds no error block', async () => {
      openAction.mockResolvedValue(notHere);
      render(picker(listed));

      fireEvent.click(openIn(0));
      await settle();

      expect(screen.queryByText(/Trace ID/)).toBeNull();
      expect(queryErrorBlock()).toBeNull();
    });

    it('moves no focus when the row is gone — focus is left to the browser', async () => {
      openAction.mockResolvedValue(notHere);
      const { rerender } = render(picker(listed));
      const open = openIn(0);
      open.focus();

      fireEvent.click(open);
      await settle();
      expect(document.activeElement).toBe(open);

      // The re-scan comes back without the row.
      rerender(picker(listedWithout('id-1')));

      expect(screen.getAllByRole('listitem')).toHaveLength(2);
      expect(document.activeElement).toBe(document.body);
    });

    it('passes an accessibility check after announcing', async () => {
      openAction.mockResolvedValue(notHere);
      const { container } = render(picker(listed));
      fireEvent.click(openIn(0));
      await settle();
      expect(await axe(container)).toHaveNoViolations();
    });
  });

  describe("can't read — the inline-row error (OP-08)", () => {
    async function openUnreadable(index = 1, traceId = TRACE) {
      openAction.mockResolvedValue(unreadable(traceId));
      const view = render(picker(listed));
      fireEvent.click(openIn(index));
      await settle();
      return view;
    }

    it('never navigates and replaces only that row with the frozen error, inline size', async () => {
      await openUnreadable(1);

      expect(push).not.toHaveBeenCalled();
      expect(refresh).not.toHaveBeenCalled();
      const block = errorBlock(row(1));
      expect(within(block).getByRole('heading', { name: 'Can’t open the project' })).toBeTruthy();
      expect(within(block).getByText(WHERE)).toBeTruthy();
      expect(block.textContent).toContain(`Trace ID ${TRACE}`);
      expect(within(row(1)).queryByRole('button', { name: 'Open' })).toBeNull();
      // The other rows keep their Open.
      expect(within(row(0)).getByRole('button', { name: 'Open' })).toBeTruthy();
      expect(within(row(2)).getByRole('button', { name: 'Open' })).toBeTruthy();
      expect(isOpenArrival('id-2')).toBe(false);
    });

    it("hands Retry focus, because the author's Open caused the state", async () => {
      await openUnreadable(1);
      expect(document.activeElement).toBe(within(row(1)).getByRole('button', { name: 'Retry' }));
    });

    it('describes Retry by what failed, where, and the trace ID', async () => {
      await openUnreadable(1);
      expect(describedBy(within(row(1)).getByRole('button', { name: 'Retry' }))).toBe(
        `Can’t open the project ${WHERE} Trace ID ${TRACE}`,
      );
      // Said once, by Retry: not an alert as well.
      expect(screen.queryByRole('alert')).toBeNull();
    });

    it('offers nothing but Retry inside the row', async () => {
      await openUnreadable(1);
      expect(
        within(row(1))
          .getAllByRole('button')
          .map((b) => b.textContent),
      ).toEqual(['Retry']);
    });

    it('Retry re-scans, and a repaired file returns as a normal row', async () => {
      const { rerender } = await openUnreadable(1);

      fireEvent.click(within(row(1)).getByRole('button', { name: 'Retry' }));
      expect(refresh).toHaveBeenCalledTimes(1);
      rerender(picker(listed));

      expect(within(row(1)).getByRole('button', { name: 'Open' })).toBeTruthy();
      expect(queryErrorBlock()).toBeNull();
    });

    it('Retry re-scans, and a removed file leaves no row', async () => {
      const { rerender } = await openUnreadable(1);

      fireEvent.click(within(row(1)).getByRole('button', { name: 'Retry' }));
      rerender(picker(listedWithout('id-2')));

      expect(screen.getAllByRole('listitem')).toHaveLength(2);
      expect(queryErrorBlock()).toBeNull();
    });

    it("Retry re-scans, and a still-unreadable file shows the list's own error (findAll)", async () => {
      const { rerender } = await openUnreadable(1);

      fireEvent.click(within(row(1)).getByRole('button', { name: 'Retry' }));
      rerender(picker({ ...failed, traceId: 'a-new-occurrence' }));

      expect(screen.getByRole('heading', { name: 'Can’t read the projects folder' })).toBeTruthy();
      expect(errorBlock().textContent).toContain('Trace ID a-new-occurrence');
    });

    describe("focus once Retry's re-scan answers (F1)", () => {
      /**
       * A re-scan's answer, as the route delivers it: a new view, even when
       * nothing in it changed. The picker tells an answer from the view it
       * already has by exactly that.
       */
      const rescanned = (view: ProjectListView): ProjectListView => structuredClone(view);

      const retryRow = (index: number) =>
        fireEvent.click(within(row(index)).getByRole('button', { name: 'Retry' }));

      it("hands the list's own Retry focus when the file is still unreadable", async () => {
        const { rerender } = await openUnreadable(1);

        retryRow(1);
        rerender(picker(rescanned({ ...failed, traceId: 'a-new-occurrence' })));

        const block = errorBlock();
        expect(
          within(block).getByRole('heading', { name: 'Can’t read the projects folder' }),
        ).toBeTruthy();
        expect(document.activeElement).toBe(within(block).getByRole('button', { name: 'Retry' }));
      });

      it("hands the returning row's Open focus when the file was repaired", async () => {
        const { rerender } = await openUnreadable(1);

        retryRow(1);
        rerender(picker(rescanned(listed)));

        expect(document.activeElement).toBe(openIn(1));
        expect(openIn(1).closest('li')!.textContent).toContain('BSL Pilot');
        expect(queryErrorBlock()).toBeNull();
      });

      it('moves no focus when the file was removed — the row is gone (Ruling 6)', async () => {
        const { rerender } = await openUnreadable(1);

        retryRow(1);
        rerender(picker(listedWithout('id-2')));

        expect(screen.getAllByRole('listitem')).toHaveLength(2);
        expect(document.activeElement).toBe(document.body);
      });

      it('moves no focus when the removed file was the last one — first-run', async () => {
        openAction.mockResolvedValue(unreadable());
        const only: ProjectListView = {
          status: 'listed',
          projects: [
            {
              id: 'id-2',
              name: 'BSL Pilot',
              updatedAt: '2026-09-25T09:00:00.000Z',
              updatedAgo: '3d ago',
            },
          ],
        };
        const { rerender } = render(picker(only));
        fireEvent.click(openIn(0));
        await settle();

        retryRow(0);
        rerender(picker(firstRun));

        expect(screen.getAllByRole('heading', { name: 'No projects yet' }).length).toBeGreaterThan(
          0,
        );
        expect(document.activeElement).toBe(document.body);
      });

      it('waits for the answer: the view Retry was pressed on moves nothing', async () => {
        const { rerender } = await openUnreadable(1);

        retryRow(1);
        // Re-rendered, but not re-scanned: the same view Retry was pressed on.
        rerender(picker(listed));
        expect(document.activeElement).not.toBe(openIn(1));

        rerender(picker(rescanned(listed)));
        expect(document.activeElement).toBe(openIn(1));
      });

      it('takes no focus for a background re-scan — the failure stays, focus stays put', async () => {
        const { rerender } = await openUnreadable(1);
        (document.activeElement as HTMLElement | null)?.blur();

        // A re-scan no Retry started — another row's not-here, or a Create.
        rerender(picker(rescanned(listed)));

        expect(errorBlock(row(1))).toBeTruthy();
        expect(document.activeElement).toBe(document.body);
      });

      it("takes no focus for a list error nobody's Retry caused", () => {
        const { rerender } = render(picker(listed));

        rerender(picker(rescanned(failed)));

        expect(document.activeElement).not.toBe(screen.getByRole('button', { name: 'Retry' }));
      });

      it('is spent once answered: the next re-scan, restored or failed, moves no focus', async () => {
        const { rerender } = await openUnreadable(1);
        retryRow(1);
        rerender(picker(rescanned(listed)));
        expect(document.activeElement).toBe(openIn(1));
        (document.activeElement as HTMLElement | null)?.blur();

        rerender(picker(rescanned(listed)));
        expect(document.activeElement).toBe(document.body);

        rerender(picker(rescanned({ ...failed, traceId: 'someone-elses-re-scan' })));
        expect(document.activeElement).not.toBe(screen.getByRole('button', { name: 'Retry' }));
      });

      it("keeps the list error's own Retry rule: a failure after its Retry takes focus", async () => {
        const { rerender } = await openUnreadable(1);
        retryRow(1);
        rerender(picker(rescanned({ ...failed, traceId: 'first' })));
        (document.activeElement as HTMLElement | null)?.blur();

        fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
        (document.activeElement as HTMLElement | null)?.blur();
        rerender(picker(rescanned({ ...failed, traceId: 'second' })));

        expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Retry' }));
      });

      it('passes an accessibility check after a repaired row returns with focus', async () => {
        const { container, rerender } = await openUnreadable(1);
        retryRow(1);
        rerender(picker(rescanned(listed)));
        expect(await axe(container)).toHaveNoViolations();
      });
    });

    describe('wrapping, locally — a long location never widens the row (F2)', () => {
      /** The override the picker adds; jsdom has no layout, so the browser measures the rest. */
      const OVERRIDE = [
        '[&>p:first-of-type]:wrap-anywhere',
        'max-md:flex-wrap',
        'max-md:[&>p:first-of-type]:basis-full',
      ];

      it('lets the location break anywhere, and the row wrap below bp.md', async () => {
        await openUnreadable(1);
        const block = errorBlock(row(1));

        expect(block.className.split(/\s+/)).toEqual(expect.arrayContaining(OVERRIDE));
      });

      it("aims at the location: it is the block's first p, ahead of the trace ID", async () => {
        await openUnreadable(1);
        const block = errorBlock(row(1));

        expect(block.querySelector(':scope > p:first-of-type')!.textContent).toBe(WHERE);
        expect(block.querySelector(':scope > p:last-of-type')!.textContent).toBe(
          `Trace ID ${TRACE}`,
        );
      });

      it("only adds to the frozen inline error's own classes — nothing removed", async () => {
        const frozen = render(
          <SyStateBlock
            state="error"
            size="inline"
            heading="x"
            description="y"
            traceId="z"
            action={{ label: 'Retry', onAction: () => {} }}
          />,
        );
        const own = frozen.getByRole('alert').className.split(/\s+/);
        frozen.unmount();

        await openUnreadable(1);
        const classes = errorBlock(row(1)).className.split(/\s+/);

        expect(classes.filter((c) => !OVERRIDE.includes(c)).sort()).toEqual([...own].sort());
      });

      it('changes no other SyStateBlock — the list error keeps its frozen classes', () => {
        render(picker(failed));
        const classes = screen.getByRole('alert').className.split(/\s+/);

        for (const override of OVERRIDE) expect(classes).not.toContain(override);
      });
    });

    it('gives a second failure on the same row its own trace ID and hands Retry focus again', async () => {
      const { rerender } = await openUnreadable(1);
      fireEvent.click(within(row(1)).getByRole('button', { name: 'Retry' }));
      rerender(picker(listed));
      (document.activeElement as HTMLElement | null)?.blur();

      openAction.mockResolvedValue(unreadable('a-second-occurrence'));
      fireEvent.click(openIn(1));
      await settle();

      expect(row(1).textContent).toContain('Trace ID a-second-occurrence');
      expect(document.activeElement).toBe(within(row(1)).getByRole('button', { name: 'Retry' }));
    });

    it('ignores a failure for a row the list no longer has', async () => {
      const pending = deferred();
      openAction.mockReturnValue(pending.promise);
      const { rerender } = render(picker(listed));

      fireEvent.click(openIn(0));
      rerender(picker(listedWithout('id-1')));
      await act(async () => pending.resolve(unreadable()));
      await settle();

      expect(queryErrorBlock()).toBeNull();
      expect(screen.getAllByRole('listitem')).toHaveLength(2);
    });

    it('passes an accessibility check', async () => {
      const { container } = await openUnreadable(1);
      expect(await axe(container)).toHaveNoViolations();
    });
  });

  describe('the arrival mark (Ruling 2)', () => {
    it('is dropped when the Picker mounts, so a stale mark cannot outlive it', () => {
      markOpenArrival('id-3');
      render(picker(listed));
      expect(isOpenArrival('id-3')).toBe(false);
    });
  });

  it('passes an accessibility check while an Open is pending', async () => {
    const pending = deferred();
    openAction.mockReturnValue(pending.promise);
    const { container } = render(picker(listed));
    fireEvent.click(openIn(0));

    expect(await axe(container)).toHaveNoViolations();
    await act(async () => pending.resolve(notHere));
  });
});

/**
 * Every overlay the frame opens — the Create drawer, a Duplicate drawer, the
 * Delete dialog — owns the trigger it was opened from, and A07 returns focus
 * to that trigger and no other. Create's own return is covered in
 * create-project.test.tsx ("returns focus to the opener on Cancel"), and
 * Duplicate's in duplicate-project.test.tsx ("returns focus to the new
 * drawer's own trigger when it closes"); these are the cases where overlays
 * meet. The real drawers and the real SyDialog are rendered here.
 */
describe('each overlay restores focus to its own trigger', () => {
  const deleteAction = vi.mocked(deleteProjectAction);
  afterEach(() => deleteAction.mockReset());

  const newProject = () => screen.getAllByRole('button', { name: 'New Project' })[0]!;
  const rowAt = (index: number) => screen.getAllByRole('listitem')[index]!;
  const wideDeleteIn = (index: number) =>
    rowAt(index).querySelector<HTMLButtonElement>('[data-delete-action="wide"]')!;
  const duplicateIn = (index: number) =>
    within(rowAt(index)).getAllByRole('button', { name: 'Duplicate' })[0]!;
  const deleteDialog = () => screen.getByRole('alertdialog', { name: 'Delete Project?' });
  /** What would be deleted is read first, and nothing can be confirmed until then. */
  const previewed = () => act(async () => {});
  function pendingDelete() {
    let resolve!: (result: DeleteProjectResult) => void;
    const promise = new Promise<DeleteProjectResult>((done) => (resolve = done));
    return { promise, resolve };
  }

  it.each([
    [
      'Cancel',
      () => fireEvent.click(within(deleteDialog()).getByRole('button', { name: 'Cancel' })),
    ],
    ['Escape', () => fireEvent.keyDown(document, { key: 'Escape' })],
  ] as const)('the Delete dialog returns focus to its own Delete on %s', (_how, close) => {
    render(picker(listed));
    const trigger = wideDeleteIn(1);
    trigger.focus();
    fireEvent.click(trigger);
    expect(document.activeElement).toBe(deleteDialog());

    close();
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it("Delete opened over Create takes focus, then returns it to Delete's trigger, never Create's", () => {
    render(picker(listed));
    const createTrigger = newProject();
    createTrigger.focus();
    fireEvent.click(createTrigger);
    expect(screen.getByRole('dialog', { name: 'New Project' })).toBeTruthy();

    const trigger = wideDeleteIn(1);
    fireEvent.click(trigger);
    expect(screen.queryByRole('dialog', { name: 'New Project' })).toBeNull();
    // The replaced drawer's own return does not outlast the dialog's focus entry.
    expect(document.activeElement).toBe(deleteDialog());

    fireEvent.click(within(deleteDialog()).getByRole('button', { name: 'Cancel' }));
    expect(document.activeElement).toBe(trigger);
    expect(document.activeElement).not.toBe(createTrigger);
  });

  it("Delete opened over Duplicate takes focus, then returns it to Delete's trigger, never Duplicate's", () => {
    render(picker(listed));
    const duplicateTrigger = duplicateIn(0);
    duplicateTrigger.focus();
    fireEvent.click(duplicateTrigger);
    expect(screen.getByRole('dialog', { name: 'Duplicate' })).toBeTruthy();

    const trigger = wideDeleteIn(1);
    fireEvent.click(trigger);
    expect(screen.queryByRole('dialog', { name: 'Duplicate' })).toBeNull();
    expect(document.activeElement).toBe(deleteDialog());

    fireEvent.click(within(deleteDialog()).getByRole('button', { name: 'Cancel' }));
    expect(document.activeElement).toBe(trigger);
    expect(document.activeElement).not.toBe(duplicateTrigger);
  });

  it('a replaced drawer cannot take focus back from the drawer that replaced it', () => {
    render(picker(listed));
    const createTrigger = newProject();
    createTrigger.focus();
    fireEvent.click(createTrigger);

    const duplicateTrigger = duplicateIn(2);
    fireEvent.click(duplicateTrigger);
    const duplicate = screen.getByRole('dialog', { name: 'Duplicate' });
    expect(duplicate.contains(document.activeElement)).toBe(true);
    expect(document.activeElement).not.toBe(createTrigger);

    fireEvent.click(within(duplicate).getByRole('button', { name: 'Cancel' }));
    expect(document.activeElement).toBe(duplicateTrigger);
  });

  it('the Delete dialog keeps one trigger for its whole session: a failure leaves focus on its confirm', async () => {
    deleteAction.mockResolvedValueOnce({
      status: 'delete-failed',
      traceId: TRACE,
      location: WHERE,
    });
    render(picker(listed));
    const trigger = wideDeleteIn(1);
    fireEvent.click(trigger);
    await previewed();
    const confirmButton = within(deleteDialog()).getByRole('button', { name: 'Delete Project' });
    confirmButton.focus();

    fireEvent.click(confirmButton);
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(within(deleteDialog()).getByRole('alert').textContent).toContain(`Trace ID ${TRACE}`);
    // K-5: focus stays on Delete Project, the Retry. The overlay was not
    // re-registered on the failure, so A07 did not run mid-session.
    expect(document.activeElement).toBe(confirmButton);

    fireEvent.click(within(deleteDialog()).getByRole('button', { name: 'Cancel' }));
    expect(document.activeElement).toBe(trigger);
  });

  it('a Delete dialog opened after another returns focus to its own trigger, not the earlier one', () => {
    render(picker(listed));
    const first = wideDeleteIn(0);
    fireEvent.click(first);
    fireEvent.click(within(deleteDialog()).getByRole('button', { name: 'Cancel' }));
    expect(document.activeElement).toBe(first);

    const second = wideDeleteIn(2);
    fireEvent.click(second);
    fireEvent.click(within(deleteDialog()).getByRole('button', { name: 'Cancel' }));
    expect(document.activeElement).toBe(second);
  });

  it('a drawer whose trigger was removed does not restore focus to it (U5 item 5 fallback instead)', async () => {
    const pending = pendingDelete();
    deleteAction.mockReturnValueOnce(pending.promise);
    const { rerender } = render(picker(listed));
    fireEvent.click(wideDeleteIn(0));
    await previewed();
    fireEvent.click(screen.getByRole('button', { name: 'Delete Project' }));
    fireEvent.click(within(deleteDialog()).getByRole('button', { name: 'Cancel' }));

    const duplicateTrigger = duplicateIn(0);
    duplicateTrigger.focus();
    fireEvent.click(duplicateTrigger);
    const duplicate = screen.getByRole('dialog', { name: 'Duplicate' });
    expect(duplicate.contains(document.activeElement)).toBe(true);

    await act(async () => pending.resolve({ status: 'deleted' }));
    rerender(picker({ ...listed, projects: listed.projects.slice(1) }));
    expect(duplicateTrigger.isConnected).toBe(false);
    expect(duplicate.contains(document.activeElement)).toBe(true);

    fireEvent.click(within(duplicate).getByRole('button', { name: 'Cancel' }));
    expect(document.activeElement).not.toBe(duplicateTrigger);
    expect(document.activeElement).toBe(newProject());
  });

  /**
   * The adversarial case: a session has ended, a newer overlay is open, and
   * the ended one still calls back — a delayed close, a delayed confirm.
   * Its callbacks are the frame's own, kept from when it was open. The
   * newer overlay must not notice: not its surface, its focus, nor whose
   * trigger it returns focus to.
   */
  describe('a stale session cannot reach the overlay that followed it (DP-6)', () => {
    const duplicateAction = vi.mocked(duplicateProjectAction);
    afterEach(() => duplicateAction.mockReset());

    const surface = () =>
      document.querySelector<HTMLElement>('[role="dialog"], [role="alertdialog"]')!;
    const openers = {
      Create: newProject,
      "row 1's Duplicate": () => duplicateIn(0),
      "row 3's Duplicate": () => duplicateIn(2),
      "row 1's Delete": () => wideDeleteIn(0),
      "row 3's Delete": () => wideDeleteIn(2),
    } as const;
    type Opener = keyof typeof openers;

    /** Opens `first`, ends its session, opens `second`: the state each test attacks. */
    function followedBy(first: Opener, second: Opener) {
      render(picker(listed));
      const staleTrigger = openers[first]();
      fireEvent.click(staleTrigger);
      // Another control replaces an open drawer. The dialog has to be closed.
      if (first.endsWith('Delete')) {
        fireEvent.click(within(deleteDialog()).getByRole('button', { name: 'Cancel' }));
      }
      const trigger = openers[second]();
      fireEvent.click(trigger);

      expect(overlaySessions).toHaveLength(2);
      const [stale, open] = overlaySessions as [OverlaySession, OverlaySession];
      expect(surface().contains(document.activeElement)).toBe(true);
      return { stale, staleTrigger, open, trigger };
    }

    it.each<[Opener, Opener]>([
      ['Create', "row 3's Duplicate"],
      ['Create', "row 3's Delete"],
      ["row 1's Duplicate", 'Create'],
      ["row 1's Duplicate", "row 3's Duplicate"],
      ["row 1's Duplicate", "row 3's Delete"],
      ["row 1's Delete", 'Create'],
      ["row 1's Delete", "row 3's Duplicate"],
      ["row 1's Delete", "row 3's Delete"],
    ])('%s, then %s: the first one calling back late changes nothing', async (first, second) => {
      const { stale, staleTrigger, open, trigger } = followedBy(first, second);
      const openSurface = surface();
      const focused = document.activeElement;
      const focusTaken = vi.fn();
      document.addEventListener('focusin', focusTaken);

      await act(async () => {
        stale.close();
        stale.confirm?.();
        stale.close();
      });
      document.removeEventListener('focusin', focusTaken);

      // The newer overlay is the same one, still open, and kept its focus.
      expect(surface()).toBe(openSurface);
      expect(document.activeElement).toBe(focused);
      expect(focusTaken).not.toHaveBeenCalled();
      // A stale confirm deletes nothing: not its own Project, not the newer one's.
      expect(deleteAction).not.toHaveBeenCalled();

      // Each session still owns the control that opened it, and only that one.
      expect(open.triggerRef).not.toBe(stale.triggerRef);
      expect(stale.triggerRef?.current).toBe(staleTrigger);
      expect(open.triggerRef?.current).toBe(trigger);

      fireEvent.keyDown(document, { key: 'Escape' });
      expect(surface()).toBeNull();
      expect(document.activeElement).toBe(trigger);
    });

    it('a Duplicate that finishes after Delete replaced its drawer leaves the dialog alone', async () => {
      let finish!: (result: DuplicateProjectResult) => void;
      duplicateAction.mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));
      render(picker(listed));
      fireEvent.click(duplicateIn(0));
      fireEvent.click(screen.getByRole('button', { name: 'Duplicate Project' }));
      const trigger = wideDeleteIn(2);
      fireEvent.click(trigger);
      const dialog = deleteDialog();
      expect(document.activeElement).toBe(dialog);

      await act(async () =>
        finish({
          status: 'duplicated',
          project: {
            id: 'id-4',
            name: 'ArSL Copy',
            schemaVersion: 1,
            state: 'Created',
            createdAt: '2026-09-29T08:00:00.000Z',
            updatedAt: '2026-09-29T08:00:00.000Z',
            tags: [],
          },
        }),
      );

      // Its own late work still happens: the list re-scans to show the copy.
      expect(refresh).toHaveBeenCalledTimes(1);
      expect(deleteDialog()).toBe(dialog);
      expect(document.activeElement).toBe(dialog);
      fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
      expect(document.activeElement).toBe(trigger);
    });
  });
});
