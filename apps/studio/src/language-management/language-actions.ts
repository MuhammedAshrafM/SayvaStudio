'use server';

import type {
  ChangeLanguageStateResult,
  CreateLanguageResult,
  FieldEdit,
  UpdateLanguageRequest,
  UpdateLanguageResult,
} from '@sayva/application';
import { languageService } from '@/composition-root';

/**
 * The Language commands' delivery mechanism — ADR-005 OP-13.
 *
 * They check the shape of what arrived and nothing else. Whether a Code, a
 * locale or a name is acceptable is Domain's to decide, and it is answered as
 * `invalid`. A request of another shape is a malformed call, and fails as one.
 */
export async function createLanguageAction(request: unknown): Promise<CreateLanguageResult> {
  const { projectId, operationId, code, name, baseLocale, otherLocales } = record(request);
  return languageService().createLanguage({
    projectId: text(projectId),
    operationId: text(operationId),
    code: text(code),
    name: text(name),
    baseLocale: text(baseLocale),
    otherLocales: textList(otherLocales),
  });
}

export async function updateLanguageAction(request: unknown): Promise<UpdateLanguageResult> {
  const { projectId, languageId, code, supportedLocales, names } = record(request);
  const edits: UpdateLanguageRequest = {
    projectId: text(projectId),
    languageId: text(languageId),
    ...(code === undefined ? {} : { code: edit(code, text) }),
    ...(supportedLocales === undefined
      ? {}
      : { supportedLocales: edit(supportedLocales, textList) }),
    ...(names === undefined ? {} : { names: list(names).map(nameEdit) }),
  };
  return languageService().updateLanguage(edits);
}

export async function activateLanguageAction(
  projectId: unknown,
  languageId: unknown,
): Promise<ChangeLanguageStateResult> {
  return languageService().activateLanguage(languageOf(projectId, languageId));
}

export async function archiveLanguageAction(
  projectId: unknown,
  languageId: unknown,
): Promise<ChangeLanguageStateResult> {
  return languageService().archiveLanguage(languageOf(projectId, languageId));
}

export async function restoreLanguageAction(
  projectId: unknown,
  languageId: unknown,
): Promise<ChangeLanguageStateResult> {
  return languageService().restoreLanguage(languageOf(projectId, languageId));
}

const languageOf = (projectId: unknown, languageId: unknown) => ({
  projectId: text(projectId),
  languageId: text(languageId),
});

function malformed(expected: string): never {
  throw new TypeError(`A Language action expected ${expected}.`);
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : malformed('text');
}

function list(value: unknown): readonly unknown[] {
  return Array.isArray(value) ? value : malformed('a list');
}

const textList = (value: unknown): readonly string[] => list(value).map(text);

function record(value: unknown): Readonly<Record<string, unknown>> {
  if (typeof value !== 'object' || value === null) return malformed('an object');
  return value as Record<string, unknown>;
}

function edit<T>(value: unknown, read: (field: unknown) => T): FieldEdit<T> {
  const { from, to } = record(value);
  return { from: read(from), to: read(to) };
}

function nameEdit(value: unknown): { readonly locale: string } & FieldEdit<string | null> {
  const textOrNone = (field: unknown) => (field === null ? null : text(field));
  return { locale: text(record(value).locale), ...edit(value, textOrNone) };
}
