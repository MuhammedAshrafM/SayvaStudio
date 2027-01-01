import { describe, expect, it } from 'vitest';
import { DomainError, localizedText, textIn, toLocaleCode } from '../index.js';

const entry = (locale: string, text: string) => ({ locale: toLocaleCode(locale), text });
const base = entry('en-US', 'Greetings');

describe('LocalizedText — Domain Model §4', () => {
  it('needs only its base text', () => {
    expect(localizedText(base)).toEqual({ base, others: [] });
  });

  it('gives each locale its own text', () => {
    const text = localizedText(base, [entry('ar', 'تحيات'), entry('es', 'Saludos')]);
    expect(textIn(text, toLocaleCode('ar'))).toBe('تحيات');
    expect(textIn(text, toLocaleCode('EN-us'))).toBe('Greetings');
  });

  it('falls back to the base text, and to nothing else', () => {
    const text = localizedText(base, [entry('es', 'Saludos')]);
    expect(textIn(text, toLocaleCode('fr'))).toBe('Greetings');
    // `es-419` isn't `es`. The rule names one fallback.
    expect(textIn(text, toLocaleCode('es-419'))).toBe('Greetings');
  });

  it.each([
    ['base', () => localizedText(entry('en', ''))],
    ['other', () => localizedText(base, [entry('es', '')])],
  ])('refuses an empty %s text', (_which, make) => {
    expect(make).toThrow(DomainError);
  });

  it.each([
    ['the base locale', () => localizedText(base, [entry('en-us', 'Hello')])],
    ['another locale', () => localizedText(base, [entry('es', 'Hola'), entry('ES', 'Saludos')])],
  ])('refuses a second text for %s, ignoring case', (_which, make) => {
    expect(make).toThrow(DomainError);
  });

  it("doesn't change when the caller's list does", () => {
    const others = [entry('es', 'Saludos')];
    const text = localizedText(base, others);
    others.push(entry('fr', 'Salutations'));
    expect(textIn(text, toLocaleCode('fr'))).toBe('Greetings');
  });
});
