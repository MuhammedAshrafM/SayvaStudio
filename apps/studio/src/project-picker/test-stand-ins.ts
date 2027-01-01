/** For this folder's tests only: what the layout hands the Picker's frame. */

/** The whole path, which only the header shows, and the folder's own name. */
export const ROOT = 'C:/authoring/projects';
export const FOLDER = 'projects';

/** An answer that is there already, as React keeps it, so that nothing waits for it. */
export const settled = <T>(value: T): Promise<T> =>
  Object.assign(Promise.resolve(value), { status: 'fulfilled', value });

export const FRAME = { root: ROOT, folder: FOLDER, creationOff: settled(null) };
