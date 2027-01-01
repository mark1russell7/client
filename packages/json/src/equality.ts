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
  /** This function gives the work up to now: the pairs that the equality compared, and the keys of the objects that it listed. */
  readonly work: () => number;
}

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
  /**
   * The equality of parts, in order, with `pair` for the two parts at an index. It keeps the answers up to
   * the first difference: the caller goes into two values that differ, and asks for their parts. It does
   * not go into two equal values.
   */
  const equalParts = (length: number, pair: (index: number) => readonly [JsonInput | undefined, JsonInput | undefined]): boolean => {
    for (let index = 0; index < length; index++) {
      if (equal(...pair(index))) continue;
      for (let before = 0; before < index; before++) keep(...pair(before), true);
      keep(...pair(index), false);
      return false;
    }
    return true;
  };
  const equal: Equality = (a, b) => {
    count += 1;
    if (a === b) return true;
    if (a === undefined || b === undefined || a === null || b === null || typeof a !== "object" || typeof b !== "object") return false;
    const known = answers.get(a)?.get(b);
    if (known !== undefined) return known;
    if (Array.isArray(a) || Array.isArray(b)) {
      return Array.isArray(a) && Array.isArray(b) && a.length === b.length && equalParts(a.length, (index) => [a[index] as JsonInput, b[index] as JsonInput]);
    }
    const one = a as { readonly [key: string]: JsonInput };
    const two = b as { readonly [key: string]: JsonInput };
    const keys = Object.keys(one);
    const other = Object.keys(two).length;
    count += keys.length + other;
    return keys.length === other && equalParts(keys.length, (index) => [one[keys[index]!], hasOwn(two, keys[index]!) ? two[keys[index]!] : undefined]);
  };
  return { equal, work: () => count };
}
