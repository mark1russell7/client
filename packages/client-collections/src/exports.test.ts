/** The names of the package root: each value of the general package `@mark1russell7/collections` is there. */

import { describe, expect, it } from "vitest";
import * as home from "@mark1russell7/collections";
import * as root from "./index.js";

describe("the package root", () => {
  it("gives each value of the general package, and the same value", () => {
    const names = Object.keys(home);
    expect(names.filter((name) => !(name in root))).toEqual([]);
    expect(names.filter((name) => (root as Record<string, unknown>)[name] !== (home as Record<string, unknown>)[name])).toEqual([]);
  });

  it("gives the types of the integer ranges, the locks, the removals and the parts", () => {
    const set: root.RangeSet = root.addRange([], { start: 0, end: 2 } satisfies root.IntegerRange);
    const limit: root.PartsLimit<number> = { count: 2 };
    const gate: root.Semaphore = root.semaphore(1);
    const lock: root.RwLock = root.rwLock();
    expect([root.rangeLength(set), [...root.partsOf([1, 2, 3], limit)].length, typeof gate, typeof lock]).toEqual([2, 2, "object", "object"]);
  });
});
