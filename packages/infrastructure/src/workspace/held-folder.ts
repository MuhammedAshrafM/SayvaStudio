/** What can be done in a folder that is held open. `contained-folder.ts` says why, and holds one. */
export type ContainedFolder = {
  /** What stands at this name. A link is a link, wherever it leads. */
  kindOf(name: string): Promise<EntryKind>;
  /** Holds an ordinary folder directly inside this one, creating it if asked. */
  within<T>(name: string, options: { create: boolean }, work: Work<T>): Promise<T>;
  /**
   * Writes a new, complete file: under a temporary name, flushed, then renamed
   * (ADR-003 SR-06 and SR-12).
   *
   * The rename itself fails when anything has the name already, so a file that
   * another program puts there in the last moment stays as it is (T21). Nothing
   * is looked up first, and there is no way to ask for anything else.
   *
   * A failed write leaves the temporary file. Nothing reads a file with that name.
   *
   * `beforePublishing` runs immediately before the rename, the only step that
   * makes the file visible under its name. If it fails, there is no rename.
   */
  write(file: WholeFile, beforePublishing?: () => void | Promise<void>): Promise<void>;
  /**
   * Replaces the contents of a file that is there, if they are still what
   * `isExpected` accepts, and never loses a change that another program made —
   * WL-17. Only possible where other programs can be kept out meanwhile.
   */
  replace(file: ReplacedFile, isExpected: (stored: string) => boolean): Promise<void>;
};

export type EntryKind = 'none' | 'file' | 'folder' | 'link';

export type Work<T> = (folder: ContainedFolder) => Promise<T>;

/** New contents, and what they are called until they are complete. */
export type ReplacedFile = {
  readonly name: string;
  readonly temporaryName: string;
  readonly contents: string;
};

export type WholeFile = ReplacedFile & {
  /** Where the temporary file is: beside the file, or directly in the workspace. */
  readonly temporaryIn?: 'workspace';
};
