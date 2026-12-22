import { describe, expect, it } from "vitest";
import { valuesEqual } from "./index.js";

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
});
