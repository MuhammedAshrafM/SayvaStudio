/**
 * `@sayva/application` — Use Cases and Request/Response Models.
 *
 * Depends on @sayva/domain only (Architecture Blueprint AD-01/AD-02,
 * ADR-002 DR-02) — never Infrastructure, never a framework. A use case
 * holds ports, so the concrete adapter behind one can change without this
 * layer noticing.
 *
 * Populated one aggregate per Roadmap phase. Project arrives with Phase 2 and
 * Language with Phase 3; see docs/architecture/architecture-blueprint.md §4 for the full table.
 */
export {
  CopyLedger,
  createProjectService,
  createProjectUseCase,
  deleteProjectUseCase,
  duplicateProjectUseCase,
  listProjectsUseCase,
  openProjectUseCase,
  saveProjectUseCase,
  viewProjectListUseCase,
  ProjectNotFoundError,
  ProjectUnsettledError,
  toProjectView,
} from './project/index.js';
export type {
  ConfirmDuplicateRequest,
  CreateProjectRequest,
  CreateProjectResult,
  CreateProjectUseCaseDeps,
  DeleteProjectRequest,
  DeleteProjectResult,
  DeleteRefusal,
  DeleteRefusedReason,
  DeletionPreviewResult,
  DeletionReviewResult,
  DismissCopyRequest,
  DismissCopyResult,
  DuplicateBlockedReason,
  DuplicateProjectRequest,
  DuplicateProjectResult,
  EntryLabel,
  KeepCopyRequest,
  KeepCopyResult,
  Leftovers,
  OpenProjectRequest,
  OpenProjectResult,
  OpenProjectUseCaseDeps,
  PreviewDeletionRequest,
  ProjectFinding,
  ProjectListItem,
  ProjectListUseCaseDeps,
  ProjectListView,
  ProjectPickerView,
  ProjectService,
  ProjectUseCaseDeps,
  ProjectView,
  ProjectWorkspace,
  ProjectWorkspaceDeps,
  ResumeDeletionRequest,
  ResumeDeletionResult,
  ReviewDeletionRequest,
  SaveProjectRequest,
} from './project/index.js';

export { createLanguageService, localeName } from './language/index.js';
export type {
  ChangeLanguageStateRequest,
  ChangeLanguageStateResult,
  CreateLanguageRequest,
  CreateLanguageResult,
  FieldEdit,
  GetLanguageRequest,
  GetLanguageResult,
  LanguageAccessProblem,
  LanguageConflict,
  LanguageOwner,
  LanguageProblem,
  LanguageService,
  LanguageView,
  ListLanguagesRequest,
  ListLanguagesResult,
  LocaleView,
  UpdateLanguageRequest,
  UpdateLanguageResult,
} from './language/index.js';

export type { TracedFailure } from './workspace/traced.js';
export type { ProjectWorkspaces } from './workspace/turns.js';
export type { UnavailableResult } from './workspace/unavailable.js';
export { createWorkspaceQueue } from './workspace/workspace-queue.js';
export type { WorkspaceQueue } from './workspace/workspace-queue.js';
