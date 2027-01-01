import type {
  Clock,
  CopyJournal,
  DeletionJournal,
  FailureTracer,
  IdGenerator,
  LanguageRepository,
  ProjectCopyPublisher,
  ProjectRepository,
  StoredContentsReader,
  StoredContentsRemover,
  TokenSealer,
} from '@sayva/domain';
import type { WorkspaceQueue } from '../workspace/workspace-queue.js';
import type { CopyLedger } from './copy-ledger.js';

/** Everything a use case may touch in one owned workspace. */
export type ProjectWorkspaceDeps = {
  projects: ProjectRepository;
  languages: LanguageRepository;
  ids: IdGenerator;
  clock: Clock;
  tracer: FailureTracer;
  contents: StoredContentsReader;
  remover: StoredContentsRemover;
  journal: CopyJournal;
  deletions: DeletionJournal;
  publisher: ProjectCopyPublisher;
  sealer: TokenSealer;
  ledger: CopyLedger;
};

/** An owned workspace: its one queue, and what runs in it. */
export type ProjectWorkspace = {
  readonly queue: WorkspaceQueue;
  readonly deps: ProjectWorkspaceDeps;
};
