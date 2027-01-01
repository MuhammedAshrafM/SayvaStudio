/**
 * Joins class names. The design system's own `cn` is private to its package,
 * and the prototype never passes two classes for one property, so nothing
 * here needs to resolve a conflict.
 */
export function cn(...classes: (string | false | null | undefined)[]): string {
  return classes.filter(Boolean).join(' ');
}
