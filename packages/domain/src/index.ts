/**
 * `@sayva/domain` — Entities, Value Objects, Repository interfaces and
 * Domain Services.
 *
 * Zero dependencies, by design (Architecture Blueprint AD-01, ADR-002
 * DR-02) — nothing beyond the language itself may ever be added here.
 *
 * Populated incrementally, one aggregate per Roadmap phase. Project
 * arrived with Phase 2, Language with Phase 3; the remaining five aggregates
 * follow in Phases 4-9.
 * See docs/architecture/domain-model.md for the full catalog.
 */
export { DomainError } from './errors.js';

export type { Clock, FailureTracer, IdGenerator } from './ports/index.js';

export { createMetadata, restoreMetadata, touchMetadata } from './shared/metadata.js';
export type { Metadata } from './shared/metadata.js';

export { canonicalLocale, isLocaleCode, sameLocale, toLocaleCode } from './shared/locale-code.js';
export type { LocaleCode } from './shared/locale-code.js';

export { localizedText, textIn } from './shared/localized-text.js';
export type { LocalizedEntry, LocalizedText } from './shared/localized-text.js';

export {
  activateLanguage,
  archiveLanguage,
  assertLanguageSchemaVersion,
  copyLanguage,
  createLanguage,
  editLanguage,
  isCodeTaken,
  isDisplayName,
  isLanguageCode,
  isLanguageId,
  nameIn,
  newLanguageId,
  rebuildLanguage,
  restoreLanguage,
  supports,
  toLanguageCode,
  toLanguageId,
  CURRENT_LANGUAGE_SCHEMA_VERSION,
  LANGUAGE_STATES,
} from './language/index.js';
export type {
  CreateLanguageInput,
  Language,
  LanguageChanges,
  LanguageCode,
  LanguageId,
  LanguageRepository,
  LanguageState,
} from './language/index.js';

export {
  assertProjectSchemaVersion,
  createProject,
  isProjectId,
  newProjectId,
  renameProject,
  restoreProject,
  toProjectId,
  CURRENT_PROJECT_SCHEMA_VERSION,
  ProjectFileFailure,
  ProjectNameRequiredError,
  PROJECT_STATES,
  PROJECT_TRANSITIONS_BLOCKED,
} from './project/index.js';
export type {
  CreateProjectInput,
  Project,
  ProjectId,
  ProjectRepository,
  StoredProjects,
  UnreadableProject,
  ProjectState,
  RestoreProjectInput,
} from './project/index.js';

export {
  COPY_OUTCOMES,
  DELETION_OUTCOMES,
  isContentStamp,
  isOperationId,
  newOperationId,
  toContentStamp,
  toOperationId,
} from './project/index.js';
export type {
  ContentStamp,
  CopyJournal,
  CopyJournalContents,
  CopyOutcome,
  CopyRecord,
  DeletionJournal,
  DeletionOutcome,
  DeletionRecord,
  JournalledCopy,
  OpenDeletion,
  OperationId,
  ProjectCopy,
  ProjectCopyPublisher,
  ProjectInventory,
  PublicationAttempt,
  RemovalResult,
  StoredContents,
  StoredContentsReader,
  StoredContentsRemover,
  StoredLanguage,
  UnclaimedEntry,
} from './project/index.js';

export { WorkspaceUnavailable } from './workspace/workspace.js';
export type {
  ProtectionAvailability,
  ProtectionUnavailableReason,
  TokenSealer,
  WorkspaceOwnership,
  WorkspaceUnavailableReason,
} from './workspace/workspace.js';
