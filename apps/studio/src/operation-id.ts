/**
 * A new id for one attempt at something that must not happen twice — a
 * Duplicate (ADR-006 WL-19) or a new Language (WL-17). Sending the same attempt
 * again, because its answer was lost, keeps its id. A new attempt gets a new one.
 *
 * A UUID made from `getRandomValues`, because `crypto.randomUUID` is missing
 * from pages that aren't on localhost or HTTPS.
 */
export function newOperationId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6]! & 0x0f) | 0x40;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20),
  ].join('-');
}
