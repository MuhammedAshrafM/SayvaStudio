/** The Language aggregate — Domain Model §3. */
export { isLanguageId, newLanguageId, toLanguageId } from './language-id.js';
export type { LanguageId } from './language-id.js';
export { isLanguageCode, toLanguageCode } from './language-code.js';
export type { LanguageCode } from './language-code.js';
export {
  activateLanguage,
  archiveLanguage,
  assertLanguageSchemaVersion,
  copyLanguage,
  createLanguage,
  editLanguage,
  isCodeTaken,
  isDisplayName,
  nameIn,
  rebuildLanguage,
  restoreLanguage,
  supports,
  CURRENT_LANGUAGE_SCHEMA_VERSION,
  LANGUAGE_STATES,
} from './language.js';
export type { CreateLanguageInput, Language, LanguageChanges, LanguageState } from './language.js';
export type { LanguageRepository } from './language-repository.js';
