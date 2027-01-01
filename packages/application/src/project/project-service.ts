import type { Clock, FailureTracer, IdGenerator, ProtectionAvailability } from '@sayva/domain';
import type { TracedFailure } from '../workspace/traced.js';
import { createTurns, type ProjectWorkspaces } from '../workspace/turns.js';
import { issueCopyToken } from './copy-token.js';
import {
  deleteProjectUseCase,
  previewDeletionUseCase,
  type DeleteProjectRequest,
  type PreviewDeletionRequest,
} from './delete-project.js';
import { isUnfinishedDeletion, partlyDeleted } from './deletion-state.js';
import {
  acceptsProjectName,
  blocked,
  confirmDuplicateUseCase,
  duplicateProjectUseCase,
  findNotDuplicable,
  type ConfirmDuplicateRequest,
  type DuplicateProjectRequest,
} from './duplicate-project.js';
import {
  dismissCopyUseCase,
  keepCopyUseCase,
  viewFindingsUseCase,
  type DismissCopyRequest,
  type KeepCopyRequest,
} from './project-findings.js';
import type {
  CreateProjectResult,
  DeleteProjectResult,
  DeletionPreviewResult,
  DeletionReviewResult,
  DismissCopyResult,
  DuplicateProjectResult,
  KeepCopyResult,
  OpenProjectResult,
  ProjectListView,
  ProjectPickerView,
  ResumeDeletionResult,
  UnsafeHere,
} from './project-models.js';
import {
  createProjectUseCase,
  openProjectUseCase,
  viewProjectListUseCase,
  type CreateProjectRequest,
  type OpenProjectRequest,
} from './project-use-cases.js';
import {
  resumeDeletionUseCase,
  reviewDeletionUseCase,
  type ResumeDeletionRequest,
  type ReviewDeletionRequest,
} from './resume-deletion.js';

/**
 * The Project use cases, ready to run: each one takes a single turn in the
 * workspace's queue, from its first read to its last write (ADR-006 WL-05).
 *
 * This is all the UI is given. It holds no repository, so there is nothing to
 * reach the storage with outside a turn (WL-06).
 */
export type ProjectService = {
  viewProjectPicker(): Promise<ProjectPickerView>;
  createProject(request: CreateProjectRequest): Promise<CreateProjectResult>;
  openProject(request: OpenProjectRequest): Promise<OpenProjectResult>;
  duplicateProject(request: DuplicateProjectRequest): Promise<DuplicateProjectResult>;
  confirmDuplicate(request: ConfirmDuplicateRequest): Promise<DuplicateProjectResult>;
  keepCopy(request: KeepCopyRequest): Promise<KeepCopyResult>;
  dismissCopy(request: DismissCopyRequest): Promise<DismissCopyResult>;
  previewDeletion(request: PreviewDeletionRequest): Promise<DeletionPreviewResult>;
  deleteProject(request: DeleteProjectRequest): Promise<DeleteProjectResult>;
  reviewDeletion(request: ReviewDeletionRequest): Promise<DeletionReviewResult>;
  resumeDeletion(request: ResumeDeletionRequest): Promise<ResumeDeletionResult>;
};

/** What the Picker reads in its turn. */
type PickerTurn = Pick<ProjectPickerView, 'findings' | 'copyToken' | 'notDuplicable'> & {
  status: 'viewed';
  list: ProjectListView;
  /** Asked after the turn: the first answer takes a moment, and reads nothing. */
  deletion: () => Promise<ProtectionAvailability>;
};

export function createProjectService(service: {
  workspaces: ProjectWorkspaces;
  ids: IdGenerator;
  clock: Clock;
  tracer: FailureTracer;
}): ProjectService {
  const inTurn = createTurns(service);

  const notHere = { missing: () => ({ status: 'not-here' }) as const };
  const unreadable = {
    ...notHere,
    failed: (failure: TracedFailure) => ({ status: 'cant-read', ...failure }) as const,
  };
  const nothingToReview = {
    ...unreadable,
    missing: () => ({ status: 'nothing-to-review' }) as const,
  };

  /**
   * Whether a new file could take the place of another program's (T21). Then nothing
   * that stores one begins, whatever a page may have offered: no Project, no copy, and
   * no note about one. Finding out what became of a copy writes such notes, too.
   */
  const isUnsafeHere = async () => (await service.workspaces.protection()) === 'platform';
  const unsafeHere = (): UnsafeHere => {
    const refusal = new Error('No file can be stored safely on this system.');
    return { status: 'unsafe-here', traceId: service.tracer.trace(refusal) };
  };

  return {
    async viewProjectPicker() {
      const nothing = {
        findings: [],
        copyToken: null,
        notDuplicable: [],
        deletion: () => Promise.resolve(null),
      };
      const viewed = await inTurn<PickerTurn>(
        async (deps) => {
          const { list, unreadable } = await viewProjectListUseCase(deps);
          return {
            status: 'viewed',
            list,
            findings: [...unreadable, ...(await viewFindingsUseCase(deps))],
            copyToken: issueCopyToken(deps),
            notDuplicable: await findNotDuplicable(deps, list),
            deletion: () => deps.remover.availability(),
          };
        },
        {
          missing: () => ({ status: 'viewed', list: { status: 'first-run' }, ...nothing }),
          failed: (failure) => ({
            status: 'viewed',
            list: { status: 'error', ...failure },
            ...nothing,
          }),
        },
      );
      const { findings, copyToken, notDuplicable, deletion } =
        viewed.status === 'unavailable' ? nothing : viewed;
      const list = viewed.status === 'unavailable' ? viewed : viewed.list;
      const isUsable = list.status === 'listed' || list.status === 'first-run';
      const protection = await service.workspaces.protection();
      return {
        list,
        findings,
        copyToken,
        notDuplicable,
        deletionUnavailable: await deletion(),
        writingUnavailable:
          protection === 'blocked' ? 'component' : isUsable ? protection : 'workspace',
      };
    },

    async createProject(request) {
      // The name first: a refused one must not make the workspace folder.
      if (!acceptsProjectName(request.name, service)) return { status: 'invalid-name' };
      if (await isUnsafeHere()) return unsafeHere();
      const failed = (failure: TracedFailure) => ({ status: 'write-failed', ...failure }) as const;
      return inTurn<CreateProjectResult>(
        (deps) => createProjectUseCase(deps, request),
        {
          missing: () => {
            throw new Error('The workspace folder was made and is not there.');
          },
          failed,
        },
        { create: true },
      );
    },

    openProject: (request) =>
      inTurn<OpenProjectResult>(
        async (deps) =>
          (await isUnfinishedDeletion(deps, request.id))
            ? partlyDeleted(deps)
            : openProjectUseCase(deps, request),
        unreadable,
      ),

    async duplicateProject(request) {
      if (!acceptsProjectName(request.name, service)) return { status: 'invalid-name' };
      if (await isUnsafeHere()) return blocked(service, 'unsafe-here');
      return inTurn<DuplicateProjectResult>(
        (deps) => duplicateProjectUseCase(deps, request),
        unreadable,
      );
    },

    async confirmDuplicate(request) {
      if (await isUnsafeHere()) return blocked(service, 'unsafe-here');
      return inTurn<DuplicateProjectResult>(
        (deps) => confirmDuplicateUseCase(deps, request),
        unreadable,
      );
    },

    async keepCopy(request) {
      if (await isUnsafeHere()) return unsafeHere();
      return inTurn<KeepCopyResult>((deps) => keepCopyUseCase(deps, request), {
        missing: () => ({ status: 'nothing-to-keep' }),
        failed: (failure) => ({ status: 'keep-failed', ...failure }),
      });
    },

    async dismissCopy(request) {
      if (await isUnsafeHere()) return unsafeHere();
      return inTurn<DismissCopyResult>((deps) => dismissCopyUseCase(deps, request), {
        missing: () => ({ status: 'nothing-to-dismiss' }),
        failed: (failure) => ({ status: 'dismiss-failed', ...failure }),
      });
    },

    previewDeletion: (request) =>
      inTurn<DeletionPreviewResult>((deps) => previewDeletionUseCase(deps, request), unreadable),

    deleteProject: (request) =>
      inTurn<DeleteProjectResult>((deps) => deleteProjectUseCase(deps, request), unreadable),

    reviewDeletion: (request) =>
      inTurn<DeletionReviewResult>((deps) => reviewDeletionUseCase(deps, request), nothingToReview),

    resumeDeletion: (request) =>
      inTurn<ResumeDeletionResult>((deps) => resumeDeletionUseCase(deps, request), nothingToReview),
  };
}
