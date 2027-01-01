import { describe, expect, it } from 'vitest';
import { CREATING_IS_OFF, whyUnavailable } from './workspace-unavailable-copy';

/** The approved words, as a person reads them. The folder is told by its own name. */
describe('why the projects folder can’t be used', () => {
  it.each([
    ['in-use', 'Another Studio is already using projects. Close it, then retry.'],
    [
      'unsupported-place',
      'Studio can’t work safely in projects. Choose a folder on a local drive of this computer.',
    ],
    [
      'synced',
      'Studio can’t safely use projects because it’s synced. Choose a local folder that isn’t synced.',
    ],
    [
      'replaced',
      'projects was moved or replaced while Studio was using it. Retry, and restart Studio if this stays.',
    ],
  ] as const)('%s', (reason, words) => {
    const result = { status: 'unavailable', reason, traceId: 't-1', location: 'projects' } as const;
    expect(whyUnavailable(result)).toBe(words);
  });
});

it('says why nothing can be created without the Windows component', () => {
  expect(CREATING_IS_OFF).toBe(
    'Creating projects and languages is turned off because Studio’s required Windows component couldn’t start.',
  );
});
