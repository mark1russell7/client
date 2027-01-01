/**
 * The errors of this package: no message has a text of the caller, because a trace records the message. `details` has the text,
 * for a program in the same process. Each error is a mistake of the caller, with a status of the class 4xx.
 */

import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { parseCsv, stringifyCsv } from "./csv.js";
import { mergePatch } from "./merge.js";
import { applyPatch, type PatchOperation } from "./patch.js";
import { parsePath } from "./path.js";
import { parsePointer } from "./pointer.js";
import { validateJson } from "./schema.js";
import { assertJson, JsonError, type JsonErrorCode, type JsonErrorDetails, type JsonValue } from "./value.js";
import { parseYaml } from "./yaml.js";

/** A text of the caller that no message can have. */
const SECRET = "zq-private";

function errorOf(run: () => unknown): JsonError {
  try {
    run();
  } catch (error) {
    if (error instanceof JsonError) return error;
    throw error;
  }
  throw new Error("the function did not throw");
}

const patch = (value: unknown, ...operations: unknown[]) => (): unknown => applyPatch(value as JsonValue, operations as PatchOperation[]);
const cycle = (): unknown => {
  const value: Record<string, unknown> = {};
  value[SECRET] = value;
  return value;
};

type Case = readonly [name: string, run: () => unknown, code: JsonErrorCode, message: string, details: JsonErrorDetails];

const CASES: readonly Case[] = [
  ["a value that is not JSON", () => assertJson({ [SECRET]: [Number.NaN] }, "value"), "NOT_JSON", "value: a value is the number NaN, which JSON does not have", { pointer: `/${SECRET}/0` }],
  ["a cycle", () => assertJson(cycle(), "value"), "NOT_JSON", "value: a value refers to itself", { pointer: `/${SECRET}` }],
  ["a pointer with no slash", () => parsePointer(SECRET), "INVALID_POINTER", 'The pointer is not a JSON Pointer: it must be "" or start with "/"', { pointer: SECRET }],
  ["a pointer with a bad tilde", () => parsePointer(`/a/${SECRET}~`), "INVALID_POINTER", 'The pointer has a "~" that is not "~0" or "~1" in token 1', { pointer: `/a/${SECRET}~`, text: `${SECRET}~` }],
  ["a pointer with a bad escape at its start", () => parsePointer(`#%${SECRET}/a`), "INVALID_POINTER", "The pointer has a bad percent escape in token 0", { pointer: `#%${SECRET}/a`, text: `%${SECRET}` }],
  ["a pointer with a bad escape", () => parsePointer(`#/${SECRET}%`), "INVALID_POINTER", "The pointer has a bad percent escape in token 0", { pointer: `#/${SECRET}%`, text: `${SECRET}%` }],
  ["a pointer to a prototype", () => parsePointer(`/${SECRET}/__proto__`), "PROTOTYPE_KEY", "The pointer reaches a prototype with token 1", { pointer: `/${SECRET}/__proto__`, key: "__proto__" }],
  ["a bad path", () => parsePath(`${SECRET}.`), "INVALID_POINTER", "The path is not valid at character 12: the path ends after a dot", { path: `${SECRET}.` }],
  ["a path to a prototype", () => parsePath(`${SECRET}.constructor`), "PROTOTYPE_KEY", "The path reaches a prototype with the key at character 12", { path: `${SECRET}.constructor`, key: "constructor" }],
  ["a merge patch to a prototype", () => mergePatch({}, JSON.parse(`{"${SECRET}":{"__proto__":1}}`) as JsonValue), "PROTOTYPE_KEY", "The merge patch has a key that reaches a prototype, 2 levels deep", { pointer: `/${SECRET}/__proto__`, key: "__proto__" }],
  ["an operation that is not an object", patch({}, SECRET), "INVALID_PATCH", "Operation 0: an operation is an object with op and path", {}],
  ["an unknown operation", patch({}, { op: SECRET, path: "/a" }), "INVALID_PATCH", "Operation 0: op is not add, remove, replace, move, copy or test", { text: SECRET }],
  ["an operation with no value", patch({}, { op: "add", path: `/${SECRET}` }), "INVALID_PATCH", "Operation 0 (add): the operation add needs a value", {}],
  ["an operation with no from", patch({}, { op: "move", path: `/${SECRET}` }), "INVALID_PATCH", "Operation 0 (move): the operation move needs from", {}],
  ["a parent that does not exist", patch({}, { op: "add", path: `/${SECRET}/a`, value: 1 }), "INVALID_PATCH", "Operation 0 (add): the parent of the location does not exist", { pointer: `/${SECRET}` }],
  ["a parent that is a text", patch({ [SECRET]: SECRET }, { op: "add", path: `/${SECRET}/a`, value: 1 }), "INVALID_PATCH", "Operation 0 (add): the parent of the location is a string, not an object or an array", { pointer: `/${SECRET}` }],
  ["an index past the end", patch([1], { op: "add", path: "/2", value: SECRET }), "INVALID_PATCH", 'Operation 0 (add): the array index is not 0 to 1 or "-"', { pointer: "/2", key: "2" }],
  ["an index that is a text", patch([1], { op: "remove", path: `/${SECRET}` }), "INVALID_PATCH", "Operation 0 (remove): the array index does not exist", { pointer: `/${SECRET}`, key: SECRET }],
  ["the remove of a key that does not exist", patch({}, { op: "remove", path: `/${SECRET}` }), "INVALID_PATCH", "Operation 0 (remove): the location does not exist", { pointer: `/${SECRET}` }],
  ["the remove of the whole value", patch({ [SECRET]: 1 }, { op: "remove", path: "" }), "INVALID_PATCH", "Operation 0 (remove): a patch cannot remove the whole value", {}],
  ["the replace of a key that does not exist", patch({}, { op: "replace", path: `/${SECRET}`, value: 1 }), "INVALID_PATCH", "Operation 0 (replace): the location does not exist", { pointer: `/${SECRET}` }],
  ["a move into itself", patch({ [SECRET]: {} }, { op: "move", from: `/${SECRET}`, path: `/${SECRET}/a` }), "INVALID_PATCH", "Operation 0 (move): a value cannot move into itself", {}],
  ["a copy of a key that does not exist", patch({}, { op: "copy", from: `/${SECRET}`, path: "/a" }), "INVALID_PATCH", "Operation 0 (copy): the location of from does not exist", { pointer: `/${SECRET}` }],
  ["a bad from", patch({}, { op: "copy", from: SECRET, path: "/a" }), "INVALID_POINTER", 'The from of operation 0 is not a JSON Pointer: it must be "" or start with "/"', { pointer: SECRET }],
  ["a test of a key that does not exist", patch({}, { op: "test", path: `/${SECRET}`, value: SECRET }), "TEST_FAILED", "Operation 0 (test): the location does not exist", { pointer: `/${SECRET}`, expected: SECRET }],
  ["a test of another value", patch({ [SECRET]: 1 }, { op: "test", path: `/${SECRET}`, value: SECRET }), "TEST_FAILED", "Operation 0 (test): the location has another value", { pointer: `/${SECRET}`, expected: SECRET }],
  ["a schema that is a text", () => validateJson(1, SECRET), "INVALID_SCHEMA", "json.validate: the schema is not an object or a boolean", {}],
  ["a CSV delimiter", () => parseCsv("a", { delimiter: SECRET }), "INVALID_CSV", "csv.parse: the delimiter must be one character, and not a quote or a line break", { text: SECRET }],
  ["a CSV quote", () => parseCsv("a", { quote: SECRET }), "INVALID_CSV", "csv.parse: the quote must be one character, and not a line break", { text: SECRET }],
  ["a CSV quote with no end", () => parseCsv(`"${SECRET}`), "INVALID_CSV", "csv.parse: the quote at line 1 has no closing quote", {}],
  ["a CSV character after a quote", () => parseCsv('a,"b"Z'), "INVALID_CSV", "csv.parse: line 1 has a character after the closing quote of field 2", { text: "Z" }],
  ["a CSV column two times", () => parseCsv(`a,${SECRET},${SECRET}\n`, { header: true }), "INVALID_CSV", "csv.parse: column 3 of the header has the name of a column before it", { key: SECRET }],
  ["a CSV cell that is an object", () => stringifyCsv([{ a: 1, [SECRET]: {} }] as never), "INVALID_CSV", "csv.stringify: field 2 of row 1 is not a string, a finite number, a boolean or null", { key: SECRET }],
  ["a YAML key two times", () => parseYaml(`${SECRET}: 1\n${SECRET}: 2\n`), "INVALID_YAML", "yaml.parse: Map keys must be unique at line 2, column 1", { key: SECRET }],
  ["a YAML alias with no anchor", () => parseYaml(`a: 1\nb: *${SECRET}\n`), "INVALID_YAML", "yaml.parse: An alias has no anchor before it at line 2, column 4", { key: SECRET }],
  ["a YAML alias as a key with no anchor", () => parseYaml(`*${SECRET} : 1\n`), "INVALID_YAML", "yaml.parse: An alias has no anchor before it at line 1, column 1", { key: SECRET }],
  ["a YAML key that is a list", () => parseYaml(`? [${SECRET}]\n: 1\n`), "INVALID_YAML", "yaml.parse: A key is a map or a list, which JSON does not have at line 1, column 3", {}],
];

describe("an error", () => {
  it.each(CASES)("names the place of %s, and keeps the text in details", (_name, run, code, message, details) => {
    const error = errorOf(run);
    expect({ code: error.code, message: error.message }).toEqual({ code, message });
    expect(Object.fromEntries(Object.entries(error.details).filter(([, value]) => value !== undefined))).toEqual(details);
    expect(`${error.message}${error.stack}${JSON.stringify(error)}`).not.toContain(SECRET);
    expect(error.callerStatus).toBe(code === "TEST_FAILED" ? 409 : 400);
  });

  it("has a case for each code", () => {
    const codes: Record<JsonErrorCode, true> = { NOT_JSON: true, INVALID_POINTER: true, PROTOTYPE_KEY: true, INVALID_PATCH: true, TEST_FAILED: true, INVALID_YAML: true, INVALID_SCHEMA: true, INVALID_CSV: true };
    expect(new Set(CASES.map(([, , code]) => code))).toEqual(new Set(Object.keys(codes)));
  });

  it.each([
    [`a: "\\${SECRET}"\n`, "An escape sequence in double quotes is not valid"],
    [`a: @${SECRET}\n`, "A plain text starts with a character that YAML reserves"],
    [`a: |${SECRET}\n  b\n`, "Unexpected text"],
    [`a: [1]\n ${SECRET}\n`, "All mapping items must start at the same column"],
    [`a: !x!${SECRET} 1\n`, "A tag does not agree with its value"],
    [`%YAML ${SECRET}\n---\na: 1\n`, "A directive is not valid"],
    [`a: 1\n---\n${SECRET}: 2\n`, "Source contains multiple documents"],
  ])("has no part of the YAML text %j", (text, message) => {
    const error = errorOf(() => parseYaml(text));
    expect(error.message).toMatch(new RegExp(`^yaml\\.parse: ${message}.* at line \\d+, column \\d+$`));
    expect(error.message).not.toContain(SECRET);
  });

  it("has no part of any YAML text", () => {
    const part = fc.constantFrom(SECRET, "zq-", "%", "---", "\n", "  ", " ", ": ", "- ", "[", "]", "{", "}", ",", "|", ">", '"', "'", "\\", "@", "!", "!!", "&", "*", "?", "#", "\t", ".inf");
    fc.assert(
      fc.property(fc.array(part, { maxLength: 14 }), (parts) => {
        let message = "";
        try {
          parseYaml(parts.join(""), { all: true });
        } catch (error) {
          expect(error).toBeInstanceOf(JsonError);
          message = (error as JsonError).message;
        }
        expect(message).not.toContain("zq-");
      }),
      { numRuns: 5000 },
    );
  });

  it("is an INVALID_YAML error for a document that contains itself", () => {
    expect(errorOf(() => parseYaml("&a [*a]\n")).message).toBe("yaml.parse: An alias is inside the value that it names at line 1, column 5");
    expect(errorOf(() => parseYaml("&a {b: {c: *a}}\n")).message).toBe("yaml.parse: An alias is inside the value that it names at line 1, column 12");
    expect(parseYaml("a: &a [1]\nb: [*a, *a]\n")).toEqual({ a: [1], b: [[1], [1]] });
  });

  it("is an INVALID_YAML error for a text with too many levels", () => {
    expect(errorOf(() => parseYaml("[".repeat(20_000) + "]".repeat(20_000))).code).toBe("INVALID_YAML");
  });
});
