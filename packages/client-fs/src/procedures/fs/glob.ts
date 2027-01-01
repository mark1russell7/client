/**
 * glob procedure
 *
 * Find files matching glob pattern
 *
 * The matches are relative to `cwd` (or absolute with `absolute: true`), with "/" separators.
 * `ignore` removes the matches of its patterns and does not enter the folders that they match.
 * A `cwd` that does not exist gives `ENOENT`, and a `cwd` that is not a folder gives `ENOTDIR`.
 *
 * The search is in `search.ts`, and the language of the patterns is in `pattern.ts`.
 */

import { resolve } from "node:path";
import type { GlobInput, GlobOutput } from "../../types.js";
import { endAtStop, type StopContext } from "../../stop.js";
import { GLOB, search } from "./search.js";

/**
 * Find files matching glob pattern
 */
export function glob(input: GlobInput, ctx?: StopContext): Promise<GlobOutput> {
  return endAtStop(ctx?.signal, GLOB, () => search(input, resolve(input.cwd ?? process.cwd()), undefined, ctx?.signal));
}
