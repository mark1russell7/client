/**
 * The patterns of `fs.glob`: one pattern in its parts, and the match of a path.
 *
 * The match is that of `@mark1russell7/files` for each pattern, for each ignore pattern and for both values of `dot`:
 * - `*` and `?` match in one name, and `**` matches zero or more names.
 * - `[abc]` and `[!abc]` match one character, and `{a,b}` matches each of its alternatives.
 * - `\\` and `/` are the same, so a pattern cannot escape a character.
 *
 * `pattern-limits.ts` refuses a pattern with other parts, and `match-time.ts` limits the time of a match.
 *
 * On Windows and macOS, the case of the letters is not significant, as in their file systems.
 */

import { isAbsolute, posix, relative } from "node:path";
import { globToRegExp, toPosix } from "@mark1russell7/files";
import { starsOf, stepsOf, type MatchTime } from "./match-time.js";
import { badPattern, checkIgnoreCount, checkNoWayUp, checkPattern } from "./pattern-limits.js";

/** A name of a pattern that is not only text: a wildcard, a set or braces. */
const WILDCARD = /[*?[{]/;

/** A pattern that names an entry whose name starts with a dot. */
const NAMES_DOT = /(?:^|[/{,])\./;

/** True when the file system ignores the case of the letters. */
const IGNORES_CASE = process.platform === "win32" || process.platform === "darwin";

/** The match of a path. The second argument tells if the entry is a file, and not a folder or a link. */
export type PathMatch = (path: string, isFile: boolean) => boolean;

/** The match of a path with each ignore pattern. Between two patterns, the other work of the process can run. */
export type IgnoreMatch = (path: string, isFile: boolean) => Promise<boolean>;

/** A pattern in its parts. */
export interface SearchPattern {
  /** The names before the first wildcard. They name one folder. */
  readonly folder: readonly string[];
  /** The one name after the folder, for a pattern with no wildcard. */
  readonly literal: string | undefined;
  /** The match of a path that starts at the folder. */
  readonly matches: PathMatch;
  /** True for a pattern that ends with `/`: it matches only folders. */
  readonly onlyFolders: boolean;
  /** The search opens no folder with this count of names or more. Without `**`, no match is deeper than the names of the pattern. */
  readonly depth: number;
  /** True for a pattern of only `**` after the folder: it also matches the folder itself. */
  readonly matchesFolder: boolean;
  /** This function tells if the pattern names a link itself: with text or braces, and not after a `**`. Its argument is the names of the link. */
  readonly namesLink: (names: readonly string[]) => boolean;
  /** True when the search opens the folders whose name starts with a dot. */
  readonly entersDots: boolean;
}

/** This function gives the names of a pattern that is relative to `cwd`. An absolute pattern becomes relative. */
function namesOf(pattern: string, cwd: string): string[] {
  const text = pattern.replaceAll("\\", "/");
  checkPattern(text);
  // This check comes first, because `relative()` removes a wildcard together with the `..` after it. The path of `cwd` is no
  // pattern: a real folder can have a name such as `[slug]`.
  const start = `${toPosix(cwd)}/`;
  const names = (text.startsWith(start) ? text.slice(start.length) : text).split("/");
  const wildcard = names.findIndex((name) => WILDCARD.test(name));
  if (wildcard !== -1) checkNoWayUp(names.slice(wildcard).join("/"));
  return (isAbsolute(text) ? toPosix(relative(cwd, text)) : text).split("/").filter((name) => name !== "" && name !== ".");
}

/** This function compiles a glob one time for all the paths of a search. */
function compile(glob: string, dot: boolean): RegExp {
  try {
    const expression = globToRegExp(glob, { dot });
    return IGNORES_CASE ? new RegExp(expression.source, "iu") : expression;
  } catch (error) {
    throw badPattern("a set of the pattern is not correct. For example, the first letter of a range comes before the last letter", error);
  }
}

/** This function gives the match of a glob. `a/**` matches the folder `a` and each entry in it, and not a file `a`. */
function matchOf(glob: string, dot: boolean, time: MatchTime): PathMatch {
  const match = (text: string): ((path: string) => boolean) => {
    const expression = compile(text, dot);
    const stars = starsOf(text);
    return (path) => time.test(expression, path, stepsOf(stars, path));
  };
  const whole = match(glob);
  const below = glob.endsWith("/**") ? match(`${glob}/*`) : whole;
  return (path, isFile) => (isFile ? below : whole)(path);
}

/** This function divides a pattern. It gives undefined for a pattern that names no entry, for example `.` or an empty text. */
export function patternOf(pattern: string, cwd: string, dot: boolean, time: MatchTime): SearchPattern | undefined {
  const names = namesOf(pattern, cwd);
  const wildcard = names.findIndex((name) => WILDCARD.test(name));
  const head = posix.normalize(names.slice(0, wildcard === -1 ? names.length : wildcard).join("/")).split("/").filter((name) => name !== ".");
  const rest = wildcard === -1 ? head.splice(-1) : names.slice(wildcard);
  if (rest.length === 0) return undefined;
  const glob = rest.join("/");
  const deep = rest.findIndex((name) => name.includes("**"));
  const plain = rest.slice(0, deep === -1 ? rest.length : deep).map((name) => (/[*?[]/.test(name) ? undefined : compile(name, true)));
  return {
    folder: head,
    literal: wildcard === -1 ? glob : undefined,
    matches: matchOf(glob, dot, time),
    onlyFolders: /[\\/]$/.test(pattern),
    depth: deep === -1 ? rest.length : Number.POSITIVE_INFINITY,
    matchesFolder: glob === "**",
    namesLink: (names) => plain[names.length - 1]?.test(names.at(-1)!) === true,
    entersDots: dot || NAMES_DOT.test(glob),
  };
}

/**
 * This function gives the match of the ignore patterns. A wildcard of an ignore pattern also matches a name that starts with
 * a dot, for both values of `dot`. A folder is ignored when a pattern matches it, or each path in it: `a/*` ignores `a`.
 */
export function ignoreOf(patterns: readonly string[], cwd: string, time: MatchTime): IgnoreMatch {
  checkIgnoreCount(patterns.length);
  const matches = patterns.map((pattern) => {
    return matchOf(namesOf(pattern, cwd).join("/") + (/[\\/]$/.test(pattern) ? "/" : ""), true, time);
  });
  return async (path, isFile) => {
    for (const match of matches) {
      if (match(path, isFile) || (!isFile && match(`${path}/`, false))) return true;
      // A long list of patterns can need more time for one entry than the search has for one turn
      if (time.isDue()) await time.turn();
    }
    return false;
  };
}
