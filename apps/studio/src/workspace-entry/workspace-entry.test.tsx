import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { axe } from '@sayva/vitest-config/axe';
import { clearOpenArrival, isOpenArrival, markOpenArrival } from './open-arrival.js';
import { WorkspaceEntry, WorkspaceEntryLoading } from './workspace-entry.js';
import type { LanguagesSummary, WorkspaceResult } from './workspace-entry-copy.js';
import { errorSaidByItsButton } from '../said-by-its-button';

/**
 * The Workspace Entry, tested against its canonical design (Screens §04.1)
 * and the frozen `SyStateBlock` contract it renders through.
 *
 * The App Router is the one thing jsdom cannot provide, so its two hooks are
 * stand-ins: `useRouter` records Retry's `router.refresh()` — "re-runs the
 * resolution" on a per-request page — and `useParams` supplies the route's
 * ProjectId, as `/workspace/{projectId}` would.
 */

const { refresh, route } = vi.hoisted(() => ({
  refresh: vi.fn(),
  route: { projectId: '3f2504e0-4f89-41d3-9a0c-0305e82c3301' },
}));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh }),
  useParams: () => route,
}));

afterEach(() => {
  refresh.mockClear();
  clearOpenArrival();
});

const PROJECT_ID = '3f2504e0-4f89-41d3-9a0c-0305e82c3301';
const WHERE = `${PROJECT_ID}.sayva`;
const TRACE = '9b2c1e7a-5d3f-4a8e-9c61-0f4e2d7b8a13';
const ANOTHER_TRACE = '1d6f3b2a-7c4e-4f9a-8b5d-2e0c9a7f6b31';

const opened: WorkspaceResult = {
  status: 'opened',
  project: {
    id: PROJECT_ID,
    name: 'ArSL Curriculum',
    schemaVersion: 1,
    state: 'Created',
    createdAt: '2026-09-11T10:00:00.000Z',
    updatedAt: '2026-10-11T10:00:00.000Z',
    tags: ['pilot'],
  },
  languages: { status: 'counted', count: 0 },
};
const withLanguages = (languages: LanguagesSummary): WorkspaceResult => ({ ...opened, languages });
const cantRead = (traceId = TRACE): WorkspaceResult => ({
  status: 'cant-read',
  traceId,
  location: WHERE,
});

/**
 * Every element a Tab key could reach. `tabindex="-1"` is focusable from
 * script only — the h1's arrival target (WE-A3) — and is not a Tab stop.
 */
const tabStops = (container: HTMLElement) =>
  container.querySelectorAll(
    'a[href], button, input, select, textarea, [tabindex]:not([tabindex="-1"])',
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

/**
 * The page's one main landmark, which must have no accessible name: focus
 * arrives inside it, and a screen reader says a named landmark's name before
 * what is focused, so a name taken from the heading is the heading said twice.
 */
const expectOneUnnamedMain = () => {
  const mains = screen.getAllByRole('main');
  expect(mains).toHaveLength(1);
  expect(mains[0]?.tagName).toBe('MAIN');
  for (const attribute of ['aria-label', 'aria-labelledby', 'title']) {
    expect(mains[0]?.hasAttribute(attribute)).toBe(false);
  }
  return mains[0]!;
};

describe('resolved — the Project opened', () => {
  it('is one main landmark with no name of its own, holding the h1', () => {
    render(<WorkspaceEntry result={opened} />);
    const main = expectOneUnnamedMain();
    expect(within(main).getByRole('heading', { level: 1, name: 'ArSL Curriculum' })).toBeTruthy();
  });

  it('shows the name as the h1, then the zero-Language heading and line', () => {
    render(<WorkspaceEntry result={opened} />);
    const headings = screen.getAllByRole('heading');

    expect(headings.map((h) => [h.tagName, h.textContent])).toEqual([
      ['H1', 'ArSL Curriculum'],
      ['H2', 'No languages yet'],
    ]);
    expect(screen.getByText('This project is open and has no sign languages.').tagName).toBe('P');
  });

  it('uses the type tokens §04.1 names, and lets the name wrap rather than truncate', () => {
    render(<WorkspaceEntry result={opened} />);

    const name = screen.getByRole('heading', { level: 1 });
    expect(name.className.split(' ')).toEqual(['text-heading-lg', 'wrap-break-word']);
    expect(screen.getByRole('heading', { level: 2 }).className).toBe('text-heading-md');
    expect(screen.getByText(/has no sign languages/).className).toBe('text-body');
  });

  it('shows nothing else from the Project — no id, state, tags or dates', () => {
    const { container } = render(<WorkspaceEntry result={opened} />);
    expect(container.textContent).toBe(
      'ArSL CurriculumNo languages yetThis project is open and has no sign languages.Manage languages',
    );
  });

  it('has the Languages link as its only Tab stop, and moves no focus', () => {
    const { container } = render(<WorkspaceEntry result={opened} />);
    expect([...tabStops(container)].map((el) => el.textContent)).toEqual(['Manage languages']);
    expect(document.activeElement).toBe(document.body);
  });

  it('passes an accessibility check', async () => {
    const { container } = render(<WorkspaceEntry result={opened} />);
    expect(await axe(container)).toHaveNoViolations();
  });
});

describe('its Languages — ADR-004 WS-09', () => {
  const link = () => screen.getByRole('link');

  it('leads to where they are managed, and to nothing else', () => {
    render(<WorkspaceEntry result={opened} />);
    expect(link().textContent).toBe('Manage languages');
    expect(link().getAttribute('href')).toBe(`/workspace/${PROJECT_ID}/languages`);
  });

  it.each([
    [1, '1 language', 'This project is open and has 1 sign language.'],
    [12, '12 languages', 'This project is open and has 12 sign languages.'],
  ])('says that there are %i, and lists none', (count, heading, line) => {
    const { container } = render(
      <WorkspaceEntry result={withLanguages({ status: 'counted', count })} />,
    );
    expect(screen.getByRole('heading', { level: 2 }).textContent).toBe(heading);
    expect(screen.getByText(line)).toBeTruthy();
    expect(container.querySelectorAll('li')).toHaveLength(0);
  });

  describe('when one of them can’t be read (T4)', () => {
    const file = `${PROJECT_ID}/languages/x.json`;
    const unreadable = (traceId = TRACE) =>
      withLanguages({ status: 'cant-read', traceId, location: file });
    const retryButton = () => screen.getByRole('button', { name: 'Retry' });

    it('gives no number, and keeps the Project open with its link', () => {
      render(<WorkspaceEntry result={unreadable()} />);
      const error = screen.getByRole('alert');
      expect(within(error).getByRole('heading', { level: 2 }).textContent).toBe(
        'Can’t read the languages',
      );
      expect(error.textContent).toContain(`Studio couldn’t read ${file}.`);
      expect(error.textContent).toContain(`Trace ID ${TRACE}`);
      expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('ArSL Curriculum');
      expect(link()).toBeTruthy();
      expect(document.body.textContent).not.toMatch(/No languages|sign languages/);
    });

    it('takes no focus on arrival: the h1 has it', () => {
      markOpenArrival(PROJECT_ID);
      render(<WorkspaceEntry result={unreadable()} />);
      expect(document.activeElement).toBe(screen.getByRole('heading', { level: 1 }));
    });

    it('keeps focus on its own Retry while it reads, and again when that fails', () => {
      const { rerender } = render(<WorkspaceEntry result={unreadable()} />);
      retryButton().focus();
      fireEvent.click(retryButton());
      expect(refresh).toHaveBeenCalledTimes(1);
      expect(document.activeElement).toBe(retryButton());

      rerender(<WorkspaceEntry result={unreadable(ANOTHER_TRACE)} />);
      expect(document.activeElement).toBe(retryButton());
      expect(errorSaidByItsButton().textContent).toContain(ANOTHER_TRACE);
    });

    it('hands focus to the h1 when its Retry succeeds and takes the button with it', () => {
      const { rerender } = render(<WorkspaceEntry result={unreadable()} />);
      retryButton().focus();
      fireEvent.click(retryButton());
      rerender(<WorkspaceEntry result={withLanguages({ status: 'counted', count: 2 })} />);
      expect(document.activeElement).toBe(screen.getByRole('heading', { level: 1 }));
    });

    it('passes an accessibility check', async () => {
      const { container } = render(<WorkspaceEntry result={unreadable()} />);
      expect(await axe(container)).toHaveNoViolations();
    });
  });
});

describe('a Project that is partly deleted — ADR-006 WL-21', () => {
  const partly: WorkspaceResult = { status: 'unfinished-deletion', traceId: TRACE };

  it('isn’t opened, says why, and offers Retry and nothing else', () => {
    const { container } = render(<WorkspaceEntry result={partly} />);
    const main = expectOneUnnamedMain();
    expect(within(main).getByRole('heading').textContent).toBe('Can’t open the project');
    expect(main.textContent).toContain(
      'Part of this project is already deleted, so it can’t be opened. “Needs your attention” on the Projects page says what to do.',
    );
    expect(main.textContent).toContain(`Trace ID ${TRACE}`);
    expect([...tabStops(container)].map((el) => el.textContent)).toEqual(['Retry']);
  });
});

describe("can't read — a ProjectFileFailure", () => {
  it('is one main landmark with no name of its own, holding the error heading', () => {
    render(<WorkspaceEntry result={cantRead()} />);
    const main = expectOneUnnamedMain();
    expect(within(main).getByRole('heading', { name: 'Can’t open the project' })).toBeTruthy();
  });

  it("uses the fixed heading at SyStateBlock's default h2, and has no h1", () => {
    render(<WorkspaceEntry result={cantRead()} />);
    const headings = screen.getAllByRole('heading');

    expect(headings).toHaveLength(1);
    expect(headings[0]?.tagName).toBe('H2');
    expect(headings[0]?.textContent).toBe('Can’t open the project');
  });

  it('names the location in the approved line', () => {
    render(<WorkspaceEntry result={cantRead()} />);
    expect(screen.getByText(`Studio couldn’t read ${WHERE}.`)).toBeTruthy();
  });

  it("shows the trace ID through SyStateBlock's own label", () => {
    render(<WorkspaceEntry result={cantRead()} />);
    expect(screen.getByText(/^Trace ID/).textContent).toBe(`Trace ID ${TRACE}`);
  });

  it('is announced assertively', () => {
    render(<WorkspaceEntry result={cantRead()} />);
    expect(screen.getByRole('alert')).toBeTruthy();
  });

  it('offers Retry as its only Tab stop, and Retry re-runs the resolution', () => {
    const { container } = render(<WorkspaceEntry result={cantRead()} />);
    expect([...tabStops(container)].map((el) => el.textContent)).toEqual(['Retry']);

    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('gives Retry no loading state — a temporary boundary of this slice', () => {
    render(<WorkspaceEntry result={cantRead()} />);
    const retry = screen.getByRole('button', { name: 'Retry' });

    fireEvent.click(retry);
    expect(retry.getAttribute('aria-busy')).toBeNull();
  });

  it('does not take focus on a document load', () => {
    render(<WorkspaceEntry result={cantRead()} />);
    expect(document.activeElement).toBe(document.body);
  });

  it('hands focus to Retry when a failure comes back after the author retried', () => {
    const { rerender } = render(<WorkspaceEntry result={cantRead()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    (document.activeElement as HTMLElement | null)?.blur();

    // The refreshed route resolves again and fails again: a new occurrence.
    rerender(<WorkspaceEntry result={cantRead(ANOTHER_TRACE)} />);

    expect(screen.getByText(/^Trace ID/).textContent).toBe(`Trace ID ${ANOTHER_TRACE}`);
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Retry' }));
  });

  it('mounts each occurrence as a new block, so it is announced afresh', () => {
    const { rerender } = render(<WorkspaceEntry result={cantRead()} />);
    const first = screen.getByRole('alert');
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));

    rerender(<WorkspaceEntry result={cantRead(ANOTHER_TRACE)} />);

    expect(errorBlock()).not.toBe(first);
  });

  it('gives way to the resolved state when a Retry succeeds', () => {
    const { rerender } = render(<WorkspaceEntry result={cantRead()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));

    rerender(<WorkspaceEntry result={opened} />);

    expect(queryErrorBlock()).toBeNull();
    expect(screen.getByRole('heading', { level: 1, name: 'ArSL Curriculum' })).toBeTruthy();
  });

  it('passes an accessibility check', async () => {
    const { container } = render(<WorkspaceEntry result={cantRead()} />);
    expect(await axe(container)).toHaveNoViolations();
  });
});

describe('loading — the resolution pending', () => {
  it('is a busy main landmark holding SyStateBlock loading, named "Opening the project"', () => {
    render(<WorkspaceEntryLoading />);

    const main = screen.getByRole('main');
    expect(main.getAttribute('aria-busy')).toBe('true');
    expect(within(main).getByRole('status', { name: 'Opening the project' })).toBeTruthy();
  });

  it('is a skeleton hidden from assistive technology, not a spinner, and has no heading', () => {
    const { container } = render(<WorkspaceEntryLoading />);
    const region = screen.getByRole('status');

    expect(region.children).toHaveLength(1);
    expect(region.children[0]?.getAttribute('aria-hidden')).toBe('true');
    expect(screen.queryByRole('progressbar')).toBeNull();
    expect(screen.queryAllByRole('heading')).toHaveLength(0);
    expect(tabStops(container)).toHaveLength(0);
  });

  it('passes an accessibility check', async () => {
    const { container } = render(<WorkspaceEntryLoading />);
    expect(await axe(container)).toHaveNoViolations();
  });
});

describe('what this surface must not show — any state', () => {
  const states = [
    ['resolved', () => <WorkspaceEntry result={opened} />],
    ["can't read", () => <WorkspaceEntry result={cantRead()} />],
    ['loading', () => <WorkspaceEntryLoading />],
  ] as const;

  it.each(states)('has no way back to the Projects (%s)', (_label, ui) => {
    const { container } = render(ui());
    for (const link of container.querySelectorAll('a')) {
      expect(link.getAttribute('href')).toBe(`/workspace/${PROJECT_ID}/languages`);
    }
    expect(screen.queryByText(/\bback\b|\breturn\b|\ball projects\b/i)).toBeNull();
  });

  it.each(states)('has no shell furniture — one main and no other landmark (%s)', (_label, ui) => {
    render(ui());
    expect(screen.getAllByRole('main')).toHaveLength(1);
    for (const role of ['banner', 'navigation', 'complementary', 'contentinfo', 'search']) {
      expect(screen.queryAllByRole(role)).toHaveLength(0);
    }
  });
});

describe('focus on arrival — §04.1 focus table, WE-A3', () => {
  const OTHER_PROJECT = '7c9e6679-7425-40de-944b-e07fc1f90ae7';
  const h1 = () => screen.getByRole('heading', { level: 1 });
  const retryButton = () => screen.getByRole('button', { name: 'Retry' });

  it('arriving from Open: the h1 takes focus once the Project renders', () => {
    markOpenArrival(PROJECT_ID);
    render(<WorkspaceEntry result={opened} />);

    expect(document.activeElement).toBe(h1());
  });

  it('makes the h1 focusable from script without adding a Tab stop', () => {
    markOpenArrival(PROJECT_ID);
    const { container } = render(<WorkspaceEntry result={opened} />);

    expect(h1().getAttribute('tabindex')).toBe('-1');
    expect([...tabStops(container)]).not.toContain(h1());
  });

  it('consumes the mark once: a later arrival at the same Project moves no focus', () => {
    markOpenArrival(PROJECT_ID);
    const first = render(<WorkspaceEntry result={opened} />);
    expect(isOpenArrival(PROJECT_ID)).toBe(false);
    first.unmount();

    // A Back or Forward navigation remounts the surface with no new mark.
    render(<WorkspaceEntry result={opened} />);
    expect(document.activeElement).toBe(document.body);
  });

  it('a direct URL or history arrival, with no mark, moves no focus', () => {
    render(<WorkspaceEntry result={opened} />);
    expect(document.activeElement).toBe(document.body);
  });

  it('a mark for another Project neither moves focus nor is consumed', () => {
    markOpenArrival(OTHER_PROJECT);
    render(<WorkspaceEntry result={opened} />);

    expect(document.activeElement).toBe(document.body);
    expect(isOpenArrival(OTHER_PROJECT)).toBe(true);
  });

  it("arriving from Open into can't read hands Retry focus — Open caused the state", () => {
    markOpenArrival(PROJECT_ID);
    render(<WorkspaceEntry result={cantRead()} />);

    expect(document.activeElement).toBe(retryButton());
    expect(isOpenArrival(PROJECT_ID)).toBe(false);
  });

  it("can't read after Open describes Retry by what failed, where, and the trace ID", async () => {
    markOpenArrival(PROJECT_ID);
    const { container } = render(<WorkspaceEntry result={cantRead()} />);

    expect(
      screen.getByRole('button', {
        name: 'Retry',
        description: `Can’t open the project Studio couldn’t read ${WHERE}. Trace ID ${TRACE}`,
      }),
    ).toBe(document.activeElement);
    // Said once, by Retry: not an alert as well.
    expect(screen.queryByRole('alert')).toBeNull();
    expect(await axe(container)).toHaveNoViolations();
  });

  it('describes Retry only once a failure comes back: on a direct load the error is page content', () => {
    const { rerender } = render(<WorkspaceEntry result={cantRead()} />);
    expect(retryButton().hasAttribute('aria-describedby')).toBe(false);

    fireEvent.click(retryButton());
    expect(retryButton().hasAttribute('aria-describedby')).toBe(false);
    expect(screen.getByRole('alert')).toBeTruthy();

    rerender(<WorkspaceEntry result={cantRead(ANOTHER_TRACE)} />);
    expect(
      screen.getByRole('button', {
        name: 'Retry',
        description: `Can’t open the project Studio couldn’t read ${WHERE}. Trace ID ${ANOTHER_TRACE}`,
      }),
    ).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it("can't read on a direct load still leaves focus alone", () => {
    render(<WorkspaceEntry result={cantRead()} />);
    expect(document.activeElement).toBe(document.body);
  });

  it('a Retry that succeeds hands the h1 focus', () => {
    const { rerender } = render(<WorkspaceEntry result={cantRead()} />);
    fireEvent.click(retryButton());

    rerender(<WorkspaceEntry result={opened} />);

    expect(document.activeElement).toBe(h1());
  });

  // Only an ancestor's name is spoken on the way to what is focused, so every
  // one is checked, not only the landmark.
  it.each([
    ['resolved', opened, 'ArSL Curriculum'],
    ["can't read", cantRead(), 'Can’t open the project'],
  ] as const)('puts the heading in no name around what takes focus (%s)', (_l, result, heading) => {
    markOpenArrival(PROJECT_ID);
    render(<WorkspaceEntry result={result} />);
    expectOneUnnamedMain();

    const focused = document.activeElement!;
    expect(focused).not.toBe(document.body);
    expect(screen.getAllByText(heading)).toHaveLength(1);
    for (let el = focused.parentElement; el; el = el.parentElement) {
      expect(el.hasAttribute('aria-label')).toBe(false);
      expect(el.hasAttribute('aria-labelledby')).toBe(false);
    }
  });

  it('a Retry that fails again keeps the existing behaviour: Retry takes focus', () => {
    markOpenArrival(PROJECT_ID);
    const { rerender } = render(<WorkspaceEntry result={cantRead()} />);
    fireEvent.click(retryButton());
    (document.activeElement as HTMLElement | null)?.blur();

    rerender(<WorkspaceEntry result={cantRead(ANOTHER_TRACE)} />);

    expect(document.activeElement).toBe(retryButton());
    expect(screen.getByText(/^Trace ID/).textContent).toBe(`Trace ID ${ANOTHER_TRACE}`);
  });

  it('does not take focus back when the resolved state re-renders', () => {
    markOpenArrival(PROJECT_ID);
    const { rerender } = render(<WorkspaceEntry result={opened} />);
    h1().blur();

    rerender(<WorkspaceEntry result={{ ...opened }} />);

    expect(document.activeElement).toBe(document.body);
  });

  it('reads the mark for the route it is on', () => {
    markOpenArrival(OTHER_PROJECT);
    route.projectId = OTHER_PROJECT;
    try {
      render(<WorkspaceEntry result={opened} />);
      expect(document.activeElement).toBe(h1());
    } finally {
      route.projectId = PROJECT_ID;
    }
  });

  it('passes an accessibility check with the h1 focused', async () => {
    markOpenArrival(PROJECT_ID);
    const { container } = render(<WorkspaceEntry result={opened} />);
    expect(await axe(container)).toHaveNoViolations();
  });
});

describe('a folder Studio can’t use — ADR-005 OP-12', () => {
  const unavailable: WorkspaceResult = {
    status: 'unavailable',
    reason: 'in-use',
    traceId: TRACE,
    location: 'projects',
  };

  it('is its own state: the folder’s heading and reason, not the Project’s', () => {
    render(<WorkspaceEntry result={unavailable} />);
    const main = expectOneUnnamedMain();
    expect(within(main).getByRole('heading', { level: 2 }).textContent).toBe(
      'Studio can’t use this folder',
    );
    expect(
      within(main).getByText('Another Studio is already using projects. Close it, then retry.'),
    ).toBeTruthy();
    expect(main.textContent).toContain(`Trace ID ${TRACE}`);
    expect(main.textContent).not.toContain('Can’t open the project');
  });

  it('offers Retry and nothing else — no way back to Projects (WS-05)', () => {
    const { container } = render(<WorkspaceEntry result={unavailable} />);
    expect(tabStops(container)).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('passes an accessibility check', async () => {
    const { container } = render(<WorkspaceEntry result={unavailable} />);
    expect(await axe(container)).toHaveNoViolations();
  });
});
