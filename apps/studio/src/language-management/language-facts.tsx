import type { ReactNode } from 'react';
import type { LanguageView } from '@sayva/application';
import { CODE, LOCALES, NO_TRANSLATION, nameInLocale } from './language-copy';
import { draftOf, localeKey } from './language-draft';

/** A Language as text, where it can't be edited — archived (L10), or a narrow window (L12). */
export function LanguageFacts({ language }: { language: LanguageView }) {
  const { names } = draftOf(language);
  const base = localeKey(language.baseLocale.code);
  return (
    <dl className="grid max-w-2xl grid-cols-2 gap-300 border-t border-border-default pt-400 max-md:grid-cols-1">
      <Fact name={CODE}>
        <span className="text-mono">{language.code}</span>
      </Fact>
      <Fact name={LOCALES}>
        {language.supportedLocales.map(({ code }, index) => (
          <span key={code}>
            {index > 0 ? ', ' : null}
            <span className="text-mono">{code}</span>
            {localeKey(code) === base ? ' (base)' : null}
          </span>
        ))}
      </Fact>
      {language.supportedLocales.map((locale) => {
        const name = names[localeKey(locale.code)];
        return (
          <Fact key={locale.code} name={nameInLocale(locale)}>
            {name ? (
              <span lang={locale.code} dir="auto">
                {name}
              </span>
            ) : (
              NO_TRANSLATION
            )}
          </Fact>
        );
      })}
      <Fact name="Updated">
        <time dateTime={language.updatedAt}>{language.updatedAgo}</time>
      </Fact>
    </dl>
  );
}

const Fact = ({ name, children }: { name: string; children: ReactNode }) => (
  <div className="flex min-w-0 flex-col">
    <dt className="text-caption text-text-tertiary">{name}</dt>
    <dd className="text-body wrap-anywhere">{children}</dd>
  </div>
);
