/**
 * The equality of JSON values for a function that asks for it at each level of a value.
 *
 * A diff or a merge asks first for two whole values, then for their members, then for the members of
 * these. With `jsonEqual`, each question reads the values again to the bottom, so the work grows with
 * the square of the depth. This equality keeps the answers that the next level asks for, so each pair
 * of parts costs one comparison.
 */

import { hasOwn, type JsonInput } from "./value.js";

/** This function gives true when two values are equal. The rule is that of `jsonEqual`, and `undefined` is equal only to `undefined`. */
export type Equality = (a: JsonInput | undefined, b: JsonInput | undefined) => boolean;

/** The equality of one call, with its work. */
export interface CountedEquality {
  readonly equal: Equality;
  /** This function gives the number of pairs that the equality compared. */
  readonly compared: () => number;
}

/** The members of an object or the items of an array. */
type Members = { readonly [key: string | number]: JsonInput };

/** The keys of an object, or the indexes of an array. */
const keysOf = (value: object): readonly (string | number)[] => (Array.isArray(value) ? [...value.keys()] : Object.keys(value));

/** This function makes the equality of one call. The values must not change during the call. */
export function equality(): CountedEquality {
  const answers = new Map<object, Map<object, boolean>>();
  let count = 0;
  const keep = (a: unknown, b: unknown, answer: boolean): void => {
    if (a === null || b === null || typeof a !== "object" || typeof b !== "object") return;
    const known = answers.get(a);
    if (known === undefined) answers.set(a, new Map([[b, answer]]));
    else known.set(b, answer);
  };
  const equal: Equality = (a, b) => {
    count += 1;
    if (a === b) return true;
    if (a === undefined || b === undefined || a === null || b === null || typeof a !== "object" || typeof b !== "object") return false;
    const known = answers.get(a)?.get(b);
    if (known !== undefined) return known;
    if (Array.isArray(a) !== Array.isArray(b)) return false;
    const keys = keysOf(a);
    if (keys.length !== keysOf(b).length) return false;
    const one = a as Members;
    const two = b as Members;
    const different = keys.findIndex((key) => !(hasOwn(two, String(key)) && equal(one[key], two[key])));
    if (different === -1) return true;
    // The caller goes into two values that differ, and asks for their parts. It does not go into two equal values
    for (const key of keys.slice(0, different)) keep(one[key], two[key], true);
    const last = keys[different]!;
    if (hasOwn(two, String(last))) keep(one[last], two[last], false);
    return false;
  };
  return { equal, compared: () => count };
}
