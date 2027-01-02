/** The tests of the reference shape: the check of each reference value in a document, and the find by a JSON Pointer. */

import { seedOf, sha256Hex } from "@mark1russell7/rigor-generators";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { findMediaRefs, isJsonPointer, isMediaRefValue, MAX_REF_DEPTH, mediaRefAt, mediaRefValue, referencedIds, type MediaRef } from "./reference.js";

const A = sha256Hex(new TextEncoder().encode("file a"));
const B = sha256Hex(new TextEncoder().encode("file b"));

describe("the reference value", () => {
  it.each<[string, unknown, boolean]>([
    ["an id only", { $file: A }, true],
    ["an id with a type and a name", { $file: A, type: "image/png", name: "map.png" }, true],
    ["an id in upper case", { $file: A.toUpperCase() }, false],
    ["a short id", { $file: "abc" }, false],
    ["a type that is not a media type", { $file: A, type: "PNG" }, false],
    ["an empty name", { $file: A, name: "" }, false],
    ["a name that is too long", { $file: A, name: "x".repeat(256) }, false],
    ["another field", { $file: A, url: "https://example.com/a" }, false],
    ["no $file", { id: A }, false],
    ["a text", A, false],
  ])("checks %s", (_name, value, good) => {
    expect(isMediaRefValue(value)).toBe(good);
  });

  it("makes a value that passes its check", () => {
    expect(mediaRefValue(A)).toEqual({ $file: A });
    expect(mediaRefValue(A, { type: "image/png", name: "a.png" })).toEqual({ $file: A, type: "image/png", name: "a.png" });
    expect(isMediaRefValue(mediaRefValue(B, { name: "b" }))).toBe(true);
  });

  it.each<[string, () => unknown]>([
    ["id", () => mediaRefValue("abc")],
    ["type", () => mediaRefValue(A, { type: "PNG" })],
    ["name", () => mediaRefValue(A, { name: "" })],
    ["length of a name", () => mediaRefValue(A, { name: "x".repeat(256) })],
  ])("throws for a wrong %s, and does not make a value that the check refuses", (_name, make) => {
    expect(make).toThrow(RangeError);
  });
});

describe("findMediaRefs", () => {
  it("gives each reference with its path, in the order of the document", () => {
    const page = { blocks: { hero: { props: { image: { $file: A, type: "image/png" } } }, list: { rows: [{ photo: { $file: B } }, { photo: { $file: A } }] } } };
    const found = findMediaRefs(page);
    expect(found).toEqual({
      tag: "ok",
      value: [
        { id: A, path: "/blocks/hero/props/image", type: "image/png" },
        { id: B, path: "/blocks/list/rows/0/photo" },
        { id: A, path: "/blocks/list/rows/1/photo" },
      ],
    });
    expect(referencedIds(found.tag === "ok" ? found.value : [])).toEqual([A, B].sort());
  });

  it("escapes the keys of a path", () => {
    expect(findMediaRefs({ "a/b": { "c~d": { $file: A } } })).toEqual({ tag: "ok", value: [{ id: A, path: "/a~1b/c~0d" }] });
  });

  it("gives each problem, and does not stop at the first one", () => {
    const found = findMediaRefs({ one: { $file: "bad" }, two: [{ $file: A, type: "Image", extra: { $file: B } }] });
    expect(found.tag).toBe("err");
    const issues = found.tag === "err" ? found.error : [];
    expect(issues.map(({ at, code }) => [at, code])).toEqual([
      ["/one/$file", "BAD_ID"],
      ["/two/0/type", "BAD_TYPE"],
      ["/two/0/extra", "UNKNOWN_FIELD"],
    ]);
  });

  it("gives no reference for a document with none, and for a plain value", () => {
    for (const value of [null, 1, "text", [], {}, { a: [1, { b: "c" }] }]) expect(findMediaRefs(value)).toEqual({ tag: "ok", value: [] });
  });

  it("refuses a document that is too deep", () => {
    let deep: unknown = { $file: A };
    for (let i = 0; i <= MAX_REF_DEPTH; i++) deep = [deep];
    const found = findMediaRefs(deep);
    expect(found.tag === "err" ? found.error.map(({ code }) => code) : []).toEqual(["TOO_DEEP"]);
  });
});

describe("mediaRefAt", () => {
  const board = { shapes: [{ kind: "image", file: { $file: B, name: "plan" } }, { kind: "note", text: "hello" }] };

  it("gives the reference at a path", () => {
    expect(mediaRefAt(board, "/shapes/0/file")).toEqual({ id: B, path: "/shapes/0/file", name: "plan" });
  });

  it.each(["/shapes/1/text", "/shapes/1", "/shapes/9/file", "", "#/shapes/0/file", "shapes/0/file", "/shapes/0/file/$file"])("gives nothing at %j", (path) => {
    expect(mediaRefAt(board, path)).toBeUndefined();
  });

  it("tells a JSON Pointer from other texts", () => {
    expect([isJsonPointer(""), isJsonPointer("/a/0"), isJsonPointer("/a~1b"), isJsonPointer("#/a"), isJsonPointer("a"), isJsonPointer("/a~2"), isJsonPointer(1)]).toEqual([true, true, true, false, false, false, false]);
  });
});

/** A JSON document with reference values at random places. */
const ids = fc.constantFrom(A, B, sha256Hex(new TextEncoder().encode("file c")));
const keys = fc.oneof(fc.constantFrom("a", "b/c", "d~e", "props", "rows", ""), fc.string({ maxLength: 6 }));
const documents = fc.letrec<{ value: unknown }>((tie) => ({
  value: fc.oneof(
    { depthSize: "small", withCrossShrink: true },
    fc.oneof(fc.string({ maxLength: 8 }), fc.integer(), fc.boolean(), fc.constant(null)),
    ids.map((id) => mediaRefValue(id)),
    fc.array(tie("value"), { maxLength: 4 }),
    fc.dictionary(keys.filter((key) => key !== "$file"), tie("value"), { maxKeys: 4 }),
  ),
})).value;

describe("the properties of a reference in any document", () => {
  it("gives a reference at a path only when the find gives it at the same path", () => {
    let deep: unknown = { $file: A };
    for (let at = 0; at <= MAX_REF_DEPTH; at += 1) deep = [deep];
    expect(mediaRefAt(deep, "/0".repeat(MAX_REF_DEPTH + 1))).toBeUndefined();
    // The find refuses the outer reference, so the value in it is no reference.
    const nested = { one: { $file: A, extra: { $file: B } } };
    expect(findMediaRefs(nested).tag).toBe("err");
    expect(mediaRefAt(nested, "/one/extra")).toBeUndefined();
    fc.assert(
      fc.property(documents, fc.array(fc.constantFrom("a", "b~1c", "d~0e", "props", "rows", "0", "1", "$file", ""), { maxLength: 4 }), (document, steps) => {
        const path = steps.map((step) => `/${step}`).join("");
        const found = findMediaRefs(document);
        expect(mediaRefAt(document, path)).toEqual(found.tag === "ok" ? found.value.find((ref) => ref.path === path) : undefined);
      }),
      { seed: seedOf("media: a reference at a path"), numRuns: 300 },
    );
  });

  it("finds each reference again at its own path, and nothing changes after a JSON round trip or in a wrapper", () => {
    fc.assert(
      fc.property(documents, (document) => {
        const found = findMediaRefs(document);
        expect(found.tag).toBe("ok");
        const refs = found.tag === "ok" ? found.value : [];
        for (const ref of refs) expect(mediaRefAt(document, ref.path)).toEqual(ref);
        expect(findMediaRefs(JSON.parse(JSON.stringify(document)))).toEqual(found);
        const wrapped = findMediaRefs({ wrap: [document] });
        expect(wrapped.tag === "ok" ? wrapped.value : []).toEqual(refs.map((ref): MediaRef => ({ ...ref, path: `/wrap/0${ref.path}` })));
      }),
      { seed: seedOf("media: references in a document"), numRuns: 200 },
    );
  });
});
