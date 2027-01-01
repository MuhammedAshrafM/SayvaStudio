type Part = 'language' | 'script' | 'region';

/** What `Intl` answers for the codes that mean "unknown". They name nothing. */
const UNKNOWN: Partial<Record<Part, string>> = { region: 'ZZ', script: 'Zzzz' };

/**
 * What a locale is called in English, or `null` when this computer's language
 * data doesn't know it — P4b.
 *
 * Only ever advice. The data leaves out registered languages, several sign
 * languages among them, so an unknown code gets a warning and never a refusal.
 *
 * It is all a page needs of this layer in the browser, where a locale that was
 * just typed has to be named before anything is saved.
 */
export function localeName(code: string): string | null {
  const nameOf = (part: Part, value: string) =>
    value === UNKNOWN[part]
      ? undefined
      : new Intl.DisplayNames('en', { type: part, fallback: 'none' }).of(value);
  try {
    const { language, script, region, baseName } = new Intl.Locale(code);
    const knows = (part: Part, value: string | undefined) =>
      value === undefined || nameOf(part, value) !== undefined;
    return knows('language', language) && knows('script', script) && knows('region', region)
      ? (nameOf('language', baseName) ?? null)
      : null;
  } catch (error) {
    // Domain's grammar accepts a few forms that `Intl` doesn't.
    if (error instanceof RangeError) return null;
    throw error;
  }
}
