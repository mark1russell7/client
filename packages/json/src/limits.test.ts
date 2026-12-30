/**
 * The limits of work and of depth of the patch, the path query and the YAML parse. A small input
 * gives an answer or the error `LIMIT`, and it does not stop the process. `growth.test.ts` has the
 * growth of the time.
 */

import { describe, expect, it } from "vitest";
import { diffJson } from "./diff.js";
import { mergePatch } from "./merge.js";
import { applyPatch, type PatchOperation } from "./patch.js";
import { queryPath } from "./path.js";
import { cloneJson, jsonEqual, type JsonValue } from "./value.js";
import { parseYaml, stringifyYaml } from "./yaml.js";

/** The longest time of one call, in milliseconds. */
const ONE_SECOND = 1000;

const LIMIT: unknown = expect.objectContaining({ name: "JsonError", code: "LIMIT" });

/** This function examines that a call ends in less than one second, and gives its result or its error. */
function inOneSecond<T>(call: () => T): { result?: T; error?: unknown } {
  const start = Date.now();
  let outcome: { result?: T; error?: unknown };
  try {
    outcome = { result: call() };
  } catch (error) {
    outcome = { error };
  }
  expect(Date.now() - start).toBeLessThan(ONE_SECOND);
  return outcome;
}

/** An array in an array, with a count of levels. */
function nested(levels: number): JsonValue {
  let value: JsonValue = 1;
  for (let level = 0; level < levels; level++) value = [value];
  return value;
}

/** Objects in objects, with a count of levels. */
function chain(levels: number): JsonValue {
  let value: JsonValue = 1;
  for (let level = 0; level < levels; level++) value = { a: value };
  return value;
}

/** Copies of the whole value into itself: each one doubles the value. */
const doubling = (count: number): PatchOperation[] => Array.from({ length: count }, (_, index) => ({ op: "copy", from: "", path: `/k${index}` }));

/** A YAML text where each list names the list before it nine times. */
function aliasLevels(levels: number): string {
  const lists = Array.from({ length: levels }, (_, level) => `k${level + 1}: &a${level + 1} [${Array(9).fill(`*a${level}`).join(",")}]`);
  return ["k0: &a0 [x,x,x,x,x,x,x,x,x]", ...lists].join("\n");
}

describe("the limit of a patch", () => {
  it("refuses copies that multiply the value, in less than one second", () => {
    expect(inOneSecond(() => applyPatch({}, doubling(26))).error).toEqual(LIMIT);
    expect(Object.keys(applyPatch({}, doubling(10)) as object)).toHaveLength(10);
  });

  it("counts the values that copy and test read, the long texts and the items that a change moves", () => {
    const copy: PatchOperation[] = [{ op: "copy", from: "/a", path: "/b" }];
    const steps = (value: JsonValue, patch: PatchOperation[], maxSteps: number) => () => applyPatch(value, patch, { maxSteps });
    expect(steps({ a: [1, 2] }, copy, 3)()).toEqual({ a: [1, 2], b: [1, 2] });
    expect(steps({ a: [1, 2] }, copy, 2)).toThrow(LIMIT);
    expect(steps({ a: "x".repeat(160) }, copy, 11)()).toHaveProperty("b");
    expect(steps({ a: "x".repeat(160) }, copy, 10)).toThrow(LIMIT);
    expect(steps({ a: { ["x".repeat(160)]: 1 } }, copy, 12)()).toHaveProperty("b");
    expect(steps({ a: { ["x".repeat(160)]: 1 } }, copy, 11)).toThrow(LIMIT);
    expect(steps({ a: [1, 2] }, [{ op: "test", path: "/a", value: [1, 2] }], 3)()).toEqual({ a: [1, 2] });
    expect(steps({ a: [1, 2] }, [{ op: "test", path: "/a", value: [1, 2] }], 2)).toThrow(LIMIT);
    const wide = Array<JsonValue>(4096).fill(0);
    const changes: PatchOperation[] = [{ op: "add", path: "/0", value: 1 }, { op: "remove", path: "/0" }];
    for (const change of changes) {
      expect(steps(wide, [change], 4)()).toHaveLength(change.op === "add" ? 4097 : 4095);
      expect(steps(wide, [change], 3)).toThrow(LIMIT);
    }
    expect(steps(wide, [{ op: "add", path: "/-", value: 1 }], 1)()).toHaveLength(4097);
  });

  it("refuses a result with more than 1000 levels", () => {
    const deeper: PatchOperation[] = [{ op: "move", from: "/v", path: "/w/0" }];
    expect(applyPatch({ v: nested(998), w: [] }, deeper)).toEqual({ w: [nested(998)] });
    expect(() => applyPatch({ v: nested(999), w: [] }, deeper)).toThrow(LIMIT);
    expect(() => applyPatch({ v: nested(999), w: [] }, [{ op: "copy", from: "/v", path: "/w/0" }])).toThrow(LIMIT);
  });

  it("does not change its input when it refuses", () => {
    const value = { a: [1] };
    expect(() => applyPatch(value, doubling(26))).toThrow(LIMIT);
    expect(value).toEqual({ a: [1] });
  });
});

describe("the limit of a path query", () => {
  it("refuses deep steps that multiply the matches, in less than one second", () => {
    const deep = chain(30);
    expect(inOneSecond(() => queryPath(deep, `$${"..*".repeat(8)}`)).error).toEqual(LIMIT);
    expect(inOneSecond(() => queryPath(deep, `$${"..*".repeat(4)}`)).result).toHaveLength(27_405);
  });

  it("reads each item of a wide array, in less than one second", () => {
    const rows = Array.from({ length: 300_000 }, (_, index) => ({ name: index }));
    const { result } = inOneSecond(() => queryPath({ rows }, "rows[*].name"));
    expect(result).toHaveLength(300_000);
    expect(result?.at(-1)).toEqual({ tokens: ["rows", 299_999, "name"], value: 299_999 });
  });

  it("counts the values that it reaches and the tokens of the matches", () => {
    // One step for the root, one step for each item, and one step for the token of each match
    expect(queryPath([1, 2], "*", { maxSteps: 5 })).toHaveLength(2);
    expect(() => queryPath([1, 2], "*", { maxSteps: 4 })).toThrow(LIMIT);
  });

  it("reads a path with many steps and a value with many levels with no overflow of the stack", () => {
    expect(queryPath(1, `a${".a".repeat(100_000)}`)).toEqual([]);
    expect(queryPath(nested(1000), "..*")).toHaveLength(1000);
  });
});

describe("the limit of the YAML parse", () => {
  it("refuses aliases that multiply the value, in less than one second", () => {
    expect(inOneSecond(() => parseYaml(aliasLevels(9))).error).toEqual(LIMIT);
    expect(inOneSecond(() => parseYaml(aliasLevels(3))).result).toHaveProperty("k3");
  });

  it("reads a map with 40,000 keys, in less than one second", () => {
    const text = Array.from({ length: 40_000 }, (_, index) => `key-${index}: ${index}`).join("\n");
    expect(Object.keys(inOneSecond(() => parseYaml(text)).result as object)).toHaveLength(40_000);
  });

  it("reads many aliases of a small value: the limit counts the copies, and not the aliases", () => {
    const value = parseYaml(`- &a [1]\n${"- *a\n".repeat(5000)}`) as JsonValue[];
    expect(value).toHaveLength(5001);
    expect(value[5000]).toEqual([1]);
    expect(value[5000]).not.toBe(value[4999]);
  });

  it("counts the values that the aliases of all documents copy", () => {
    const text = "- &a [1, 2]\n- *a\n";
    expect(parseYaml(text, { maxSteps: 3 })).toEqual([[1, 2], [1, 2]]);
    expect(() => parseYaml(text, { maxSteps: 2 })).toThrow(LIMIT);
    expect(() => parseYaml(`${text}---\n${text}`, { all: true, maxSteps: 5 })).toThrow(LIMIT);
    expect(parseYaml("- [1, 2]\n- [1, 2]\n", { maxSteps: 1 })).toEqual([[1, 2], [1, 2]]);
  });

  it.each([
    ["flow lists", (levels: number) => "[".repeat(levels) + "]".repeat(levels)],
    ["block lists", (levels: number) => `${"- ".repeat(levels)}1`],
    ["flow maps", (levels: number) => `${"{a: ".repeat(levels)}1${"}".repeat(levels)}`],
  ])("gives LIMIT for more than 500 levels of %s, and not an overflow of the stack", (_name, text) => {
    expect(() => parseYaml(text(500))).not.toThrow();
    expect(() => parseYaml(text(501))).toThrow(LIMIT);
    expect(inOneSecond(() => parseYaml(text(20_000))).error).toEqual(LIMIT);
  });

  it("gives LIMIT for the levels that an alias adds", () => {
    const text = (levels: number): string => `- &a ${"[".repeat(levels)}${"]".repeat(levels)}\n- [*a]\n`;
    expect(parseYaml(text(498))).toHaveLength(2);
    expect(() => parseYaml(text(499))).toThrow(LIMIT);
  });

  it("writes 500 levels, and gives LIMIT for more", () => {
    for (const make of [nested, chain]) {
      expect(jsonEqual(parseYaml(stringifyYaml(make(500))), make(500))).toBe(true);
      expect(() => stringifyYaml(make(501))).toThrow(LIMIT);
      expect(() => stringifyYaml(make(50_000))).toThrow(LIMIT);
    }
  });
});

describe("the count of a limit", () => {
  it.each([0, -1, 1.5, Number.NaN])("refuses the count %s", (maxSteps) => {
    expect(() => applyPatch(1, [], { maxSteps })).toThrow(RangeError);
    expect(() => queryPath(1, "$", { maxSteps })).toThrow(RangeError);
    expect(() => parseYaml("1", { maxSteps })).toThrow(RangeError);
  });

  it("has no limit of steps with Infinity", () => {
    expect(applyPatch({}, doubling(3), { maxSteps: Infinity })).toHaveProperty("k2");
    expect(queryPath([1], "*", { maxSteps: Infinity })).toHaveLength(1);
    expect(parseYaml(aliasLevels(1), { maxSteps: Infinity })).toHaveProperty("k1");
  });
});

describe("the levels of a value", () => {
  it("copies and compares a value with 1000 levels", () => {
    expect(jsonEqual(cloneJson(nested(1000)), nested(1000))).toBe(true);
    expect(jsonEqual(cloneJson(chain(1000)), chain(1000))).toBe(true);
  });

  it("merges a patch with 1000 levels", () => {
    expect(jsonEqual(mergePatch({}, chain(1000)), chain(1000))).toBe(true);
    expect(() => mergePatch({}, chain(1001))).toThrow(LIMIT);
  });

  it.each([
    ["1001 lists", nested(1001), nested(1001)],
    ["50,000 lists", nested(50_000), nested(50_000)],
    ["50,000 objects", chain(50_000), chain(50_000)],
  ])("gives LIMIT for %s, and not an overflow of the stack", (_name, value, same) => {
    expect(() => cloneJson(value)).toThrow(LIMIT);
    expect(() => jsonEqual(value, same)).toThrow(LIMIT);
    expect(() => applyPatch(value, [])).toThrow(LIMIT);
    expect(() => mergePatch({}, { value })).toThrow(LIMIT);
    expect(() => diffJson({}, { value })).toThrow(LIMIT);
  });
});
