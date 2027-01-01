/**
 * Each value that the YAML procedures read or write stays the same, or the result has an error or a warning.
 * Each finding has its own block, and each block failed before the repair.
 */

import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { parse, parseDocument } from "yaml";
import { createRegistry, invokePath, outputValue } from "@procedures/client";
import { jsonModule } from "./module.js";
import type { YamlParseOutput } from "./types.js";
import { jsonEqual, type JsonValue } from "./value.js";
import { parseYaml, stringifyYaml, type YamlStringifyOptions } from "./yaml.js";
import type { YamlWarning } from "./yaml-keep.js";

/** The value and the warnings of a text. */
function read(text: string, all = false): { value: JsonValue; warnings: YamlWarning[] } {
  const warnings: YamlWarning[] = [];
  return { value: parseYaml(text, { all, onWarning: (warning) => void warnings.push(warning) }), warnings };
}

const unique = (line: number, column: number): unknown =>
  expect.objectContaining({ code: "INVALID_YAML", message: `yaml.parse: Map keys must be unique at line ${line}, column ${column}` });

describe("two keys with one text", () => {
  it.each(['1: a\n"1": b\n', 'true: a\n"true": b\n', 'null: a\n"null": b\n', '0x10: a\n"0x10": b\n', ": a\nnull: b\n", "a: 1\na: 2\n"])("refuses %j, because one value goes away", (text) => {
    expect(() => parseYaml(text)).toThrow(unique(2, 1));
  });

  it("refuses them in a map inside a list, and in a later document", () => {
    expect(() => parseYaml('- x\n- {1: a, "1": b}\n')).toThrow(unique(2, 10));
    expect(() => parseYaml('a: 1\n---\n1: a\n"1": b\n', { all: true })).toThrow(/^yaml\.parse, document 1: Map keys must be unique at line 4, column 1$/);
  });

  it("refuses a key that is an alias of a key before it", () => {
    expect(() => parseYaml('&k 1: a\n*k : b\n')).toThrow(unique(2, 1));
  });
});

describe("onWarning", () => {
  it("keeps the class of an error that the function throws", () => {
    class StrictError extends Error {}
    const strict = (all: boolean) => () =>
      parseYaml("a: !Ref b\n", { all, onWarning: (warning) => { throw new StrictError(warning.code); } });
    expect(strict(false)).toThrow(StrictError);
    expect(strict(true)).toThrow(StrictError);
  });
});

describe("a key that is not a string", () => {
  it("has its text in the document", () => {
    expect(parseYaml("3.10: a\n0777: b\n0x10: c\n1e3: d\n12345678901234567890: e\nTrue: f\n~: g\n-0: h\n")).toEqual({
      "3.10": "a",
      "0777": "b",
      "0x10": "c",
      "1e3": "d",
      "12345678901234567890": "e",
      True: "f",
      "~": "g",
      "-0": "h",
    });
  });

  it("is not equal to a key with other digits of the same number", () => {
    expect(parseYaml("3.10: a\n3.1: b\n")).toEqual({ "3.10": "a", "3.1": "b" });
  });

  it("keeps its type for an alias in the place of a value, and its text for an alias in the place of a key", () => {
    expect(parseYaml("&k 3.10: a\nb: *k\nc: {*k : d}\n")).toEqual({ "3.10": "a", b: 3.1, c: { "3.10": "d" } });
  });

  it("takes the last anchor of a name", () => {
    expect(parseYaml("&k 3.10: a\nb: &k two\nc: *k\n")).toEqual({ "3.10": "a", b: "two", c: "two" });
  });

  it("gives no warning", () => {
    expect(read("12345678901234567890: a\n3.10: b\n").warnings).toEqual([]);
  });

  it("gives a warning for an alias in the place of a value, when the number of the key loses digits", () => {
    expect(read("&k 12345678901234567890: a\nb: *k\nc: {*k : d}\n").warnings).toEqual([
      { code: "NUMBER_CHANGED", message: "JSON has the number 12345678901234567890 as 12345678901234567000", line: 2, column: 4 },
    ]);
    expect(() => read("&k .inf: a\nb: *k\n")).toThrow("yaml.parse: A value is Infinity, which JSON does not have at line 2, column 4");
  });

  it("stays a key for the merge key", () => {
    expect(parseYaml("a: &x {b: 1}\nc:\n  <<: *x\n")).toEqual({ a: { b: 1 }, c: { "<<": { b: 1 } } });
  });
});

describe("a value that JSON cannot keep", () => {
  it("gives a warning for a number with other digits", () => {
    expect(read("id: 12345678901234567890\nlist: [1, 9007199254740993]\n")).toEqual({
      value: { id: 12345678901234567000, list: [1, 9007199254740992] },
      warnings: [
        { code: "NUMBER_CHANGED", message: "JSON has the number 12345678901234567890 as 12345678901234567000", line: 1, column: 5 },
        { code: "NUMBER_CHANGED", message: "JSON has the number 9007199254740993 as 9007199254740992", line: 2, column: 11 },
      ],
    });
  });

  it("gives a warning for a number that is too small or has too many digits", () => {
    expect(read("- 1e-400\n- 0.1234567890123456789\n- 0xFFFFFFFFFFFFFFFF\n").warnings.map(({ code, line }) => [code, line])).toEqual([
      ["NUMBER_CHANGED", 1],
      ["NUMBER_CHANGED", 2],
      ["NUMBER_CHANGED", 3],
    ]);
  });

  it("gives no warning for a number with the same value", () => {
    expect(read("[1, 1.50, 0x1F, 0o17, 1e3, 1.0e-7, -0.0, +12, .5, 007, 9007199254740992, 1e21, 100000000000000000000]\n").warnings).toEqual([]);
  });

  it("gives a warning for a tag that has no meaning in JSON, and for an unknown directive", () => {
    expect(read("%FOO bar\n---\nname: !Ref Bucket\n")).toEqual({
      value: { name: "Bucket" },
      warnings: [
        { code: "DIRECTIVE_IGNORED", message: "Unknown directive %FOO", line: 1, column: 1 },
        { code: "TAG_DROPPED", message: "Unresolved tag: !Ref. JSON has the value with no tag", line: 3, column: 7 },
      ],
    });
  });

  it("gives a warning for a document that names YAML 1.1, because the parse reads it by the rules of YAML 1.2", () => {
    const warning = { code: "DIRECTIVE_IGNORED", message: "The document names YAML 1.1. The parse reads it by the rules of YAML 1.2" };
    // YAML 1.1 reads 0777 as 511 and yes as true
    expect(read("%YAML 1.1\n---\na: 0777\nb: yes\n")).toEqual({ value: { a: 777, b: "yes" }, warnings: [{ ...warning, line: 2, column: 1 }] });
    expect(read("a: 1\n...\n%YAML 1.1\n---\nb: 2\n", true).warnings).toEqual([{ ...warning, line: 4, column: 1, document: 1 }]);
    expect(read("%YAML 1.2\n---\na: 0777\n").warnings).toEqual([]);
  });

  it("gives a warning for a tag of a different kind of value", () => {
    expect(read("a: !!map [1]\n")).toMatchObject({ value: { a: [1] }, warnings: [{ code: "TAG_DROPPED", line: 1, column: 4 }] });
  });

  it("gives no warning for an anchor that ends with a colon, because each value stays", () => {
    const text = "- &a: 1\n- *a:\n";
    expect(parseDocument(text).warnings.map(({ code }) => code)).toEqual(["BAD_ALIAS", "BAD_ALIAS"]);
    expect(read(text)).toEqual({ value: [1, 1], warnings: [] });
  });

  it("gives the warnings and the error of a text with all and no document", () => {
    expect(read("%FOO bar\n", true)).toEqual({ value: [], warnings: [{ code: "DIRECTIVE_IGNORED", message: "Unknown directive %FOO", line: 1, column: 1 }] });
    expect(() => parseYaml("%YAML\n", { all: true })).toThrow(expect.objectContaining({ code: "INVALID_YAML", message: "yaml.parse: A directive is not valid at line 1, column 1" }));
    expect(read("# a comment\n", true)).toEqual({ value: [], warnings: [] });
  });

  it("gives the number of the document with all", () => {
    expect(read("a: 1\n---\nb: 12345678901234567890\n", true).warnings).toMatchObject([{ code: "NUMBER_CHANGED", line: 3, column: 4, document: 1 }]);
  });
});

describe("yaml.parse", () => {
  const registry = createRegistry(jsonModule);
  const call = async (text: string): Promise<YamlParseOutput> => outputValue(await invokePath<YamlParseOutput>(["yaml", "parse"], { text }, { registry }), ["yaml", "parse"]);

  it("gives the warnings in the output, and no field when there is no warning", async () => {
    expect(await call("a: !Ref b\n")).toMatchObject({ value: { a: "b" }, warnings: [{ code: "TAG_DROPPED", line: 1, column: 4 }] });
    expect(await call("a: b\n")).toEqual({ value: { a: "b" } });
  });

  it("gives the first 100 warnings and the number of all", async () => {
    const output = await call("- !x 1\n".repeat(250));
    expect(output.warnings).toHaveLength(100);
    expect(output.warningCount).toBe(250);
    expect(await call("- !x 1\n".repeat(100))).not.toHaveProperty("warningCount");
  });
});

/** True when a YAML 1.1 reader takes each character of a text: the printable characters of YAML 1.1, with no byte order mark. */
const isPrintable = (text: string): boolean => /^[\t\n\r\u0020-\u007e\u00a0-\u2027\u202a-\ud7ff\ue000-\ufefe\uff00-\ufffd\u{10000}-\u{10ffff}]*$/u.test(text);

describe("the characters that a YAML 1.1 reader refuses or changes", () => {
  it.each(["\u007f", "\u0080", "\u0085", "\u009b", "\u2028", "\u2029", "\ufeff", "\ufffe", "\uffff", "\ud800", "\udc00", "\u0000", "\u001b"])("writes %j as an escape", (character) => {
    for (const value of [character, `a${character}b`, `a\n${character}b\n`, { [`k${character}`]: character }] as JsonValue[]) {
      const text = stringifyYaml(value);
      expect(isPrintable(text)).toBe(true);
      expect(parseYaml(text)).toEqual(value);
    }
  });

  it("writes a tab only in double quotes or in a block", () => {
    expect(stringifyYaml({ a: "b\tc" })).toBe('a: "b\\tc"\n');
    expect(stringifyYaml({ "a\tb": 1 })).toBe('"a\\tb": 1\n');
    expect(stringifyYaml({ a: "b\tc\nd\n" })).toBe("a: |\n  b\tc\n  d\n");
  });

  it("keeps a pair of surrogates, and the other characters, as they are", () => {
    expect(stringifyYaml("é😀\u00a0")).toBe("é😀\u00a0\n");
  });
});

/** A value at a depth of maps. */
const atDepth = (value: JsonValue, depth: number): JsonValue => {
  let result = value;
  for (let level = 0; level < depth; level += 1) result = { k: result };
  return result;
};

describe("a long text", () => {
  it.each<[string, number, YamlStringifyOptions]>([
    ["at a line width of 20", 1, { lineWidth: 20 }],
    ["at the default options, 31 levels deep", 31, {}],
    ["at an indent of 8, 8 levels deep", 8, { indent: 8 }],
    ["at a line width of 40, 11 levels deep", 11, { lineWidth: 40 }],
  ])("has no more line break: %s", (_name, depth, options) => {
    const value = atDepth(`${"one two three four five six ".repeat(4)}\nseven\n`, depth);
    expect(parseYaml(stringifyYaml(value, options))).toEqual(value);
  });
});

describe("a text in double quotes", () => {
  it.each(["one one one \n\n one", "one one \n\n one one", "one two three four five \n\n \n six", "a\tb one two three four \n\n three one"])("keeps the spaces after its line breaks: %j", (value) => {
    for (const lineWidth of [0, 20, 80]) {
      for (const depth of [2, 10, 19]) expect(parseYaml(stringifyYaml(atDepth(value, depth), { lineWidth }))).toEqual(atDepth(value, depth));
    }
  });
});

describe("a text with more than one line at the root", () => {
  it("is in double quotes, because a YAML 1.1 reader takes its line with # as a comment", () => {
    expect(stringifyYaml("a\n# b\n")).toBe('"a\\n# b\\n"\n');
    expect(stringifyYaml(["a\n# b\n"])).toBe("- |\n  a\n  # b\n");
  });
});

describe("a long text at the root", () => {
  it.each(["one two three four --- five", "one two three four ... five", "it's: two three fou ---", `${"x".repeat(77)} --- tail`])("has no document mark at the start of a line: %j", (value) => {
    for (const lineWidth of [0, 20, 80]) expect(parseYaml(stringifyYaml(value, { lineWidth }))).toBe(value);
  });
});

describe("the round trip", () => {
  const character = fc.constantFrom("a", "b", "é", "😀", " ", " ", "\t", "\n", "\r", ":", "#", "-", "'", '"', "\\", "|", ">", "0", "1", ".", "\u007f", "\u0085", "\u009b", "\u2028", "\ufeff", "\ufffe", "\ud800");
  const words = fc.array(fc.constantFrom("one", "two", "three", "fourteen", "---", "...", "#", "%a", "\n", "\n\n", "a\tb"), { maxLength: 40 }).map((list) => list.join(" "));
  const line = fc.array(fc.constantFrom("one", "two", "three", "---", "...", "#"), { maxLength: 40 }).map((list) => list.join(" "));
  const leaf = fc.oneof(line, fc.string({ unit: character, maxLength: 30 }), words, fc.double({ noNaN: true, noDefaultInfinity: true }), fc.integer(), fc.boolean(), fc.constant(null));
  const tree = fc.oneof(leaf, fc.array(leaf, { maxLength: 3 }), fc.dictionary(fc.string({ unit: character, maxLength: 8 }), leaf, { maxKeys: 3 })) as fc.Arbitrary<JsonValue>;
  // The root has rules of its own, so half of the values are at the root
  const depths = fc.oneof(fc.constant(0), fc.integer({ min: 0, max: 35 }));
  const options = fc.record({ lineWidth: fc.constantFrom(0, 20, 40, 80), indent: fc.integer({ min: 1, max: 8 }), sortKeys: fc.boolean() });

  it("keeps each value at each depth, with no warning and only printable characters", () => {
    fc.assert(
      fc.property(tree, depths, options, (value, depth, chosen) => {
        const whole = atDepth(value, depth);
        const text = stringifyYaml(whole, chosen);
        const back = read(text);
        expect(jsonEqual(back.value, whole)).toBe(true);
        expect(back.warnings).toEqual([]);
        expect(isPrintable(text)).toBe(true);
      }),
      { numRuns: 1000 },
    );
  });

  it("keeps each text for a YAML 1.1 reader", () => {
    fc.assert(
      fc.property(fc.oneof(fc.string({ unit: character }), words, line), depths, options, (value, depth, chosen) => {
        const whole = atDepth(value, depth);
        expect(jsonEqual(parse(stringifyYaml(whole, chosen), { version: "1.1", schema: "yaml-1.1" }) as JsonValue, whole)).toBe(true);
      }),
      { numRuns: 500 },
    );
  });

  it("writes each number in a form that PyYAML reads as a number", () => {
    // The rules of PyYAML for a decimal integer and for a float: a float has a point, and its exponent has a sign
    const number = /^[-+]?(?:0|[1-9][0-9_]*|[0-9][0-9_]*\.[0-9_]*(?:[eE][-+][0-9]+)?)$/;
    expect(stringifyYaml({ a: 1e21, b: 1e-7, c: [-5e-324, 1.5e300] })).toBe("a: 1.0e+21\nb: 1.0e-7\nc:\n  - -5.0e-324\n  - 1.5e+300\n");
    fc.assert(
      fc.property(fc.double({ noNaN: true, noDefaultInfinity: true }), (value) => {
        const text = stringifyYaml(value).trimEnd();
        expect(text).toMatch(number);
        expect(Number(text)).toBe(value);
        expect(jsonEqual(parseYaml(text), value)).toBe(true);
      }),
      { numRuns: 1000 },
    );
  });

  it("gives each number of a text, or a warning for it", () => {
    const digits = fc.string({ unit: fc.constantFrom("0", "1", "5", "9"), minLength: 1, maxLength: 24 });
    const number = fc.tuple(fc.constantFrom("", "-", "+"), digits, fc.option(digits), fc.option(fc.integer({ min: -330, max: 300 }))).map(
      ([sign, whole, fraction, exponent]) => `${sign}${whole}${fraction === null ? "" : `.${fraction}`}${exponent === null ? "" : `e${exponent}`}`,
    );
    // The exact value of a decimal text: an integer and a power of ten, with no zero at the end of the integer
    const exact = (text: string): string => {
      const [mantissa = "", exponent = "0"] = text.toLowerCase().split("e");
      const [whole = "", fraction = ""] = mantissa.split(".");
      let value = BigInt(`${whole.replace(/^[-+]/, "")}${fraction}`);
      let power = Number(exponent) - fraction.length;
      if (value === 0n) return "0";
      while (value % 10n === 0n) {
        value /= 10n;
        power += 1;
      }
      return `${value}e${power}`;
    };
    fc.assert(
      fc.property(number, (source) => {
        // A number that is too large is an error
        if (!Number.isFinite(Number(source))) {
          expect(() => read(source)).toThrow(expect.objectContaining({ code: "INVALID_YAML" }));
          return;
        }
        const { value, warnings } = read(source);
        expect(warnings.length === 0).toBe(exact(source) === exact(String(value)));
      }),
      { numRuns: 1000 },
    );
  });
});
