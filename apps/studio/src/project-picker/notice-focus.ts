/**
 * Where focus goes when a notice goes away — the approved recovery design
 * (P9c). Notices are found by the key in their `data-notice`.
 */

const notices = () => [...document.querySelectorAll<HTMLElement>('[data-notice]')];

/** The notice below this one, so that it can be found once this one is gone. */
export function noticeAfter(key: string): string | null {
  const shown = notices();
  const index = shown.findIndex((notice) => notice.dataset.notice === key);
  return index < 0 ? null : (shown[index + 1]?.dataset.notice ?? null);
}

/** That notice's first button; or else the section, the dismissed notices, or the page. */
export function focusNotice(key: string | null): void {
  const notice = notices().find((shown) => shown.dataset.notice === key);
  const targets = [
    ...(notice?.querySelectorAll<HTMLElement>('button:not(:disabled)') ?? []),
    ...document.querySelectorAll<HTMLElement>('[data-notices-heading]'),
    ...document.querySelectorAll<HTMLElement>('[data-dismissed-notices]'),
    ...document.querySelectorAll<HTMLElement>('main h1'),
  ];
  // A control that is hidden at this width takes no focus, and the next one is tried.
  targets.some((target) => {
    target.focus();
    return document.activeElement === target;
  });
}

/** Focus is on nothing: what had it has left the document, or was hidden. */
export const isFocusLost = (active: Element | null) =>
  !active || active === document.body || active === document.documentElement || !active.isConnected;
