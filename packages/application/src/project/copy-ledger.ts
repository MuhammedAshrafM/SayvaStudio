import type { JournalledCopy, OperationId, ProjectId } from '@sayva/domain';
import type { DuplicateProjectResult } from './project-models.js';

/** A copy that was confirmed to be published during this run — ADR-006 WL-13. */
export type CopyEvent = {
  /** Counts up from 1. A freshness token names the last one a page has seen. */
  readonly number: number;
  readonly operation: OperationId;
  readonly source: ProjectId;
  readonly copy: ProjectId;
  readonly name: string | null;
};

/** A question that was asked and not answered yet — ADR-006 WL-15. */
export type WaitingDuplicate = {
  readonly source: string;
  readonly name: string;
  readonly seenUpTo: number;
  /** Exactly what was asked. The answer counts only while this is unchanged. */
  readonly asked: string;
  /** What the Project consisted of then. An answer is about that, and no other content. */
  readonly snapshot: string;
};

/** An attempt that published nothing. Its files may still be there. */
export type UnpublishedCopy = Pick<JournalledCopy, 'operation' | 'source' | 'copy'>;

/** How one request ended, and which Project it was about. */
type Finished = { readonly source: string; readonly result: DuplicateProjectResult };

/** Beyond this, the oldest is dropped. A dropped question has to be asked again. */
const MOST_KEPT = 100;

/**
 * What this run of Studio remembers about copies. In memory only: a restart
 * starts a new run, and every older token and question stops working.
 */
export class CopyLedger {
  readonly #events = new Map<OperationId, CopyEvent>();
  readonly #waiting = new Map<OperationId, WaitingDuplicate>();
  readonly #finished = new Map<OperationId, Finished>();
  #unsettled: readonly JournalledCopy[] = [];
  #unpublished: readonly UnpublishedCopy[] = [];

  /** Counts a confirmed copy, once however often it is confirmed. */
  confirm(copy: Omit<CopyEvent, 'number'>): void {
    if (this.#events.has(copy.operation)) return;
    this.#events.set(copy.operation, { ...copy, number: this.#events.size + 1 });
  }

  isConfirmed(operation: OperationId): boolean {
    return this.#events.has(operation);
  }

  get lastEvent(): number {
    return this.#events.size;
  }

  copiesOf(source: ProjectId, after: number): readonly CopyEvent[] {
    return [...this.#events.values()].filter(
      (event) => event.source === source && event.number > after,
    );
  }

  /** The copies that were unsettled when last looked at, even if a record is gone. */
  get unsettled(): readonly JournalledCopy[] {
    return this.#unsettled;
  }

  rememberUnsettled(copies: readonly JournalledCopy[]): void {
    this.#unsettled = copies;
  }

  /** The attempts to copy this Project that published nothing, the newest first. */
  unpublishedOf(source: ProjectId): readonly UnpublishedCopy[] {
    return this.#unpublished.filter((copy) => copy.source === source);
  }

  rememberUnpublished(copy: UnpublishedCopy): void {
    this.#unpublished = [copy, ...this.#unpublished].slice(0, MOST_KEPT);
  }

  /** Nothing of it is left, and nothing writes its files again. */
  forgetUnpublished(operation: OperationId): void {
    this.#unpublished = this.#unpublished.filter((copy) => copy.operation !== operation);
  }

  wait(operation: OperationId, question: WaitingDuplicate): void {
    keep(this.#waiting, operation, question);
  }

  /** Takes a question out, so it can be answered once. */
  take(operation: OperationId): WaitingDuplicate | null {
    const question = this.#waiting.get(operation) ?? null;
    this.#waiting.delete(operation);
    return question;
  }

  finish(operation: OperationId, finished: Finished): void {
    keep(this.#finished, operation, finished);
  }

  resultOf(operation: OperationId): Finished | null {
    return this.#finished.get(operation) ?? null;
  }
}

function keep<T>(entries: Map<OperationId, T>, operation: OperationId, value: T): void {
  entries.set(operation, value);
  const oldest = entries.keys().next().value;
  if (entries.size > MOST_KEPT && oldest !== undefined) entries.delete(oldest);
}
