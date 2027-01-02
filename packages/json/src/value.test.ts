/**
 * The functions on JSON values: the own properties of a copy, the check of a shared object, and the
 * types of the inputs.
 */

import { afterEach, describe, expect, it, vi } from "vitest";
import type { JsonValue as HomeJsonValue } from "@mark1russell7/optional/read";
import { diffJson } from "./diff.js";
import { mergePatch } from "./merge.js";
import { applyPatch } from "./patch.js";
import { queryPath } from "./path.js";
import { lookup } from "./pointer.js";
import { validateJson } from "./schema.js";
import { mergeThreeWay } from "./three-way.js";
import { assertJson, BOM, cloneJson, jsonEqual, type JsonInput, type JsonValue } from "./value.js";
import { stringifyYaml } from "./yaml.js";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("put, through cloneJson", () => {
  it("uses defineProperty only for the key __proto__", () => {
    const value = JSON.parse('{"a":{"b":1},"constructor":2,"__proto__":{"c":3}}') as JsonValue;
    const define = vi.spyOn(Object, "defineProperty");
    const copy = cloneJson(value) as Record<string, unknown>;
    const keys = define.mock.calls.map(([, key]) => key);
    define.mockRestore();
    expect(keys).toEqual(["__proto__"]);
    expect(Object.keys(copy)).toEqual(["a", "constructor", "__proto__"]);
    expect(Object.getPrototypeOf(copy)).toBe(Object.prototype);
  });
});

describe("assertJson", () => {
  it("accepts an object that is at two places, and refuses an object that is in itself", () => {
    const shared = { x: [1] };
    expect(() => {
      assertJson({ a: shared, b: [shared, shared.x] }, "test");
    }).not.toThrow();
    const ring: unknown[] = [];
    ring.push({ ring });
    expect(() => {
      assertJson({ a: shared, ring }, "test");
    }).toThrow(expect.objectContaining({ code: "NOT_JSON", message: 'test: the value at "/ring/0/ring" refers to itself' }));
  });
});

/** A value with `levels` arrays, one in the other, and `inner` in the last one. */
function deep(levels: number, inner: unknown = 0): unknown {
  let value: unknown = inner;
  for (let level = 0; level < levels; level++) value = [value];
  return value;
}

describe("assertJson on a deep value", () => {
  it("accepts 100,000 levels, so its memory does not grow with the square of the depth", () => {
    // A copy of the path for each level has 5,000,000,000 tokens here, more than the memory of a test process
    expect(() => {
      assertJson(deep(100_000), "test");
    }).not.toThrow();
  });

  it("gives the pointer of a bad part in a deep value", () => {
    expect(() => {
      assertJson({ a: deep(3, [1, { "b/c": Number.NaN }]) }, "test");
    }).toThrow(expect.objectContaining({ code: "NOT_JSON", message: 'test: the value at "/a/0/0/0/1/b~1c" is the number NaN, which JSON does not have' }));
  });

  it("refuses a value with more levels than maxDepth", () => {
    const check = (value: unknown, maxDepth: number) => () => {
      assertJson(value, "test", maxDepth);
    };
    expect(check(deep(5), 5)).not.toThrow();
    expect(check(1, 1)).not.toThrow();
    expect(check(deep(6), 5)).toThrow(expect.objectContaining({ code: "LIMIT", message: "test: the value has more than 5 levels of arrays and objects" }));
  });

  it("counts the levels of a shared part at each of its places", () => {
    const shared = deep(3);
    const check = (levels: number, maxDepth: number) => () => {
      // The check sees the part at level 2 first, then the same part in `levels` more arrays
      assertJson([shared, deep(levels, shared), [shared]], "test", maxDepth);
    };
    expect(check(4, 8)).not.toThrow();
    expect(check(5, 8)).toThrow(expect.objectContaining({ code: "LIMIT" }));
    // The levels of a shared part go up to each part that holds it
    const holder = [shared];
    expect(() => {
      assertJson([shared, holder, deep(3, holder)], "test", 7);
    }).toThrow(expect.objectContaining({ code: "LIMIT" }));
    expect(() => {
      assertJson([shared, holder, deep(3, holder)], "test", 8);
    }).not.toThrow();
  });
});

describe("assertJson on a value with many shared parts", () => {
  it("refuses a small value that has a very large copy", () => {
    const nested = (levels: number): JsonInput => {
      let value: JsonInput = {};
      for (let level = 0; level < levels; level++) value = { a: value, b: value };
      return value;
    };
    expect(() => {
      assertJson(nested(10), "test");
    }).not.toThrow();
    expect(() => mergePatch(nested(40), {})).toThrow(expect.objectContaining({ code: "NOT_JSON", message: expect.stringContaining("json.merge: target: the shared parts of the value have more than 1000000 values") as unknown }));
  });
});

describe("jsonEqual", () => {
  it("compares own keys only", () => {
    // Each of the two has one key. The second has __proto__ only from its class, and that value has no keys, as the first
    expect(jsonEqual(JSON.parse('{"__proto__":{}}') as JsonValue, { a: 1 })).toBe(false);
  });
});

describe("the types of the inputs", () => {
  it("are read-only, and take the JSON value of @mark1russell7/optional/read with no cast", () => {
    const rows = [{ id: 1 }, { id: 2 }] as const;
    const home: HomeJsonValue = rows;
    const input: JsonInput = home;
    expect(diffJson(rows, home)).toEqual([]);
    expect(mergePatch(rows, input)).toEqual(rows);
    expect(applyPatch(home, [])).toEqual(rows);
    expect(mergeThreeWay(rows, home, input).merged).toEqual(rows);
    expect(queryPath(rows, "[*].id").map((match) => match.value)).toEqual([1, 2]);
    expect(lookup(home, ["0", "id"])).toEqual({ found: true, value: 1 });
    expect(validateJson(rows, { type: "array" }).valid).toBe(true);
    expect(stringifyYaml(home)).toBe("- id: 1\n- id: 2\n");
  });
});

describe("the functions that copy or write", () => {
  const bad = { a: [Number.NaN] } as unknown as JsonInput;
  it.each([
    ["diffJson, the first value", () => diffJson(bad, {}), "json.diff: from"],
    ["diffJson, the second value", () => diffJson({}, bad), "json.diff: to"],
    ["mergePatch, the target", () => mergePatch(bad, {}), "json.merge: target"],
    ["mergePatch, the patch", () => mergePatch({}, bad), "json.merge: patch"],
    ["applyPatch, the value", () => applyPatch(bad, []), "json.patch: value"],
    ["applyPatch, an operation", () => applyPatch({}, [{ op: "add", path: "/x", value: bad }]), "json.patch: the value of operation 0"],
    ["stringifyYaml", () => stringifyYaml(bad), "yaml.stringify: value"],
  ])("refuse a value that is not JSON: %s", (_name, run, label) => {
    expect(run).toThrow(expect.objectContaining({ code: "NOT_JSON", message: expect.stringContaining(`${label}: the value at "/a/0" is the number NaN`) as unknown }));
  });
});

it("BOM is the byte order mark", () => {
  expect(BOM.codePointAt(0)).toBe(0xfeff);
  expect(BOM).toHaveLength(1);
});
