/** The small questions to the disk that two modules of this package have. */

import { statSync } from "node:fs";
import { access } from "node:fs/promises";

/** True when a file or a folder exists. */
export async function exists(path: string): Promise<boolean> {
  return access(path).then(
    () => true,
    () => false,
  );
}

/** True when a path is a folder that this process can find. It does not throw. */
export function isFolder(path: string): boolean {
  try {
    return statSync(path, { throwIfNoEntry: false })?.isDirectory() === true;
  } catch {
    return false;
  }
}
