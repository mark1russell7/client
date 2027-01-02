/**
 * The tests of the fields of an input: the type of each JSON Schema form, the names of the types, the conversion of the
 * text of the command line and the merge of repeated values. The schemas are plain JSON Schema, as the manifest holds them.
 */

import { describe, expect, it } from "vitest";
import * as z from "zod";
import {
  convertList,
  convertValue,
  extractSchemaFields,
  fieldsOf,
  fieldTypeOf,
  fieldWithoutSchema,
  listedProblem,
  mergeValue,
  resultFieldsOf,
  resultFieldsOfSchema,
  toCamel,
  toKebab,
  typeName,
  type FieldType,
} from "./fields.js";

const ANY: FieldType = { kind: "any" };
const NUMBER: FieldType = { kind: "number" };
const STRING: FieldType = { kind: "string" };
const BOOLEAN: FieldType = { kind: "boolean" };

const value = (converted: unknown): unknown => ({ ok: true, value: converted });
const error = (text: string): unknown => ({ ok: false, error: text });

describe("the type of a field", () => {
  it.each<[string, unknown, FieldType]>([
    ["text", { type: "string" }, STRING],
    ["a date", { type: "string", format: "date" }, { kind: "date" }],
    ["a time", { type: "string", format: "date-time" }, { kind: "date" }],
    ["text of another format", { type: "string", format: "email" }, STRING],
    ["a number", { type: "number" }, NUMBER],
    ["a whole number", { type: "integer" }, NUMBER],
    ["a boolean", { type: "boolean" }, BOOLEAN],
    ["a list", { type: "array", items: { type: "number" } }, { kind: "array", item: NUMBER }],
    ["a list with a type for each place", { type: "array", items: [{ type: "number" }] }, { kind: "array", item: ANY, places: [NUMBER] }],
    ["a list with no item type", { type: "array" }, { kind: "array", item: ANY }],
    ["a record", { type: "object", additionalProperties: { type: "number" } }, { kind: "record", value: NUMBER }],
    ["a record with an empty list of fields", { type: "object", properties: {}, additionalProperties: { type: "string" } }, { kind: "record", value: STRING }],
    ["an object with fields and more values", { type: "object", properties: { a: { type: "string" } }, additionalProperties: { type: "number" } }, { kind: "object" }],
    ["an open object", { type: "object", additionalProperties: true }, { kind: "object" }],
    ["an object", { type: "object" }, { kind: "object" }],
    ["an enum", { enum: ["a", "b"] }, { kind: "enum", values: ["a", "b"] }],
    ["an enum with a number", { enum: ["a", 1] }, ANY],
    ["a constant", { const: 3 }, { kind: "literal", literal: 3 }],
    ["a constant that is false", { const: false }, { kind: "literal", literal: false }],
    ["one schema in allOf", { allOf: [{ type: "number" }] }, NUMBER],
    ["two schemas in allOf", { allOf: [{ type: "number" }, { type: "string" }] }, ANY],
    ["a list of types", { type: ["string", "number"] }, { kind: "union", options: [STRING, NUMBER] }],
    ["a type or null", { type: ["string", "null"] }, STRING],
    ["a union", { anyOf: [{ type: "string" }, { type: "number" }] }, { kind: "union", options: [STRING, NUMBER] }],
    ["a union in oneOf", { oneOf: [{ type: "boolean" }, { type: "number" }] }, { kind: "union", options: [BOOLEAN, NUMBER] }],
    ["a union with the type null", { anyOf: [{ type: "number" }, { type: "null" }] }, { ...NUMBER, nullable: true }],
    ["a union with the constant null", { anyOf: [{ type: "number" }, { const: null }] }, { ...NUMBER, nullable: true }],
    ["a union of text constants", { anyOf: [{ const: "a" }, { const: "b" }] }, { kind: "enum", values: ["a", "b"] }],
    ["a union of a text and a number constant", { anyOf: [{ const: "a" }, { const: 1 }] }, { kind: "union", options: [{ kind: "literal", literal: "a" }, { kind: "literal", literal: 1 }] }],
    ["a union of one text constant", { anyOf: [{ const: "a" }, { type: "null" }] }, { kind: "literal", literal: "a", nullable: true }],
    ["a schema with no type", {}, ANY],
    ["no schema", undefined, ANY],
    ["a text in the place of a schema", "string", ANY],
  ])("reads %s", (_name, schema, type) => {
    expect(fieldTypeOf(schema)).toEqual(type);
  });

  it("reads the schema of a library and the JSON Schema of it as the same type", () => {
    expect(fieldTypeOf(z.array(z.number()))).toEqual({ kind: "array", item: NUMBER });
    expect(fieldTypeOf(z.enum(["a", "b"]).nullable())).toEqual({ kind: "enum", values: ["a", "b"], nullable: true });
  });

  it.each<[FieldType, string]>([
    [STRING, "string"],
    [{ kind: "date" }, "date"],
    [{ kind: "array", item: NUMBER }, "number[]"],
    [{ kind: "array" }, "json[]"],
    [{ kind: "record", value: NUMBER }, "key=value"],
    [{ kind: "object" }, "json"],
    [ANY, "json"],
    [{ kind: "union", options: [STRING, NUMBER] }, "string|number"],
    [{ kind: "union" }, ""],
    [{ kind: "literal", literal: "a" }, '"a"'],
  ])("gives the type %j the name %j", (type, name) => {
    expect(typeName(type)).toBe(name);
  });
});

describe("the fields of an input", () => {
  const schema = {
    type: "object",
    required: ["name", "count"],
    properties: {
      name: { type: "string", description: "The name" },
      count: { type: "number", default: 0 },
      mode: { enum: ["fast", "slow"] },
      note: { anyOf: [{ type: "null" }, { type: "string", description: "A note" }] },
      broken: null,
      odd: "text",
    },
  };

  it("have a name, a type, a description, a default and the values of an enum", () => {
    expect(extractSchemaFields(schema)).toEqual([
      { name: "name", type: "string", fieldType: STRING, required: true, description: "The name", defaultValue: undefined, enumValues: undefined },
      // A field with a default is never required
      { name: "count", type: "number", fieldType: NUMBER, required: false, description: undefined, defaultValue: 0, enumValues: undefined },
      { name: "mode", type: "enum", fieldType: { kind: "enum", values: ["fast", "slow"] }, required: false, description: undefined, defaultValue: undefined, enumValues: ["fast", "slow"] },
      { name: "note", type: "string", fieldType: STRING, required: false, description: "A note", defaultValue: undefined, enumValues: undefined },
    ]);
  });

  it("come from the member of a union that has fields", () => {
    expect(extractSchemaFields({ anyOf: [{ type: "null" }, { type: "string" }, schema] }).map(({ name }) => name)).toEqual(["name", "count", "mode", "note"]);
    expect(extractSchemaFields({ anyOf: [{ type: "string" }, { type: "number" }] })).toEqual([]);
  });

  it("are none for a schema that is not an object", () => {
    for (const none of [undefined, null, "text", { type: "string" }, z.string()]) expect(extractSchemaFields(none)).toEqual([]);
  });

  it("come from the description of a command, or from its schema", () => {
    const fields = [fieldWithoutSchema("told")];
    const copy = fieldsOf({ path: ["a"], fields, input: schema });
    expect(copy).toEqual(fields);
    expect(copy).not.toBe(fields);
    expect(fieldsOf({ path: ["a"], input: schema }).map(({ name }) => name)).toEqual(["name", "count", "mode", "note"]);
  });

  it("of a result come from its description, or from the output schema", () => {
    const output = z.object({ id: z.string(), size: z.number().optional() });
    expect(resultFieldsOfSchema(output).map(({ name, required }) => [name, required])).toEqual([["id", true], ["size", false]]);
    expect(resultFieldsOf({ path: ["a"], output }).map(({ name }) => name)).toEqual(["id", "size"]);
    expect(resultFieldsOf({ path: ["a"], output, resultFields: [fieldWithoutSchema("told")] }).map(({ name }) => name)).toEqual(["told"]);
    expect(resultFieldsOf({ path: ["a"] })).toEqual([]);
  });

  it("of a result that is one value have the name value", () => {
    const one = { name: "value", required: true, defaultValue: undefined, enumValues: undefined };
    expect(resultFieldsOfSchema({ type: "integer", description: "The sum" })).toEqual([{ ...one, type: "number", fieldType: NUMBER, description: "The sum" }]);
    for (const [type, name] of [["number", "number"], ["string", "string"], ["boolean", "boolean"], ["array", "json[]"]]) {
      expect(resultFieldsOfSchema({ type }).map((field) => [field.name, field.type])).toEqual([["value", name]]);
    }
    for (const none of [{ type: "null" }, { type: ["string", "number"] }, { anyOf: [{ type: "string" }] }, undefined]) expect(resultFieldsOfSchema(none)).toEqual([]);
  });

  it("have the type any when only the metadata names them", () => {
    expect(fieldWithoutSchema("raw")).toEqual({ name: "raw", type: "json", fieldType: ANY, required: false, description: undefined, defaultValue: undefined, enumValues: undefined });
  });
});

describe("the conversion of a text", () => {
  it.each<[string, FieldType, unknown]>([
    ["7", STRING, value("7")],
    ["2026-12-28", { kind: "date" }, value("2026-12-28")],
    // The schema refuses a text that is not in the enum, not the conversion
    ["other", { kind: "enum", values: ["a"] }, value("other")],
    ["12", NUMBER, value(12)],
    [" 12 ", NUMBER, value(12)],
    ["-1.5e3", NUMBER, value(-1500)],
    ["+.5", NUMBER, value(0.5)],
    ["3.", NUMBER, value(3)],
    ["1E+2", NUMBER, value(100)],
    ["0x1F", NUMBER, value(31)],
    ["", NUMBER, error('--n needs a number, not ""')],
    ["12px", NUMBER, error('--n needs a number, not "12px"')],
    ["a12", NUMBER, error('--n needs a number, not "a12"')],
    ["1e", NUMBER, error('--n needs a number, not "1e"')],
    ["0x", NUMBER, error('--n needs a number, not "0x"')],
    ["0x1G", NUMBER, error('--n needs a number, not "0x1G"')],
    ["Infinity", NUMBER, error('--n needs a number, not "Infinity"')],
    ["9007199254740993", { kind: "bigint" }, value(9007199254740993n)],
    ["1.5", { kind: "bigint" }, error('--n needs a whole number, not "1.5"')],
    ["true", BOOLEAN, value(true)],
    ["false", BOOLEAN, value(false)],
    ["yes", BOOLEAN, error('--n needs true or false, not "yes"')],
    ["3", { kind: "literal", literal: 3 }, value(3)],
    ["x", { kind: "literal", literal: 3 }, error('--n needs a number, not "x"')],
    ["true", { kind: "literal", literal: true }, value(true)],
    ["3", { kind: "literal", literal: "3" }, value("3")],
    ["4", { kind: "array", item: NUMBER }, value([4])],
    ["x", { kind: "array", item: NUMBER }, error('--n needs a number, not "x"')],
    [" [1, 2]", { kind: "array", item: NUMBER }, value([1, 2])],
    ["[a", { kind: "array", item: STRING }, value(["[a"])],
    ["5", { kind: "array" }, value([5])],
    ["A=1", { kind: "record", value: NUMBER }, value({ A: 1 })],
    ["A=b=c", { kind: "record", value: STRING }, value({ A: "b=c" })],
    ["A=1", { kind: "record" }, value({ A: 1 })],
    ["A=x", { kind: "record", value: NUMBER }, error('--n needs a number, not "x"')],
    [' {"A":1}', { kind: "record", value: NUMBER }, value({ A: 1 })],
    ["{A", { kind: "record", value: NUMBER }, error("--n needs key=value or a JSON object")],
    ["A", { kind: "record", value: NUMBER }, error('--n needs key=value, not "A"')],
    ["=1", { kind: "record", value: NUMBER }, error('--n needs key=value, not "=1"')],
    ['{"a":[1]}', { kind: "object" }, value({ a: [1] })],
    ["[1]", { kind: "object" }, error('--n needs a JSON object, not "[1]"')],
    ["null", { kind: "object" }, error('--n needs a JSON object, not "null"')],
    ["1", { kind: "object" }, error('--n needs a JSON object, not "1"')],
    ["a", { kind: "object" }, error('--n needs a JSON object, not "a"')],
    ["12", ANY, value(12)],
    [' {"a":1} ', ANY, value({ a: 1 })],
    ["plain", ANY, value("plain")],
    [" plain ", ANY, value(" plain ")],
  ])("%j to %j", (text, type, result) => {
    expect(convertValue(text, type, "--n")).toEqual(result);
  });

  it("keeps a whole number as text only when a JavaScript number cannot hold it", () => {
    for (const text of ["9007199254740991", "-9007199254740991"]) expect(convertValue(text, ANY, "--n")).toEqual(value(Number(text)));
    for (const text of ["9007199254740992", "-9007199254740992", "12345678901234567890"]) expect(convertValue(text, ANY, "--n")).toEqual(value(text));
    // This text is not a whole number, so JSON reads it
    expect(convertValue("12345678901234567890.5", ANY, "--n")).toEqual(value(12345678901234567890.5));
  });

  it.each<[string, readonly FieldType[] | undefined, unknown]>([
    ["7", [NUMBER, STRING], "7"],
    ["7", [NUMBER, { kind: "date" }], "7"],
    ["7", [BOOLEAN, NUMBER], 7],
    ["auto", [NUMBER, { kind: "enum", values: ["auto"] }], "auto"],
    ["7", [{ kind: "enum", values: ["auto"] }, NUMBER], 7],
    ["7", [{ kind: "enum" }, NUMBER], 7],
    ["0", [NUMBER, { kind: "literal", literal: "0" }], "0"],
    ["false", [{ kind: "literal", literal: false }, NUMBER], false],
    // No member takes the text, so the schema gets the text and tells the problem
    ["x", [NUMBER, { kind: "literal", literal: 1 }], "x"],
    ["[1]", [NUMBER], [1]],
    ["7", undefined, 7],
  ])("%j to the union %j", (text, options, result) => {
    expect(convertValue(text, { kind: "union", ...(options && { options: [...options] }) }, "--n")).toEqual(value(result));
  });

  it("splits a list by its separator", () => {
    const numbers: FieldType = { kind: "array", item: NUMBER };
    expect(convertList("1, 2,,3 ", numbers, ",", "--n")).toEqual(value([1, 2, 3]));
    expect(convertList(" [1, 2]", numbers, ",", "--n")).toEqual(value([1, 2]));
    expect(convertList("[a,b", { kind: "array", item: STRING }, ",", "--n")).toEqual(value(["[a", "b"]));
    expect(convertList("1;x", { kind: "array" }, ";", "--n")).toEqual(value([1, "x"]));
    expect(convertList("1,x", numbers, ",", "--n")).toEqual(error('--n needs a number, not "x"'));
    expect(convertList(" , ", numbers, ",", "--n")).toEqual(error("--n needs one value or more"));
  });
});

describe("a value that is not in its list", () => {
  const mode: FieldType = { kind: "enum", values: ["fast", "slow"] };

  it.each<[unknown, FieldType, string | undefined]>([
    ["fast", mode, undefined],
    ["x", mode, '--m needs one of fast, slow, not "x"'],
    ["x", { kind: "enum" }, undefined],
    [3, { kind: "literal", literal: 3 }, undefined],
    [4, { kind: "literal", literal: 3 }, "--m needs 3, not 4"],
    [["fast", "slow"], { kind: "array", item: mode }, undefined],
    [["fast", "x", "y"], { kind: "array", item: mode }, '--m needs one of fast, slow, not "x"'],
    [["x"], { kind: "array" }, undefined],
    [{ a: "fast", b: "y" }, { kind: "record", value: mode }, '--m needs one of fast, slow, not "y"'],
    [{ a: "x" }, { kind: "record" }, undefined],
    ["x", STRING, undefined],
  ])("%j for %j", (given, type, problem) => {
    expect(listedProblem(given, type, "--m")).toBe(problem);
  });
});

describe("a repeated value", () => {
  const list: FieldType = { kind: "array" };
  const record: FieldType = { kind: "record" };

  it.each<[string, unknown, unknown, FieldType, unknown]>([
    ["takes the first value", undefined, 1, NUMBER, 1],
    ["takes the last value", 1, 2, NUMBER, 2],
    ["adds the items of a list", [1], [2, 3], list, [1, 2, 3]],
    ["merges the keys of a record", { a: 1, b: 1 }, { b: 2 }, record, { a: 1, b: 2 }],
    ["does not add lists of a field that is not a list", [1], [2], ANY, [2]],
    ["does not merge objects of a field that is not a record", { a: 1 }, { b: 2 }, { kind: "object" }, { b: 2 }],
    ["replaces a value that is not a list", 1, [2], list, [2]],
    ["replaces a list by a value that is not a list", [1], 2, list, 2],
    ["replaces null in a record", null, { b: 2 }, record, { b: 2 }],
    ["replaces a list in a record", [1], { b: 2 }, record, { b: 2 }],
    ["replaces a text in a record", "ab", { b: 2 }, record, { b: 2 }],
    ["replaces a record by null", { a: 1 }, null, record, null],
    ["replaces a record by a list", { a: 1 }, [2], record, [2]],
    ["replaces a record by a text", { a: 1 }, "ab", record, "ab"],
  ])("%s", (_name, previous, next, type, result) => {
    expect(mergeValue(previous, next, type)).toEqual(result);
  });
});

describe("the names of a flag", () => {
  it("go from camelCase to kebab-case and back", () => {
    expect(toKebab("maxItemsPer2Days")).toBe("max-items-per2-days");
    expect(toKebab("plain")).toBe("plain");
    expect(toCamel("max-items-2-go")).toBe("maxItems2Go");
    for (const name of ["maxItems", "a", "dryRunNow"]) expect(toCamel(toKebab(name))).toBe(name);
  });
});
