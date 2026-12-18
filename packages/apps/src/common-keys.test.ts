/**
 * The tests of `commonKeys`: the search of the patience sort gives the same keys as the table of n by m, which the diff used
 * before. The seeds come from `rigor-generators`. `SEED=<n>` gives other seeds, and a failure prints its seed.
 */

import { seedOf, seedsFrom } from "@mark1russell7/rigor-generators";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { commonKeys } from "./common-keys.js";

const SEEDS = seedsFrom(process.env["SEED"], [seedOf("apps: the common keys of two lists") | 0]);

/** The search of the first diff: a full table of n + 1 by m + 1. Its time and its memory grow with n times m. */
function tableKeys(a: readonly string[], b: readonly string[]): Set<string> {
  const table = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) table[i]![j] = a[i] === b[j] ? table[i + 1]![j + 1]! + 1 : Math.max(table[i + 1]![j]!, table[i]![j + 1]!);
  const kept = new Set<string>();
  for (let i = 0, j = 0; i < a.length && j < b.length; ) {
    if (a[i] === b[j]) {
      kept.add(a[i]!);
      i++;
      j++;
    } else if (table[i + 1]![j]! >= table[i]![j + 1]!) i++;
    else j++;
  }
  return kept;
}

/** This function tells if the keys of `kept` come in `list` in the order of `order`. */
const inOrder = (list: readonly string[], kept: Set<string>, order: readonly string[]): boolean => {
  const own = list.filter((key) => kept.has(key));
  const other = order.filter((key) => kept.has(key));
  return own.length === kept.size && own.every((key, index) => key === other[index]);
};

// Few names, so the two lists share many keys in many orders.
const listArb = fc.uniqueArray(fc.constantFrom(..."abcdefghijkl"), { maxLength: 12 });

describe.each(SEEDS)("the common keys of two lists, seed %i", (seed) => {
  it("gives the same keys as the table, in the order of the two lists", () => {
    fc.assert(
      fc.property(listArb, listArb, (a, b) => {
        const kept = commonKeys(a, b);
        // The two searches keep the same keys, so the diff gives the same changes as before.
        expect(kept).toEqual(tableKeys(a, b));
        expect(inOrder(a, kept, b)).toBe(true);
        expect(inOrder(b, kept, a)).toBe(true);
      }),
      { seed, numRuns: 1000 },
    );
  });
});

describe("the common keys of two lists", () => {
  it("gives all keys of equal lists, and no key of lists with no key in common", () => {
    expect([...commonKeys(["a", "b", "c"], ["a", "b", "c"])]).toEqual(["c", "b", "a"]);
    expect(commonKeys(["a", "b"], ["c", "d"]).size).toBe(0);
    expect(commonKeys([], ["a"]).size).toBe(0);
  });

  it("keeps the longest run of keys after a move", () => {
    // The key e moves to the start: the four other keys stay in their order.
    expect(new Set(commonKeys(["a", "b", "c", "d", "e"], ["e", "a", "b", "c", "d"]))).toEqual(new Set(["a", "b", "c", "d"]));
  });
});
