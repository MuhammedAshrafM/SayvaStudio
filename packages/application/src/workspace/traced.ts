import { ProjectFileFailure, type FailureTracer } from '@sayva/domain';

/** Which occurrence of a failure this is, and where (ADR-003 SR-10, SR-11). */
export type TracedFailure = { readonly traceId: string; readonly location: string };

/** Traces the port's failure once, and rethrows anything else as a defect. */
export function traced({ tracer }: { tracer: FailureTracer }, failure: unknown): TracedFailure {
  if (!(failure instanceof ProjectFileFailure)) throw failure;
  return { traceId: tracer.trace(failure), location: failure.location };
}
