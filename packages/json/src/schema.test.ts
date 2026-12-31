/**
 * The JSON Schema check of this package: the mapping of the check of `@mark1russell7/optional`, the
 * words that are not keywords, and the limits. `schema.suite.test.ts` has the official test suite.
 */

import { describe, expect, it } from "vitest";
import { DEFAULT_CHECK_STEPS } from "./limits.js";
import { validateJson, type ValidationOptions } from "./schema.js";
import type { JsonValue } from "./value.js";
import { inOneSecond } from "../test/clock.js";

const COMPLETE = { valid: true, errors: [], unchecked: [] };

/** This function gives the error of a call as its code and its message. */
function refusal(call: () => unknown): { code: unknown; message: string; problems: unknown } {
  try {
    call();
  } catch (error) {
    const { code, message, problems } = error as Error & { code?: unknown; problems?: unknown };
    return { code, message, problems };
  }
  throw new Error("the call did not throw");
}

/** The schema of a binary expression: a union of a number and of one record for each operator. */
function expressionSchema(operators: number): JsonValue {
  const branch = (operator: number): JsonValue => ({
    type: "object",
    properties: { op: { const: `op${operator}` }, left: { $ref: "#/$defs/node" }, right: { $ref: "#/$defs/node" } },
    required: ["op", "left", "right"],
  });
  return { $ref: "#/$defs/node", $defs: { node: { anyOf: [{ type: "number" }, ...Array.from({ length: operators }, (_, at) => branch(at))] } } };
}

/** An expression whose left side has the given depth. The operator is the last one of the union, and it is the first or the last key of each record. */
function expression(depth: number, operators: number, key: "first" | "last" = "first"): JsonValue {
  const op = `op${operators - 1}`;
  let node: JsonValue = 1;
  for (let level = 0; level < depth; level++) node = key === "first" ? { op, left: node, right: 1 } : { left: node, right: 1, op };
  return node;
}

describe("validateJson", () => {
  const schema = {
    type: "object",
    properties: {
      name: { type: "string", minLength: 1 },
      age: { type: "integer", minimum: 0 },
      tags: { type: "array", items: { enum: ["a", "b"] }, maxItems: 2 },
      kind: { $ref: "#/$defs/kind" },
    },
    required: ["name"],
    additionalProperties: false,
    $defs: { kind: { anyOf: [{ const: "x" }, { type: "number" }] } },
  };

  it("finds no problem in a valid value, and says that the verdict is complete", () => {
    expect(validateJson({ name: "n", age: 3, tags: ["a"], kind: "x" }, schema)).toEqual(COMPLETE);
    expect(validateJson("anything", true)).toEqual(COMPLETE);
  });

  it("gives each problem with the JSON Pointer of the part", () => {
    const result = validateJson({ age: -1.5, tags: ["a", "c", "b"], kind: "y", extra: 1 }, schema);
    expect(result.valid).toBe(false);
    expect([...new Set(result.errors.map((error) => error.pointer))].sort()).toEqual(["/age", "/extra", "/kind", "/name", "/tags", "/tags/1"]);
    expect(result.errors.find((error) => error.pointer === "/age")?.message).toBe("expected integer, got number");
    expect(validateJson(1, false)).toEqual({ valid: false, errors: [{ pointer: "", message: "expected no value, got number" }], unchecked: [] });
  });

  it("refuses a schema that is not an object or a boolean", () => {
    expect(refusal(() => validateJson(1, "string")).code).toBe("INVALID_SCHEMA");
    expect(refusal(() => validateJson(1, [{}])).code).toBe("INVALID_SCHEMA");
  });

  it("reads the documents of the option schemas", () => {
    const schemas = { "https://example.com/n": { $defs: { n: { type: "number" } } } };
    const byAddress = { $ref: "https://example.com/n#/$defs/n" };
    expect(validateJson(1, byAddress, { schemas })).toEqual(COMPLETE);
    expect(validateJson("1", byAddress, { schemas }).valid).toBe(false);
    expect(refusal(() => validateJson(1, byAddress)).code).toBe("INVALID_SCHEMA");
  });
});

describe("a complete verdict is complete", () => {
  // Each of these gave another verdict with an empty `unchecked`, or left the keyword out
  it.each<[string, JsonValue, unknown, boolean]>([
    ["the value schemas of patternProperties", { xa: "s" }, { type: "object", patternProperties: { "^x": { type: "number" } } }, false],
    ["const 0 and -0", JSON.parse("-0") as JsonValue, { const: 0 }, true],
    ["enum with 0 and -0", JSON.parse("-0") as JsonValue, { enum: [1, 0] }, true],
    ["a very small number and multipleOf", 1e-10, { multipleOf: 1 }, false],
    ["maxLength and one emoji", "\u{1F600}", { maxLength: 1 }, true],
    ["minLength and one emoji", "\u{1F600}", { minLength: 2 }, false],
    ["a pattern with a class of Unicode", "a", { pattern: "^\\p{L}$" }, true],
    ["oneOf with two branches that accept", 1, { oneOf: [{ type: "number" }, { minimum: 0 }] }, false],
    ["not", 1, { not: { type: "number" } }, false],
    ["uniqueItems", [1, 1], { uniqueItems: true }, false],
    ["contains", [1], { contains: { type: "string" } }, false],
    ["minProperties", {}, { minProperties: 1 }, false],
    ["dependentRequired", { a: 1 }, { dependentRequired: { a: ["b"] } }, false],
    ["unevaluatedProperties", { a: 1 }, { unevaluatedProperties: false }, false],
    ["if and then", 1, { if: { type: "number" }, then: { minimum: 2 } }, false],
  ])("%s", (_name, value, schema, valid) => {
    const result = validateJson(value, schema);
    expect({ valid: result.valid, unchecked: result.unchecked }).toEqual({ valid, unchecked: [] });
  });

  it.each([24, 28, 100, 300])("a bad value at level %i of a recursive schema", (levels) => {
    const tree = { $ref: "#/$defs/node", $defs: { node: { type: "object", properties: { v: { type: "number" }, c: { $ref: "#/$defs/node" } } } } };
    let value: JsonValue = { v: "bad" };
    for (let level = 1; level < levels; level++) value = { v: 1, c: value };
    expect(validateJson(value, tree)).toEqual({ valid: false, errors: [{ pointer: `${"/c".repeat(levels - 1)}/v`, message: "expected number, got string" }], unchecked: [] });
  });

  it("names each required key that is missing", () => {
    const { errors } = validateJson({ name: "a" }, { type: "object", required: ["name", "email", "phone"] });
    expect(errors.map((error) => error.pointer)).toEqual(["/email", "/phone"]);
    expect(errors[0]?.message).toBe("the value has no such key, and the schema requires it");
  });
});

describe("a schema that the check cannot read throws INVALID_SCHEMA", () => {
  it.each<[string, unknown, string]>([
    ["a $ref with no target", { $ref: "#/$defs/nope" }, '"/$ref"'],
    ["a $ref with a bad percent escape", { $ref: "#/%zz" }, '"/$ref"'],
    ["a $ref to a document that the caller did not give", { $ref: "https://example.com/s.json" }, '"/$ref"'],
    ["a pattern that is not a regular expression", { type: "string", pattern: "(" }, '"/pattern"'],
    ["another dialect", { $schema: "http://json-schema.org/draft-07/schema#" }, '"/$schema"'],
    ["a type that does not exist", { type: "strin" }, '"/type"'],
  ])("%s", (_name, schema, place) => {
    const { code, message } = refusal(() => validateJson("a", schema));
    expect(code).toBe("INVALID_SCHEMA");
    expect(message).toContain(place);
  });

  it("has no name of the schema in the message, and each problem in the field problems", () => {
    const schemas = { "https://example.com/zq-private": { properties: { "zq-private": { type: "zq-private" } } } };
    const { message, problems } = refusal(() => validateJson(1, { $defs: { "zq-private": { $ref: "#/zq-private" } } }, { schemas }));
    expect(message).toContain('"/$defs/*/$ref": a reference needs a target');
    expect(message).toContain('"/properties/*/type" of document 0 of schemas: the value of the keyword is not correct');
    expect(message).not.toContain("zq-private");
    expect(problems).toContainEqual({ document: "", pointer: "/$defs/zq-private/$ref", problem: expect.stringContaining("#/zq-private") });
    expect(problems).toContainEqual({ document: "https://example.com/zq-private", pointer: "/properties/zq-private/type", problem: expect.any(String) });
  });

  it("names the first five problems and counts the others", () => {
    const { message } = refusal(() => validateJson(1, { allOf: Array.from({ length: 8 }, () => ({ type: "nope" })) }));
    expect(message.match(/\/allOf\//g)).toHaveLength(5);
    expect(message).toMatch(/; and 3 more$/);
  });
});

describe("unchecked lists the words that are not keywords", () => {
  it("a typing error, a word of another dialect and a word of a vendor", () => {
    const schema = { type: "string", minLenght: 5, nullable: true, "x-order": 1, $vocabulary: {} };
    expect(validateJson("a", schema)).toEqual({ ...COMPLETE, unchecked: ["$vocabulary", "minLenght", "nullable", "x-order"] });
  });

  it("no annotation, no name of a property and no name of a definition", () => {
    const schema = { title: "t", description: "d", format: "email", default: 1, properties: { minLenght: true }, definitions: { some: true }, examples: [{ any: 1 }] };
    expect(validateJson({}, schema).unchecked).toEqual([]);
  });

  it("the words of each place that holds a schema", () => {
    const places = {
      allOf: [{ w1: 1 }],
      prefixItems: [{ w2: 1 }],
      items: { w3: 1 },
      not: { w4: 1, type: "null" },
      patternProperties: { "^a": { w5: 1 } },
      dependentSchemas: { a: { w6: 1 } },
      $defs: { d: { w7: 1 } },
      if: { w8: 1 },
      unevaluatedProperties: { w9: 1 },
    };
    expect(validateJson(1, places).unchecked).toEqual(["w1", "w2", "w3", "w4", "w5", "w6", "w7", "w8", "w9"]);
  });

  it("the words behind a $ref that goes outside the keywords", () => {
    const schema = { $ref: "#/components/schemas/List", components: { schemas: { List: { type: "array", uniqueItems: true, minItem: 1 } } } };
    expect(validateJson([1, 1], schema)).toMatchObject({ valid: false, unchecked: ["components", "minItem"] });
    // The pointer is relative to the record with the $id, or it goes to one from another record
    const inner = { $defs: { r: { $id: "https://example.com/r", $ref: "#/more/x", more: { x: { inId: 1 } } } } };
    expect(validateJson(1, inner).unchecked).toEqual(["inId", "more"]);
    const other = { $ref: "https://example.com/r#/more/x", $defs: { r: { $id: "https://example.com/r", more: { x: { byAddress: 1 } } } } };
    expect(validateJson(1, other).unchecked).toEqual(["byAddress", "more"]);
  });

  it("the words of the documents of the option schemas", () => {
    const schemas = { "https://example.com/a": { more: { "x y": { odd: 1 } } } };
    expect(validateJson(1, { $ref: "https://example.com/a#/more/x%20y" }, { schemas }).unchecked).toEqual(["more", "odd"]);
  });
});

describe("the limits", () => {
  it("a recursive union with a small value ends in less than one second", () => {
    for (const depth of [4, 7, 8, 12, 60]) {
      const valid = expression(depth, 6);
      expect(inOneSecond(() => validateJson(valid, expressionSchema(6)), `depth ${depth}`).result, `depth ${depth}`).toEqual(COMPLETE);
      const bad = expression(depth, 7);
      const { result } = inOneSecond(() => validateJson(bad, expressionSchema(6)), `depth ${depth}, a bad value`);
      expect(result, `depth ${depth}, a bad value`).toMatchObject({ valid: false, unchecked: [] });
    }
  });

  it("a value that names its kind last can stop at the limit, in less than one second, and the verdict says so", () => {
    const { result } = inOneSecond(() => validateJson(expression(60, 6, "last"), expressionSchema(6)));
    expect(result).toMatchObject({ valid: false, unchecked: ["maxSteps"], stoppedAt: "maxSteps" });
  });

  it("gives the first error when the search for each error stops at a limit", () => {
    const value = { a: 1, list: Array<JsonValue>(200).fill(1) };
    const schema = { properties: { a: { type: "string" }, list: { items: { type: "string" } } } };
    expect(validateJson(value, schema).errors).toHaveLength(201);
    expect(validateJson(value, schema, { maxSteps: 50 })).toEqual({ valid: false, errors: [{ pointer: "/a", message: "expected string, got number" }], unchecked: [] });
  });

  it("refuses a pattern whose time grows faster than the text, before it reads the value", () => {
    const value = `${"a".repeat(31)}!`;
    const { result } = inOneSecond(() => refusal(() => validateJson(value, { type: "string", pattern: "^(a+)+$" })));
    expect(result?.code).toBe("INVALID_SCHEMA");
    expect(result?.message).toContain("linear time");
  });

  it("accepts each pattern of a trusted schema with the option any", () => {
    expect(validateJson("a-b", { pattern: "a.*b" }, { patterns: "any" })).toEqual(COMPLETE);
    expect(refusal(() => validateJson("a-b", { pattern: "a.*b" })).code).toBe("INVALID_SCHEMA");
  });

  it("gives a limit that stopped the check as an error and in unchecked", () => {
    const stopped = validateJson([1, 2, 3, 4], { items: { type: "number" }, odd: 1 }, { maxSteps: 3 });
    expect(stopped).toMatchObject({ valid: false, unchecked: ["odd", "maxSteps"], stoppedAt: "maxSteps" });
    expect(stopped.errors.at(-1)?.message).toMatch(/^the check stopped at its limit maxSteps, so it gives no verdict/);
  });

  it("gives a deep value a verdict, and a deep schema the error LIMIT", () => {
    let value: JsonValue = 1;
    let schema: JsonValue = { type: "number" };
    for (let level = 0; level < 100_000; level++) [value, schema] = [[value], { items: schema }];
    expect(validateJson(value, { type: "array", items: { $ref: "#" } })).toMatchObject({ valid: false, unchecked: ["maxDepth"], stoppedAt: "maxDepth" });
    const { code, message } = refusal(() => validateJson(1, schema));
    expect(code).toBe("LIMIT");
    expect(message.length).toBeLessThan(500);
  });

  it("stops a value with many errors at maxErrors, and the verdict stays complete", () => {
    const { errors, ...verdict } = validateJson([1, 2, 3, 4], { items: { type: "string" } }, { maxErrors: 2 });
    expect(verdict).toEqual({ valid: false, unchecked: [] });
    expect(errors).toHaveLength(3);
  });

  it("stops the search for words at maxSteps when many records have an $id", () => {
    const records = Object.fromEntries(Array.from({ length: 300 }, (_, at) => [`d${at}`, { $id: `https://example.com/${at}`, $defs: { [`t${at}`]: true } }]));
    const refs = Array.from({ length: 300 }, (_, at) => ({ $ref: `https://example.com/${at}#/$defs/t${at}` }));
    const schema = { anyOf: refs, $defs: records };
    expect(validateJson(1, schema)).toEqual(COMPLETE);
    const stopped = validateJson(1, schema, { maxSteps: 60_000 });
    expect(stopped).toMatchObject({ valid: false, unchecked: ["maxSteps"], stoppedAt: "maxSteps" });
    expect(stopped.errors).toEqual([{ pointer: "", message: expect.stringContaining("the search for words") }]);
  });

  it.each<[ValidationOptions]>([[{ maxSteps: 0 }], [{ maxDepth: 1.5 }], [{ maxErrors: Number.NaN }]])("refuses the limit %o", (options) => {
    expect(() => validateJson(1, true, options)).toThrow(RangeError);
  });

  it("has a default of steps that is a whole number", () => {
    expect(Number.isSafeInteger(DEFAULT_CHECK_STEPS)).toBe(true);
  });
});
