import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { composeStories } from '@storybook/react-vite';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe } from '@sayva/vitest-config/axe';
import { SyStateBlock } from './state-block.js';
import { STATE_BLOCK_SIZES, STATE_BLOCK_STATES } from './state-block.variants.js';
import * as stories from './state-block.stories.js';

const composed = composeStories(stories);

/** Minimal, valid props for each of the six states. */
function propsFor(state: (typeof STATE_BLOCK_STATES)[number]) {
  if (state === 'loading') return { state, label: 'Loading signs' } as const;
  if (state === 'error') {
    return {
      state,
      heading: 'Could not load signs',
      traceId: 'a41f-9c02-77be',
      action: { label: 'Retry', onAction: () => {} },
    } as const;
  }
  return { state, heading: `Heading for ${state}` } as const;
}

describe('SyStateBlock — covers every state and size', () => {
  it('declares exactly the six contracted states', () => {
    expect([...STATE_BLOCK_STATES]).toEqual([
      'first-run',
      'filtered-empty',
      'loading',
      'error',
      'no-permission',
      'offline',
    ]);
  });

  it('declares exactly the three contracted sizes', () => {
    expect([...STATE_BLOCK_SIZES]).toEqual(['pane', 'panel', 'inline']);
  });

  it.each(STATE_BLOCK_STATES)('renders %s as a live region', (state) => {
    render(<SyStateBlock {...propsFor(state)} />);
    const expectedRole = state === 'error' ? 'alert' : 'status';
    expect(screen.getByRole(expectedRole)).toBeTruthy();
  });

  it.each(STATE_BLOCK_SIZES)('renders at size %s', (size) => {
    render(<SyStateBlock {...propsFor('first-run')} size={size} />);
    expect(screen.getByRole('status')).toBeTruthy();
  });
});

describe('SyStateBlock — announcement semantics', () => {
  it('announces an error assertively', () => {
    render(<SyStateBlock {...propsFor('error')} />);
    // role=alert carries an implicit assertive live region.
    expect(screen.getByRole('alert')).toBeTruthy();
    expect(screen.queryByRole('status')).toBeNull();
  });

  it.each(['first-run', 'filtered-empty'] as const)('announces %s politely', (state) => {
    render(<SyStateBlock {...propsFor(state)} />);
    // role=status carries an implicit polite live region.
    expect(screen.getByRole('status')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it.each(['loading', 'no-permission', 'offline'] as const)(
    'announces %s politely, since only errors interrupt',
    (state) => {
      render(<SyStateBlock {...propsFor(state)} />);
      expect(screen.getByRole('status')).toBeTruthy();
      expect(screen.queryByRole('alert')).toBeNull();
    },
  );
});

describe('SyStateBlock — the heading is real', () => {
  it('renders a heading element, not styled text', () => {
    render(<SyStateBlock {...propsFor('first-run')} />);
    expect(screen.getByRole('heading', { name: 'Heading for first-run' })).toBeTruthy();
  });

  it('names the region from its heading', () => {
    render(<SyStateBlock state="offline" heading="You are offline" />);
    expect(screen.getByRole('status', { name: 'You are offline' })).toBeTruthy();
  });

  it('lets the caller set the level for where the block sits', () => {
    render(<SyStateBlock {...propsFor('first-run')} headingLevel={3} />);
    expect(screen.getByRole('heading', { level: 3 })).toBeTruthy();
  });

  it('names a loading region from its label, since a skeleton has no heading', () => {
    render(<SyStateBlock state="loading" label="Loading signs" />);
    expect(screen.getByRole('status', { name: 'Loading signs' })).toBeTruthy();
    expect(screen.queryByRole('heading')).toBeNull();
  });
});

describe('SyStateBlock — no decorative illustration', () => {
  it.each(STATE_BLOCK_STATES)('renders no image or graphic for %s', (state) => {
    const { container } = render(<SyStateBlock {...propsFor(state)} />);
    expect(container.querySelectorAll('img, svg, picture, figure')).toHaveLength(0);
  });
});

describe('SyStateBlock — nothing is communicated by colour alone', () => {
  it('states the failure in text, not only in tone', () => {
    render(<SyStateBlock {...propsFor('error')} />);
    expect(screen.getByRole('heading', { name: 'Could not load signs' })).toBeTruthy();
    // AC14: an error without a trace ID fails. It is text on screen.
    expect(screen.getByText(/a41f-9c02-77be/)).toBeTruthy();
  });

  /**
   * The tone is not the only signal — the heading text and the trace ID above
   * carry the failure on their own — but it is a specified one, and for four
   * slices it was declared in the variants file and never painted: cva emitted
   * the base `text-text-primary` alongside the error variant's
   * `text-status-danger-fg`, and stylesheet order picked the base.
   */
  it('paints the error heading in the danger tone rather than the base colour', () => {
    const { container } = render(<SyStateBlock {...propsFor('error')} />);
    const classes = container.querySelector('h2')!.className.split(/\s+/);

    expect(classes).toContain('text-status-danger-fg');
    // The losing half of the collision must be gone, not merely outranked.
    expect(classes).not.toContain('text-text-primary');
  });

  it('leaves every other state on the base heading colour', () => {
    const { container } = render(<SyStateBlock {...propsFor('offline')} />);
    const classes = container.querySelector('h2')!.className.split(/\s+/);

    expect(classes).toContain('text-text-primary');
    expect(classes).not.toContain('text-status-danger-fg');
  });

  it.each(STATE_BLOCK_STATES)('gives %s readable text content, not just a class', (state) => {
    const { container } = render(<SyStateBlock {...propsFor(state)} />);
    const accessible =
      container.textContent?.trim() ?? screen.getByRole('status').getAttribute('aria-label') ?? '';
    const named = accessible.length > 0 || Boolean(screen.queryByRole('status', { name: /\S/ }));
    expect(named).toBe(true);
  });
});

describe('SyStateBlock — the next action', () => {
  it('is reachable by keyboard and activates', async () => {
    const user = userEvent.setup();
    const onAction = vi.fn();
    render(
      <SyStateBlock
        state="filtered-empty"
        heading="No signs match these filters"
        action={{ label: 'Clear filters', onAction }}
      />,
    );

    await user.tab();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Clear filters' }));
    await user.keyboard('{Enter}');
    expect(onAction).toHaveBeenCalledTimes(1);
  });

  it('does not take focus when the state was already there on arrival', () => {
    render(
      <SyStateBlock
        state="filtered-empty"
        heading="No signs match these filters"
        action={{ label: 'Clear filters', onAction: () => {} }}
      />,
    );
    expect(document.activeElement).toBe(document.body);
  });

  it('takes focus when the user caused the state', () => {
    render(
      <SyStateBlock
        state="filtered-empty"
        heading="No signs match these filters"
        userInitiated
        action={{ label: 'Clear filters', onAction: () => {} }}
      />,
    );
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Clear filters' }));
  });

  it('takes focus when a user action turns an existing block into a caused one', async () => {
    const user = userEvent.setup();

    function Harness() {
      const [caused, setCaused] = useState(false);
      return (
        <>
          <button type="button" onClick={() => setCaused(true)}>
            Apply filter
          </button>
          <SyStateBlock
            state="filtered-empty"
            heading="No signs match these filters"
            userInitiated={caused}
            action={{ label: 'Clear filters', onAction: () => {} }}
          />
        </>
      );
    }

    render(<Harness />);
    await user.click(screen.getByRole('button', { name: 'Apply filter' }));
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Clear filters' }));
  });

  it('renders no action when the state has no next step', () => {
    render(<SyStateBlock state="no-permission" heading="You cannot view this vocabulary" />);
    expect(screen.queryByRole('button')).toBeNull();
  });
});

/**
 * An error is announced by its action or as an alert, never both. NVDA mostly
 * skips an alert that focus is already inside, so an error that hands its
 * action focus was heard as "Retry, button" alone; described and still an
 * alert, it was sometimes heard three times. These assert what the browser
 * exposes. What a screen reader says with it is a screen-reader pass's to
 * establish, not theirs.
 */
describe('SyStateBlock — an error that takes focus is announced by its action', () => {
  const failure = {
    state: 'error',
    heading: 'Could not load signs',
    description: 'The request failed.',
    traceId: 'a41f-9c02-77be',
    action: { label: 'Retry', onAction: () => {} },
  } as const;
  const WHOLE_ERROR = 'Could not load signs The request failed. Trace ID a41f-9c02-77be';
  const retry = () => screen.getByRole('button', { name: 'Retry' });

  it.each(STATE_BLOCK_SIZES)('with its heading, line and trace ID, in that order (%s)', (size) => {
    render(<SyStateBlock {...failure} size={size} userInitiated />);

    expect(document.activeElement).toBe(retry());
    expect(screen.getByRole('button', { name: 'Retry', description: WHOLE_ERROR })).toBeTruthy();
  });

  it('points only at text that is there when the error has no line', () => {
    render(<SyStateBlock {...failure} description={undefined} userInitiated />);

    const ids = retry().getAttribute('aria-describedby')!.split(' ');
    expect(ids.map((id) => document.getElementById(id)?.textContent)).toEqual([
      'Could not load signs',
      'Trace ID a41f-9c02-77be',
    ]);
  });

  it('is not a live region as well, which would say it again', () => {
    const { container } = render(<SyStateBlock {...failure} userInitiated />);
    const block = container.firstElementChild!;

    expect(block.contains(retry())).toBe(true);
    expect(container.querySelector('[role], [aria-live]')).toBeNull();
    // ARIA forbids naming an element that has no role.
    expect(block.hasAttribute('aria-labelledby')).toBe(false);
    expect(screen.getByRole('heading', { name: 'Could not load signs' })).toBeTruthy();
  });

  it('is the alert, and leaves the action undescribed, when it takes no focus', () => {
    render(<SyStateBlock {...failure} />);

    expect(document.activeElement).toBe(document.body);
    const alert = screen.getByRole('alert', { name: 'Could not load signs' });
    expect(alert.contains(retry())).toBe(true);
    expect(retry().hasAttribute('aria-describedby')).toBe(false);
  });

  it('adds no description to an error already shown, which would be read out again', () => {
    const { rerender } = render(<SyStateBlock {...failure} />);
    const alert = screen.getByRole('alert');
    // What a caller does when the author presses this error's own Retry.
    rerender(<SyStateBlock {...failure} userInitiated />);

    expect(document.activeElement).toBe(retry());
    expect(retry().hasAttribute('aria-describedby')).toBe(false);
    expect(screen.getByRole('alert')).toBe(alert);
  });

  it('keeps the description for as long as the error is shown', () => {
    const { rerender } = render(<SyStateBlock {...failure} userInitiated />);
    // Another failure becomes the one the author caused.
    rerender(<SyStateBlock {...failure} userInitiated={false} />);

    expect(screen.getByRole('button', { name: 'Retry', description: WHOLE_ERROR })).toBeTruthy();
    // Becoming an alert now would announce an error the author has heard.
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('describes the next occurrence with its own trace ID', () => {
    const { rerender } = render(<SyStateBlock key="1" {...failure} />);
    rerender(<SyStateBlock key="2" {...failure} traceId="b7d0-1e55-20ac" userInitiated />);

    expect(
      screen.getByRole('button', {
        name: 'Retry',
        description: 'Could not load signs The request failed. Trace ID b7d0-1e55-20ac',
      }),
    ).toBeTruthy();
  });

  it.each(STATE_BLOCK_STATES.filter((state) => state !== 'error' && state !== 'loading'))(
    'changes nothing for %s: still a polite region, its action undescribed',
    (state) => {
      render(
        <SyStateBlock
          state={state}
          heading="Heading"
          description="Line"
          userInitiated
          action={{ label: 'Next', onAction: () => {} }}
        />,
      );
      const action = screen.getByRole('button', { name: 'Next' });
      expect(document.activeElement).toBe(action);
      expect(action.hasAttribute('aria-describedby')).toBe(false);
      expect(screen.getByRole('status', { name: 'Heading' })).toBeTruthy();
    },
  );
});

describe('SyStateBlock — every story passes axe', () => {
  const entries = Object.entries(composed);

  it('has a story for every state and every size', () => {
    const argsText = JSON.stringify(
      Object.values(stories).map((story) =>
        typeof story === 'object' && story !== null && 'args' in story ? story.args : null,
      ),
    );
    for (const state of STATE_BLOCK_STATES) {
      expect(argsText, `no story covers state ${state}`).toContain(`"${state}"`);
    }
    for (const size of STATE_BLOCK_SIZES) {
      expect(argsText, `no story covers size ${size}`).toContain(`"${size}"`);
    }
  });

  it.each(entries.map(([name]) => name))('%s', async (name) => {
    const Story = composed[name as keyof typeof composed];
    const { container } = render(<Story />);
    expect(await axe(container)).toHaveNoViolations();
  });
});
