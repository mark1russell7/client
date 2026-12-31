/**
 * YAML to JSON and back. A property test with fast-check: the parse of
 * the text of a JSON value gives the value again.
 */

import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { parse } from "yaml";
import { hasOwn, jsonEqual, type JsonValue } from "./value.js";
import { parseYaml, stringifyYaml } from "./yaml.js";

describe("parseYaml", () => {
  it("gives JSON values", () => {
    expect(parseYaml("a: 1\nb: [true, null, 'x']\nc:\n  d: 2.5\n")).toEqual({ a: 1, b: [true, null, "x"], c: { d: 2.5 } });
    expect(parseYaml("")).toBeNull();
    expect(parseYaml("- 1\n- two\n")).toEqual([1, "two"]);
    expect(parseYaml("a: &x [1, 2]\nb: *x\n")).toEqual({ a: [1, 2], b: [1, 2] });
  });

  it("gives the text of the YAML 1.1 forms and of keys that are not strings", () => {
    expect(parseYaml("a: yes\nb: 2001-12-14\nc: !!binary aGVsbG8=\n1: one\ntrue: t\nnull: n\n")).toEqual({
      a: "yes",
      b: "2001-12-14",
      c: "aGVsbG8=",
      "1": "one",
      true: "t",
      null: "n",
    });
  });

  it("gives the list of documents with all", () => {
    expect(parseYaml("a: 1\n---\nb: 2\n", { all: true })).toEqual([{ a: 1 }, { b: 2 }]);
    expect(parseYaml("", { all: true })).toEqual([]);
    expect(() => parseYaml("a: 1\n---\nb: [\n", { all: true })).toThrow(/document 1/);
  });

  it.each([
    ["a: [1, 2\n", /yaml\.parse: .*line/s],
    ["a: 1\na: 2\n", /unique/i],
    ["a: .inf\n", /"\/a" is Infinity/],
    ["- .nan\n", /"\/0" is NaN/],
    ["? [a, b]\n: c\n", /a map or a list/],
    ["a: 1\n---\nb: 2\n", /more than one document|multiple documents|Source contains/i],
  ])("refuses %j", (text, message) => {
    expect(() => parseYaml(text)).toThrow(expect.objectContaining({ code: "INVALID_YAML", message: expect.stringMatching(message) }));
  });

  it("names the place of a problem, and repeats no text of the caller", () => {
    expect(() => parseYaml("zq-private: [1")).toThrow(expect.objectContaining({ code: "INVALID_YAML", message: expect.stringMatching(/^yaml\.parse: (?!.*zq-private).* at line 1, column \d+$/s) }));
  });

  it.each([
    ["a: 1\nb: 2\na: 3\n", "yaml.parse: Map keys must be unique at line 3, column 1"],
    ["{1: x, '1': y}", "yaml.parse: Map keys must be unique at line 1, column 8"],
    ["a: &k 1\nb: {1: x, *k : y}", "yaml.parse: Map keys must be unique at line 2, column 11"],
    ["a: *none\n", "yaml.parse: The alias names an anchor that is not before it at line 1, column 4"],
    ["- *late\n- &late 1\n", "yaml.parse: The alias names an anchor that is not before it at line 1, column 3"],
    ["a: &a\n  b: *a\n", "yaml.parse: The alias is in the node of its own anchor at line 2, column 6"],
    ["&k [1]: x\n", 'yaml.parse: a key at "" is a map or a list, which JSON does not have at line 1, column 4'],
    ["a:\n  b: .nan\n", 'yaml.parse: the value at "/a/b" is NaN, which JSON does not have at line 2, column 6'],
  ])("names the line and the column of the problem of %j", (text, message) => {
    expect(() => parseYaml(text)).toThrow(expect.objectContaining({ code: "INVALID_YAML", message }));
  });

  it("reads aliases as a YAML reader does: the last anchor before the alias, a scalar alias as a key, and one set of anchors for each document", () => {
    expect(parseYaml("- &a 1\n- *a\n- &a 2\n- *a\n")).toEqual([1, 1, 2, 2]);
    expect(parseYaml("k: &k name\n*k : 1\n")).toEqual({ k: "name", name: 1 });
    expect(parseYaml("- &a { b: &b [x] }\n- *a\n- *b\n")).toEqual([{ b: ["x"] }, { b: ["x"] }, ["x"]]);
    expect(() => parseYaml("- &a 1\n---\n- *a\n", { all: true })).toThrow(/document 1: The alias names an anchor/);
  });

  it("reads .inf, .nan and an empty key as names", () => {
    expect(parseYaml("{.inf: 1, .nan: 2, -.inf: 3, ? : 4}")).toEqual({ Infinity: 1, NaN: 2, "-Infinity": 3, null: 4 });
  });

  it("keeps a key __proto__ as data", () => {
    const value = parseYaml("__proto__:\n  polluted: true\n") as Record<string, unknown>;
    expect(hasOwn(value, "__proto__")).toBe(true);
    expect(Object.getPrototypeOf(value)).toBe(Object.prototype);
    expect(value["polluted"]).toBeUndefined();
    expect(({} as Record<string, unknown>)["polluted"]).toBeUndefined();
  });
});

describe("stringifyYaml", () => {
  it("writes YAML with the options", () => {
    expect(stringifyYaml({ b: 1, a: [1, "x"] })).toBe("b: 1\na:\n  - 1\n  - x\n");
    expect(stringifyYaml({ b: 1, a: { c: true } }, { sortKeys: true, indent: 4 })).toBe("a:\n    c: true\nb: 1\n");
    expect(stringifyYaml({ s: "1e3", u: "", v: "null", w: "0o17" })).toBe('s: "1e3"\nu: ""\nv: "null"\nw: "0o17"\n');
  });

  it("quotes the strings that a YAML 1.1 reader takes as another type", () => {
    const value = { yes: "no", on: "off", y: "Y", date: "2001-12-14", octal: "0777", under: "1_000", binary: "0b101", sexagesimal: "1:20", "<<": "=", plain: "word" };
    const text = stringifyYaml(value);
    expect(text).toBe('"yes": "no"\n"on": "off"\n"y": "Y"\ndate: "2001-12-14"\noctal: "0777"\nunder: "1_000"\nbinary: "0b101"\nsexagesimal: "1:20"\n"<<": "="\nplain: word\n');
    expect(parse(text, { version: "1.1", schema: "yaml-1.1" })).toEqual(value);
  });

  it("gives a text whose parse is the value again: any JSON value", () => {
    fc.assert(
      fc.property(fc.jsonValue(), fc.constantFrom(0, 20, 80), fc.integer({ min: 1, max: 8 }), fc.boolean(), (value, lineWidth, indent, sortKeys) => {
        const text = stringifyYaml(value as JsonValue, { lineWidth, indent, sortKeys });
        const back = parseYaml(text);
        expect(jsonEqual(back, value as JsonValue)).toBe(true);
      }),
      { numRuns: 500 },
    );
  });

  it("gives a text whose parse is the value again: strings with the special characters of YAML", () => {
    const special = fc.string({ unit: fc.constantFrom("a", " ", "\n", "\t", ":", "#", "-", "?", "'", '"', "\\", "{", "[", "*", "&", "!", "|", ">", "<", "=", "%", "@", "`", "\r", "\u0085", "\u2028", "\uFEFF", "é", "0", "1", "7", "_", "x", "e", "b", ".", "~", "y", "n", "o") });
    fc.assert(
      fc.property(special, fc.dictionary(special, special, { maxKeys: 3 }), (text, map) => {
        expect(parseYaml(stringifyYaml(text))).toBe(text);
        expect(jsonEqual(parseYaml(stringifyYaml(map)), map)).toBe(true);
      }),
      { numRuns: 500 },
    );
  });

  it("gives a text that a YAML 1.1 reader reads as the same value: strings, booleans, null and integers", () => {
    const words = fc.oneof(
      fc.constantFrom("yes", "No", "ON", "off", "y", "N", "~", "Null", "0777", "0x1F", "0b11", "1_000", "1:20", "1.5", ".5", "1e3", "+1", ".inf", ".NaN", "2001-12-14", "<<", "=", "true", "False", "-0"),
      fc.string({ unit: fc.constantFrom("0", "1", "7", ".", "_", ":", "-", "+", "e", "x", "b", "y", "n", "o", "<", "=", "~") }),
    );
    const { node } = fc.letrec<{ node: JsonValue }>((tie) => ({
      node: fc.oneof(
        { depthSize: "small" },
        words,
        fc.boolean(),
        fc.constant(null),
        fc.integer({ min: -1000, max: 1000 }),
        fc.array(tie("node"), { maxLength: 4 }),
        fc.dictionary(words, tie("node"), { maxKeys: 4 }),
      ),
    }));
    fc.assert(
      fc.property(node, (value) => {
        const text = stringifyYaml(value);
        expect(jsonEqual(parseYaml(text), value)).toBe(true);
        expect(jsonEqual(parse(text, { version: "1.1", schema: "yaml-1.1" }) as JsonValue, value)).toBe(true);
      }),
      { numRuns: 500 },
    );
  });
});
