import type { TokenSealer } from '@sayva/domain';
import type { CopyLedger } from './copy-ledger.js';

/**
 * "This page has seen every copy up to number N, in this run" — ADR-006 WL-14.
 *
 * The number is sealed, so a page can carry it but not raise it.
 */
const PREFIX = 'copies-';

export function issueCopyToken(deps: { sealer: TokenSealer; ledger: CopyLedger }): string {
  return deps.sealer.seal(`${PREFIX}${deps.ledger.lastEvent}`);
}

/** The number, or `null` when this run didn't issue the token. */
export function readCopyToken(deps: { sealer: TokenSealer }, token: string): number | null {
  const value = deps.sealer.open(token);
  return value?.startsWith(PREFIX) ? Number(value.slice(PREFIX.length)) : null;
}
