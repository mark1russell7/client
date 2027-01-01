/**
 * The check of a pattern of `fs.glob` before its search starts. It refuses two kinds of patterns, each with a code:
 * - `ERR_FS_BAD_PATTERN`: a part that is not in the language of `pattern.ts`, for example `+(a|b)` or `{1..9}`. A search
 *   with the characters as they are finds nothing, and the caller then thinks that no file exists.
 * - `ERR_FS_PATTERN_TOO_LARGE`: more letters, stars or alternatives than the limits below.
 */

/** The code of a pattern that is not in the language. */
export const BAD_PATTERN = "ERR_FS_BAD_PATTERN";

/** The code of a pattern over a limit. */
export const PATTERN_TOO_LARGE = "ERR_FS_PATTERN_TOO_LARGE";

/** The limits of one pattern, and of the list `ignore`. */
export const PATTERN_LIMITS = {
  /** The count of letters. It is the longest path of Linux. */
  letters: 4096,
  /** The count of stars. `**` is one. */
  stars: 64,
  /** The count of patterns that the braces give: `{a,b}/{c,d}` gives four. */
  alternatives: 1024,
  /** The count of patterns in `ignore`. */
  ignore: 256,
} as const;

/** The parts of other pattern languages, with the help for each. */
const OTHER_LANGUAGES: readonly (readonly [RegExp, string])[] = [
  [/\{(?:-?\d+|[a-z])\.\.(?:-?\d+|[a-z])(?:\.\.-?\d+)?\}/i, "a range in braces is not a part of the patterns. Write each value, for example {1,2,3}, or a set, for example [1-3]"],
  [/\[\[[:.=]/, "a named class such as [[:alpha:]] is not a part of the patterns. Write a set, for example [a-zA-Z]"],
];

/** The start of a group such as `+(`. */
const GROUP = /[+@!*?]\(/;

/** A set such as `[abc]`. Its characters have no other function. */
const SET = /\[[^\]]+\]/g;

/** This function gives the error of a pattern that is not in the language. */
export function badPattern(why: string, cause?: unknown): TypeError {
  return Object.assign(new TypeError(`fs.glob: ${why}.`, cause === undefined ? undefined : { cause }), { code: BAD_PATTERN });
}

/** This function gives the error of a count over its limit. */
function tooLarge(what: string, limit: number): RangeError {
  return Object.assign(new RangeError(`fs.glob: a search takes ${String(limit)} ${what} at most.`), { code: PATTERN_TOO_LARGE });
}

/** This function gives the count of the patterns that the braces of a pattern give. */
export function alternativesOf(pattern: string): number {
  // One level for each open brace: the alternatives before the last comma, and those after it
  const levels = [{ before: 0, last: 1 }];
  const close = (): void => {
    const { before, last } = levels.pop()!;
    levels.at(-1)!.last *= before + last;
  };
  for (const character of pattern) {
    const level = levels.at(-1)!;
    if (character === "{") levels.push({ before: 0, last: 1 });
    else if (character === "}" && levels.length > 1) close();
    else if (character === "," && levels.length > 1) {
      level.before += level.last;
      level.last = 1;
    }
  }
  while (levels.length > 1) close();
  return levels[0]!.last;
}

/** This function refuses a pattern that is over a limit or not in the language. The pattern has `/` between its names. */
export function checkPattern(pattern: string): void {
  if (pattern.length > PATTERN_LIMITS.letters) throw tooLarge("letters in a pattern", PATTERN_LIMITS.letters);
  if ((pattern.match(/\*+/g) ?? []).length > PATTERN_LIMITS.stars) throw tooLarge("stars in a pattern", PATTERN_LIMITS.stars);
  if (alternativesOf(pattern) > PATTERN_LIMITS.alternatives) throw tooLarge("alternatives of the braces of a pattern", PATTERN_LIMITS.alternatives);
  for (const [part, help] of OTHER_LANGUAGES) if (part.test(pattern)) throw badPattern(help);
  const text = pattern.replace(SET, "?");
  const group = text.search(GROUP);
  if (group !== -1 && text.lastIndexOf(")") > group) {
    throw badPattern("a group such as +(a|b) is not a part of the patterns. Write braces, for example {a,b}. To find the character itself, write it in a set, for example [(]");
  }
}

/** This function refuses a `..` after a wildcard: the search goes down from there, so it finds nothing. */
export function checkNoWayUp(afterWildcard: string): void {
  if (afterWildcard.split(/[/{},]/).includes("..")) throw badPattern("a pattern cannot go up with .. after its first wildcard");
}

/** This function refuses a list `ignore` with too many patterns. */
export function checkIgnoreCount(count: number): void {
  if (count > PATTERN_LIMITS.ignore) throw tooLarge("patterns in ignore", PATTERN_LIMITS.ignore);
}
