/**
 * The name of something in the workspace, made safe to show — ADR-003 SR-14.
 *
 * Presentation only. It isn't a path or an identifier, and nothing accepts one
 * back: the original name can't be recovered from it.
 */
export type EntryLabel = { readonly displayText: string };

const LONGEST = 120;

export function toEntryLabel(description: string): EntryLabel {
  // Control and formatting characters could hide or reorder what is shown.
  const visible = [...description.replace(/[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]/gu, '\uFFFD')];
  return {
    displayText:
      visible.length > LONGEST ? `${visible.slice(0, LONGEST - 1).join('')}…` : visible.join(''),
  };
}
