import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import path from 'node:path';
import { createInterface } from 'node:readline';
import type { ProtectionAvailability } from '@sayva/domain';
import { WINDOWS_HELPER_SOURCE } from './windows-helper-source.js';

/**
 * The one way Studio changes files on Windows — ADR-006 WL-08 and WL-09.
 *
 * Node reaches every file by its path, and a path can come to mean something
 * else between two steps. Windows can work from a folder that is already open,
 * through functions that Node doesn't expose. So a small program does it, in the
 * Windows PowerShell that ships with the system.
 *
 * It starts when it is first needed, serves until Studio ends, and ends with it:
 * Windows closes its input, whatever happened to Studio.
 */
export type WindowsHelper = {
  /** Rejects when the helper can't run here, which company policy may decide. */
  connect(): Promise<HelperConnection>;
  close(): void;
};

/** One running helper. What it holds open ends with it, and isn't found in the next. */
export type HelperConnection = {
  /** Sends one request. A `Buffer` or text that isn't a plain word is encoded by `encoded`. */
  ask(...request: readonly string[]): Promise<readonly string[]>;
};

/** The helper's answer, when it isn't a fault: `missing`, `exists`, `in-use` and so on. */
export class HelperRefusal extends Error {
  readonly reason: string;

  constructor(reason: string) {
    super(MEANING[reason] ?? `Windows answered "${reason}".`);
    this.name = 'HelperRefusal';
    this.reason = reason;
  }
}

const MEANING: Readonly<Record<string, string>> = {
  missing: 'It is not there.',
  exists: 'Something with this name is already there.',
  'in-use': 'Another program is using it.',
  'not-ordinary': 'A link, or something else that is not an ordinary entry, is in the way.',
  'other-name': 'The file has another name, too.',
  replaced: 'The folder is not the one Studio claimed.',
  synced: 'Another program keeps the folder in sync.',
  unverified: 'Its filesystem is not one that this was tested on.',
};

/** Contents, paths and names travel encoded, so that no space or code page can change them. */
export function encoded(value: string | Uint8Array): string {
  return Buffer.from(value).toString('base64');
}

/**
 * Fixed text. Everything that varies arrives on standard input.
 *
 * `PSModulePath` is reset because a parent PowerShell 7 leaves its own modules
 * there, which Windows PowerShell can't load.
 */
const SCRIPT = [
  "$ErrorActionPreference = 'Stop'",
  '$env:PSModulePath = "$PSHOME\\Modules"',
  '$source = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String([Console]::In.ReadLine()))',
  'Add-Type -TypeDefinition $source',
  "[Console]::Out.WriteLine('ready')",
  '[Sayva.WorkspaceHelper]::Serve([Console]::In, [Console]::Out)',
].join('; ');

/**
 * `systemRoot` is the Windows folder, which the Composition Root supplies
 * (ADR-003 SR-05). `source` is only another one in tests.
 */
export function createWindowsHelper(
  systemRoot: string | null,
  source: string = WINDOWS_HELPER_SOURCE,
): WindowsHelper {
  let running: Promise<Running> | null = null;

  return {
    async connect() {
      // One that ended is started again. Nothing it held is carried over.
      if (running && (await running.catch(() => null))?.ended()) running = null;
      if (running) return running;
      const starting = start(systemRoot, source);
      running = starting;
      starting.catch(() => {
        if (running === starting) running = null;
      });
      return starting;
    },
    close() {
      running?.then(
        (helper) => helper.stop(),
        () => undefined,
      );
      running = null;
    },
  };
}

/** Whether the helper runs on this computer. Only a real start can tell. */
export async function availabilityOf(
  helper: WindowsHelper | null,
): Promise<ProtectionAvailability> {
  if (!helper) return 'platform';
  return helper.connect().then(
    () => null,
    () => 'blocked',
  );
}

type Running = HelperConnection & { ended(): boolean; stop(): void };
type Waiting = { answer(line: string): void; fail(error: Error): void };

async function start(systemRoot: string | null, source: string): Promise<Running> {
  if (systemRoot === null) throw new Error('The Windows folder is not known.');
  const shell = path.join(systemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  const helper = spawn(shell, ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command', SCRIPT], {
    windowsHide: true,
  });

  const waiting: Waiting[] = [];
  let end: Error | null = null;
  let errors = '';
  const finish = (error: Error) => {
    end ??= error;
    for (const { fail } of waiting.splice(0)) fail(end);
  };
  helper.stderr.setEncoding('utf8').on('data', (text: string) => (errors += text));
  helper.once('error', finish);
  helper.once('close', (code) => {
    finish(new Error(`The Windows helper ended with ${code}. ${errors.trim()}`));
  });
  // It can end before it reads everything. `close` then reports why.
  helper.stdin.on('error', () => {});
  createInterface({ input: helper.stdout }).on('line', (line) => {
    waiting.shift()?.answer(line);
    if (waiting.length === 0) keepStudioRunning(helper, false);
  });

  /** Sends a line and waits for one. They are answered in the order they were sent. */
  const exchange = (line: string) =>
    new Promise<string>((resolve, reject) => {
      if (end) return reject(end);
      keepStudioRunning(helper, true);
      waiting.push({ answer: resolve, fail: reject });
      helper.stdin.write(`${line}\n`);
    });

  const greeting = await exchange(encoded(source));
  if (greeting !== 'ready') throw new Error(`The Windows helper said "${greeting}".`);
  return {
    async ask(...request) {
      const [status, ...answer] = (await exchange(request.join(' '))).split(' ');
      if (status === 'ok') return answer;
      if (status === 'no') throw new HelperRefusal(answer[0] ?? '');
      throw new Error(Buffer.from(answer[0] ?? '', 'base64').toString('utf8'));
    },
    ended: () => end !== null,
    stop: () => helper.stdin.end(),
  };
}

/** The helper alone is no reason to keep Studio running. A question it hasn't answered is. */
function keepStudioRunning(helper: ChildProcessWithoutNullStreams, needed: boolean): void {
  const streams = [helper.stdin, helper.stdout, helper.stderr] as unknown as {
    ref(): void;
    unref(): void;
  }[];
  for (const part of [helper, ...streams]) {
    if (needed) part.ref();
    else part.unref();
  }
}
