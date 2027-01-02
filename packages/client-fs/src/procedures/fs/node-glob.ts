/**
 * The parts of the glob of Node.js that came after 22.0.0, the first version that the package promises.
 *
 * - `glob()` of `node:fs/promises` takes a list of patterns in `exclude` from 22.14.0 and 23.7.0. Before, a list is an error.
 * - `posix.matchesGlob()` of `node:path` came in 22.5.0.
 */

import { posix } from "node:path";
import { matchesGlob } from "@mark1russell7/files";

/** This function tells if `glob()` of a version of Node.js, for example `v22.14.0`, takes a list of patterns to exclude. */
export function takesIgnoreList(version: string = process.version): boolean {
  const [, major, minor] = (/^v?(\d+)\.(\d+)/.exec(version) ?? []).map(Number) as [number?, number?, number?];
  // A version with another form is not an early one
  if (major === undefined || minor === undefined) return true;
  return major > 23 || (major === 23 && minor >= 7) || (major === 22 && minor >= 14);
}

/** This function tells if a path matches a pattern, with the rules of Node.js. An early Node.js 22 gets the rules of `@mark1russell7/files`. */
export function matchesNodeGlob(path: string, pattern: string): boolean {
  const own = posix.matchesGlob as typeof posix.matchesGlob | undefined;
  return own === undefined ? matchesGlob(path, pattern, { dot: false }) : own(path, pattern);
}
