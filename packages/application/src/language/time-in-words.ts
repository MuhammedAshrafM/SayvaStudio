/**
 * When something happened, as the languages area says it — the approved design
 * (P9b): "5 minutes ago", "2 hours ago", "yesterday", "3 days ago", and after a
 * week the date, "Nov 30, 2026".
 *
 * Made here, like the Picker's `updatedAgo`, so that a page shows one time that
 * never ticks (AD-07). Days are counted by the calendar of the computer that
 * Studio runs on. A time later than `now`, from a clock that runs ahead, is now.
 */

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const DAYS_IN_WORDS = 7;

const words = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
const date = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium' });

export function timeInWords(then: Date, now: Date): string {
  const elapsed = Math.max(0, now.getTime() - then.getTime());
  if (elapsed < MINUTE) return 'just now';
  if (elapsed < HOUR) return words.format(-Math.floor(elapsed / MINUTE), 'minute');
  if (elapsed < DAY) return words.format(-Math.floor(elapsed / HOUR), 'hour');
  const days = calendarDay(now) - calendarDay(then);
  return days < DAYS_IN_WORDS ? words.format(-days, 'day') : date.format(then);
}

const calendarDay = (time: Date) =>
  Date.UTC(time.getFullYear(), time.getMonth(), time.getDate()) / DAY;
