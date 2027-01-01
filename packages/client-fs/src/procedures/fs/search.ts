/**
 * The search of `fs.glob`, with and without a root. One walk and one match rule (`pattern.ts`) give the matches for each
 * combination of the options.
 *
 * - The names of the pattern before its first wildcard give one folder, and the search starts there.
 * - A wildcard does not go through a symlink, as in the `glob` of Node.js. A symlink to a folder is a folder for the match.
 * - With no root, a name of the pattern goes through a symlink, also after a wildcard for one name.
 * - A folder that the system does not let the search read does not end the search. The output names it in `skipped`. It also
 *   names a link there when the search must know its target, and a closed folder is on the way to it.
 * - The search lets the other work of the process run each 10 milliseconds, also in a folder with many entries.
 *
 * Under a root, the search opens no folder outside the root:
 * - It finds nothing when the first folder is outside the root.
 * - From that folder, it enters real folders only. The symlink itself can be a match.
 * - A symlink is a match only when its real path is in the root. A symlink with no real path, for example one that leads to
 *   itself, is not a match.
 * - A first folder or a link that the system does not let it reach is in `skipped` when the closed folder is in the root. For
 *   a closed folder outside the root, the output says nothing.
 */

import type { Dirent, Stats } from "node:fs";
import { lstat, readlink, stat } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import type { ProcedurePath } from "@procedures/client";
import type { GlobInput, GlobOutput } from "../../types.js";
import { linkDestination } from "../../link-target.js";
import { realPathIsInside, type ResolvedRoot } from "../../root.js";
import { throwIfStopped } from "../../stop.js";
import { checkEntries, entriesUnder } from "./entries.js";
import { MatchTime } from "./match-time.js";
import { ignoreOf, patternOf } from "./pattern.js";

/** The path of the procedure, for its errors. */
export const GLOB: ProcedurePath = ["fs", "glob"];

/** The errors of a path that leads to no entry. */
const NO_ENTRY: ReadonlySet<string | undefined> = new Set(["ENOENT", "ENOTDIR", "ELOOP", "ENAMETOOLONG"]);

const codeOf = (error: unknown): string | undefined => (error as NodeJS.ErrnoException | undefined)?.code;

/** This function tells if a path leads to a place in the root. A symlink with no real path does not. */
async function leadsInside(root: ResolvedRoot | undefined, path: string): Promise<boolean> {
  if (root === undefined) return true;
  try {
    return await realPathIsInside(root, path);
  } catch {
    // For example ELOOP: one bad link does not end the search
    return false;
  }
}

/** The errors of a folder that the system does not let the search go through. */
const CLOSED: ReadonlySet<string | undefined> = new Set(["EACCES", "EPERM"]);

/** The maximum number of symlinks that the look for a closed folder follows. */
const MAX_LINKS = 40;

/**
 * This function gives the error of a path that the system does not let the search reach, when the folder that stops it is in
 * the root. It goes up from the path to the first place that it can read: a symlink leads on to its target, and another
 * entry has its real path. For each other path it gives undefined.
 */
async function closedInside(root: ResolvedRoot, path: string): Promise<unknown> {
  let closed: unknown;
  let current = path;
  for (let links = 0; links <= MAX_LINKS; ) {
    try {
      return (await realPathIsInside(root, current)) ? closed : undefined;
    } catch (error) {
      if (!CLOSED.has(codeOf(error))) return undefined;
      closed = error;
    }
    const target = await readlink(current).catch(() => undefined);
    if (target === undefined) {
      const parent = dirname(current);
      if (parent === current) return undefined;
      current = parent;
      continue;
    }
    links++;
    try {
      current = await linkDestination(current, target);
    } catch (error) {
      // A closed folder in the middle of a target: the error has the real place where the system stopped
      const stop = (error as NodeJS.ErrnoException).path;
      if (!CLOSED.has(codeOf(error)) || stop === undefined) return undefined;
      current = stop;
    }
  }
  return undefined;
}

/** This function gives the error of a `cwd` that is not a folder. A missing folder gives the error of the system. */
async function checkFolder(cwd: string): Promise<void> {
  if ((await stat(cwd)).isDirectory()) return;
  throw Object.assign(new Error(`ENOTDIR: fs.glob: ${JSON.stringify(cwd)} is not a folder`), { code: "ENOTDIR", path: cwd });
}

/**
 * This function gives the matches of a pattern under the absolute path `cwd`. With a `root`, the caller did the check of
 * `cwd`. The search stops between two entries at the abort of the signal.
 */
export async function search(input: GlobInput, cwd: string, root?: ResolvedRoot, signal?: AbortSignal): Promise<GlobOutput> {
  const time = new MatchTime(() => throwIfStopped(signal, GLOB));
  const pattern = patternOf(input.pattern, cwd, input.dot === true, time);
  const isIgnored = ignoreOf(input.ignore ?? [], cwd, time);
  await checkFolder(cwd);
  const matches: string[] = [];
  // A set, because the search can look at the target of one link two times
  const skipped = new Set<string>();
  const output = (): GlobOutput => {
    checkEntries(matches.length + skipped.size, input.maxEntries, GLOB);
    const form = (paths: string[]): string[] => (input.absolute ? paths.sort().map((path) => resolve(cwd, path)) : paths.sort());
    return { pattern: input.pattern, matches: form(matches), ...(skipped.size > 0 ? { skipped: form([...skipped]) } : {}) };
  };
  if (pattern === undefined) return output();
  const { folder, literal, onlyFolders } = pattern;
  // An ignored folder above the first folder excludes each match
  for (const index of folder.keys()) if (await isIgnored(folder.slice(0, index + 1).join("/"), false)) return output();
  const start = resolve(cwd, folder.join("/"));
  const skip = (path: string, error: unknown): void => {
    if (!NO_ENTRY.has(codeOf(error))) skipped.add(path);
  };
  /** This function tells if the search can use a path. A path that a closed folder of the root stops is in `skipped`. */
  const isReachable = async (name: string, path: string): Promise<boolean> => {
    if (root === undefined || (await leadsInside(root, path))) return true;
    const closed = await closedInside(root, path);
    if (closed !== undefined) skip(name, closed);
    return false;
  };
  /** This function tells if an entry is a folder or a link to a folder. A link whose target is closed is in `skipped`. */
  const isFolder = async (name: string, path: string, entry: Dirent | Stats): Promise<boolean> => {
    if (!entry.isSymbolicLink()) return entry.isDirectory();
    try {
      return (await stat(path)).isDirectory();
    } catch (error) {
      skip(name, error);
      return false;
    }
  };
  if (!(await isReachable(folder.join("/") || ".", start))) return output();

  const under = (relative: string): string => [...folder, relative].join("/");
  const addMatch = async (relative: string, path: string, entry: Dirent | Stats): Promise<void> => {
    const name = under(relative);
    if (await isIgnored(name, entry.isFile())) return;
    // The place of a link comes first, because a look at its target can open a place outside the root
    if (entry.isSymbolicLink() && !(await isReachable(name, path))) return;
    const isMatch = literal !== undefined || pattern.matches(relative, true) || (pattern.matches(relative, false) && (await isFolder(name, path, entry)));
    if (isMatch && (!onlyFolders || (await isFolder(name, path, entry)))) matches.push(name);
  };

  if (literal !== undefined) {
    const path = resolve(start, literal);
    try {
      await addMatch(literal, path, await lstat(path));
    } catch (error) {
      // The system does not let the search look into the folder of the entry
      skip(folder.join("/") || ".", error);
    }
    return output();
  }

  // `a/**` also matches the folder `a`
  if (folder.length > 0 && pattern.matchesFolder && (await stat(start).then((stats) => stats.isDirectory(), () => false))) matches.push(folder.join("/"));
  const enter = async (relative: string, path: string, entry: Dirent): Promise<boolean> => {
    const names = relative.split("/");
    if (names.length >= pattern.depth || (!pattern.entersDots && names.at(-1)!.startsWith(".")) || (await isIgnored(under(relative), false))) return false;
    return entry.isDirectory() || (root === undefined && pattern.namesLink(names) && (await isFolder(under(relative), path, entry)));
  };
  const onUnreadable = (relative: string, error: unknown): void => {
    // With no list of its own folder, the search has no answer
    if (relative === "" && folder.length === 0) throw error;
    skip(relative === "" ? folder.join("/") : under(relative), error);
  };
  for await (const { path, relative, entry } of entriesUnder(start, { enter, onUnreadable })) {
    if (time.isDue()) await time.turn();
    throwIfStopped(signal, GLOB);
    if (pattern.matches(relative, entry.isFile())) await addMatch(relative, path, entry);
    checkEntries(matches.length + skipped.size, input.maxEntries, GLOB);
  }
  return output();
}
