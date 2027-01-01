/** The edit of a JSON text: the value is there after it, and each other byte of the text stays. */

import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { withJsonValue } from "./edit.js";

type Path = [string, ...string[]];

/** White space of JSON, with the line ends of Windows and with none. */
const space = fc.constantFrom("", " ", "\n  ", "\r\n\t", "\t \n");
/** The text of a value, in a form that `JSON.stringify` does not write: spaces, escapes, exponents and brackets in strings. */
const valueText = fc.oneof(
  fc.constantFrom("1.0", "1e2", "-0.50E+1", "true", "false", "null", '"\\u0041"', '"}"', '"a\\"]"', '"\\\\"', "[ ]", "{ }", '[1,  {"b":"]"}, [ ]]', '{ "b" : {"c":2 },"b":3 }'),
  fc.jsonValue().map((value) => JSON.stringify(value, null, 2)),
);
const mark = fc.constantFrom("", "\uFEFF");
/** The members `k0`, `k1` and so on of an object, as texts with white space around each part. */
const membersText = fc.array(fc.tuple(space, space, space, valueText, space), { maxLength: 3 });
const textOfMembers = (prefix: string, members: [string, string, string, string, string][]): string[] =>
  members.map(([a, b, c, value, d], index) => `${a}"${prefix}${index}"${b}:${c}${value}${d}`);
const parse = (text: string): unknown => JSON.parse(text.replace(/^\uFEFF/, "")) as unknown;

describe("withJsonValue", () => {
  it.each([
    ["a new member on its own line", '{\n  "a": [1, 2]\n}\n', ["b"], 1, '{\n  "a": [1, 2],\n  "b": 1\n}\n'],
    ["the objects of a new path", '{\n\t"a": 1\n}', ["b", "c"], { d: 1 }, '{\n\t"a": 1,\n\t"b": {\n\t\t"c": {\n\t\t\t"d": 1\n\t\t}\n\t}\n}'],
    ["a member of an empty object, with the indent of the file", '{\n\t"a": {}\n}', ["a", "b"], { c: 1 }, '{\n\t"a": {\n\t\t"b": {\n\t\t\t"c": 1\n\t\t}\n\t}\n}'],
    ["a value that is there", '{\n  "a": { "b": 1, "c": [1] }\n}', ["a", "b"], 2, '{\n  "a": { "b": 2, "c": [1] }\n}'],
    ["a member of an object on one line", '{ "a": { "b": 1 } }', ["a", "c"], { d: 2 }, '{ "a": { "b": 1, "c": {"d":2} } }'],
    ["a member of an empty object", '{\n  "a": {}\n}', ["a", "b"], 1, '{\n  "a": {\n    "b": 1\n  }\n}'],
    ["the line ends of Windows", '{\r\n  "a": 1\r\n}', ["b", "c"], 1, '{\r\n  "a": 1,\r\n  "b": {\r\n    "c": 1\r\n  }\r\n}'],
    ["a text with a byte order mark", '\uFEFF{\r\n  "a": 1\r\n}\r\n', ["a"], [2], '\uFEFF{\r\n  "a": [\r\n    2\r\n  ]\r\n}\r\n'],
    ["the first member of an empty text object", "{}", ["a"], 1, '{\n  "a": 1\n}'],
    ["the last one of two equal keys, which JSON.parse reads", '{ "a": 1, "a": 2 }', ["a"], 3, '{ "a": 1, "a": 3 }'],
    ["a key with an escape in the text", '{ "\\u0061": 1 }', ["a"], 2, '{ "\\u0061": 2 }'],
    ["a key __proto__ as data", '{ "__proto__": { "x": 1 } }', ["__proto__", "x"], 2, '{ "__proto__": { "x": 2 } }'],
  ] as [string, string, Path, unknown, string][])("writes %s", (_name, text, path, value, after) => {
    expect(withJsonValue(text, path, value)).toBe(after);
  });

  it.each([["{ a: 1 }"], ["[]"], ["1"], ["null"], [""], ["{"], ['{ "a": 1 }x'], ['\uFEFF\uFEFF{ "a": 1 }']])("gives undefined for %j", (text) => {
    expect(withJsonValue(text, ["a", "b"], 1)).toBeUndefined();
  });

  it("gives undefined for a path through a value that is not an object", () => {
    for (const inner of ["[1]", "1", '"{"', "null"]) expect(withJsonValue(`{ "a": ${inner} }`, ["a", "b"], 1)).toBeUndefined();
  });

  it("refuses a value that JSON does not have", () => {
    for (const value of [undefined, Number.NaN, { a: undefined }, new Date(0)]) {
      expect(() => withJsonValue('{ "a": 1 }', ["a"], value)).toThrow(expect.objectContaining({ code: "NOT_JSON" }) as Error);
    }
  });

  it("changes only the bytes of a value that is there, also of a nested one", () => {
    fc.assert(
      fc.property(mark, space, membersText, valueText, membersText, fc.boolean(), fc.jsonValue(), (bom, gap, before, old, after, nested, value) => {
        const list = [...textOfMembers("k", before), `${gap}"it"${gap}:${gap}`].join(",");
        const rest = ["", ...textOfMembers("z", after)].join(",");
        const head = `${bom}${gap}{${nested ? `"first": "}", "in":${gap}{` : ""}${list}`;
        const tail = `${gap}${rest}}${nested ? `${gap}, "last": [ ]}` : ""}${gap}`;
        const result = withJsonValue(`${head}${old}${tail}`, nested ? ["in", "it"] : ["it"], value)!;

        expect(result.startsWith(head)).toBe(true);
        expect(result.endsWith(tail)).toBe(true);
        // The bytes between the two parts are the value, and only the value
        expect(JSON.parse(result.slice(head.length, result.length - tail.length))).toEqual(JSON.parse(JSON.stringify(value)));
        expect(parse(result)).toEqual(parse(`${head}${JSON.stringify(value)}${tail}`));
      }),
    );
  });

  it("adds only the bytes of a new member, at the end of its object, also of a nested one", () => {
    fc.assert(
      fc.property(mark, space, fc.array(fc.tuple(space, space, space, valueText), { minLength: 1, maxLength: 3 }), fc.boolean(), fc.jsonValue(), (bom, gap, members, nested, value) => {
        const list = members.map(([a, b, c, text], index) => `${a}"k${index}"${b}:${c}${text}`).join(",");
        const head = `${bom}${gap}{${nested ? `"in":${gap}{` : ""}${list}`;
        const tail = `${gap}}${nested ? `${gap}, "last": 1.0}` : ""}${gap}`;
        const result = withJsonValue(`${head}${tail}`, nested ? ["in", "new", "key"] : ["new", "key"], value)!;

        expect(result.startsWith(`${head},`)).toBe(true);
        expect(result.endsWith(tail)).toBe(true);
        expect(parse(result)).toEqual(parse(`${head},"new":{"key":${JSON.stringify(value)}}${tail}`));
      }),
    );
  });

  it("uses the line ends of the text for each new line", () => {
    fc.assert(
      fc.property(fc.dictionary(fc.string(), fc.jsonValue()), fc.jsonValue(), fc.constantFrom("\n", "\r\n"), (object, value, eol) => {
        const text = JSON.stringify({ ...object, a: 1 }, null, 2).replaceAll("\n", eol);
        const result = withJsonValue(text, ["new", "key"], value)!;
        expect(result.split(eol).join("")).not.toMatch(/[\r\n]/);
      }),
    );
  });
});
