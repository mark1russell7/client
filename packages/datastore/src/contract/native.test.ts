/** The cells and the runs of the texts in the language of a store, with a store of the test. */

import { rejects } from "@mark1russell7/rigor-testkit";
import { describe, expect, it } from "vitest";
import { cellOfStore, nativeOf, type NativeRun } from "./native.js";

describe("a cell of a store", () => {
  it.each([
    [undefined, null],
    [null, null],
    ["a", "a"],
    [true, true],
    [1.5, 1.5],
    [Infinity, "Infinity"],
    [NaN, "NaN"],
    [7n, 7],
    [2n ** 60n, "1152921504606846976"],
    [new Date(0), "1970-01-01T00:00:00.000Z"],
    [new Date(NaN), null],
    [new Uint8Array([1, 2, 255]), "AQL/"],
    [[1n, [NaN]], [1, ["NaN"]]],
    [{ a: 2n, b: { c: undefined } }, { a: 2, b: { c: null } }],
  ])("%s is a value of JSON", (cell, value) => {
    expect(cellOfStore(cell)).toEqual(value);
  });
});

describe("the record of a run that failed", () => {
  it.each([
    [Object.assign(new Error("no table"), { code: "42P01" }), "42P01"],
    [new RangeError("too much"), "RangeError"],
    ["only words", "_OTHER"],
  ])("has the code or the name of the error %s, and not its words", async (error, words) => {
    const runs: NativeRun[] = [];
    const native = nativeOf({ system: "other", send: () => Promise.reject(error), options: { record: (run) => void runs.push(run) }, check: () => undefined, observe: (_mode, run) => run(), isRefusal: () => false, now: () => 5 });
    expect(await rejects(() => native.read("SELECT 1"), "a failed text")).toBe(error);
    expect(runs).toEqual([{ at: 5, ms: 0, system: "other", mode: "read", text: "SELECT 1", values: [], outcome: "error", rows: 0, error: words }]);
  });
});
