/** The folder can't be held, or isn't the one that was expected — ADR-006 WL-09. */
export class FolderNotContained extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = 'FolderNotContained';
  }
}

/** An entry's own name. A separator would reach outside the held folder. */
export function entryName(name: string): string {
  if (name === '' || name === '.' || name === '..' || /[\\/:\0]/.test(name)) {
    throw new FolderNotContained(`"${name}" isn't the name of an entry.`);
  }
  return name;
}
