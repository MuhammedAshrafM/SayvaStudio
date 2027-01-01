import { describe, expect, it } from 'vitest';
import { WorkspaceUnavailable } from '@sayva/domain';
import { createWorkspaceQueue } from './workspace-queue.js';

const owned = { assertStillOwned: () => Promise.resolve() };
const soon = () => new Promise((resolve) => setTimeout(resolve, 2));

describe('the workspace queue — ADR-006 WL-05', () => {
  it('runs one turn at a time, in the order they were asked for', async () => {
    const queue = createWorkspaceQueue(owned);
    const events: string[] = [];
    await Promise.all(
      ['a', 'b', 'c'].map((name) =>
        queue.run(async () => {
          events.push(`${name} starts`);
          await soon();
          events.push(`${name} ends`);
        }),
      ),
    );
    expect(events).toEqual(['a starts', 'a ends', 'b starts', 'b ends', 'c starts', 'c ends']);
  });

  it('is released by a turn that fails, and passes its failure on', async () => {
    const queue = createWorkspaceQueue(owned);
    const failed = queue.run(async () => {
      await soon();
      throw new Error('bug');
    });
    const threw = queue.run(() => {
      throw new Error('at once');
    });
    const next = queue.run(() => Promise.resolve('ran'));
    await expect(failed).rejects.toThrow('bug');
    await expect(threw).rejects.toThrow('at once');
    await expect(next).resolves.toBe('ran');
  });

  it('checks ownership at the start of each turn, not when it was asked for', async () => {
    let lost = false;
    const queue = createWorkspaceQueue({
      assertStillOwned: () =>
        lost ? Promise.reject(new WorkspaceUnavailable('replaced', '/w')) : Promise.resolve(),
    });
    let ran = false;
    const first = queue.run(async () => {
      lost = true;
    });
    const second = queue.run(async () => {
      ran = true;
    });
    await first;
    await expect(second).rejects.toBeInstanceOf(WorkspaceUnavailable);
    expect(ran).toBe(false);
  });
});
