/**
 * The time of the matches of one search of `fs.glob`.
 *
 * A pattern becomes a regular expression, and an expression with many stars can need seconds for one long name. In that
 * time the process does nothing else, and no abort arrives. So the search estimates the steps of each match:
 * - A match with few steps runs directly. That is the case for almost each pattern.
 * - A match that can have many steps runs in `node:vm` with a time limit, because only that stops an expression.
 *
 * A match over the limit ends the search with the code `ERR_FS_PATTERN_TOO_SLOW`.
 */

import { setImmediate as nextTurn } from "node:timers/promises";
import { createContext, Script } from "node:vm";
import { alternativesOf } from "./pattern-limits.js";

/** The code of a pattern whose match takes too long. */
export const PATTERN_TOO_SLOW = "ERR_FS_PATTERN_TOO_SLOW";

/** The longest time of one match in milliseconds. */
const MATCH_MS = 100;

/** The longest time of all the slow matches of one search in milliseconds. */
const SEARCH_MS = 2000;

/** A match with more steps than this runs with a time limit. So many steps take about as long as the start of `node:vm`. */
const DIRECT_STEPS = 100_000;

/** The longest time in milliseconds that a search works before it lets the other work of the process run. */
const TURN_MS = 10;

/** A `**` that is a whole name of the pattern, or of an alternative in braces. Only that one goes into folders. */
const DEEP = /(?<![^/{,])\*\*(?![^/},])/g;

/** The stars of a pattern. They tell how many ways a match can try. */
export interface PatternStars {
  /** The count of patterns that the braces give. */
  readonly alternatives: number;
  /** The count of `**` that match names. */
  readonly deep: number;
  /** The count of the other stars in each name of the pattern. */
  readonly names: readonly number[];
}

/** This function counts the stars of a pattern. */
export function starsOf(glob: string): PatternStars {
  const names = glob.replace(DEEP, "").split("/");
  return { alternatives: alternativesOf(glob), deep: glob.match(DEEP)?.length ?? 0, names: names.map((name) => name.match(/\*+/g)?.length ?? 0) };
}

/** The count of ways to put `count` stars on a name of `size` letters: `size ** count / count!`, and 1 at least. */
function ways(size: number, count: number): number {
  let result = 1;
  for (let star = 1; star <= count; star += 1) result *= size / star;
  return Math.max(1, result);
}

/** This function estimates the most steps of a match of a path. */
export function stepsOf({ alternatives, deep, names }: PatternStars, path: string): number {
  let depth = 1;
  let longest = 0;
  for (let from = 0; ; depth += 1) {
    const end = path.indexOf("/", from);
    longest = Math.max(longest, (end === -1 ? path.length : end) - from);
    if (end === -1) break;
    from = end + 1;
  }
  let steps = 0;
  // A failure in a name tries each way of the names before it again
  let before = 1;
  for (const stars of names) {
    steps += before * ways(longest, stars);
    before *= ways(longest, stars - 1);
  }
  return alternatives * ways(depth, deep) * steps;
}

/** The time of the matches of one search. */
export class MatchTime {
  #left = SEARCH_MS;
  #turn = performance.now();
  readonly #stop: () => void;
  #script: { readonly run: Script; readonly context: { match?: () => boolean } } | undefined;

  /** `stop` throws when the search must end. Each turn calls it. */
  constructor(stop: () => void = () => {}) {
    this.#stop = stop;
  }

  /** This function tells if a path matches. `steps` is the estimate of `stepsOf()`. */
  test(expression: RegExp, path: string, steps: number): boolean {
    if (steps <= DIRECT_STEPS) return expression.test(path);
    const { run, context } = (this.#script ??= { run: new Script("match()"), context: createContext({}) });
    context.match = () => expression.test(path);
    const start = performance.now();
    try {
      return run.runInContext(context, { timeout: Math.max(1, Math.ceil(Math.min(MATCH_MS, this.#left))) }) as boolean;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ERR_SCRIPT_EXECUTION_TIMEOUT") throw error;
      const message = "fs.glob: the match of a pattern takes too long. Use fewer stars in one name of the pattern.";
      throw Object.assign(new RangeError(message, { cause: error }), { code: PATTERN_TOO_SLOW });
    } finally {
      // The first millisecond is the start of the script, and not the work of the pattern
      this.#left -= Math.max(0, performance.now() - start - 1);
    }
  }

  /** This function tells if the search worked for 10 milliseconds since the last turn. */
  isDue(): boolean {
    return performance.now() - this.#turn >= TURN_MS;
  }

  /** This function lets the other work of the process run. Thus an abort arrives, and it ends the search here. */
  async turn(): Promise<void> {
    await nextTurn();
    this.#turn = performance.now();
    this.#stop();
  }
}
