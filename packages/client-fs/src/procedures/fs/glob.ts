/**
 * glob procedure
 *
 * Find files matching glob pattern
 *
 * These parts of a pattern are deprecated, and a later version refuses them with `ERR_FS_BAD_PATTERN`: a group such as
 * `@(a|b)`, a range such as `{1..3}`, a class such as `[[:lower:]]`, and a `..` after a wildcard. That version also gives
 * an error for a `cwd` that is not a folder.
 *
 * The matches are relative to `cwd`, with "/" separators. With `absolute: true`, they are absolute paths
 * with the separator of the system, as the paths of the other procedures.
 * `ignore` removes the matches of its patterns and does not enter the folders that they match.
 *
 * Before, `ignore` was stripped by the input schema, and `absolute` and `dot` had no effect:
 * `node:fs` glob has no such options (deep dive DATA-7).
 */

import type { ProcedurePath } from "@procedures/client";
import { glob as nodeGlob } from "node:fs/promises";
import { relative as relativePath, resolve } from "node:path";
import { findEntriesAsync, matchesGlob, toPosix } from "@mark1russell7/files";
import type * as z from "zod";
import { GLOB_DEFAULTS, withDefaults } from "../../defaults.js";
import type { GlobInput, GlobInputSchema, GlobOutput } from "../../types.js";
import { endAtStop, throwIfStopped, type StopContext } from "../../stop.js";
import { checkEntries } from "./entries.js";
import { matchesNodeGlob, takesIgnoreList } from "./node-glob.js";

/** The path of the procedure, for its errors. */
export const GLOB: ProcedurePath = ["fs", "glob"];

/** This function tells if an ignore pattern matches `path`, with the rules of `node:fs` glob. */
function ignored(path: string, ignore: readonly string[]): boolean {
  return ignore.some((pattern) => matchesNodeGlob(path, pattern));
}

/**
 * This function gives all the matches of `pattern` under `root`. With `dot`, a wildcard also matches a dot entry. The walk
 * is `findEntriesAsync` of `@mark1russell7/files`, and it does not block the event loop.
 * It enters `node_modules` and `.git`, and it does not enter an ignored folder. Thus `a/**` also
 * matches the folder `a`, as the `node:fs` glob does.
 * `findEntriesAsync` does not apply the ignore patterns to a pattern with no glob character, so this
 * function applies them to each match again.
 */
async function walk(root: string, pattern: string, ignore: readonly string[], dot: boolean): Promise<string[]> {
  const isIgnored = (path: string): boolean => ignore.some((glob) => matchesGlob(path, glob, { dot }));
  // A folder is ignored when each path inside it is ignored: "a/" matches "a/**" and "a/*".
  const folderIgnored = (path: string): boolean => isIgnored(path) || isIgnored(`${path}/`);
  const insideIgnored = (names: readonly string[]): boolean =>
    names.slice(0, -1).some((_, index) => folderIgnored(names.slice(0, index + 1).join("/")));
  const entries = await findEntriesAsync({ root, include: [pattern], ignore, skip: [], dot });
  return entries.flatMap((entry) => {
    const path = toPosix(relativePath(root, entry.path));
    const ownIgnored = entry.kind === "directory" ? folderIgnored(path) : isIgnored(path);
    return path === "" || ownIgnored || insideIgnored(path.split("/")) ? [] : [path];
  });
}

/** This function gives the matches of a pattern with no root. It stops between two matches at the abort of the signal. */
async function findMatches(input: GlobInput, signal?: AbortSignal): Promise<GlobOutput> {
  const { pattern, absolute, dot } = input;
  const ignore = input.ignore ?? [];
  const root = resolve(input.cwd ?? process.cwd());

  let relative: string[];
  // The glob of an early Node.js 22 takes no list of patterns to exclude, so the walk also does its search
  if (dot || !takesIgnoreList()) {
    relative = await walk(root, toPosix(pattern), ignore, dot);
    checkEntries(relative.length, input.maxEntries, GLOB);
  } else {
    relative = [];
    for await (const match of nodeGlob(pattern, { cwd: root, exclude: [...ignore] })) {
      throwIfStopped(signal, GLOB);
      const path = toPosix(match);
      // The exclude list of node:fs prunes folders. It does not remove each match of an ignore pattern.
      if (!ignored(path, ignore)) relative.push(path);
      checkEntries(relative.length, input.maxEntries, GLOB);
    }
  }

  relative.sort();
  const matches = absolute ? relative.map((path) => resolve(root, path)) : relative;
  return { pattern, matches };
}

/**
 * Find files matching glob pattern
 */
export function glob(input: z.input<typeof GlobInputSchema>, ctx?: StopContext): Promise<GlobOutput> {
  return endAtStop(ctx?.signal, GLOB, () => findMatches(withDefaults<GlobInput, keyof typeof GLOB_DEFAULTS>(GLOB_DEFAULTS, input), ctx?.signal));
}
