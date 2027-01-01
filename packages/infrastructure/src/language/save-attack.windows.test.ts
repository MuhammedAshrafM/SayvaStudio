import { spawn } from 'node:child_process';
import { once } from 'node:events';
import fs from 'node:fs';
import path from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { toLanguageId, toProjectId, type Language } from '@sayva/domain';
import { language, temporaryWorkspace, uuid } from '../../test-support/fixtures.js';
import {
  createWatchedHelper,
  type Action,
  type Progress,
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
 *
 * The races are also run on a save that shares the file, which they have to find.
 */
const stored = language(10, 1);
const mine = language(10, 1, { state: 'Archived' });
const theirs = serializeLanguage(language(10, 1, { state: 'Draft' }));

/** What Studio's helper does, and one that lets everybody at the file while it saves. */
const ALONE = 'Windows.Read | Windows.Write, Windows.ShareNothing, Windows.Existing';
const SHARES: [string, string] = [
  ALONE,
  ALONE.replace('ShareNothing', 'ShareRead | Windows.ShareWrite | Windows.ShareDelete'),
];

let saving: WatchedHelper;
let sharing: WatchedHelper;
let other: WatchedHelper;
let folder: Awaited<ReturnType<typeof temporaryWorkspace>>;
let workspace: WorkspaceFolder;
let file: string;

const save = (after: Language = mine, before: Language = stored, using = saving) =>
  createFilesystemLanguageRepository({ ...workspace, helper: using })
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
    saving = createWatchedHelper();
    sharing = createWatchedHelper([SHARES]);
    other = createWatchedHelper();
    await Promise.all([saving.connect(), sharing.connect(), other.connect()]);
  }, SLOW.timeout);
  afterAll(() => {
    saving.close();
    sharing.close();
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

  const ATTACKS = ['mapped', 'linked', 'opened and replaced'] as const;

  /** Starts the other program. The helper does the first two, and Node the last. */
  async function attack(
    how: (typeof ATTACKS)[number],
  ): Promise<Pick<WatchedHelper, 'progress' | 'stopChanging'>> {
    if (how !== 'opened and replaced') {
      await other.keepChanging(file, how);
      return other;
    }
    const beside = path.join(workspace.path, 'theirs.tmp');
    const attacker = spawn(
      process.execPath,
      ['-e', ATTACK, file, beside, serializeLanguage(stored)],
      { stdio: ['ignore', 'inherit', 'inherit', 'ipc'] },
    );
    const answer = async () => (await once(attacker, 'message'))[0] as Progress;
    await answer();
    return {
      progress() {
        attacker.send('progress');
        return answer();
      },
      async stopChanging() {
        const closed = once(attacker, 'close');
        attacker.send('stop');
        const progress = await answer();
        await closed;
        return progress;
      },
    };
  }

  /** The other program has made its change, and waits for the next save. */
  const isWaiting = ({ changes, answered }: Progress) => changes > answered;

  const isBroken = () => {
    try {
      JSON.parse(fs.readFileSync(file, 'utf8'));
      return false;
    } catch (error) {
      return error instanceof SyntaxError;
    }
  };

  /**
   * Saves what it has just read, until the other program was answered often enough.
   * Each save names the last change of the other program that it had read. If that
   * isn't the newest one, the newest one was lost. So are both, if what they wrote
   * got mixed up in a file that nobody can read any more.
   */
  async function race(
    how: (typeof ATTACKS)[number],
    using: WatchedHelper,
    isEnough: (progress: Progress) => boolean,
  ): Promise<Progress> {
    const roomy = { ...stored.metadata, notes: 'Room for what the other one writes.' };
    fs.writeFileSync(file, serializeLanguage({ ...stored, metadata: roomy }));
    const repository = createFilesystemLanguageRepository(workspace);
    const attacker = await attack(how);
    let saves = 0;
    let broken = 0;
    // However busy the computer is: until it happened often enough, not for a time.
    const deadline = Date.now() + 40_000;
    while (Date.now() < deadline) {
      const progress = await attacker.progress();
      if (isEnough(progress)) break;
      const before = await repository.findById(stored.projectId, stored.id).catch(() => null);
      if (!before) {
        if (!isWaiting(progress) || !isBroken()) continue;
        // Still the same wait, so nobody was writing: it stays broken.
        const { changes, answered } = await attacker.progress();
        if (changes !== progress.changes || answered !== progress.answered) continue;
        broken = 1;
        break;
      }
      const theirs = before.metadata.notes?.trimEnd().replace(/^Studio \d+, after /, '');
      const notes = `Studio ${saves + 1}, after ${theirs}`;
      const after = { ...before, metadata: { ...before.metadata, notes } };
      const began = performance.now();
      if ((await save(after, before, using)) === null) saves++;
      // Without a rest, the other program would hardly ever get at the file.
      const rest = (performance.now() - began) / 4;
      await new Promise((resolve) => setTimeout(resolve, rest));
    }
    const { changes, answered, lost } = await attacker.stopChanging();
    const result = { changes, answered, lost: lost + broken };
    if (process.env.SHOW_ATTACK) {
      console.log(how, using === saving ? 'alone' : 'shares', { saves, broken, ...result });
    }
    return result;
  }

  it.each(ATTACKS)('loses nothing that another process keeps writing (%s)', async (how) => {
    const { answered, lost } = await race(how, saving, (progress) => progress.answered >= 40);
    expect(lost).toBe(0);
    // Both have to have worked, one after the other, for this to mean anything.
    expect(answered).toBeGreaterThanOrEqual(40);
  });

  it.each(ATTACKS)('finds in the same race what sharing the file would lose (%s)', async (how) => {
    const { lost } = await race(how, sharing, (progress) => progress.lost > 0);
    expect(lost).toBeGreaterThan(0);
  });
});

/**
 * Another process that keeps changing the stored Language, in both ways that
 * programs do, and then waits for the next save. When asked, it tells how often that
 * was so far. Like the helper, it comes at every moment of a save.
 */
const ATTACK = `
  const fs = require('node:fs');
  const [file, beside, text] = process.argv.slice(1);
  const attempt = (work) => { try { return work(); } catch { return undefined; } };
  const notes = () => attempt(() => JSON.parse(fs.readFileSync(file, 'utf8')).notes);
  let changes = 0, answered = 0, lost = 0, stop = false, mine, since, due = 0, cycle = 0;
  const tell = (then) => process.send({ changes, answered, lost }, then);
  const change = () => {
    const contents = text.replace('Reviewed.', 'theirs ' + changes);
    const worked = changes % 2
      ? attempt(() => (fs.writeFileSync(file, contents), true))
      : attempt(() => (fs.writeFileSync(beside, contents), fs.renameSync(beside, file), true));
    if (worked) [mine, since] = ['theirs ' + changes++, performance.now()];
  };
  const watch = () => {
    const next = notes();
    if (next === undefined || next === mine) return;
    if (!next.endsWith(', after ' + mine)) lost++;
    answered++;
    const now = performance.now();
    const waited = now - since;
    cycle = cycle === 0 ? waited : Math.max(cycle * 0.9, Math.min(waited, cycle * 2));
    due = now + (cycle * ((changes * 7) % 30)) / 30;
    mine = undefined;
  };
  process.on('message', (asked) => {
    stop = asked === 'stop';
    tell(() => stop && process.disconnect());
  });
  tell();
  (function again() {
    if (stop) return;
    if (mine) watch();
    else if (performance.now() >= due) change();
    // With a pause, because Studio can't save while the file is open here.
    if (mine) setTimeout(again, 1);
    else setImmediate(again);
  })();`;
