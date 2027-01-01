import { spawn } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { toLanguageId, toProjectId, type ContentStamp } from '@sayva/domain';
import { claimedFolder } from '../../test-support/fixtures.js';
import { createStoredContentsRemover, stampOfContents } from './stored-contents.js';

/**
 * T21, as an attack: another process keeps putting a link to its own folder
 * where the workspace is, while Studio deletes. ADR-003 SR-13.
 */

const windows = process.platform === 'win32';
const ID = toProjectId('3f2504e0-4f89-41d3-9a0c-0305e82c3301');
const FILE = `${ID}.sayva`;

const LANGUAGE = toLanguageId('9c858901-8a57-4791-81fe-4c455b099bc9');
const NESTED = path.join(ID, 'languages', `${LANGUAGE}.json`);

/** Swaps the folder for a link and back, until it is told to stop. Says so after enough. */
const ATTACK = `
  const fs = require('node:fs');
  const [root, outside] = process.argv.slice(1);
  let swaps = 0;
  const attempt = (work) => { try { work(); return true; } catch { return false; } };
  let stop = false;
  process.on('message', () => (stop = true));
  (function again() {
    if (stop) return process.send(swaps, () => process.exit());
    if (attempt(() => fs.renameSync(root, root + '-moved'))) {
      if (attempt(() => fs.symlinkSync(outside, root, 'junction')) && ++swaps % 100 === 0) process.send('enough');
      const until = Date.now() + 2;
      while (Date.now() < until);
      while (fs.existsSync(root) && !attempt(() => fs.rmdirSync(root)));
      while (!attempt(() => fs.renameSync(root + '-moved', root)));
    }
    setImmediate(again);
  })();`;

let base: string;
beforeEach(async () => {
  base = await mkdtemp(path.join(os.tmpdir(), 'sayva-attack-'));
});
afterEach(async () => {
  await rm(base, { recursive: true, force: true, maxRetries: 5 });
});

it.runIf(windows).each([
  ['the workspace', '.'],
  ["the Project's folder", ID],
  ['its Languages folder', path.join(ID, 'languages')],
])(
  'never loses a file outside the workspace while %s is being swapped',
  async (_what, attacked) => {
    const root = path.join(base, 'workspace');
    const outside = path.join(base, 'outside');
    // The same names and the same bytes, so that only containment can save them.
    for (const folder of [root, outside]) {
      await mkdir(path.join(folder, path.dirname(NESTED)), { recursive: true });
      await writeFile(path.join(folder, FILE), 'mine');
      await writeFile(path.join(folder, NESTED), 'mine');
    }
    const remover = createStoredContentsRemover(await claimedFolder(root));
    expect(await remover.availability()).toBeNull();

    const from = path.join(root, attacked);
    const attacker = spawn(process.execPath, ['-e', ATTACK, from, path.join(outside, attacked)], {
      stdio: ['ignore', 'inherit', 'inherit', 'ipc'],
    });
    const answer = () => new Promise((resolve) => attacker.once('message', resolve));
    const results: Record<string, number> = {};
    let isEnough = false;
    void answer().then(() => (isEnough = true));
    const right = stampOfContents('mine');
    const languages = [{ id: LANGUAGE, stamp: right }];
    /** Four deletions at a time. However busy the computer is, they end by themselves. */
    const deadline = Date.now() + 90_000;
    async function removeUntil(isDone: () => boolean, stamp: ContentStamp) {
      const lane = async () => {
        while (!isDone() && Date.now() < deadline) {
          const did = await remover.removePublished(ID, { stamp, languages }).catch(() => 'failed');
          results[did] = (results[did] ?? 0) + 1;
        }
      };
      await Promise.all([lane(), lane(), lane(), lane()]);
    }
    // Wrong content keeps the files there to be attacked. Then they really go, and
    // with them what there is to swap.
    await removeUntil(() => isEnough, stampOfContents('something else'));
    await removeUntil(() => (results.removed ?? 0) > 0, right);
    const last = answer();
    attacker.send('stop');
    const swaps = Number(await last);
    await new Promise((resolve) => attacker.once('close', resolve));

    // The attack has to have happened for this to mean anything.
    expect(swaps).toBeGreaterThanOrEqual(100);
    expect(results.changed).toBeGreaterThan(0);
    expect(results.removed).toBe(1);
    expect(await readFile(path.join(outside, FILE), 'utf8')).toBe('mine');
    expect(await readFile(path.join(outside, NESTED), 'utf8')).toBe('mine');
    if (process.env.SHOW_ATTACK) console.log(swaps, results);
  },
  120_000,
);
