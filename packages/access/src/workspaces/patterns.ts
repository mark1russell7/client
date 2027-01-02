/**
 * The patterns of the label rules: globs over the attributes of a record.
 *
 * - `*` matches each text, also a text with a "/". The case of the letters and the spaces at the two ends do not count.
 * - A pattern of texts and stars gets a walk over the value. A pattern with `?`, a set or a group gets a regular expression.
 */

import { globToRegExp } from "@mark1russell7/files/glob";
import type { LabelRule, RulePattern } from "./model.js";

/** The attributes of a record that the rules read, for example `{ type: "folder", folder: "kit", role: "kit-review" }`. */
export type Subject = Readonly<Record<string, string | undefined>>;

/** The characters that make a pattern more than texts with stars between them. */
const GROUP = /[?[\]{}\\]/;

/** The most stars of a pattern that also has a `?`, a set or a group. Each star adds one power to the time of its regular expression. */
const GROUP_STARS_MAX = 3;

/** This function gives the end of a sentence that tells the problem of one pattern, or undefined. */
export function patternProblem(pattern: string): string | undefined {
  const stars = pattern.match(/\*+/g)?.length ?? 0;
  if (!GROUP.test(pattern) || stars <= GROUP_STARS_MAX) return undefined;
  return `a pattern with "?", "[" or "{" has at most ${GROUP_STARS_MAX} stars. Give a list of simple patterns.`;
}

/** A test of a value in the form of `valueKey`. */
type ValueTest = (key: string) => boolean;

/** This function gives the form of a value or a pattern for a test. An attribute is one segment: a "/" in it is a normal character. */
function valueKey(value: string): string {
  return value.trim().toLowerCase().replaceAll("/", "\u0000");
}

/** This function gives the test of texts with stars between them. It walks the value one time, so more stars need no more time. */
function starTest(parts: readonly string[]): ValueTest {
  const first = parts[0] as string;
  const last = parts[parts.length - 1] as string;
  return (key) => {
    if (parts.length === 1) return key === first;
    const end = key.length - last.length;
    if (!key.startsWith(first) || !key.endsWith(last) || end < first.length) return false;
    let at = first.length;
    for (const part of parts.slice(1, -1)) {
      const found = key.indexOf(part, at);
      if (found < 0 || found + part.length > end) return false;
      at = found + part.length;
    }
    return true;
  };
}

/** This function gives the test of one glob: `*` matches each text. The case of the letters does not count. */
function globTest(pattern: string): ValueTest {
  const key = valueKey(pattern);
  if (!GROUP.test(key)) return starTest(key.split(/\*+/));
  const regex = globToRegExp(key);
  return (value) => regex.test(value);
}

/** This function gives the test of a pattern: one glob, or a list of globs of which one must match. */
function patternTest(pattern: RulePattern): ValueTest {
  const tests = (typeof pattern === "string" ? [pattern] : pattern).map(globTest);
  return (key) => tests.some((test) => test(key));
}

/** This function tells if one value matches a pattern of a rule. A missing value matches no pattern. */
export function valueMatches(value: string | undefined, pattern: RulePattern): boolean {
  return value !== undefined && patternTest(pattern)(valueKey(value));
}

/** The tests of each rule. The memory goes with the rule. */
const ruleTests = new WeakMap<LabelRule, readonly (readonly [string, ValueTest])[]>();

/** This function tells if each pattern of a rule matches the attributes of a subject. An attribute that is not a text matches no pattern. */
export function ruleMatches(rule: LabelRule, subject: Subject): boolean {
  let tests = ruleTests.get(rule);
  if (tests === undefined) ruleTests.set(rule, (tests = Object.entries(rule.when).map(([key, pattern]) => [key, patternTest(pattern)] as const)));
  return tests.every(([key, test]) => {
    // An own field only: the key `constructor` reads nothing of the prototype
    const value: unknown = Object.hasOwn(subject, key) ? subject[key] : undefined;
    return typeof value === "string" && test(valueKey(value));
  });
}
