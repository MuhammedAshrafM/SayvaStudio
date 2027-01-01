import type { ComponentProps, ReactNode } from 'react';
import { act } from '@testing-library/react';
import { vi } from 'vitest';

/** For this folder's tests only: the two things that jsdom doesn't have. */

/** Where a click on a link went, unless the page kept the author here. */
export const follow = vi.fn<(href: string) => void>();

type LinkProps = ComponentProps<'a'> & {
  href: string;
  prefetch?: boolean;
  onNavigate?: (event: { preventDefault: () => void }) => void;
  children: ReactNode;
};

/** `next/link`. On a plain click it asks `onNavigate`, then navigates. */
export default function Link({ href, prefetch, onNavigate, children, ...rest }: LinkProps) {
  return (
    <a
      {...rest}
      href={href}
      data-prefetch={String(prefetch)}
      onClick={(event) => {
        event.preventDefault();
        let isStopped = false;
        onNavigate?.({ preventDefault: () => (isStopped = true) });
        if (!isStopped) follow(href);
      }}
    >
      {children}
    </a>
  );
}

/** A window that starts wide. The answer makes it narrow, or wide again. */
export function stubWindowWidth(): (isWide: boolean) => void {
  let matches = true;
  const listeners = new Set<() => void>();
  vi.stubGlobal('matchMedia', () => ({
    get matches() {
      return matches;
    },
    addEventListener: (_: string, listener: () => void) => listeners.add(listener),
    removeEventListener: (_: string, listener: () => void) => listeners.delete(listener),
  }));
  return (isWide) => {
    matches = isWide;
    act(() => listeners.forEach((listener) => listener()));
  };
}
