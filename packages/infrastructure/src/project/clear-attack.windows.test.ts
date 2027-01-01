import { spawn } from 'node:child_process';
import fs from 'node:fs';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { toOperationId, toProjectId, type RemovalResult } from '@sayva/domain';
import { language, putLanguage, temporaryWorkspace, uuid } from '../../test-support/fixtures.js';
import {
  createWatchedHelper,
  type Action,
  type WatchedHelper,
} from '../../test-support/watched-helper.js';
import { serializeLanguage } from '../language/language-file.js';
import {
  createStoredContentsRemover,
  preparedCopyName,
  stampOfContents,
} from './stored-contents.js';

/**
 * T21 and ADR-003 SR-13, as an attack: while Studio clears a copy that was never
 * published, another program puts a Project at the name the copy would have had.
 * From then on its Languages are that Project's, and nothing may remove them.
 *
 * What happens *before a step* is done by the removing process, because nothing else
 * can be that exact. The race further down is run by a second process. Both are run
 * on a weaker way to clear as well, which they have to find.
 */
const COPY = toProjectId(uuid(1));
const OPERATION = toOperationId(uuid(90));
const PUBLISHED = `${COPY}.sayva`;
const PREPARED = preparedCopyName(COPY, OPERATION);
const LANGUAGES = [language(10, 1), language(11, 1)];
const THEIRS = '{"theirs": "é ع"}\n';
const UNPUBLISHED = {
  prepared: stampOfContents('ours'),
  languages: LANGUAGES.map((each) => ({
    id: each.id,
    stamp: stampOfContents(serializeLanguage(each)),
  })),
};

/** What Studio's helper does, and one that looks, and then lets go of the name again. */
const KEEPS =
  'return Windows.OpenIn(folder, name, Windows.Delete, Windows.ShareNothing, Windows.New, Windows.File | Windows.RemoveWhenClosed, out created);';
const LETS_GO: [string, string] = [
  KEEPS,
  `${KEEPS.replace('return ', 'using (').slice(0, -1)}) { } return null;`,
];

/** Real file operations, which are slow on a busy computer. */
const SLOW = { timeout: 60_000 };

describe.runIf(process.platform === 'win32')(
  'clearing a copy that was never published',
  SLOW,
  () => {
    let helper: WatchedHelper;
    let lettingGo: WatchedHelper;
    let folder: Awaited<ReturnType<typeof temporaryWorkspace>>;

    beforeAll(async () => {
      helper = createWatchedHelper();
      lettingGo = createWatchedHelper([LETS_GO]);
      await Promise.all([helper, lettingGo].map((each) => each.connect()));
    }, SLOW.timeout);
    afterAll(() => {
      for (const each of [helper, lettingGo]) each.close();
    });
    beforeEach(async () => {
      folder = await temporaryWorkspace();
    });
    afterEach(async () => {
      await Promise.all([helper, lettingGo].map((each) => each.before(-1, { do: 'nothing' })));
      await folder.remove();
    });

    const at = (name: string) => path.join(folder.path, name);
    /** Everything of the copy, and what has the name it would have had. */
    const there = () =>
      fs
        .readdirSync(folder.path, { recursive: true })
        .map(String)
        .filter((name) => !name.endsWith('.theirs'))
        .sort();

    /** A copy as an interrupted Duplicate leaves it: complete, and not published. */
    async function leave() {
      for (const entry of fs.readdirSync(folder.path)) {
        await rm(at(entry), { recursive: true, maxRetries: 5 });
      }
      await writeFile(at(PREPARED), 'ours');
      for (const each of LANGUAGES) await putLanguage(folder.path, each);
      return there();
    }

    const clear = (using: WatchedHelper): Promise<RemovalResult | 'failed'> =>
      createStoredContentsRemover({ ...folder, helper: using })
        .clearUnpublished(COPY, OPERATION, UNPUBLISHED)
        .catch(() => 'failed');

    /** Clears again and again, while `arrive` happens before one step after the other. */
    async function atEveryStep(arrive: Action, using: WatchedHelper = helper) {
      const seen: { step: string; did: string; left: 'all' | 'nothing' | 'some' }[] = [];
      for (let step = 0; ; step++) {
        const all = await leave();
        await using.before(step, arrive);
        const did = await clear(using);
        const { steps, outcome } = await using.report();
        if (outcome === 'not reached') return seen;
        const now = there();
        const ofTheCopy = now.filter((name) => name !== PUBLISHED);
        const left =
          ofTheCopy.length === 0 ? 'nothing' : ofTheCopy.join() === all.join() ? 'all' : 'some';
        seen.push({ step: `${steps[step]}: ${outcome}`, did, left });
        // Theirs is there with every byte if it got there, and nothing else ever is.
        expect.soft(now.includes(PUBLISHED)).toBe(outcome === 'worked');
        if (outcome === 'worked') expect.soft(fs.readFileSync(at(PUBLISHED), 'utf8')).toBe(THEIRS);
      }
    }

    const ARRIVALS: [string, () => Action][] = [
      ['writes it', () => ({ do: 'write', file: at(PUBLISHED), text: THEIRS })],
      ['moves it there', () => ({ do: 'replace', file: at(PUBLISHED), text: THEIRS })],
      ['takes the name', () => ({ do: 'take', file: at(PUBLISHED), text: THEIRS })],
    ];

    it.each(ARRIVALS)(
      'takes nothing from a Project of one that %s, at any step',
      async (_, arrive) => {
        expect(await atEveryStep(arrive())).toEqual([
          // The last moment in which the name is free. After it, nobody else can have it.
          { step: 'reserve: worked', did: 'published', left: 'all' },
          ...Array.from({ length: 5 }, () => ({
            step: 'remove: refused',
            did: 'removed',
            left: 'nothing',
          })),
        ]);
      },
    );

    it.each(ARRIVALS)('finds the weaker way, of one that %s', async (_, arrive) => {
      const seen = await atEveryStep(arrive(), lettingGo);
      expect(seen.map(({ step }) => step)).toContain('remove: worked');
      expect(seen.filter(({ step, left }) => step === 'remove: worked' && left === 'all')).toEqual(
        [],
      );
    });

    it.each([
      ['a file', () => writeFile(at(PUBLISHED), '')],
      ['a folder', () => mkdir(at(PUBLISHED))],
      ['a link', () => fs.promises.symlink(path.dirname(folder.path), at(PUBLISHED), 'junction')],
    ])('removes nothing while %s has the name', async (_what, put) => {
      await leave();
      await put();
      const before = fs.readdirSync(folder.path).sort();
      expect(await clear(helper)).toBe('published');
      expect(fs.readdirSync(folder.path).sort()).toEqual(before);
      expect(fs.readdirSync(at(path.join(COPY, 'languages')))).toHaveLength(LANGUAGES.length);
      if (fs.lstatSync(at(PUBLISHED)).isSymbolicLink()) fs.rmdirSync(at(PUBLISHED));
    });

    it('leaves the name free, also when it ends before it is done', async () => {
      for (const step of [1, 3]) {
        await leave();
        await helper.before(step, { do: 'end' });
        expect(await clear(helper)).toBe('failed');
        expect(there()).not.toContain(PUBLISHED);
        expect(await clear(helper)).toBe('removed');
        expect(there()).toEqual([]);
      }
    });

    /**
     * Clears one copy after the other, while a second process goes for the name. It says
     * what was there of the copy when it got the name: all of that has to stay.
     */
    async function race(
      using: WatchedHelper,
      isEnough: (won: Counted) => boolean,
    ): Promise<Counted> {
      const attacker = spawn(process.execPath, ['-e', ATTACK, folder.path, PUBLISHED, THEIRS], {
        stdio: ['ignore', 'inherit', 'inherit', 'ipc'],
      });
      const answer = () => new Promise<unknown>((resolve) => attacker.once('message', resolve));
      await answer();
      const won: Counted = { ours: 0, theirs: 0, lost: 0 };
      const deadline = Date.now() + 40_000;
      while (Date.now() < deadline && !isEnough(won)) {
        await leave();
        const got = answer();
        attacker.send('go');
        const did = await clear(using);
        const seen = (await got) as string[];
        const now = there().map((name) => name.replaceAll('\\', '/'));
        if (seen.some((name) => !now.includes(name))) won.lost++;
        if (did === 'published') won.theirs++;
        if (did === 'removed') won.ours++;
      }
      attacker.kill();
      await new Promise((resolve) => attacker.once('close', resolve));
      if (process.env.SHOW_ATTACK) console.log(using === helper ? 'keeps' : 'lets go', won);
      return won;
    }

    it('loses nothing of a Project in a race with another process', async () => {
      const won = await race(helper, ({ ours, theirs }) => ours >= 60 && theirs >= 60);
      expect(won.lost).toBe(0);
      // Both have to have been first, again and again, for this to mean anything.
      expect(Math.min(won.ours, won.theirs)).toBeGreaterThanOrEqual(60);
    });

    it('finds in the same race what letting go of the name would lose', async () => {
      expect((await race(lettingGo, ({ lost }) => lost > 0)).lost).toBeGreaterThan(0);
    });
  },
);

/** Who was first, and how often something went that belonged to a Project by then. */
type Counted = { ours: number; theirs: number; lost: number };

/**
 * Another process that puts its Project at the name, as soon as it can from a moment on.
 * Each time it was first it waits a little longer, and each time it was late a little
 * less. So it stays at the very moment in which Studio takes the name.
 */
const ATTACK = `
  const fs = require('node:fs');
  const [folder, published, theirs] = process.argv.slice(1);
  let wait = 0;
  // A folder that is just going away can't be listed, and still counts as seen.
  const list = (at) => fs.readdirSync(folder + '/' + at, { withFileTypes: true }).flatMap((entry) => {
    const name = at + entry.name;
    try { return entry.isDirectory() ? [name, ...list(name + '/')] : [name]; } catch { return [name]; }
  });
  process.on('message', () => {
    const came = performance.now();
    while (performance.now() < came + wait);
    for (;;) {
      try { fs.writeFileSync(folder + '/' + published, theirs, { flag: 'wx' }); break; } catch {}
    }
    const seen = list('');
    wait = Math.max(0, wait + (seen.length > 1 ? 0.2 : -0.2));
    process.send(seen);
  });
  process.send('ready');`;
