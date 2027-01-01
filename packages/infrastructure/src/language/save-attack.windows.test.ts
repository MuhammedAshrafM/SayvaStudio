import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { toLanguageId, toProjectId, type Language } from '@sayva/domain';
import { language, temporaryWorkspace, uuid } from '../../test-support/fixtures.js';
import {
  createWatchedHelper,
  type Action,
  type WatchedHelper,
} from '../../test-support/watched-helper.js';
import { createStoredContentsRemover, stampOfContents } from '../project/stored-contents.js';
import type { WorkspaceFolder } from '../workspace/folder-identity.js';
import { createFilesystemLanguageRepository } from './filesystem-language-repository.js';
import { serializeLanguage } from './language-file.js';

/**
 * ADR-006 WL-17, as an attack: another program changes a stored Language while
 * Studio saves it. It writes into the file, puts another in its place, deletes
 * it, writes through memory, or gives it a second name and writes through that.
 *
 * `other` is a second process. What happens *before a step* is done by the saving
 * process, because nothing else can be that exact. Windows makes no difference:
 * it decides about sharing for each open file, not for each process.
 */
const stored = language(10, 1);
const mine = language(10, 1, { state: 'Archived' });
const theirs = serializeLanguage(language(10, 1, { state: 'Draft' }));

let saving: WatchedHelper;
let other: WatchedHelper;
let folder: Awaited<ReturnType<typeof temporaryWorkspace>>;
let workspace: WorkspaceFolder;
let file: string;

const save = (after: Language = mine, before: Language = stored) =>
  createFilesystemLanguageRepository(workspace)
    .save(after, before)
    .then(
      () => null,
      (error: { cause?: unknown }) => String(error.cause),
    );
const contents = () => (fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : 'deleted');
const reset = () => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, serializeLanguage(stored));
};
/** Beside the workspace, on the same drive: where a second name does the most harm. */
const outside = () => `${workspace.path}-outside`;
/** Not `rmSync`, which silently does nothing where a path has an "é" (Node 24 on Windows). */
const removeOutside = () => fs.existsSync(outside()) && fs.unlinkSync(outside());

/** Hundreds of real file operations, which are slow on a busy computer. */
const SLOW = { timeout: 60_000 };

describe.runIf(process.platform === 'win32')('a save, against another program', SLOW, () => {
  beforeAll(async () => {
    [saving, other] = [createWatchedHelper(), createWatchedHelper()];
    await Promise.all([saving.connect(), other.connect()]);
  }, SLOW.timeout);
  afterAll(() => {
    saving.close();
    other.close();
  });
  beforeEach(async () => {
    folder = await temporaryWorkspace();
    workspace = { ...folder, helper: saving };
    file = path.join(folder.path, uuid(1), 'languages', `${uuid(10)}.json`);
    reset();
  });
  afterEach(async () => {
    await saving.before(-1, { do: 'nothing' });
    await other.unmap();
    removeOutside();
    await folder.remove();
  });

  /** Saves again and again, while `action` happens before one step after the other. */
  async function atEveryStep(
    action: () => Action,
    check: (at: { step: string; outcome: string; failure: string | null }) => void,
  ): Promise<readonly string[]> {
    const seen: string[] = [];
    for (let at = 0; ; at++) {
      removeOutside();
      reset();
      await saving.before(at, action());
      const failure = await save();
      const { steps, outcome } = await saving.report();
      if (outcome === 'not reached') break;
      seen.push(`${steps[at]}: ${outcome}`);
      check({ step: `${at} (${seen[at]})`, outcome, failure });
    }
    return seen;
  }

  it.each<[string, () => Action, string]>([
    ['writes into it', () => ({ do: 'write', file, text: theirs }), theirs],
    ['puts another in its place', () => ({ do: 'replace', file, text: theirs }), theirs],
    ['deletes it', () => ({ do: 'delete', file }), 'deleted'],
    [
      'writes through a second name that it gives it',
      () => ({ do: 'link', file, to: outside(), text: theirs }),
      theirs,
    ],
  ])('never loses the change of one that %s, at any step', async (_what, action, after) => {
    const seen = await atEveryStep(action, ({ step, outcome, failure }) => {
      // What it changed is still there, and the save says that it didn't work.
      // What it was refused, it was refused for a save that worked.
      const worked = outcome === 'worked';
      expect.soft(contents(), step).toBe(worked ? after : serializeLanguage(mine));
      expect.soft(failure === null, step).toBe(!worked);
    });
    // Before Studio has the file open, and after. The loops below attack in between.
    expect(seen).toEqual([
      'folder: worked',
      'folder: worked',
      'spare: refused',
      'grow: refused',
      'overwrite: refused',
      'cut: refused',
      'flush: refused',
    ]);
  });

  it('changes nothing but the Language when it gets a second name meanwhile', async () => {
    const saved: boolean[] = [];
    await atEveryStep(
      () => ({ do: 'link', file, to: outside() }),
      ({ step, failure }) => {
        saved.push(failure === null);
        // Both names are the same file, so the second shows a save that had begun.
        const expected = serializeLanguage(failure === null ? mine : stored);
        expect.soft(fs.readFileSync(outside(), 'utf8'), step).toBe(expected);
        expect.soft(contents(), step).toBe(expected);
      },
    );
    expect(saved).toEqual([false, false, true, true, true, true, true]);
    // From then on it isn't only Studio's, and nothing is written into it.
    reset();
    fs.linkSync(file, outside());
    expect(await save()).toMatch(/another name/);
    expect(fs.readFileSync(outside(), 'utf8')).toBe(serializeLanguage(stored));
  });

  it("never writes into another program's file that was put in its place", async () => {
    fs.writeFileSync(outside(), serializeLanguage(stored));
    fs.unlinkSync(file);
    fs.linkSync(outside(), file);
    expect(await save()).toMatch(/another name/);
    expect(fs.readFileSync(outside(), 'utf8')).toBe(serializeLanguage(stored));
  });

  it('waits for nobody that can still write to it through memory', async () => {
    await other.map(file, 'writable');
    expect(await save()).toMatch(/using it/);
    // Its change comes later, without opening anything, and is still there.
    await other.writeMapped(theirs.slice(0, 20));
    await other.unmap();
    expect(contents()).toBe(serializeLanguage(stored));
    expect(await save()).toBeNull();
    expect(contents()).toBe(serializeLanguage(mine));
  });

  it('removes nothing that somebody can still write to through memory', async () => {
    fs.writeFileSync(path.join(workspace.path, `${uuid(1)}.sayva`), 'x');
    const languages = [
      { id: toLanguageId(uuid(10)), stamp: stampOfContents(serializeLanguage(stored)) },
    ];
    const remove = () =>
      createStoredContentsRemover(workspace).removePublished(toProjectId(uuid(1)), {
        stamp: stampOfContents('x'),
        languages,
      });
    const all = fs.readdirSync(workspace.path, { recursive: true });
    await other.map(file, 'writable');
    expect(await remove()).toBe('in-use');
    expect(fs.readdirSync(workspace.path, { recursive: true })).toEqual(all);
    await other.unmap();
    expect(await remove()).toBe('removed');
  });

  it('is whole when another program has it in memory for reading', async () => {
    const long = language(10, 1, {
      metadata: { ...stored.metadata, notes: 'long '.repeat(300).trim() },
    });
    fs.writeFileSync(file, serializeLanguage(long));
    await other.map(file, 'readable');
    // Windows doesn't let a file become shorter then. Blanks stay at the end, which say nothing.
    expect(await save(mine, long)).toBeNull();
    expect(contents().trimEnd()).toBe(serializeLanguage(mine).trimEnd());
    expect(contents().length).toBeGreaterThan(serializeLanguage(mine).length);
    const read = await createFilesystemLanguageRepository(workspace).findById(
      stored.projectId,
      stored.id,
    );
    expect(read).toEqual(mine);
    await other.unmap();
    expect(await save(stored, mine)).toBeNull();
    expect(contents()).toBe(serializeLanguage(stored));
  });

  it.each<[string, Action]>([
    ['Studio ends', { do: 'end' }],
    ['the drive is full', { do: 'fail' }],
    ['a write stops halfway', { do: 'fail-halfway' }],
  ])('leaves the old or the new Language when %s, at any step', async (_what, action) => {
    const left: string[] = [];
    // An ended helper can't report. The save that nothing interrupts is the last one.
    for (let at = 0; ; at++) {
      reset();
      await saving.before(at, action);
      const failure = await save();
      const found = await createFilesystemLanguageRepository(workspace).findById(
        stored.projectId,
        stored.id,
      );
      expect([stored, mine]).toContainEqual(found);
      if (!failure) break;
      left.push(found?.state === mine.state ? 'new' : 'old');
    }
    expect(left.length).toBeGreaterThanOrEqual(4);
    expect(left[0]).toBe('old');
    // Nothing stays locked, and nothing lies around but what the ended one left.
    await saving.before(-1, { do: 'nothing' });
    reset();
    expect(await save()).toBeNull();
  });

  /**
   * Saves what it has just read, until the other program was answered often enough.
   * Each save names the last change of the other program that it had read. If that
   * isn't the newest one, the newest one was lost.
   */
  async function saveUntil(isEnough: () => boolean | Promise<boolean>): Promise<number> {
    const repository = createFilesystemLanguageRepository(workspace);
    let saves = 0;
    // However busy the computer is: until it happened often enough, not for a time.
    const deadline = Date.now() + 40_000;
    while (Date.now() < deadline && !(await isEnough())) {
      const before = await repository.findById(stored.projectId, stored.id).catch(() => null);
      if (!before) continue;
      const theirs = before.metadata.notes?.trimEnd().replace(/^Studio \d+, after /, '');
      const notes = `Studio ${saves + 1}, after ${theirs}`;
      const after = { ...before, metadata: { ...before.metadata, notes } };
      if ((await save(after, before)) === null) saves++;
    }
    return saves;
  }

  it.each(['mapped', 'linked'] as const)(
    'loses nothing that another process keeps writing (%s)',
    async (how) => {
      const roomy = { ...stored.metadata, notes: 'Room for what the other one writes.' };
      fs.writeFileSync(file, serializeLanguage({ ...stored, metadata: roomy }));
      await other.keepChanging(file, how);
      const saves = await saveUntil(async () => (await other.progress()).answered >= 30);
      const { changes, answered, lost } = await other.stopChanging();
      if (process.env.SHOW_ATTACK) console.log(how, { saves, changes, answered, lost });
      // Both have to have worked, one after the other, for this to mean anything.
      expect(answered).toBeGreaterThanOrEqual(30);
      expect(lost).toBe(0);
    },
  );

  it('loses nothing that another process keeps writing (opened and replaced)', async () => {
    const beside = path.join(workspace.path, 'theirs.tmp');
    const attacker = spawn(
      process.execPath,
      ['-e', ATTACK, file, beside, serializeLanguage(stored)],
      { stdio: ['ignore', 'inherit', 'inherit', 'ipc'] },
    );
    const answer = () => new Promise<unknown>((resolve) => attacker.once('message', resolve));
    await answer();
    let isEnough = false;
    void answer().then(() => (isEnough = true));
    const saves = await saveUntil(() => isEnough);
    const report = answer();
    attacker.send('stop');
    const { changes, answered, lost } = (await report) as Record<string, number>;
    if (process.env.SHOW_ATTACK) console.log({ saves, changes, answered, lost });
    expect(answered).toBeGreaterThanOrEqual(40);
    expect(lost).toBe(0);
  });
});

/**
 * Another process that keeps changing the stored Language, in both ways that
 * programs do, and then watches what comes next.
 */
const ATTACK = `
  const fs = require('node:fs');
  const [file, beside, text] = process.argv.slice(1);
  const attempt = (work) => { try { return work(); } catch { return undefined; } };
  const notes = () => attempt(() => JSON.parse(fs.readFileSync(file, 'utf8')).notes);
  let changes = 0, answered = 0, lost = 0, stop = false;
  process.on('message', () => (stop = true));
  process.send('ready');
  (function again() {
    if (stop) return process.send({ changes, answered, lost }, () => process.exit());
    const mine = 'theirs ' + changes;
    const contents = text.replace('Reviewed.', mine);
    const worked = changes % 2
      ? attempt(() => (fs.writeFileSync(file, contents), true))
      : attempt(() => (fs.writeFileSync(beside, contents), fs.renameSync(beside, file), true));
    if (worked) {
      changes++;
      let next;
      const until = Date.now() + 25;
      do next = notes(); while (Date.now() < until && (next === undefined || next === mine));
      if (next !== undefined && next !== mine) {
        if (!next.endsWith(', after ' + mine)) lost++;
        if (++answered === 40) process.send('enough');
      }
    }
    setImmediate(again);
  })();`;
