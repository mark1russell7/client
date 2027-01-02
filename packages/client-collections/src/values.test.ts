import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { deepEq, valuesEqual } from "./index.js";

describe("valuesEqual", () => {
  it("compares JSON values by their content", () => {
    expect(valuesEqual({ a: [1, { b: null }], c: "x" }, { c: "x", a: [1, { b: null }] })).toBe(true);
    expect(valuesEqual({ a: 1, b: undefined }, { a: 1 })).toBe(true);
    expect(valuesEqual([1, 2], [2, 1])).toBe(false);
    expect(valuesEqual({ a: 1 }, { a: 1, b: 2 })).toBe(false);
    expect(valuesEqual([], {})).toBe(false);
    expect(valuesEqual(null, {})).toBe(false);
  });

  it("compares two dates by their time, and each other instance by its identity", () => {
    expect(valuesEqual({ at: new Date(5) }, { at: new Date(5) })).toBe(true);
    expect(valuesEqual({ at: new Date(5) }, { at: new Date(6) })).toBe(false);
    const map = new Map();
    expect(valuesEqual(map, map)).toBe(true);
    expect(valuesEqual(map, new Map())).toBe(false);
  });

  it("does not take an inherited member for a field of the other value", () => {
    for (const name of ["toString", "constructor", "hasOwnProperty"]) {
      expect(valuesEqual({ [name]: undefined, a: 1 }, { a: 1 })).toBe(true);
      expect(valuesEqual({ [name]: 1 }, { a: 1 })).toBe(false);
      expect(valuesEqual({ [name]: Object.prototype[name as "toString"] }, {})).toBe(false);
    }
    const withProto = JSON.parse('{"__proto__":{"a":1}}') as unknown;
    expect(valuesEqual(withProto, { b: 1 })).toBe(false);
    expect(valuesEqual({ b: 1 }, withProto)).toBe(false);
    expect(valuesEqual(withProto, JSON.parse('{"__proto__":{"a":1}}'))).toBe(true);
    expect(valuesEqual(withProto, JSON.parse('{"__proto__":{"a":2}}'))).toBe(false);
  });

  it("reads a hole of an array as undefined, in each order", () => {
    const hole = new Array<unknown>(2);
    expect(valuesEqual(hole, [1, 2])).toBe(false);
    expect(valuesEqual([1, 2], hole)).toBe(false);
    expect(valuesEqual(hole, [undefined, undefined])).toBe(true);
    expect(valuesEqual([undefined, undefined], hole)).toBe(true);
  });

  it("gives one answer for the two orders of its inputs, and true for a copy", () => {
    const key = fc.constantFrom("a", "b", "toString", "__proto__");
    const { value } = fc.letrec((tie) => ({
      value: fc.oneof(
        { maxDepth: 3 },
        fc.constantFrom<unknown>(undefined, null, 0, 1, "", "a", true),
        fc.array(tie("value"), { maxLength: 3 }),
        fc.array(fc.tuple(key, tie("value")), { maxLength: 3 }).map((entries): unknown => {
          const object: Record<string, unknown> = {};
          for (const [name, item] of entries) Object.defineProperty(object, name, { value: item, enumerable: true, configurable: true, writable: true });
          return object;
        }),
      ),
    }));
    fc.assert(
      fc.property(value, value, (a, b) => {
        expect(valuesEqual(a, b)).toBe(valuesEqual(b, a));
        expect(valuesEqual(a, structuredClone(a))).toBe(true);
      }),
      { seed: 7, numRuns: 500 },
    );
  });

  it("differs from deepEq for a key with undefined and for two maps with the same entries", () => {
    expect([valuesEqual({ a: undefined }, {}), deepEq({ a: undefined }, {})]).toEqual([true, false]);
    expect([valuesEqual(new Map([[1, 2]]), new Map([[1, 2]])), deepEq(new Map([[1, 2]]), new Map([[1, 2]]))]).toEqual([false, true]);
  });
});
