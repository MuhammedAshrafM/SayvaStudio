import 'server-only';

import { homedir } from 'node:os';
import path from 'node:path';
import {
  createLanguageService,
  createProjectService,
  type LanguageService,
  type ProjectService,
} from '@sayva/application';
import {
  createConsoleFailureTracer,
  createCryptoIdGenerator,
  createSystemClock,
  createWindowsHelper,
  shownName,
  type SyncPlaces,
} from '@sayva/infrastructure';
import { createOwnedWorkspaces, type OwnedWorkspaces } from './project-workspaces';

/**
 * Composition Root (Architecture Blueprint §6, AD-05).
 *
 * The only place allowed to import concrete Infrastructure and wire it into
 * Application use cases. Every Server Action and Server Component gets its use
 * cases from here, ready to run — never by importing an Infrastructure class
 * directly (§2: "Forbidden: a Server/Client Component imports a concrete
 * Infrastructure class directly"). No repository leaves this folder, so
 * nothing outside it can reach the storage without a turn in the queue
 * (ADR-006 WL-06). A lint rule holds the same line.
 *
 * `import 'server-only'` makes it a build error for this module to reach a
 * Client Component's bundle. That matters more than usual here: it is the
 * mechanism that keeps ADR-003 SR-02's "Infrastructure is server-only" true
 * by construction rather than by review.
 */

/**
 * The environment variable that supplies the workspace root — ADR-003 SR-09.
 *
 * Exported so that anything describing the deployment contract names the
 * same string this module reads, rather than a copy of it that can drift.
 */
export const WORKSPACE_ROOT_ENV = 'SAYVA_WORKSPACE_ROOT';

let cachedRoot: string | undefined;

/**
 * Where this Studio installation keeps its Projects.
 *
 * Read here and nowhere else (SR-09). There is deliberately **no default**:
 * ADR-003 declined to choose a directory, and a silent fallback is how a
 * user's projects end up somewhere they never chose. An absent or blank
 * value is a configuration error and is reported as one.
 *
 * The value is deployment configuration, not architecture — this module
 * knows the variable's name and nothing about what a sensible path is.
 */
export function workspaceRoot(): string {
  if (cachedRoot !== undefined) return cachedRoot;

  const configured = process.env[WORKSPACE_ROOT_ENV];
  if (configured === undefined || configured.trim() === '') {
    throw new Error(
      `${WORKSPACE_ROOT_ENV} is not set. Sayva Studio has no default projects ` +
        `directory: set ${WORKSPACE_ROOT_ENV} to the folder that holds your ` +
        `.sayva files (ADR-003 SR-09).`,
    );
  }

  cachedRoot = configured;
  return cachedRoot;
}

/** The folder's own name, for wherever the whole path isn't needed — ADR-003 SR-10. */
export function workspaceName(): string {
  return shownName(workspaceRoot());
}

/** What this process shares, however often this module is loaded. */
type StudioProcess = {
  projects: ProjectService;
  languages: LanguageService;
  workspaces: OwnedWorkspaces;
};

const PROCESS = Symbol.for('@sayva/studio/process');
const processWide = globalThis as { [PROCESS]?: StudioProcess };

/**
 * Every Project use case, each running as one turn in the workspace's queue.
 *
 * Kept on the process's global object, not in this module — ADR-006 WL-04.
 * Next.js may load this module more than once, for pages and for Server
 * Actions, and two queues over one folder would order nothing.
 *
 * The whole services are shared, not only the queue: a failure is recognised by
 * its class, and a class from another copy of a package is a different class.
 */
export function projectService(): ProjectService {
  return studio().projects;
}

/** The Language use cases, in the same queue as the Project ones. */
export function languageService(): LanguageService {
  return studio().languages;
}

function studio(): StudioProcess {
  processWide[PROCESS] ??= startStudio();
  return processWide[PROCESS];
}

function startStudio(): StudioProcess {
  const shared = {
    ids: createCryptoIdGenerator(),
    clock: createSystemClock(),
    tracer: createConsoleFailureTracer(),
  };
  const workspaces = createOwnedWorkspaces(workspaceRoot(), syncPlaces(), shared);
  return {
    projects: createProjectService({ workspaces, ...shared }),
    languages: createLanguageService({ workspaces, ...shared }),
    workspaces,
  };
}

/** What the environment says about folders that are kept in sync (ADR-006 WL-03). */
function syncPlaces(): SyncPlaces {
  const { SystemRoot, OneDrive, OneDriveConsumer, OneDriveCommercial, APPDATA, LOCALAPPDATA } =
    process.env;
  const settings = [APPDATA, LOCALAPPDATA].map((at) => at && path.join(at, 'Dropbox', 'info.json'));
  return {
    folders: [OneDrive, OneDriveConsumer, OneDriveCommercial].filter(isGiven),
    dropboxSettings: [...settings, path.join(homedir(), '.dropbox', 'info.json')].filter(isGiven),
    // The one way that files are changed on Windows (WL-08, WL-09).
    helper: process.platform === 'win32' ? createWindowsHelper(SystemRoot ?? null) : null,
  };
}

const isGiven = (value: string | undefined): value is string => Boolean(value);

/**
 * Test seam, not production API.
 *
 * Everything above lives as long as the process, which is correct for a server
 * but makes the module impossible to exercise twice with different
 * configuration. Nothing in the application calls this.
 */
export function resetCompositionRoot(): void {
  cachedRoot = undefined;
  processWide[PROCESS]?.workspaces.releaseAll();
  delete processWide[PROCESS];
}
