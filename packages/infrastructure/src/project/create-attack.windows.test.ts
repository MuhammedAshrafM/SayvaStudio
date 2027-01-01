import { spawn } from 'node:child_process';
import fs from 'node:fs';
import { rm } from 'node:fs/promises';
import path from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  restoreProject,
  toOperationId,
  toProjectId,
  type CopyRecord,
  type DeletionRecord,
  type Language,
  type Project,
} from '@sayva/domain';
import { language, temporaryWorkspace, uuid } from '../../test-support/fixtures.js';
import {
  createWatchedHelper,
  type Action,
  type WatchedHelper,
} from '../../test-support/watched-helper.js';
import { createFilesystemLanguageRepository } from '../language/filesystem-language-repository.js';
import { serializeLanguage } from '../language/language-file.js';
import type { WorkspaceFolder } from '../workspace/folder-identity.js';
import { createFilesystemCopyJournal } from './filesystem-copy-journal.js';
import { createFilesystemDeletionJournal } from './filesystem-deletion-journal.js';
import { createFilesystemProjectRepository } from './filesystem-project-repository.js';
import { createProjectCopyPublisher } from './project-copy-publisher.js';
import { serializeProject } from './project-file.js';
import { stampOfContents } from './stored-contents.js';

/**
 * T21, as an attack: while Studio stores something new, another program puts a file
 * of its own at the same name. That the name holds a random id is no protection, so
 * here the other program knows it.
 *
 * What happens *before a step* is done by the storing process, because nothing else
 * can be that exact. The race further down is run by a second process. The same
 * attacks are run on two weaker ways to store a file, which they have to find.
 */
const projectOf = (id: number): Project =>
  restoreProject({
    id: uuid(id),
    name: 'Ours',
    schemaVersion: 1,
    state: 'Created',
    createdAt: new Date('2026-12-31T10:00:00.000Z'),
    updatedAt: new Date('2026-12-31T10:00:00.000Z'),
  });
const project = projectOf(1);
const added: Language = language(10, 2);
const deletion: DeletionRecord = {
  operation: toOperationId(uuid(91)),
  project: toProjectId(uuid(3)),
  name: 'Theirs to delete',
  stamp: stampOfContents('project'),
  languages: [],
};
const copied: CopyRecord = {
  operation: toOperationId(uuid(92)),
  source: toProjectId(uuid(3)),
  copy: toProjectId(uuid(4)),
  name: 'Ours to copy',
  contents: { stamp: stampOfContents('copy'), languages: [] },
};
const asRecorded = (fields: object) => `${JSON.stringify(fields, null, 2)}\n`;
/** Not what Studio would write, down to the end of its lines. */
const THEIRS = '\r\n{"theirs": "é ع"}\r\n \t';

/** Every way that Studio puts a new file at a name that somebody else could use. */
const WAYS: Record<
  string,
  { file: string; ours: string; store: (workspace: WorkspaceFolder) => Promise<unknown> }
> = {
  'a new Project': {
    file: `${project.id}.sayva`,
    ours: serializeProject(project),
    store: (at) => createFilesystemProjectRepository(at).save(project, null),
  },
  'a copy of a Project': {
    file: `${project.id}.sayva`,
    ours: serializeProject(project),
    async store(at) {
      const result = await createProjectCopyPublisher(at).publish(
        toOperationId(uuid(90)),
        { project, languages: [] },
        () => Promise.resolve(true),
      );
      if (result.status !== 'completed') throw new Error(result.status, { cause: result });
    },
  },
  'a new Language': {
    file: path.join(added.projectId, 'languages', `${added.id}.json`),
    ours: serializeLanguage(added),
    store: (at) => createFilesystemLanguageRepository(at).save(added, null),
  },
  'the record of a deletion': {
    file: path.join('recovery', `delete-${deletion.project}--${deletion.operation}.json`),
    ours: asRecorded({ formatVersion: 1, ...deletion }),
    store: (at) => createFilesystemDeletionJournal(at).begin(deletion),
  },
  'the record of a copy': {
    file: path.join(
      'recovery',
      `duplicate-${copied.operation}--${copied.source}--${copied.copy}.json`,
    ),
    ours: asRecorded({
      formatVersion: 2,
      operation: copied.operation,
      source: copied.source,
      copy: copied.copy,
      name: copied.name,
      ...copied.contents,
    }),
    store: (at) => createFilesystemCopyJournal(at).begin(copied),
  },
};

/** What Studio's helper does, in one line, and two lines that would be weaker. */
const RENAME = 'Windows.Rename(held[number], folder, name);';
const NO_REPLACE = 'var bytes = new byte[text + name.Length * 2 + 2];';
const REPLACES: [string, string] = [NO_REPLACE, `${NO_REPLACE} bytes[0] = 1;`];
const LOOKS_FIRST: [string, string] = [
  `Before("rename");\n      ${RENAME}`,
  `if (KindOf(folder, name) != "none") throw new Refusal("exists");\n      Before("rename");\n      ${RENAME}`,
];

/** Hundreds of real file operations, which are slow on a busy computer. */
const SLOW = { timeout: 60_000 };

describe.runIf(process.platform === 'win32')('a new file, against another program', SLOW, () => {
  let helper: WatchedHelper;
  let replacing: WatchedHelper;
  let looking: WatchedHelper;
  let folder: Awaited<ReturnType<typeof temporaryWorkspace>>;

  beforeAll(async () => {
    helper = createWatchedHelper();
    replacing = createWatchedHelper([REPLACES]);
    looking = createWatchedHelper([REPLACES, LOOKS_FIRST]);
    await Promise.all([helper, replacing, looking].map((each) => each.connect()));
  }, SLOW.timeout);
  afterAll(() => {
    for (const each of [helper, replacing, looking]) each.close();
  });
  beforeEach(async () => {
    folder = await temporaryWorkspace();
  });
  afterEach(async () => {
    await Promise.all(
      [helper, replacing, looking].map((each) => each.before(-1, { do: 'nothing' })),
    );
    await folder.remove();
  });

  /** Stores it again and again, while `arrive` happens before one step after the other. */
  async function atEveryStep(
    way: string,
    arrive: (file: string) => Action,
    using: WatchedHelper = helper,
  ) {
    const { file: name, ours, store } = WAYS[way]!;
    const file = path.join(folder.path, name);
    const seen: { step: string; kept: boolean; told: boolean }[] = [];
    for (let at = 0; ; at++) {
      for (const entry of fs.readdirSync(folder.path)) {
        await rm(path.join(folder.path, entry), { recursive: true, maxRetries: 5 });
      }
      fs.mkdirSync(path.dirname(file), { recursive: true });
      await using.before(at, arrive(file));
      const failed = await store({ ...folder, helper: using }).then(
        () => false,
        () => true,
      );
      const { steps, outcome } = await using.report();
      if (outcome === 'not reached') return seen;
      const worked = outcome === 'worked';
      seen.push({
        step: `${steps[at]}: ${outcome}`,
        // Whoever has the name has it with every byte, and nobody else has it.
        kept: fs.readFileSync(file).equals(Buffer.from(worked ? THEIRS : ours)),
        told: failed === worked,
      });
    }
  }

  const ARRIVALS: [string, (file: string) => Action][] = [
    ['writes it', (file) => ({ do: 'write', file, text: THEIRS })],
    ['moves it there', (file) => ({ do: 'replace', file, text: THEIRS })],
  ];
  const cases = Object.keys(WAYS).flatMap((way) =>
    ARRIVALS.map(([how, arrive]) => [way, how, arrive] as const),
  );

  it.each(cases)('%s never takes the place of one that %s, at any step', async (way, _, arrive) => {
    const seen = await atEveryStep(way, arrive);
    for (const { step, kept, told } of seen)
      expect.soft({ step, kept, told }).toEqual({
        step,
        kept: true,
        told: true,
      });
    // It really came between the last look and the rename, and after that it was too late.
    const steps = seen.map(({ step }) => step).filter((step) => !step.startsWith('folder'));
    expect(steps).toEqual([
      'create: worked',
      'write: worked',
      'flush: worked',
      'rename: worked',
      'flush folder: refused',
    ]);
  });

  it.each(cases)('finds the weaker ways: %s, of one that %s', async (way, _, arrive) => {
    const lost = async (weaker: WatchedHelper) =>
      (await atEveryStep(way, arrive, weaker)).filter(({ kept }) => !kept).map(({ step }) => step);
    expect(await lost(replacing)).toContain('rename: worked');
    // Looking first helps against whoever came earlier, and not in the last moment.
    expect(await lost(looking)).toEqual(['rename: worked']);
  });

  /**
   * Stores new Projects, one after the other, while a second process goes for the
   * name of each one, and answers who got which.
   */
  async function race(
    using: WatchedHelper,
    isEnough: (won: { ours: number; theirs: number }) => boolean,
  ) {
    const attacker = spawn(process.execPath, ['-e', ATTACK, folder.path, THEIRS], {
      stdio: ['ignore', 'inherit', 'inherit', 'ipc'],
    });
    const answer = () => new Promise<unknown>((resolve) => attacker.once('message', resolve));
    await answer();
    const repository = createFilesystemProjectRepository({ ...folder, helper: using });
    const stored = new Set<string>();
    const deadline = Date.now() + 40_000;
    let tried = 0;
    // However busy the computer is: until it happened often enough, not for a time.
    while (Date.now() < deadline && !isEnough({ ours: stored.size, theirs: tried - stored.size })) {
      const next = projectOf(++tried);
      const worked = await repository.save(next, null).then(
        () => true,
        () => false,
      );
      if (worked) stored.add(next.id);
    }
    const report = answer();
    attacker.send('stop');
    const taken = new Set((await report) as string[]);

    const isTheirs = (id: string) =>
      fs.readFileSync(path.join(folder.path, `${id}.sayva`)).equals(Buffer.from(THEIRS));
    const ids = Array.from({ length: tried }, (_, index) => uuid(index + 1));
    return {
      ours: stored.size,
      theirs: taken.size,
      /** Another program's file that isn't there any more as it was written. */
      lost: ids.filter((id) => taken.has(id) && !isTheirs(id)).length,
      /** A Project that Studio said it had stored, and hadn't. */
      claimed: ids.filter((id) => stored.has(id) && (taken.has(id) || isTheirs(id))).length,
    };
  }

  it('loses no file in a race with another process for the same name', async () => {
    const result = await race(helper, ({ ours, theirs }) => ours >= 100 && theirs >= 100);
    if (process.env.SHOW_ATTACK) console.log('a new Project', result);
    expect(result).toMatchObject({ lost: 0, claimed: 0 });
    // Both have to have been first, again and again, for this to mean anything.
    expect(Math.min(result.ours, result.theirs)).toBeGreaterThanOrEqual(100);
  });

  it('finds in the same race what a rename that replaces would lose', async () => {
    const result = await race(replacing, ({ ours }) => ours >= 100);
    if (process.env.SHOW_ATTACK) console.log('replacing', result);
    expect(result.lost).toBeGreaterThan(0);
  });
});

/**
 * Another process that waits for each new Project to be written, and then puts its
 * own file at the name the Project is about to get. Each time it was early it waits a
 * little longer, and each time it was late a little less. So it stays at the very
 * moment in which Studio gives the file its name.
 */
const ATTACK = `
  const fs = require('node:fs');
  const [folder, theirs] = process.argv.slice(1);
  const met = new Set(), taken = [];
  let wait = 0, stop = false;
  process.on('message', () => (stop = true));
  process.send('ready');
  (function again() {
    if (stop) return process.send(taken, () => process.exit());
    const until = performance.now() + 20;
    while (performance.now() < until) {
      const next = fs.readdirSync(folder).find((name) => name.endsWith('.tmp') && !met.has(name));
      if (!next) continue;
      met.add(next);
      const came = performance.now();
      while (performance.now() < came + wait);
      const name = next.slice(0, 36);
      try {
        fs.writeFileSync(folder + '/' + name + '.sayva', theirs, { flag: 'wx' });
        taken.push(name);
        wait += 0.05;
      } catch {
        wait = Math.max(0, wait - 0.05);
      }
    }
    setImmediate(again);
  })();`;
