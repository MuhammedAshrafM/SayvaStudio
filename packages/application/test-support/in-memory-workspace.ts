import {
  localizedText,
  rebuildLanguage,
  restoreProject,
  toContentStamp,
  toLanguageCode,
  toLanguageId,
  toLocaleCode,
  toProjectId,
  ProjectFileFailure,
  type ContentStamp,
  type CopyOutcome,
  type DeletionOutcome,
  type DeletionRecord,
  type JournalledCopy,
  type Language,
  type OperationId,
  type Project,
  type ProjectId,
  type ProjectInventory,
  type ProtectionAvailability,
  type StoredLanguage,
  type UnclaimedEntry,
} from '@sayva/domain';
import { CopyLedger } from '../src/project/copy-ledger.js';
import { issueCopyToken } from '../src/project/copy-token.js';
import type { ProjectWorkspaceDeps } from '../src/project/project-workspace.js';

/**
 * A workspace in memory that honours every storage port, so that a crash or a
 * failure can be put at any step. The filesystem adapters have their own tests.
 */

type StoredFile = { content: string; project: Project | null };
type StoredLanguageFile = { projectId: ProjectId; content: string; language: Language | null };

export const SOURCE = '3f2504e0-4f89-41d3-9a0c-0305e82c3301';

export const project = (id: string, name: string): Project =>
  restoreProject({
    id,
    name,
    schemaVersion: 1,
    state: 'Created',
    createdAt: new Date('2026-09-01T10:00:00.000Z'),
    updatedAt: new Date('2026-09-02T10:00:00.000Z'),
    tags: ['arsl', 'pilot'],
    notes: 'Reviewed.',
  });

export const uuid = (n: number) => `10000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

/** An Active Language of the source, unless `change` says otherwise. */
export function language(n: number, change: Partial<Language> = {}): Language {
  const name = (locale: string, text: string) => ({ locale: toLocaleCode(locale), text });
  return rebuildLanguage({
    id: toLanguageId(uuid(n)),
    projectId: toProjectId(SOURCE),
    code: toLanguageCode(`lang-${n}`),
    displayName: localizedText(name('en', `Language ${n}`), [name('ar', 'لغة'), name('es', 'L')]),
    baseLocale: toLocaleCode('en'),
    supportedLocales: ['en', 'ar'].map(toLocaleCode),
    state: 'Active',
    metadata: {
      createdAt: new Date('2026-10-01T10:00:00.000Z'),
      updatedAt: new Date('2026-10-02T10:00:00.000Z'),
      tags: ['pilot'],
      notes: 'Reviewed.',
    },
    createdIn: null,
    ...change,
  });
}

/** Where a publication goes wrong, and what it leaves behind. */
export type PublishFault =
  | 'before-preparing'
  | 'before-publishing'
  | 'reported-but-published'
  | 'reported-and-not-published'
  | 'reported-and-vanished'
  | 'changed-at-once'
  | 'published-without-languages';

/** Any 64 hexadecimal digits that depend on the content will do here. */
function stampOf(content: string): ContentStamp {
  let digits = '';
  for (let part = 0; part < 8; part++) {
    let hash = 0x811c9dc5 ^ part;
    for (const character of content) {
      hash = Math.imul(hash ^ character.codePointAt(0)!, 0x01000193) >>> 0;
    }
    digits += hash.toString(16).padStart(8, '0');
  }
  return toContentStamp(digits);
}

export function inMemoryWorkspace(seed: Project[] = [project(SOURCE, 'ArSL Curriculum')]) {
  const files = new Map<string, StoredFile>();
  const languages = new Map<string, StoredLanguageFile>();
  const prepared = new Map<OperationId, { copy: ProjectId; content: string }>();
  const records = new Map<OperationId, JournalledCopy>();
  const deletions = new Map<
    OperationId,
    {
      operation: OperationId;
      project: ProjectId;
      record: DeletionRecord | null;
      outcomes: DeletionOutcome[];
    }
  >();
  const events: string[] = [];
  const traced: unknown[] = [];
  const state = {
    links: [] as string[],
    linkedProjects: new Set<string>(),
    others: new Map<string, string[]>(),
    unidentified: [] as string[],
    unclaimed: [] as UnclaimedEntry[],
    publishFault: null as PublishFault | null,
    /** Operations of which a Language that was never finished is left. */
    unfinished: new Set<OperationId>(),
    failing: new Set<
      | 'journal.read'
      | 'journal.begin'
      | 'journal.conclude'
      | 'journal.dismiss'
      | 'contents'
      | 'leftovers'
      | 'remove'
      | 'languages.save'
      | 'deletions.read'
      | 'deletions.begin'
      | 'deletions.conclude'
    >(),
    /** Whether files can be removed and replaced safely here. */
    protection: null as ProtectionAvailability,
    removalSees: null as 'changed' | 'in-use' | 'refused' | null,
    /** The removal fails after this many files. */
    removalStopsAfter: null as number | null,
    /** Something happens while a copy is written, just before it is published. */
    whilePublishing: null as (() => void) | null,
  };
  let run = 0;
  let attempts = 0;
  let ids = 0;

  const store = (stored: Project) => {
    files.set(stored.id, { content: JSON.stringify(stored), project: stored });
  };
  seed.forEach(store);
  const storeLanguage = (stored: Language) => {
    const { id, projectId } = stored;
    languages.set(id, { projectId, content: JSON.stringify(stored), language: stored });
  };
  const languagesOf = (project: ProjectId): StoredLanguage[] =>
    [...languages]
      .filter(([, { projectId }]) => projectId === project)
      .map(([id, { content }]) => ({ id: toLanguageId(id), stamp: stampOf(content) }))
      .sort((one, other) => (one.id < other.id ? -1 : 1));

  /** Checks everything before it removes anything, as the real one does. */
  const removeAll = (
    listed: readonly { stamp: ContentStamp; found: string | undefined; remove: () => void }[],
    skipMissing: boolean,
  ) => {
    const there = listed.filter(({ found }) => found !== undefined);
    if (there.length === 0) return 'already-gone';
    if (there.length < listed.length && !skipMissing) return 'changed';
    if (there.some(({ stamp, found }) => stampOf(found!) !== stamp)) return 'changed';
    there.forEach(({ remove }, index) => {
      if (index === state.removalStopsAfter) {
        throw new ProjectFileFailure('stopped', '/w/stopped');
      }
      remove();
    });
    return 'removed';
  };
  const languageFiles = (expected: readonly StoredLanguage[]) =>
    expected.map(({ id, stamp }) => ({
      stamp,
      found: languages.get(id)?.content,
      remove: () => languages.delete(id),
    }));

  const fails = (step: Parameters<typeof state.failing.has>[0], location: string) => {
    if (state.failing.has(step)) throw new ProjectFileFailure(`${step} failed`, location);
  };

  /** What the journal has about a copy, begun even if its record is lost. */
  const journalled = (ids: Pick<JournalledCopy, 'operation' | 'source' | 'copy'>) => ({
    ...(records.get(ids.operation) ?? { ...ids, record: null, outcomes: [], dismissed: false }),
    begun: true,
  });

  const ports: Omit<ProjectWorkspaceDeps, 'ledger' | 'sealer'> = {
    projects: {
      async findById(id) {
        events.push('read');
        const file = files.get(id);
        if (file && !file.project) throw new ProjectFileFailure('damaged', `/w/${id}.sayva`);
        return file?.project ?? null;
      },
      findAll: async () => ({
        projects: [...files.values()].flatMap((file) => file.project ?? []),
        unreadable: [...files].flatMap(([id, file]) => {
          const failure = new ProjectFileFailure('damaged', `/w/${id}.sayva`);
          return file.project ? [] : { entry: `${id}.sayva`, project: toProjectId(id), failure };
        }),
      }),
      async save(saved, previous) {
        events.push('write');
        const stored = files.get(saved.id)?.content;
        if (stored !== (previous ? JSON.stringify(previous) : undefined)) {
          throw new ProjectFileFailure('something else is there', `/w/${saved.id}.sayva`);
        }
        store(saved);
      },
    },
    languages: {
      async findById(projectId, id) {
        const all = await ports.languages.findAllByProject(projectId);
        return all.find((found) => found.id === id) ?? null;
      },
      async findAllByProject(projectId) {
        return [...languages].flatMap(([id, file]) => {
          if (file.projectId !== projectId) return [];
          const location = `/w/${projectId}/languages/${id}.json`;
          if (!file.language) throw new ProjectFileFailure('damaged', location);
          return file.language;
        });
      },
      async save(saved, previous) {
        const location = `/w/${saved.projectId}/languages/${saved.id}.json`;
        events.push('write-language');
        fails('languages.save', location);
        const stored = languages.get(saved.id)?.content;
        if (stored !== (previous ? JSON.stringify(previous) : undefined)) {
          throw new ProjectFileFailure('changed by another program', location);
        }
        if (state.protection !== null) throw new ProjectFileFailure('refused', location);
        storeLanguage(saved);
      },
      availability: async () => state.protection,
    },
    ids: {
      newId() {
        ids += 1;
        return `00000000-0000-4000-8000-${String(ids).padStart(12, '0')}`;
      },
    },
    clock: { now: () => new Date('2026-12-27T12:00:00.000Z') },
    tracer: { trace: (failure) => `trace-${traced.push(failure)}` },
    contents: {
      async inspect(id) {
        fails('contents', `/w/${id}.sayva`);
        const file = files.get(id);
        return {
          project: state.linkedProjects.has(id)
            ? { state: 'link' }
            : file
              ? { state: 'present', stamp: stampOf(file.content) }
              : { state: 'absent' },
          prepared: [...prepared]
            .filter(([, { copy }]) => copy === id)
            .map(([operation, { content }]) => ({ operation, stamp: stampOf(content) })),
          languages: languagesOf(id),
          others: state.others.get(id) ?? [],
        };
      },
      findLinks: async () => state.links,
      findUnclaimed: async () => state.unclaimed,
      async holdsAnythingOf(copy, operation) {
        fails('leftovers', '/w');
        return (
          files.has(copy) ||
          prepared.has(operation) ||
          state.unfinished.has(operation) ||
          languagesOf(copy).length > 0
        );
      },
    },
    remover: {
      availability: async () => state.protection,
      async removePublished(id, expected, options = { resuming: false }) {
        events.push('remove');
        fails('remove', `/w/${id}.sayva`);
        if (state.removalSees) return state.removalSees;
        const isListed = (stored: StoredLanguage) =>
          expected.languages.some((listed) => listed.id === stored.id);
        if (!languagesOf(id).every(isListed)) return 'changed';
        const file = {
          stamp: expected.stamp,
          found: files.get(id)?.content,
          remove: () => files.delete(id),
        };
        return removeAll([...languageFiles(expected.languages), file], options.resuming);
      },
      async clearUnpublished(id, operation, expected) {
        events.push('clear');
        if (state.protection !== null) return 'unavailable';
        if (files.has(id)) return 'published';
        const file = {
          stamp: expected.prepared!,
          found: prepared.get(operation)?.content,
          remove: () => prepared.delete(operation),
        };
        const listed = expected.prepared ? [file] : [];
        return removeAll([...languageFiles(expected.languages), ...listed], true);
      },
    },
    journal: {
      async read() {
        fails('journal.read', '/w/recovery');
        return { copies: [...records.values()], unidentified: state.unidentified };
      },
      async begin(record) {
        events.push('record');
        fails('journal.begin', '/w/recovery');
        const { operation, source, copy } = record;
        records.set(operation, {
          operation,
          source,
          copy,
          record,
          begun: true,
          outcomes: [],
          dismissed: false,
        });
      },
      async conclude({ operation, source, copy }, outcome: CopyOutcome) {
        events.push(outcome);
        fails('journal.conclude', '/w/recovery');
        const known = journalled({ operation, source, copy });
        records.set(operation, { ...known, outcomes: [...known.outcomes, outcome] });
      },
      async dismiss({ operation, source, copy }) {
        events.push('dismiss');
        fails('journal.dismiss', '/w/recovery');
        const known = journalled({ operation, source, copy });
        records.set(operation, { ...known, dismissed: true });
      },
    },
    deletions: {
      async readOpen() {
        fails('deletions.read', '/w/recovery');
        return [...deletions.values()].flatMap(({ outcomes, ...open }) =>
          outcomes.length === 0 ? open : [],
        );
      },
      async outcomeOf(operation) {
        fails('deletions.read', '/w/recovery');
        return deletions.get(operation)?.outcomes[0] ?? null;
      },
      async begin(record) {
        events.push('record-deletion');
        fails('deletions.begin', '/w/recovery');
        const { operation, project: deleted } = record;
        if (deletions.has(operation)) throw new ProjectFileFailure('used', '/w/recovery');
        deletions.set(operation, { operation, project: deleted, record, outcomes: [] });
      },
      async conclude({ operation }, outcome) {
        events.push(outcome);
        fails('deletions.conclude', '/w/recovery');
        const { outcomes = [] } = deletions.get(operation) ?? {};
        if (outcomes.length === 0) outcomes.push(outcome);
      },
    },
    publisher: {
      inventoryOf: (copy): ProjectInventory => ({
        stamp: stampOf(JSON.stringify(copy.project)),
        languages: copy.languages.map((made) => ({
          id: made.id,
          stamp: stampOf(JSON.stringify(made)),
        })),
      }),
      async publish(operation, { project: made, languages: withIt }, isStillWanted) {
        events.push('publish');
        const failure = new ProjectFileFailure('could not be written', `/w/${made.id}.sayva`);
        const fault = state.publishFault;
        if (fault === 'before-preparing') return { status: 'failed-before', failure };
        const content = JSON.stringify(made);
        if (fault !== 'published-without-languages') withIt.forEach(storeLanguage);
        state.whilePublishing?.();
        if (!(await isStillWanted())) {
          prepared.set(operation, { copy: made.id, content });
          return { status: 'withdrawn' };
        }
        if (fault === 'before-publishing' || fault === 'reported-and-not-published') {
          prepared.set(operation, { copy: made.id, content });
          const status = fault === 'before-publishing' ? 'failed-before' : 'failed-during';
          return { status, failure };
        }
        if (fault !== 'reported-and-vanished') store(made);
        if (fault === 'changed-at-once') files.set(made.id, { content: 'other', project: null });
        return fault?.startsWith('reported')
          ? { status: 'failed-during', failure }
          : { status: 'completed' };
      },
    },
  };

  /** What a new run of Studio starts with: no memory, and another key. */
  const start = (): ProjectWorkspaceDeps => {
    const seal = `~run${++run}`;
    return {
      ...ports,
      ledger: new CopyLedger(),
      sealer: {
        seal: (value) => value + seal,
        open: (token) => (token.endsWith(seal) ? token.slice(0, -seal.length) : null),
      },
    };
  };

  let deps = start();
  return {
    files,
    languages,
    prepared,
    records,
    deletions,
    events,
    traced,
    state,
    get deps() {
      return deps;
    },
    /** The token a page read now would carry. */
    token: () => issueCopyToken(deps),
    /** What the browser makes for one attempt. */
    newOperation: () => uuid(9000 + ++attempts),
    /** Studio stops and starts again. Only what was stored is left. */
    restart: () => {
      deps = start();
    },
    /** Every stored Project apart from the source. */
    copies: () => [...files.keys()].filter((id) => id !== SOURCE).map((id) => toProjectId(id)),
    store,
    storeLanguage,
    /** The Languages stored for a Project. */
    languagesOf: (id: string) =>
      [...languages.values()].flatMap((file) =>
        file.projectId === id && file.language ? file.language : [],
      ),
  };
}
