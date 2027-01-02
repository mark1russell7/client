/**
 * The search of `fs.glob` under a root. It opens no folder outside the root:
 * - The names of the pattern before its first wildcard give one folder. The search resolves that
 *   folder, and it finds nothing when the folder is outside the root.
 * - From that folder, the search enters real folders only. So a wildcard or a list in braces does not
 *   follow a symlink to a folder, and the symlink itself can be a match.
 * - A symlink is a match only when its real path is in the root. A symlink with no real path, for
 *   example one that leads to itself, is not a match, and the search continues.
 *
 * The matches are the matches of `glob()` for a folder with no symlinks. A test compares the two.
 */

import { lstat } from "node:fs/promises";
import { resolve } from "node:path";
import { matchesGlob, toPosix } from "@mark1russell7/files";
import type { GlobInput } from "../../types.js";
import { realPathIsInside, type ResolvedRoot } from "../../root.js";
import { throwIfStopped } from "../../stop.js";
import { checkEntries, entriesUnder } from "./entries.js";
import { GLOB } from "./glob.js";
import { matchesNodeGlob } from "./node-glob.js";

/** A name of a pattern that is not only text: a wildcard, a set, braces, a group or an escape. */
const WILDCARD = /[*?[{\\]|[!+@]\(/;

/** A pattern that names an entry whose name starts with a dot. */
const NAMES_DOT = /(?:^|[/{,(|\\])\./;

/** A pattern in its parts. */
interface PatternParts {
  /** The names before the first wildcard. They name one folder. */
  readonly folder: readonly string[];
  /** The names after them. */
  readonly rest: string;
  /** True for a pattern that ends with `/`: it matches only folders. */
  readonly onlyFolders: boolean;
}

/** This function divides a pattern. It gives undefined for a pattern with no name. */
function partsOf(pattern: string): PatternParts | undefined {
  const names = pattern.split("/").filter((name) => name !== "" && name !== ".");
  if (names.length === 0) return undefined;
  const wildcard = names.findIndex((name) => WILDCARD.test(name));
  const count = wildcard === -1 ? names.length - 1 : wildcard;
  return { folder: names.slice(0, count), rest: names.slice(count).join("/"), onlyFolders: pattern.endsWith("/") };
}

/** This function gives the match rule of a search: the rule of `node:fs`, or the rule with dot entries. */
function ruleOf(dot: boolean): (path: string, pattern: string) => boolean {
  return dot ? (path, pattern) => matchesGlob(path, pattern, { dot: true }) : matchesNodeGlob;
}

/** This function tells if a path leads to a place in the root. A symlink with no real path does not. */
async function leadsInside(root: ResolvedRoot, path: string): Promise<boolean> {
  try {
    return await realPathIsInside(root, path);
  } catch {
    // For example ELOOP: one bad link does not end the search
    return false;
  }
}

/**
 * This function gives the matches of a pattern under `cwd`, relative to `cwd`, in sorted order. The
 * caller did the check of `cwd`. The search stops between two entries at the abort of the signal.
 */
export async function searchInRoot(input: GlobInput, cwd: string, root: ResolvedRoot, signal?: AbortSignal): Promise<string[]> {
  const parts = partsOf(process.platform === "win32" ? toPosix(input.pattern) : input.pattern);
  if (parts === undefined) return [];
  const dot = input.dot === true;
  const matches = ruleOf(dot);
  const { folder, rest, onlyFolders } = parts;
  const under = (relative: string): string => [...folder, relative].join("/");
  const ignore = input.ignore ?? [];
  /** An ignored folder: `a/**` ignores `a` and each entry in it. */
  const isIgnored = (path: string): boolean => ignore.some((pattern) => matches(path, pattern) || matches(`${path}/`, pattern));
  // As in the search with no root: with `a/*`, an ignored `a/b/**` leaves the folder `a/b` in the matches
  const leavesFolder = !dot && !onlyFolders && !rest.endsWith("**");
  const isExcluded = (path: string): boolean => (leavesFolder ? ignore.some((pattern) => matches(path, pattern)) : isIgnored(path));
  // An ignored folder above the first folder excludes each match
  if (folder.some((_, index) => isIgnored(folder.slice(0, index + 1).join("/")))) return [];
  const start = resolve(cwd, ...folder);
  if (!(await leadsInside(root, start))) return [];

  const found: string[] = [];
  const add = async (path: string, entry: { isDirectory(): boolean; isSymbolicLink(): boolean }): Promise<void> => {
    if (isExcluded(path) || (onlyFolders && !entry.isDirectory())) return;
    if (!entry.isSymbolicLink() || (await leadsInside(root, resolve(cwd, path)))) found.push(path);
    checkEntries(found.length, input.maxEntries, GLOB);
  };

  if (!WILDCARD.test(rest)) {
    const entry = await lstat(resolve(start, rest)).catch(() => undefined);
    if (entry !== undefined) await add(under(rest), entry);
    return found;
  }

  // `a/**` also matches the folder `a`
  const alsoFolder = rest.endsWith("/**") ? rest.slice(0, -"/**".length) : undefined;
  // Without `**`, no match is deeper than the names of the pattern
  const depth = rest.includes("**") ? Number.POSITIVE_INFINITY : rest.split("/").length;
  const entersDots = dot || NAMES_DOT.test(rest);
  const enter = (relative: string): boolean => {
    const names = relative.split("/");
    return names.length < depth && (entersDots || !names.at(-1)!.startsWith(".")) && !isIgnored(under(relative));
  };
  if (rest === "**" && (folder.length > 0 || !dot)) found.push(folder.join("/") || ".");
  checkEntries(found.length, input.maxEntries, GLOB);
  for await (const { relative, entry } of entriesUnder(start, { enter, skipUnreadable: true })) {
    throwIfStopped(signal, GLOB);
    const isMatch = matches(relative, rest) || (alsoFolder !== undefined && !entry.isFile() && matches(relative, alsoFolder));
    if (isMatch) await add(under(relative), entry);
  }
  return found.sort();
}
