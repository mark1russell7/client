/**
 * The check of an input against a JSON Schema: each keyword, the parts that are not known before the run, and the
 * limits of the work.
 */

import { describe, expect, it } from "vitest";
import { anySchema, defineProcedure, describeRegistry, type AnyProcedure } from "@procedures/client/browser";
import { z } from "zod";
import { makeHarness } from "../test/harness.js";
import { checkProgram } from "./program.js";
import { checkShape, type Shape } from "./schema.js";

const known = (value: unknown): Shape => ({ kind: "known", value, pointer: "" });
const unknown: Shape = { kind: "unknown", pointer: "/u" };
const problems = (value: unknown, schema: unknown): string[] => checkShape(known(value), schema).map((issue) => `${issue.pointer} ${issue.message}`);

describe("each keyword", () => {
  const TABLE: Array<{ name: string; schema: unknown; valid: unknown[]; refused: Array<[value: unknown, problem: string]> }> = [
    { name: "type", schema: { type: "string" }, valid: [""], refused: [[1, " expected string, got number"], [null, " expected string, got null"]] },
    { name: "a list of types", schema: { type: ["string", "null"] }, valid: ["a", null], refused: [[[], " expected string or null, got array"]] },
    { name: "integer", schema: { type: "integer" }, valid: [1, -2, 1.0], refused: [[1.5, " expected integer, got number"]] },
    { name: "minLength", schema: { minLength: 2 }, valid: ["ab", 1], refused: [["a", " expected a string of 2 characters or more"], ["\u{1F600}", " expected a string of 2 characters or more"]] },
    { name: "maxLength", schema: { maxLength: 1 }, valid: ["a", "\u{1F600}"], refused: [["ab", " expected a string of 1 characters or fewer"]] },
    { name: "pattern", schema: { pattern: "^a+$" }, valid: ["aa"], refused: [["ab", " expected a string that matches ^a+$"]] },
    { name: "a pattern of Unicode", schema: { pattern: "^\\p{L}+$" }, valid: ["Zo\u00eb"], refused: [["1", " expected a string that matches ^\\p{L}+$"]] },
    { name: "minimum", schema: { minimum: 2 }, valid: [2], refused: [[1.9, " expected a number of 2 or more"]] },
    { name: "maximum", schema: { maximum: 2 }, valid: [2], refused: [[2.1, " expected a number of 2 or less"]] },
    { name: "exclusiveMinimum", schema: { exclusiveMinimum: 2 }, valid: [2.1], refused: [[2, " expected a number greater than 2"]] },
    { name: "exclusiveMaximum", schema: { exclusiveMaximum: 2 }, valid: [1.9], refused: [[2, " expected a number less than 2"]] },
    { name: "the exclusive limits of draft-04", schema: { minimum: 1, exclusiveMinimum: true, maximum: 3, exclusiveMaximum: true }, valid: [2], refused: [[1, " expected a number greater than 1"], [3, " expected a number less than 3"]] },
    { name: "multipleOf", schema: { multipleOf: 0.01 }, valid: [0.07, 1234567890.12], refused: [[0.071, " expected a multiple of 0.01"]] },
    { name: "multipleOf 1", schema: { multipleOf: 1 }, valid: [3], refused: [[1.0000000001, " expected a multiple of 1"]] },
    { name: "enum", schema: { enum: ["a", 1, null] }, valid: ["a", 1, null], refused: [["b", ' expected one of "a", 1, null']] },
    { name: "enum of data", schema: { enum: [[1], { a: 1 }] }, valid: [[1], { a: 1 }], refused: [[[2], " the value is not one of the allowed values"]] },
    { name: "const", schema: { const: "a" }, valid: ["a"], refused: [["b", ' expected "a"']] },
    { name: "const of data", schema: { const: { a: [1] } }, valid: [{ a: [1] }], refused: [[{ a: [2] }, " the value is not one of the allowed values"]] },
    { name: "allOf", schema: { allOf: [{ minimum: 1 }, { maximum: 2 }] }, valid: [1, 2], refused: [[3, " expected a number of 2 or less"], [0, " expected a number of 1 or more"]] },
    { name: "anyOf", schema: { anyOf: [{ type: "string" }, { type: "number" }] }, valid: ["a", 1], refused: [[true, " the value agrees with none of the allowed forms"]] },
    { name: "oneOf", schema: { oneOf: [{ type: "string" }, { type: "number" }] }, valid: ["a", 1], refused: [[true, " the value agrees with none of the allowed forms"]] },
    { name: "$ref", schema: { $ref: "#/$defs/a~1b%20c", $defs: { "a/b c": { type: "number" } } }, valid: [1], refused: [["1", " expected number, got string"]] },
    { name: "required", schema: { required: ["a"] }, valid: [{ a: null }], refused: [[{}, " the input has no value for this required key"], [{ a: undefined }, " the input has no value for this required key"]] },
    { name: "properties", schema: { properties: { a: { type: "number" } } }, valid: [{ a: 1, b: "x" }], refused: [[{ a: "1" }, "/a expected number, got string"]] },
    { name: "additionalProperties false", schema: { properties: { a: {} }, patternProperties: { "^x-": {} }, additionalProperties: false }, valid: [{ a: 1, "x-b": 2 }], refused: [[{ b: 1 }, "/b the schema does not allow this key"]] },
    { name: "additionalProperties", schema: { properties: { a: {} }, additionalProperties: { type: "number" } }, valid: [{ a: "x", b: 1 }], refused: [[{ b: "1" }, "/b expected number, got string"]] },
    { name: "patternProperties", schema: { patternProperties: { "^a": { type: "number" } } }, valid: [{ ab: 1, b: "x" }], refused: [[{ ac: "x" }, "/ac expected number, got string"]] },
    { name: "patternProperties with a property", schema: { properties: { ab: { type: "number" } }, patternProperties: { "^a": { minimum: 2 } } }, valid: [{ ab: 2 }], refused: [[{ ab: 1 }, "/ab expected a number of 2 or more"]] },
    { name: "items", schema: { items: { type: "number" } }, valid: [[], [1, 2]], refused: [[[1, "2"], "/1 expected number, got string"]] },
    { name: "minItems", schema: { minItems: 1 }, valid: [[1]], refused: [[[], " expected 1 items or more"]] },
    { name: "maxItems", schema: { maxItems: 1 }, valid: [[1]], refused: [[[1, 2], " expected 1 items or fewer"]] },
    { name: "prefixItems", schema: { prefixItems: [{ type: "string" }], items: { type: "number" } }, valid: [["a", 1]], refused: [[[1], "/0 expected string, got number"], [["a", "b"], "/1 expected number, got string"]] },
    { name: "the tuple of draft-07", schema: { items: [{ type: "string" }], additionalItems: false }, valid: [["a"]], refused: [[["a", 1], "/1 no value is valid here"]] },
    { name: "false", schema: { properties: { a: false } }, valid: [{}], refused: [[{ a: 1 }, "/a no value is valid here"]] },
  ];
  for (const { name, schema, valid, refused } of TABLE) {
    it(name, () => {
      for (const value of valid) expect(problems(value, schema)).toEqual([]);
      for (const [value, problem] of refused) expect(problems(value, schema)).toEqual([problem]);
    });
  }

  it("agrees with each schema for a part that is not known, and examines the other parts", () => {
    const schema = { type: "object", properties: { a: { type: "number" }, b: { type: "string" }, c: { items: false } }, required: ["a", "b"], additionalProperties: false };
    const shape: Shape = { kind: "object", entries: new Map<string, Shape>([["a", unknown], ["b", { kind: "known", value: 1, pointer: "/b" }], ["c", { kind: "array", items: [unknown], pointer: "/c" }]]), pointer: "" };
    expect(checkShape(shape, schema).map((issue) => [issue.pointer, issue.path, issue.message])).toEqual([["/b", "b", "expected string, got number"]]);
    expect(checkShape(unknown, { type: "string", enum: [] })).toEqual([]);
    // A missing key is a definite problem also when the other keys are not known
    expect(checkShape({ kind: "object", entries: new Map([["b", unknown]]), pointer: "" }, schema).map((issue) => issue.path)).toEqual(["a"]);
  });
});

describe("the work of a check", () => {
  /** A schema in which each level applies the next level two times: the work doubles with each level without a memory. */
  const doubling = (keyword: "allOf" | "anyOf", levels: number, last: unknown): Record<string, unknown> => {
    const $defs: Record<string, unknown> = { [`l${levels}`]: last };
    for (let level = 0; level < levels; level++) $defs[`l${level}`] = { [keyword]: [{ $ref: `#/$defs/l${level + 1}` }, { $ref: `#/$defs/l${level + 1}` }] };
    return { $ref: "#/$defs/l0", $defs };
  };

  it("does the work of a repeated schema one time", () => {
    const schema = { $ref: "#/$defs/l0", $defs: {} as Record<string, unknown> };
    let reads = 0;
    Object.assign(schema, doubling("allOf", 14, { get type() { reads += 1; return "number"; } }));
    expect(problems("x", schema)).toEqual([" expected number, got string"]);
    expect(reads).toBeLessThan(20);
    reads = 0;
    Object.assign(schema, doubling("anyOf", 14, { get type() { reads += 1; return "number"; } }));
    expect(problems("x", schema)).toEqual([" the value agrees with none of the allowed forms"]);
    expect(reads).toBeLessThan(20);
  });
});

describe("the schema of a procedure", () => {
  const input = z.object({
    sha: z.string().regex(/^[a-f]+$/i).optional(),
    count: z.coerce.number().optional(),
    size: z.preprocess((value) => (value === "big" ? 3 : value), z.number()).optional(),
    level: z.number().catch(1).optional(),
    price: z.number().multipleOf(0.01).optional(),
    mark: z.string().max(1).optional(),
  });
  const harness = makeHarness([defineProcedure({ path: ["z", "take"], input, output: anySchema, handler: async (value: unknown) => value }) as AnyProcedure]);
  const take = (value: Record<string, unknown>) => ({ $proc: ["z", "take"], input: value });
  const check = (value: Record<string, unknown>) =>
    checkProgram(take(value), { registry: harness.registry }).diagnostics.map(({ severity, code, pointer }) => [severity, code, pointer]);

  it("accepts each input that the procedure accepts", async () => {
    for (const value of [{ sha: "ABC" }, { count: "5" }, { size: "big" }, { level: "x" }, { price: 1234567890.12 }, { mark: "\u{1F600}" }]) {
      expect((await harness.interpret(take(value))).outcome).toMatchObject({ ok: true });
      expect(check(value)).toEqual([]);
    }
  });

  it("refuses an input that the procedure refuses", async () => {
    for (const [value, pointer] of [[{ sha: "xyz" }, "/input/sha"], [{ mark: "ab" }, "/input/mark"], [{ price: 0.001 }, "/input/price"]] as const) {
      expect((await harness.interpret(take(value))).outcome).toMatchObject({ ok: false });
      expect(check(value)).toEqual([["error", "input-schema", pointer]]);
    }
  });

  it("gives a warning for a pattern that the schema of the procedure cannot examine", () => {
    const num = { $proc: ["t", "num"], input: { value: 1 } };
    expect(check({ sha: "ABC", count: num })).toEqual([["warning", "input-schema", "/input/sha"]]);
    const manifest = describeRegistry(harness.registry);
    expect(checkProgram(take({ sha: "ABC" }), { manifest })).toMatchObject({ ok: true, diagnostics: [{ severity: "warning", pointer: "/input/sha" }] });
    expect(checkProgram(take({ mark: "ab" }), { manifest })).toMatchObject({ ok: false });
  });
});
