/**
 * The work of the diff and of the two merges on a deep value, and the equality that they share.
 *
 * Each test counts the reads of one property at the bottom of a value. The count is the same at each
 * depth. A function that compares or copies the whole rest at each level reads it one time for each level.
 */

import fc from "fast-check";
import { describe, expect, it, vi } from "vitest";
import { diffJson } from "./diff.js";
import { equality } from "./equality.js";
import { mergePatch } from "./merge.js";
import { mergeThreeWay } from "./three-way.js";
import { jsonEqual, type JsonInput, type JsonValue } from "./value.js";

/** A value with a counter of the reads of its member `watched`, which is at the bottom. */
function watched(depth: number, members: Record<string, JsonValue>, wrap: (inner: JsonInput) => JsonInput = (inner) => ({ in: inner })): { value: JsonInput; reads: () => number } {
  let count = 0;
  // The watched member comes first, so a comparison reads it before it finds a difference
  let value: JsonInput = {
    get watched() {
      count += 1;
      return 7;
    },
    ...members,
  };
  for (let level = 0; level < depth; level++) value = wrap(value);
  return { value, reads: () => count };
}

const inArray = (inner: JsonInput): JsonInput => [0, inner];

describe("the work does not grow with the square of the depth", () => {
  const SHALLOW = 10;
  const DEEP = 200;

  it.each([
    ["objects", undefined],
    ["arrays", inArray],
  ])("diffJson on %s", (_name, wrap) => {
    const readsAt = (depth: number): number => {
      const from = watched(depth, { a: 1 }, wrap);
      const to = watched(depth, { a: 2 }, wrap);
      expect(diffJson(from.value, to.value)).toHaveLength(1);
      return from.reads() + to.reads();
    };
    expect(readsAt(DEEP)).toBe(readsAt(SHALLOW));
  });

  it("mergePatch: the number of visits of an object is a straight line over the depth", () => {
    // A copy of a copy does not read the watched member again, so this test counts the lists of keys and members
    const visitsAt = (depth: number): number => {
      const target = watched(depth, {}).value;
      let patch: JsonInput = { a: 1 };
      for (let level = 0; level < depth; level++) patch = { in: patch };
      const keys = vi.spyOn(Object, "keys");
      const entries = vi.spyOn(Object, "entries");
      mergePatch(target, patch);
      const visits = keys.mock.calls.length + entries.mock.calls.length;
      keys.mockRestore();
      entries.mockRestore();
      return visits;
    };
    const [one, two, four] = [visitsAt(50), visitsAt(100), visitsAt(200)];
    expect(two).toBeGreaterThan(one);
    expect(four - two).toBe(2 * (two - one));
  });

  it("mergeThreeWay", () => {
    const readsAt = (depth: number): number => {
      const sides = [watched(depth, { a: 1, b: 1 }), watched(depth, { a: 2, b: 1 }), watched(depth, { a: 1, b: 2 })] as const;
      const { conflicts } = mergeThreeWay(sides[0].value, sides[1].value, sides[2].value);
      expect(conflicts).toEqual([]);
      return sides.reduce((sum, side) => sum + side.reads(), 0);
    };
    expect(readsAt(DEEP)).toBe(readsAt(SHALLOW));
  });
});

describe("equality", () => {
  it("gives the answer of jsonEqual, also when a question comes again for the parts", () => {
    const value = fc.letrec<{ node: JsonValue }>((tie) => ({
      node: fc.oneof(
        { depthSize: "small", withCrossShrink: true },
        fc.constantFrom<JsonValue>(null, true, 0, -0, "a"),
        fc.array(tie("node"), { maxLength: 3 }),
        fc.dictionary(fc.constantFrom("a", "b", "toString", "__proto__"), tie("node"), { maxKeys: 3 }),
      ),
    })).node;
    /** Each part of a value, with the value itself. */
    const partsOf = (part: JsonValue): JsonValue[] => [part, ...(part !== null && typeof part === "object" ? Object.values(part).flatMap(partsOf) : [])];
    fc.assert(
      fc.property(value, value, (a, b) => {
        const { equal } = equality();
        for (const one of partsOf(a)) for (const two of partsOf(b)) expect(equal(one, two)).toBe(jsonEqual(one, two));
      }),
      { numRuns: 300 },
    );
  });

  it("counts the pairs, and the keys of the objects that it lists", () => {
    const cells = Array<number>(1000).fill(0);
    const wide = Object.fromEntries(cells.map((_, index) => [`k${index}`, 0]));
    const workOf = (a: JsonInput, b: JsonInput): number => {
      const { equal, work } = equality();
      expect(equal(a, b)).toBe(false);
      return work();
    };
    // The two arrays, and their first items
    expect(workOf([1, ...cells], [2, ...cells])).toBe(2);
    expect(workOf([1, ...cells], [1])).toBe(1);
    expect(workOf({ ...wide, k0: 1 }, { ...wide, k0: 2 })).toBe(2002);
  });

  it("gives undefined as equal only to undefined", () => {
    const { equal } = equality();
    expect(equal(undefined, undefined)).toBe(true);
    expect(equal(undefined, null)).toBe(false);
    expect(equal({}, undefined)).toBe(false);
  });
});
