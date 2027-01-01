/**
 * The diff of arrays: the shortest list of changes, and its limit of work. The laws of the diff with
 * `applyPatch` are in `patch.test.ts`.
 */

import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { diffJson } from "./diff.js";
import { applyPatch, type PatchOperation } from "./patch.js";

const numbers = (count: number, from = 0): number[] => Array.from({ length: count }, (_, index) => from + index);

/** The number of items that leave or come in a patch: a `replace` does the two. */
const edits = (patch: readonly PatchOperation[]): number => patch.reduce((sum, { op }) => sum + (op === "replace" ? 2 : 1), 0);

/** The length of the longest common subsequence of two lists: the textbook table. */
function shared(a: readonly number[], b: readonly number[]): number {
  let row = Array<number>(b.length + 1).fill(0);
  for (const item of a) {
    const next = [0];
    b.forEach((other, index) => next.push(item === other ? row[index]! + 1 : Math.max(row[index + 1]!, next[index]!)));
    row = next;
  }
  return row.at(-1)!;
}

describe("diffJson on arrays", () => {
  it("gives one remove for each of two items that are far apart", () => {
    const from = numbers(1000).map((id) => ({ id, name: `item ${id}` }));
    const to = from.filter(({ id }) => id !== 10 && id !== 900);
    expect(diffJson(from, to)).toEqual([
      { op: "remove", path: "/10" },
      { op: "remove", path: "/899" },
    ]);
  });

  it("gives one add for each of two items that are far apart", () => {
    const to = numbers(300);
    const from = to.filter((id) => id !== 10 && id !== 200);
    expect(diffJson(from, to)).toEqual([
      { op: "add", path: "/10", value: 10 },
      { op: "add", path: "/200", value: 200 },
    ]);
  });

  it("gives a diff of the members for an item that changed, and not a new item", () => {
    const from = numbers(5).map((id) => ({ id, name: "a" }));
    const to = from.map((item) => (item.id === 3 ? { ...item, name: "b" } : item)).slice(1);
    expect(diffJson(from, to)).toEqual([
      { op: "remove", path: "/0" },
      { op: "replace", path: "/2/name", value: "b" },
    ]);
  });

  it("gives the shortest list of changes for arrays of simple values", () => {
    const list = fc.array(fc.integer({ min: 0, max: 4 }), { maxLength: 12 });
    fc.assert(
      fc.property(list, list, (from, to) => {
        const patch = diffJson(from, to);
        expect(applyPatch(from, patch)).toEqual(to);
        expect(edits(patch)).toBe(from.length + to.length - 2 * shared(from, to));
      }),
      { numRuns: 1000 },
    );
  });

  it("counts the keys of wide objects in the limit of work", () => {
    const row = (first: number): Record<string, number> => Object.fromEntries(numbers(200).map((index) => [`k${index}`, index === 0 ? first : 0]));
    const from = numbers(200).map(row);
    const to = numbers(200, 5000).map(row);
    const keys = Object.keys;
    let listed = 0;
    Object.keys = (value: object): string[] => {
      const list = keys(value);
      listed += list.length;
      return list;
    };
    try {
      expect(diffJson(from, to)).toHaveLength(200);
    } finally {
      Object.keys = keys;
    }
    // Without the count, the search lists 32,000,000 keys
    expect(listed).toBeLessThan(3_000_000);
  });

  it("gives a correct patch after the limit of work", () => {
    // No item of the middle is in the two arrays, so the search stops at its limit
    const from = [-1, ...numbers(1000), -2];
    const to = [-1, ...numbers(1000, 5000), -2];
    const patch = diffJson(from, to);
    expect(patch).toHaveLength(1000);
    expect(applyPatch(from, patch)).toEqual(to);
  });
});
