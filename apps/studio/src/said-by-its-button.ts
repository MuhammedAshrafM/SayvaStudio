import { within } from '@testing-library/react';
import { expect } from 'vitest';

const textOf = (element: Element | null) => element?.textContent ?? '';

/**
 * For tests only. Finds the error whose button has the focus, and makes sure that
 * it is announced exactly once: by that button, which is described by everything
 * the error says, and not as an alert as well.
 *
 * docs/planning/error-announcement-closure.md
 */
export function errorSaidByItsButton(scope: HTMLElement = document.body): HTMLElement {
  const button = document.activeElement!;
  expect(button.tagName).toBe('BUTTON');
  expect(scope.contains(button)).toBe(true);
  const error = button.parentElement!;

  const describedBy = button.getAttribute('aria-describedby') ?? '';
  const said = describedBy.split(' ').map((id) => textOf(document.getElementById(id)));
  const shown = [...error.children].filter((child) => child !== button).map(textOf);
  expect(said).toEqual(shown);
  expect(within(scope).queryByRole('alert')).toBeNull();
  return error;
}
