/**
 * The procedures of @procedures/json through a registry (roadmap R39): each procedure, the pure
 * effects, the refusal of the prototype keys (roadmap R6), and the refusal of values that are not
 * JSON. The inputs come from `JSON.parse`, as from a transport, so a key `__proto__` is an own key.
 */

import { describe, expect, it } from "vitest";
import * as z from "zod";
import { PURE_EFFECTS, callerOf, createRegistry } from "@procedures/client";
import { jsonModule, registerJsonProcedures } from "./module.js";
import type { CsvParseOutput, CsvStringifyOutput, JsonDiffOutput, JsonMergeOutput, JsonMergeThreeWayOutput, JsonPatchOutput, JsonQueryOutput, JsonValidateOutput, YamlParseOutput, YamlStringifyOutput } from "./types.js";

const caller = callerOf(jsonModule);
const call = <T>(key: string, input: unknown): Promise<T> => caller<T>(key.split("."), input);

/** An input as a transport gives it: parsed from JSON text. */
const wire = (text: string): unknown => JSON.parse(text) as unknown;

async function failure(promise: Promise<unknown>): Promise<Error> {
  const error = await promise.then(
    () => undefined,
    (thrown: unknown) => thrown,
  );
  expect(error).toBeInstanceOf(Error);
  return error as Error;
}

describe("the module", () => {
  it("has ten pure procedures", () => {
    const keys = jsonModule.procedures.map((procedure) => procedure.path.join("."));
    expect(keys).toEqual(["json.query", "json.patch", "json.diff", "json.merge", "json.mergeThreeWay", "json.validate", "yaml.parse", "yaml.stringify", "csv.parse", "csv.stringify"]);
    for (const procedure of jsonModule.procedures) {
      expect((procedure.metadata as { effects?: unknown }).effects, procedure.path.join(".")).toBe(PURE_EFFECTS);
    }
    const global = createRegistry();
    registerJsonProcedures(global);
    expect(global.get(["yaml", "parse"])).toBeDefined();
  });
});

describe("json.query", () => {
  const value = { items: [{ id: 1 }, { id: 2 }], "a/b": true };

  it("gives the value at a pointer, or found: false", async () => {
    expect(await call<JsonQueryOutput>("json.query", { value, pointer: "/items/1/id" })).toEqual({ found: true, value: 2, matches: [{ pointer: "/items/1/id", value: 2 }] });
    expect(await call<JsonQueryOutput>("json.query", { value, pointer: "/a~1b" })).toMatchObject({ found: true, value: true });
    expect(await call<JsonQueryOutput>("json.query", { value, pointer: "/items/5" })).toEqual({ found: false, matches: [] });
    expect(await call<JsonQueryOutput>("json.query", { value: null, pointer: "" })).toEqual({ found: true, value: null, matches: [{ pointer: "", value: null }] });
  });

  it("gives each match of a path", async () => {
    expect(await call<JsonQueryOutput>("json.query", { value, path: "items[*].id" })).toEqual({
      found: true,
      value: 1,
      matches: [
        { pointer: "/items/0/id", value: 1 },
        { pointer: "/items/1/id", value: 2 },
      ],
    });
    expect(await call<JsonQueryOutput>("json.query", { value, path: "$..missing" })).toEqual({ found: false, matches: [] });
  });

  it("accepts each pointer that it gives, also with a prototype key of the data", async () => {
    const data = wire('{"value":{"__proto__":{"id":1},"b":{"constructor":{"id":2}}},"path":"$..id"}') as { value: unknown };
    const { matches } = await call<JsonQueryOutput>("json.query", data);
    expect(matches).toEqual([
      { pointer: "/__proto__/id", value: 1 },
      { pointer: "/b/constructor/id", value: 2 },
    ]);
    for (const match of matches) expect(await call<JsonQueryOutput>("json.query", { value: data.value, pointer: match.pointer })).toMatchObject({ found: true, value: match.value });
  });

  it("reads only own keys, and refuses an input with both or none of pointer and path", async () => {
    expect(await call<JsonQueryOutput>("json.query", { value, pointer: "/__proto__/toString" })).toEqual({ found: false, matches: [] });
    expect(await call<JsonQueryOutput>("json.query", { value, path: "items.constructor" })).toEqual({ found: false, matches: [] });
    expect(await failure(call("json.query", { value, pointer: "", path: "$" }))).toMatchObject({ code: "INVALID_POINTER" });
    expect(await failure(call("json.query", { value }))).toMatchObject({ code: "INVALID_POINTER" });
  });
});

describe("json.query with matchValues: false", () => {
  it("gives the value one time, and each match has only its pointer", async () => {
    expect(await call<JsonQueryOutput>("json.query", { value: { a: [1, 2] }, path: "a[*]", matchValues: false })).toEqual({ found: true, value: 1, matches: [{ pointer: "/a/0" }, { pointer: "/a/1" }] });
  });
});

describe("json.mergeThreeWay", () => {
  it("joins the two changes, and gives a conflict as data", async () => {
    const base = { a: 1, b: 1, c: 1 };
    expect(await call<JsonMergeThreeWayOutput>("json.mergeThreeWay", { base, ours: { ...base, a: 2 }, theirs: { ...base, b: 2 } })).toEqual({ merged: { a: 2, b: 2, c: 1 }, conflicts: [] });
    expect(await call<JsonMergeThreeWayOutput>("json.mergeThreeWay", { base: { a: 1 }, ours: {}, theirs: { a: 2 } })).toEqual({ merged: {}, conflicts: [{ path: "/a", base: 1, theirs: 2 }] });
  });

  it("reads an absent field as no value, and null as a value", async () => {
    expect(await call<JsonMergeThreeWayOutput>("json.mergeThreeWay", { ours: { a: 1 }, theirs: { b: 2 } })).toEqual({ merged: { a: 1, b: 2 }, conflicts: [] });
    expect(await call<JsonMergeThreeWayOutput>("json.mergeThreeWay", { base: 1, ours: 1 })).toEqual({ conflicts: [] });
    expect(await call<JsonMergeThreeWayOutput>("json.mergeThreeWay", { base: 1, ours: 1, theirs: null })).toEqual({ merged: null, conflicts: [] });
  });
});

describe("json.patch, json.diff and json.merge", () => {
  it("applies a patch", async () => {
    const result = await call<JsonPatchOutput>("json.patch", {
      value: { a: [1] },
      patch: [
        { op: "add", path: "/a/-", value: 2 },
        { op: "add", path: "/b", value: { c: null } },
        { op: "test", path: "/a", value: [1, 2] },
      ],
    });
    expect(result.value).toEqual({ a: [1, 2], b: { c: null } });
  });

  it("refuses a patch to a prototype key from the wire, and does not change Object.prototype", async () => {
    const error = await failure(call("json.patch", wire('{"value":{},"patch":[{"op":"add","path":"/__proto__/polluted","value":true}]}')));
    expect(error).toMatchObject({ code: "PROTOTYPE_KEY" });
    expect(await failure(call("json.patch", wire('{"value":{"a":{}},"patch":[{"op":"move","from":"/a","path":"/constructor"}]}')))).toMatchObject({ code: "PROTOTYPE_KEY" });
    expect(({} as Record<string, unknown>)["polluted"]).toBeUndefined();
  });

  it("refuses an unknown operation in the schema", async () => {
    expect(await failure(call("json.patch", { value: {}, patch: [{ op: "merge", path: "" }] }))).toMatchObject({ code: "VALIDATION_ERROR" });
  });

  it("gives a diff that json.patch applies", async () => {
    const from = { a: 1, list: [1, 2, 3], nested: { x: "y" } };
    const to = { list: [1, 3, 4], nested: { x: "z" }, b: [true] };
    const { patch } = await call<JsonDiffOutput>("json.diff", { from, to });
    expect((await call<JsonPatchOutput>("json.patch", { value: from, patch })).value).toEqual(to);
    expect((await call<JsonDiffOutput>("json.diff", { from: to, to })).patch).toEqual([]);
  });

  it("merges a merge patch, and refuses a prototype key from the wire", async () => {
    expect((await call<JsonMergeOutput>("json.merge", { target: { a: 1, b: { c: 2 } }, patch: { a: null, b: { d: 3 } } })).value).toEqual({ b: { c: 2, d: 3 } });
    expect(await failure(call("json.merge", wire('{"target":{},"patch":{"__proto__":{"polluted":true}}}')))).toMatchObject({ code: "PROTOTYPE_KEY" });
    expect(({} as Record<string, unknown>)["polluted"]).toBeUndefined();
  });
});

describe("json.validate", () => {
  it("gives the verdict and the problems", async () => {
    const schema = { type: "object", properties: { n: { type: "number" } }, required: ["n"] };
    expect(await call<JsonValidateOutput>("json.validate", { value: { n: 1 }, schema })).toEqual({ valid: true, errors: [], unchecked: [] });
    expect(await call<JsonValidateOutput>("json.validate", { value: { n: "1" }, schema })).toEqual({
      valid: false,
      errors: [{ pointer: "/n", message: "expected number, got string" }],
      unchecked: [],
    });
  });
});

describe("yaml.parse and yaml.stringify", () => {
  it("parses YAML and writes it again", async () => {
    const { value } = await call<YamlParseOutput>("yaml.parse", { text: "name: app\nports:\n  - 80\n  - 443\n" });
    expect(value).toEqual({ name: "app", ports: [80, 443] });
    const { text } = await call<YamlStringifyOutput>("yaml.stringify", { value, indent: 4 });
    expect(text).toBe("name: app\nports:\n    - 80\n    - 443\n");
    expect((await call<YamlParseOutput>("yaml.parse", { text: "a: 1\n---\nb: 2", all: true })).value).toEqual([{ a: 1 }, { b: 2 }]);
  });

  it("refuses bad YAML with INVALID_YAML", async () => {
    expect(await failure(call("yaml.parse", { text: "a: [1" }))).toMatchObject({ code: "INVALID_YAML" });
  });
});

describe("csv.parse and csv.stringify", () => {
  it("parses CSV and writes it again", async () => {
    const text = 'date,description,amount\r\n2026-10-01,"Shop ""A"", Main St",-4.50\r\n';
    const { rows } = await call<CsvParseOutput>("csv.parse", { text, header: true });
    expect(rows).toEqual([{ date: "2026-10-01", description: 'Shop "A", Main St', amount: "-4.50" }]);
    expect((await call<CsvStringifyOutput>("csv.stringify", { rows })).text).toBe(text);
    expect((await call<CsvParseOutput>("csv.parse", { text: "a; b\n", delimiter: ";", trim: true })).rows).toEqual([["a", "b"]]);
    expect((await call<CsvStringifyOutput>("csv.stringify", { rows: [[1, null]], columns: ["x", "y"], lineBreak: "\n" })).text).toBe("x,y\n1,\n");
    expect((await call<CsvStringifyOutput>("csv.stringify", { rows: [["=1+2", -3]], formulas: "escape" })).text).toBe("'=1+2,-3\r\n");
  });

  it("keeps a column __proto__ of the text as data", async () => {
    const { rows } = await call<CsvParseOutput>("csv.parse", { text: "__proto__\nx\n", header: true });
    expect(Object.getOwnPropertyNames(rows[0])).toEqual(["__proto__"]);
    expect(Object.getPrototypeOf(rows[0])).toBe(Object.prototype);
    const { text } = await call<CsvStringifyOutput>("csv.stringify", { rows: wire('[{"__proto__":"x"}]') });
    expect(text).toBe("__proto__\r\nx\r\n");
  });

  it("refuses bad CSV and bad rows with INVALID_CSV", async () => {
    expect(await failure(call("csv.parse", { text: '"a' }))).toMatchObject({ code: "INVALID_CSV" });
    expect(await failure(call("csv.stringify", { rows: [["a"], { a: 1 }] }))).toMatchObject({ code: "INVALID_CSV" });
  });
});

describe("values that are not JSON", () => {
  it.each([
    ["json.query", { value: { a: Number.NaN }, pointer: "" }, '"/a" is the number NaN'],
    ["json.diff", { from: [1, undefined], to: [] }, '"/1" is a value of the type undefined'],
    ["json.diff", { from: [], to: [undefined] }, 'json.diff: to: the value at "/0"'],
    ["json.merge", { target: { d: new Date(0) }, patch: {} }, '"/d" is an object of the class Date'],
    ["json.merge", { target: {}, patch: { d: new Date(0) } }, 'json.merge: patch: the value at "/d"'],
    ["json.mergeThreeWay", { base: { d: 1n } }, 'json.mergeThreeWay: base: the value at "/d"'],
    ["json.mergeThreeWay", { ours: { d: 1n } }, 'json.mergeThreeWay: ours: the value at "/d"'],
    ["json.mergeThreeWay", { theirs: { d: 1n } }, 'json.mergeThreeWay: theirs: the value at "/d"'],
    ["json.patch", { value: { d: 1n }, patch: [] }, 'the value at "/d"'],
    ["json.patch", { value: {}, patch: [{ op: "add", path: "/a", value: Number.POSITIVE_INFINITY }] }, "the value of operation 0"],
    ["yaml.stringify", { value: { f: () => 1 } }, '"/f" is a value of the type function'],
    ["json.validate", { value: 1n, schema: true }, "bigint"],
    ["json.validate", { value: 1, schema: { const: 1n } }, "bigint"],
  ])("%s refuses them with NOT_JSON", async (key, input, message) => {
    const error = await failure(call(key, input));
    expect(error).toMatchObject({ code: "NOT_JSON" });
    expect(error.message).toContain(message);
  });

  it("refuses a value that refers to itself", async () => {
    const value: Record<string, unknown> = {};
    value["self"] = value;
    expect(await failure(call("json.query", { value, pointer: "" }))).toMatchObject({ code: "NOT_JSON" });
  });
});

/** For each procedure: an input, and for each field of the input schema a change that gives another output. */
const FIELDS: Record<string, { input: Record<string, unknown>; changes: Record<string, Record<string, unknown>> }> = {
  "json.query": {
    input: { value: { a: 1, b: [2] }, pointer: "/a" },
    changes: { value: { value: { a: 3 } }, pointer: { pointer: "/b" }, path: { pointer: undefined, path: "b[0]" }, matchValues: { matchValues: false } },
  },
  "json.patch": {
    input: { value: { a: 1 }, patch: [] },
    changes: { value: { value: { a: 2 } }, patch: { patch: [{ op: "remove", path: "/a" }] } },
  },
  "json.diff": { input: { from: 1, to: 2 }, changes: { from: { from: 2 }, to: { to: 3 } } },
  "json.merge": { input: { target: { a: 1 }, patch: { b: 1 } }, changes: { target: { target: {} }, patch: { patch: {} } } },
  "json.mergeThreeWay": { input: { base: 1, ours: 1, theirs: 2 }, changes: { base: { base: 0 }, ours: { ours: 3 }, theirs: { theirs: 4 } } },
  "json.validate": { input: { value: 1, schema: { type: "number" } }, changes: { value: { value: "1" }, schema: { schema: { type: "string" } } } },
  "yaml.parse": { input: { text: "a: 1\n" }, changes: { text: { text: "a: 2\n" }, all: { all: true } } },
  "yaml.stringify": {
    input: { value: { b: { c: "some words that are longer than the line" }, a: 1 } },
    changes: { value: { value: 1 }, indent: { indent: 4 }, lineWidth: { lineWidth: 20 }, sortKeys: { sortKeys: true } },
  },
  "csv.parse": {
    input: { text: "'a', b\n\n1;2,3\n" },
    changes: { text: { text: "a" }, delimiter: { delimiter: ";" }, header: { header: true }, trim: { trim: true }, skipEmptyLines: { skipEmptyLines: false }, quote: { quote: "'" } },
  },
  "csv.stringify": {
    input: { rows: [{ a: "=1", b: 2 }] },
    changes: { rows: { rows: [["x"]] }, delimiter: { delimiter: ";" }, columns: { columns: ["b"] }, header: { header: false }, lineBreak: { lineBreak: "\n" }, formulas: { formulas: "escape" } },
  },
};

describe("each field of an input schema", () => {
  const procedures = jsonModule.procedures.map((procedure) => ({ key: procedure.path.join("."), fields: Object.keys((procedure.input as unknown as z.ZodObject).shape) }));

  it.each(procedures)("$key: the table has each field of the schema. Add a case for a new field", ({ key, fields }) => {
    expect(fields.length).toBeGreaterThan(0);
    expect(Object.keys(FIELDS[key]?.changes ?? {}).sort()).toEqual([...fields].sort());
  });

  it.each(Object.entries(FIELDS).flatMap(([key, { input, changes }]) => Object.entries(changes).map(([field, change]) => ({ key, field, input, change }))))(
    "$key: the field $field changes the output",
    async ({ key, input, change }) => {
      expect(await call(key, { ...input, ...change })).not.toEqual(await call(key, input));
    },
  );
});
