// The edge cases of the core, with fixed inputs. The property tests of media.test.ts draw random files, so a run can
// miss a branch, and the coverage of a run moves (client main, 11-28: branches 85.11 in CI, 86.04 on the build machine).
// Each branch here has a fixed case, so the coverage does not depend on the draws.
import { describe, expect, it } from "vitest";
import { createRegistry } from "@procedures/client";
import {
  DEFAULT_MAX_EMBEDDED_BYTES,
  MAX_DOCUMENT_DEPTH,
  MediaDocumentError,
  addMedia,
  checkMediaDocument,
  embedMedia,
  encodeBase64,
  isMediaUrl,
  isStored,
  linkMedia,
  mediaModule,
  missingIds,
  registerMediaProcedures,
  stripMedia,
  withReceived,
  type MediaDocument,
  type MediaEntry,
  type MediaIssueCode,
} from "./index.js";

const A = "a".repeat(64);
const B = "b".repeat(64);
const C = "c".repeat(64);

const codes = (value: unknown): MediaIssueCode[] => {
  const result = checkMediaDocument(value);
  return result.tag === "err" ? result.error.map((issue) => issue.code) : [];
};

const pending = (path: string, sha256: string, size = 3): MediaEntry => ({ path, type: "image/png", size, sha256, state: "pending" });

/** A document with three files: A is pending, B is linked, C is embedded. */
function sample(): MediaDocument {
  return {
    $media: {
      [A]: pending("/a", A),
      [B]: { path: "/b", type: "image/png", size: 3, sha256: B, state: "linked", url: "https://example.com/b.png" },
      [C]: { path: "/c", type: "image/png", size: 2, sha256: C, state: "embedded", base64: encodeBase64(new Uint8Array([1, 2])) },
    },
    $data: { a: A, b: B, c: C },
  };
}

describe("the depth of a document", () => {
  const nested = (levels: number): unknown => {
    let value: unknown = 0;
    for (let level = 0; level < levels; level++) value = [value];
    return value;
  };

  it("accepts a document at the limit, and refuses one level more with TOO_DEEP", () => {
    expect(codes({ $media: {}, $data: nested(MAX_DOCUMENT_DEPTH) })).toEqual([]);
    const result = checkMediaDocument({ $media: {}, $data: nested(MAX_DOCUMENT_DEPTH + 1) });
    expect(result).toMatchObject({ tag: "err", error: [{ at: "/$data", code: "TOO_DEEP", message: "$data: the value has more than 1000 levels of arrays and objects" }] });
  });

  it("refuses a document with a depth of 100,000, also as the text of a request of 200 KB", () => {
    const depth = 100_000;
    const document = JSON.parse(`{"$media":{},"$data":${"[".repeat(depth)}${"]".repeat(depth)}}`) as unknown;
    expect(codes(document)).toEqual(["TOO_DEEP"]);
  });
});

describe("the transfer steps at their edges", () => {
  it("embeds only a known, stored file that is small enough, and refuses bytes of the wrong size", () => {
    const document = sample();
    const files = new Map([
      ["f".repeat(64), new Uint8Array(3)],
      [B, new Uint8Array(3)],
      [C, new Uint8Array(2)],
    ]);
    expect(embedMedia(document, files)).toBe(document);
    expect(embedMedia(document, new Map([[A, new Uint8Array(3)]]), { maxBytes: 2 })).toBe(document);
    expect(embedMedia(document, new Map([[A, new Uint8Array(3)]])).$media[A]).toMatchObject({ state: "embedded", base64: "AAAA" });
    expect(() => embedMedia(document, new Map([[A, new Uint8Array(4)]]))).toThrow(/has 3 bytes, but the bytes to embed are 4/);
    expect(DEFAULT_MAX_EMBEDDED_BYTES).toBe(65536);
  });

  it("strips the embedded bytes, and refuses a base64 text that is not canonical", () => {
    const stripped = stripMedia(sample());
    expect(stripped.files.get(C)).toEqual(new Uint8Array([1, 2]));
    expect(stripped.document.$media[C]!.state).toBe("pending");
    expect(stripped.document.$media[B]!.state).toBe("linked");
    const bad = { ...sample(), $media: { ...sample().$media, [C]: { ...sample().$media[C]!, base64: "A" } as MediaEntry } };
    expect(() => stripMedia(bad)).toThrow(/not canonical/);
  });

  it("links a file only to an http or https URL, and only a file that the document has", () => {
    expect(linkMedia(sample(), A, "http://example.com/a").$media[A]).toMatchObject({ state: "linked", url: "http://example.com/a" });
    expect(() => linkMedia(sample(), A, "ftp://example.com/a")).toThrow(/not an absolute http or https URL/);
    expect(() => linkMedia(sample(), "f".repeat(64), "https://example.com/")).toThrow(/has no file with the id/);
    expect(isMediaUrl(42)).toBe(false);
    expect(isMediaUrl("not a url")).toBe(false);
  });

  it("sets the state from each count, and refuses a count for an embedded or a linked file", () => {
    const document = sample();
    expect(withReceived(document, A, 0).$media[A]!.state).toBe("pending");
    expect(withReceived(document, A, 1).$media[A]).toMatchObject({ state: "partial", received: 1 });
    expect(withReceived(document, A, 3).$media[A]!.state).toBe("complete");
    for (const count of [-1, 4, 1.5, Number.NaN]) expect(() => withReceived(document, A, count)).toThrow(/not an integer from 0 to its size 3/);
    expect(() => withReceived(document, B, 1)).toThrow(/is linked/);
    expect(() => withReceived(document, C, 1)).toThrow(/is embedded/);
    expect(isStored(document.$media[A]!)).toBe(true);
    expect(missingIds(document, () => false)).toEqual([A]);
    expect(missingIds(document, (id) => id === A)).toEqual([]);
  });

  it("adds a file at a field of an object, and refuses a bad hash, a missing parent and a bad index", () => {
    const empty: MediaDocument = { $media: {}, $data: { photos: {}, list: [] } };
    const added = addMedia(empty, { path: "/photos/one", type: "image/jpeg", size: 1, sha256: A });
    expect(added.$data).toEqual({ photos: { one: A }, list: [] });
    expect(() => addMedia(empty, { path: "/photos/one", type: "image/jpeg", size: 1, sha256: "A".repeat(64) })).toThrow(/not a SHA-256/);
    expect(() => addMedia(empty, { path: "/nothing/one", type: "image/jpeg", size: 1, sha256: A })).toThrow(/parent of the path/);
    expect(() => addMedia(empty, { path: "/list/x", type: "image/jpeg", size: 1, sha256: A })).toThrow(/not an index of its array/);
    // The root path "" replaces all of $data with the id, and the result is a document of one file.
    expect(addMedia({ $media: {}, $data: {} }, { path: "", type: "image/jpeg", size: 1, sha256: A }).$data).toBe(A);
    // A bad type makes a bad entry, and the check of the result throws a MediaDocumentError with the problems.
    const error = (() => {
      try {
        addMedia(empty, { path: "/photos/two", type: "Image/JPEG", size: 1, sha256: B });
      } catch (caught) {
        return caught;
      }
      return undefined;
    })();
    expect(error).toBeInstanceOf(MediaDocumentError);
    expect((error as MediaDocumentError).issues.map((issue) => issue.code)).toEqual(["BAD_TYPE"]);
  });
});

describe("the check at its edges", () => {
  it("refuses a $media that is not an object, an entry that is not an object, and an entry with no fields", () => {
    expect(codes({ $media: [], $data: {} })).toEqual(["NOT_OBJECT"]);
    expect(codes({ $media: { [A]: "x" }, $data: {} })).toEqual(["NOT_OBJECT"]);
    expect(codes({ $media: { [A]: {} }, $data: {} })).toEqual(["MISSING_FIELD", "MISSING_FIELD", "MISSING_FIELD", "MISSING_FIELD", "MISSING_FIELD"]);
  });

  it("refuses an entry that lacks the field of its state", () => {
    const base = { path: "/a", type: "image/png", size: 3, sha256: A };
    const data = { a: A };
    expect(codes({ $media: { [A]: { ...base, state: "partial" } }, $data: data })).toEqual(["MISSING_FIELD"]);
    expect(codes({ $media: { [A]: { ...base, state: "embedded" } }, $data: data })).toEqual(["MISSING_FIELD"]);
    expect(codes({ $media: { [A]: { ...base, state: "linked" } }, $data: data })).toEqual(["MISSING_FIELD"]);
    expect(codes({ $media: { [A]: { ...base, state: "embedded", base64: 7 } }, $data: data })).toEqual(["BAD_BASE64"]);
    // With a bad size, the count of a partial file is checked only for more than 0.
    expect(codes({ $media: { [A]: { ...base, size: -1, state: "partial", received: 2 } }, $data: data })).toEqual(["BAD_SIZE"]);
    expect(codes({ $media: { [A]: { ...base, size: -1, state: "partial", received: 0 } }, $data: data })).toEqual(["BAD_SIZE", "BAD_RECEIVED"]);
    // With a bad size, the size of the base64 text is not compared.
    expect(codes({ $media: { [A]: { ...base, size: -1, state: "embedded", base64: "AAAA" } }, $data: data })).toEqual(["BAD_SIZE"]);
  });

  it("refuses a path that is not a JSON Pointer, and does not look up a path in a $data that is not JSON", () => {
    const entry = (path: unknown): unknown => ({ $media: { [A]: { ...pending("/a", A), path } }, $data: { a: A } });
    expect(codes(entry(5))).toEqual(["BAD_PATH"]);
    expect(codes(entry("#/a"))).toEqual(["BAD_PATH"]);
    expect(codes(entry("a"))).toEqual(["BAD_PATH"]);
    expect(codes({ $media: { [A]: pending("/nowhere", A) }, $data: { when: new Date(0) } })).toEqual(["NOT_JSON"]);
  });

  it("gives a message for an error with no problems, and names the count of the other problems", () => {
    expect(new MediaDocumentError([]).message).toBe("The value is not a media document");
    const error = new MediaDocumentError([
      { at: "", code: "NOT_OBJECT", message: "one" },
      { at: "/$media", code: "NOT_OBJECT", message: "two" },
    ]);
    expect(error.message).toBe("/: one (and 1 more)");
    expect(error.name).toBe("MediaDocumentError");
  });

  it("shows a long value in a message in a short form", () => {
    const result = checkMediaDocument({ $media: {}, $data: {}, ["x".repeat(100)]: 1 });
    expect(result.tag === "err" && result.error[0]!.message.endsWith("...")).toBe(true);
  });
});

describe("the module", () => {
  it("has no procedures yet, and registers in a registry with no error", () => {
    const registry = createRegistry();
    expect(() => registerMediaProcedures(registry)).not.toThrow();
    expect(mediaModule).toBeDefined();
  });
});
