import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { useUnsavedChangesWarning } from './use-unsaved-changes-warning';

function Editor({ changed }: { changed: boolean }) {
  useUnsavedChangesWarning(changed);
  return null;
}

/** Whether leaving now makes the browser ask. */
function asks(): boolean {
  const leaving = new Event('beforeunload', { cancelable: true });
  window.dispatchEvent(leaving);
  return leaving.defaultPrevented;
}

describe('leaving with unsaved changes — P17b', () => {
  it('asks only while there are some', () => {
    const { rerender } = render(<Editor changed={false} />);
    expect(asks()).toBe(false);
    rerender(<Editor changed />);
    expect(asks()).toBe(true);
    rerender(<Editor changed={false} />);
    expect(asks()).toBe(false);
  });

  it('stops asking once the editor is gone', () => {
    const { unmount } = render(<Editor changed />);
    unmount();
    expect(asks()).toBe(false);
  });
});
