/**
 * glob procedure
 *
 * Find files matching glob pattern
 *
 * The matches are relative to `cwd`, with "/" separators. With `absolute: true`, they are absolute paths
 * with the separator of the system, as the paths of the other procedures.
 * `ignore` removes the matches of its patterns and does not enter the folders that they match.
 * A `cwd` that does not exist gives `ENOENT`, and a `cwd` that is not a folder gives `ENOTDIR`.
 *
 * The search is in `search.ts`, and the language of the patterns is in `pattern.ts`.
 */

import { resolve } from "node:path";
import type * as z from "zod";
import { GLOB_DEFAULTS, withDefaults } from "../../defaults.js";
import type { GlobInput, GlobInputSchema, GlobOutput } from "../../types.js";
import { endAtStop, type StopContext } from "../../stop.js";
import { GLOB, search } from "./search.js";

/**
 * Find files matching glob pattern
 */
export function glob(input: z.input<typeof GlobInputSchema>, ctx?: StopContext): Promise<GlobOutput> {
  const full = withDefaults<GlobInput, keyof typeof GLOB_DEFAULTS>(GLOB_DEFAULTS, input);
  return endAtStop(ctx?.signal, GLOB, () => search(full, resolve(full.cwd ?? process.cwd()), undefined, ctx?.signal));
}
