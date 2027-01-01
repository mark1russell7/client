/**
 * exists procedure
 *
 * Check if file or directory exists. A path that the system cannot examine is an error, and not a missing path.
 */

import { type ExistsInput, type ExistsOutput } from "../../types.js";
import { isMissing } from "../../link-target.js";
import { endAtStop, type StopContext } from "../../stop.js";
import { statOf } from "./stat.js";

/**
 * This function tells if something exists at a path, with its stats. It gives `false` only when the system tells that
 * nothing is there (`ENOENT` or `ENOTDIR`). Each other error, for example `EACCES`, is the error of the call.
 *
 * The function follows a symlink, as `fs.stat` does. So a symlink whose target does not exist gives `false`.
 */
export async function existsAt(path: string): Promise<ExistsOutput> {
  try {
    return { exists: true, stats: await statOf(path) };
  } catch (error) {
    if (isMissing(error)) return { exists: false };
    throw error;
  }
}

/**
 * Check if file or directory exists
 */
export function exists(input: ExistsInput, ctx?: StopContext): Promise<ExistsOutput> {
  return endAtStop(ctx?.signal, ["fs", "exists"], () => existsAt(input.path));
}
