/**
 * The verdict of `json.validate`: the rules that the check did not apply are in `unchecked`.
 */

import { describe, expect, it } from "vitest";
import { validateJson } from "./schema.js";

describe("a rule that the check does not apply", () => {
  it.each([
    ["a $ref with no target", 1, { $ref: "#/$defs/none" }, "$ref (no schema is at #/$defs/none)"],
    ["a $ref with a bad escape", 1, { $ref: "#/$defs/%E0%A4%A" }, "$ref (no schema is at #/$defs/%E0%A4%A)"],
    ["a $ref to itself", 1, { $ref: "#" }, "$ref (the schema refers to itself with no step into the value)"],
    ["a pattern that is not valid", "a", { pattern: "(" }, 'pattern (the rule "(" is not valid)'],
    ["a key pattern that is not valid", { a: 1 }, { patternProperties: { "(": false }, additionalProperties: false }, 'patternProperties (the rule "(" is not valid)'],
    ["a pattern that can take too long", "a".repeat(28), { pattern: "^(a+)+$" }, 'pattern (the pattern "^(a+)+$" can take too long on a text of 28 characters)'],
  ])("is in unchecked: %s", (_name, value, schema, unchecked) => {
    expect(validateJson(value, schema)).toEqual({ valid: true, errors: [], unchecked: [unchecked] });
  });

  it("does not hide the other rules", () => {
    expect(validateJson("ab", { $ref: "#/none", maxLength: 1 })).toMatchObject({ valid: false, errors: [{ pointer: "" }] });
  });
});

describe("a rule that the check applies", () => {
  it("examines the values of patternProperties, and the code points of a text", () => {
    expect(validateJson({ ac: "x" }, { patternProperties: { "^a": { type: "number" } } })).toEqual({ valid: false, errors: [{ pointer: "/ac", message: "expected number, got string" }], unchecked: [] });
    expect(validateJson("\u{1F600}", { maxLength: 1 }).valid).toBe(true);
    expect(validateJson(1.0000000001, { multipleOf: 1 }).valid).toBe(false);
  });

  it("runs a usual pattern of a caller", () => {
    const email = "^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}$";
    expect(validateJson("a.person@mail.example.org", { pattern: email })).toEqual({ valid: true, errors: [], unchecked: [] });
    expect(validateJson("a.person", { pattern: email }).valid).toBe(false);
    expect(validateJson("aaa", { pattern: "^(a+)+$" })).toEqual({ valid: true, errors: [], unchecked: [] });
  });
});

describe("the work of a check", () => {
  it("is in proportion to the schema and the value", () => {
    const levels = 40;
    const $defs: Record<string, unknown> = { [`l${levels}`]: { type: "number" } };
    for (let level = 0; level < levels; level++) $defs[`l${level}`] = { allOf: [{ $ref: `#/$defs/l${level + 1}` }, { $ref: `#/$defs/l${level + 1}` }] };
    expect(validateJson("x", { $ref: "#/$defs/l0", $defs })).toEqual({ valid: false, errors: [{ pointer: "", message: "expected number, got string" }], unchecked: [] });
  });

  it("counts the patterns on all texts together", () => {
    const texts = Array.from({ length: 200 }, () => `${"a".repeat(17)}!`);
    const pattern = "^(a+)+$";
    expect(validateJson(texts.slice(0, 2), { items: { pattern } })).toMatchObject({ valid: false, unchecked: [] });
    expect(validateJson(texts, { items: { pattern } }).unchecked).toEqual(["pattern (the check of the patterns stopped after 5000000 steps)"]);
  });

  it("stops at the limit of the steps and tells it", () => {
    const wide = { enum: Array.from({ length: 2000 }, (_, index) => index) };
    const verdict = validateJson(Array.from({ length: 1100 }, () => 0), { items: wide });
    expect(verdict).toEqual({ valid: true, errors: [], unchecked: ["the check stopped after 2000000 steps"] });
  });

  it("examines a value of 200 levels", () => {
    let value: unknown = { next: 1 };
    for (let level = 0; level < 200; level++) value = { next: value };
    const verdict = validateJson(value as never, { $ref: "#/$defs/node", $defs: { node: { type: "object", properties: { next: { $ref: "#/$defs/node" } } } } });
    expect(verdict.valid).toBe(false);
    expect(verdict.unchecked).toEqual([]);
  });
});
