import { describe, expect, it } from 'vitest';
import { timeInWords } from './time-in-words.js';

/** Noon, by this computer's own calendar, so that the test is right in every time zone. */
const NOW = new Date(2026, 11, 28, 12);
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const before = (ms: number) => timeInWords(new Date(NOW.getTime() - ms), NOW);

describe('timeInWords', () => {
  it.each([
    ['the same moment', 0, 'just now'],
    ['under a minute', MINUTE - 1, 'just now'],
    ['a minute', MINUTE, '1 minute ago'],
    ['under an hour', HOUR - 1, '59 minutes ago'],
    ['an hour', HOUR, '1 hour ago'],
    ['under a day, though the date has changed', 24 * HOUR - 1, '23 hours ago'],
    ['a day', 24 * HOUR, 'yesterday'],
  ])('%s', (_name, elapsed, says) => {
    expect(before(elapsed)).toBe(says);
  });

  it('counts days by the calendar, not in blocks of 24 hours', () => {
    expect(timeInWords(new Date(2026, 11, 27, 0, 30), NOW)).toBe('yesterday');
    expect(timeInWords(new Date(2026, 11, 26, 23, 30), NOW)).toBe('2 days ago');
  });

  it('gives the date from a week on', () => {
    expect(timeInWords(new Date(2026, 11, 22, 8), NOW)).toBe('6 days ago');
    expect(timeInWords(new Date(2026, 11, 21, 13), NOW)).toBe('Dec 21, 2026');
    expect(timeInWords(new Date(2026, 10, 30, 8), NOW)).toBe('Nov 30, 2026');
  });

  it('takes a time from a clock that runs ahead as now', () => {
    expect(timeInWords(new Date(NOW.getTime() + HOUR), NOW)).toBe('just now');
  });
});
