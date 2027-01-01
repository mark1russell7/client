/**
 * JSON Pointer (RFC 6901) and the path query. The examples of section 5 and section 6 of the RFC,
 * and the refusal of the prototype keys (roadmap R6).
 */

import { describe, expect, it } from "vitest";
import { lookup, parsePointer } from "./pointer.js";
import { parsePath, queryPath } from "./path.js";
import { formatPointer, JsonError, type JsonValue } from "./value.js";

const RFC_DOCUMENT: JsonValue = JSON.parse('{"foo":["bar","baz"],"":0,"a/b":1,"c%d":2,"e^f":3,"g|h":4,"i\\\\j":5,"k\\"l":6," ":7,"m~n":8}') as JsonValue;

function at(pointer: string): JsonValue | undefined {
  const found = lookup(RFC_DOCUMENT, parsePointer(pointer));
  return found.found ? found.value : undefined;
}

describe("JSON Pointer", () => {
  it.each([
    ["", RFC_DOCUMENT],
    ["/foo", ["bar", "baz"]],
    ["/foo/0", "bar"],
    ["/", 0],
    ["/a~1b", 1],
    ["/c%d", 2],
    ["/e^f", 3],
    ["/g|h", 4],
    ["/i\\j", 5],
    ['/k"l', 6],
    ["/ ", 7],
    ["/m~0n", 8],
  ])("gives the value of %j (RFC 6901, section 5)", (pointer, value) => {
    expect(at(pointer)).toEqual(value);
  });

  it.each([
    ["#", RFC_DOCUMENT],
    ["#/foo", ["bar", "baz"]],
    ["#/foo/0", "bar"],
    ["#/", 0],
    ["#/a~1b", 1],
    ["#/c%25d", 2],
    ["#/e%5Ef", 3],
    ["#/g%7Ch", 4],
    ["#/i%5Cj", 5],
    ["#/k%22l", 6],
    ["#/%20", 7],
    ["#/m~0n", 8],
  ])("gives the value of the fragment %j (RFC 6901, section 6)", (pointer, value) => {
    expect(at(pointer)).toEqual(value);
  });

  it("finds nothing at an index that is not canonical, at - and after the end", () => {
    for (const pointer of ["/foo/01", "/foo/-", "/foo/2", "/foo/-1", "/foo/x", "/missing", "/foo/0/x", "/ /x"]) {
      expect(at(pointer), pointer).toBeUndefined();
    }
  });

  it("reads only own keys", () => {
    expect(lookup({ a: 1 }, ["toString"])).toEqual({ found: false });
    expect(lookup([1, 2], ["length"])).toEqual({ found: false });
  });

  it.each(["foo", "/~2", "/a~", "#/%E0%A4%A"])("refuses the bad pointer %j", (pointer) => {
    expect(() => parsePointer(pointer)).toThrow(expect.objectContaining({ code: "INVALID_POINTER" }));
  });

  it.each(["/__proto__", "/a/constructor", "#/prototype", "/x/__proto__/polluted"])("refuses the prototype key in %j", (pointer) => {
    expect(() => parsePointer(pointer)).toThrow(expect.objectContaining({ code: "PROTOTYPE_KEY" }));
  });

  it("accepts the prototype keys for a read, and reads only own keys", () => {
    const read = { prototypeKeys: "read" } as const;
    const value = JSON.parse('{"__proto__":{"a":1},"b":{"constructor":2}}') as JsonValue;
    expect(lookup(value, parsePointer("/__proto__/a", "pointer", read))).toEqual({ found: true, value: 1 });
    expect(lookup(value, parsePointer("/b/constructor", "pointer", read))).toEqual({ found: true, value: 2 });
    expect(lookup(value, parsePointer("/b/__proto__", "pointer", read))).toEqual({ found: false });
    expect(lookup(value, parsePointer("/constructor", "pointer", read))).toEqual({ found: false });
    expect(() => parsePointer("/~2", "pointer", read)).toThrow(expect.objectContaining({ code: "INVALID_POINTER" }));
  });

  it("formats tokens with the escapes", () => {
    expect(formatPointer(["a/b", "m~n", 0, ""])).toBe("/a~1b/m~0n/0/");
    expect(parsePointer(formatPointer(["a/b", "m~n", "0", ""]))).toEqual(["a/b", "m~n", "0", ""]);
  });
});

describe("the path query", () => {
  const value = JSON.parse('{"items":[{"id":1,"name":"a","tags":["x"]},{"id":2,"name":"b"},{"id":3}],"meta":{"id":"m","a.b":true}}') as JsonValue;
  const pointers = (path: string): string[] => queryPath(value, path).map((match) => formatPointer(match.tokens));
  const values = (path: string): JsonValue[] => queryPath(value, path).map((match) => match.value);

  it("gives the matches in document order, with their pointers", () => {
    expect(values("items[*].name")).toEqual(["a", "b"]);
    expect(pointers("$.items[*].name")).toEqual(["/items/0/name", "/items/1/name"]);
    expect(values("items[1]")).toEqual([{ id: 2, name: "b" }]);
    expect(values("items[-1].id")).toEqual([3]);
    expect(values("items[5]")).toEqual([]);
    expect(values('meta["a.b"]')).toEqual([true]);
    expect(values("meta['a.b']")).toEqual([true]);
    expect(values("meta.*")).toEqual(["m", true]);
    expect(values("$")).toEqual([value]);
    expect(values("")).toEqual([value]);
    expect(values("[0]")).toEqual([]);
  });

  it("descends at each depth with ..", () => {
    expect(values("$..id")).toEqual([1, 2, 3, "m"]);
    expect(pointers("..tags[0]")).toEqual(["/items/0/tags/0"]);
    expect(values("items..[0]")).toEqual([{ id: 1, name: "a", tags: ["x"] }, "x"]);
    expect(pointers("$..items..id")).toEqual(["/items/0/id", "/items/1/id", "/items/2/id"]);
    expect(pointers("meta..*")).toEqual(["/meta/id", "/meta/a.b"]);
  });

  it("reads escapes in a quoted key", () => {
    expect(parsePath('["a\\"b"]["c\\\\d"]')).toEqual([
      { kind: "key", key: 'a"b', deep: false },
      { kind: "key", key: "c\\d", deep: false },
    ]);
  });

  it("gives a match before the matches in its value, as RFC 9535 tells", () => {
    const tree: JsonValue = { a: { a: { b: 1 }, b: 2 }, b: 3 };
    expect(queryPath(tree, "$..b").map((match) => match.value)).toEqual([3, 2, 1]);
    expect(queryPath(tree, "$..a").map((match) => formatPointer(match.tokens))).toEqual(["/a", "/a/a"]);
  });

  it("gives each location one time, also when a deep step starts in the match of a deep step", () => {
    const tree: JsonValue = { a: { a: { a: { b: 1 } } } };
    expect(queryPath(tree, "$..a..b").map((match) => formatPointer(match.tokens))).toEqual(["/a/a/a/b"]);
    // 40 levels: without the rule, the number of the matches doubles and more with each step
    let deep: JsonValue = { b: 1 };
    for (let level = 0; level < 40; level++) deep = { a: deep };
    expect(queryPath(deep, "$..*..*..*..*..b")).toHaveLength(1);
  });

  it("reads the $ of a name as a part of the name, and $ alone as the root", () => {
    const schema: JsonValue = { $ref: "#/$defs/a", $defs: { a: { type: "string" } }, $: 1 };
    const found = (path: string): JsonValue[] => queryPath(schema, path).map((match) => match.value);
    expect(found("$ref")).toEqual(["#/$defs/a"]);
    expect(found("$defs.a.type")).toEqual(["string"]);
    expect(found("$.$ref")).toEqual(["#/$defs/a"]);
    expect(found("$..type")).toEqual(["string"]);
    expect(found('$["$defs"].a.type')).toEqual(["string"]);
    expect(found("$")).toEqual([schema]);
    expect(found("$.$")).toEqual([1]);
  });

  it.each([
    [String.raw`["a\nb"]`, "a\nb"],
    [String.raw`["\b\f\r\t\/\\"]`, "\b\f\r\t/\\"],
    [String.raw`["\u00e9\u0041"]`, "\u00e9A"],
    [String.raw`["\uD83D\uDE00"]`, "\u{1F600}"],
    [String.raw`['it\'s']`, "it's"],
    [String.raw`["say \"x\""]`, 'say "x"'],
  ])("reads the escapes of RFC 9535 in the quoted key %s", (path, key) => {
    expect(parsePath(path)).toEqual([{ kind: "key", key, deep: false }]);
  });

  it.each([String.raw`["\x41"]`, String.raw`["\a"]`, String.raw`["\u12"]`, String.raw`["\uD83D"]`, String.raw`["\uDE00"]`, String.raw`["\uD83Dx"]`, '["\\'])("refuses the escape in %s", (path) => {
    expect(() => parsePath(path)).toThrow(expect.objectContaining({ code: "INVALID_POINTER" }));
  });

  it("gives the pointers of the prototype keys of the data, and the query reads only own keys", () => {
    const data = JSON.parse('{"__proto__":{"id":1},"b":{"id":2}}') as JsonValue;
    expect(queryPath(data, "__proto__.id").map((match) => formatPointer(match.tokens))).toEqual(["/__proto__/id"]);
    expect(queryPath(data, "*.id").map((match) => match.value)).toEqual([1, 2]);
    expect(queryPath(data, "b.constructor")).toEqual([]);
    expect(parsePath("a.constructor", { prototypeKeys: "read" })).toHaveLength(2);
  });

  it.each(["a b", "a.", "a.[0]", "a[", "a[x]", 'a["b', "a[0", "..", "a[*"])("refuses the bad path %j", (path) => {
    expect(() => parsePath(path)).toThrow(JsonError);
  });

  it.each(["__proto__.x", "a.constructor", '["prototype"]', "$..__proto__"])("refuses the prototype key in %j", (path) => {
    expect(() => parsePath(path)).toThrow(expect.objectContaining({ code: "PROTOTYPE_KEY" }));
  });
});
