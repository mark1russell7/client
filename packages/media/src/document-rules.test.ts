/** The rules of a document at values that a client can send, and the add of many files with one check. */

import { seedOf, sha256Hex } from "@mark1russell7/rigor-generators";
import fc from "fast-check";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { checkMediaDocument, isMediaUrl, type MediaDocument } from "./document.js";
import { addMedia, addMediaAll, embedMedia, type NewMedia } from "./transfer.js";

const counts = vi.hoisted(() => ({ checks: 0 }));
vi.mock("./document.js", async (original) => {
  const document = await original<typeof import("./document.js")>();
  return { ...document, assertMediaDocument: (value: unknown) => ((counts.checks += 1), document.assertMediaDocument(value)) };
});
beforeEach(() => void (counts.checks = 0));

const ID = sha256Hex(new TextEncoder().encode("file"));
const EMPTY: MediaDocument = { $media: {}, $data: { list: [], named: {} } };

describe("isMediaUrl", () => {
  it.each(["https:example.com/a", "https:/example.com/a", "https:///example.com/a", "http:\\\\example.com\\a", "https://", "https://?a", "https://#a", "https://a b", "https://a\n"])("refuses %j, which is not absolute", (url) => {
    expect(isMediaUrl(url)).toBe(false);
  });

  it.each(["https://example.com", "HTTPS://example.com/a?b=c#d", "http://127.0.0.1:8080/a", "http://[::1]/a", "https://user@example.com/"])("takes %s", (url) => {
    expect(isMediaUrl(url)).toBe(true);
  });
});

describe("checkMediaDocument", () => {
  it("gives the problem of a value that has no text, and does not throw", () => {
    const entry = { path: "/list/0", type: "image/png", size: { toString: 1, valueOf: 1 }, sha256: ID, state: "pending" };
    const result = checkMediaDocument({ $media: { [ID]: entry }, $data: { list: [ID] } });
    expect(result.tag === "err" ? result.error.map(({ code }) => code) : []).toEqual(["BAD_SIZE"]);
  });

  it("gives an answer for each JSON value at each place of an entry", () => {
    const keys = fc.constantFrom("toString", "valueOf", "toJSON", "constructor", "__proto__", "a");
    const values = fc.letrec<{ value: unknown }>((tie) => ({
      value: fc.oneof({ maxDepth: 3 }, fc.string({ maxLength: 4 }), fc.integer(), fc.constant(null), fc.boolean(), fc.array(tie("value"), { maxLength: 3 }), fc.dictionary(keys, tie("value"), { maxKeys: 3 })),
    })).value;
    fc.assert(
      fc.property(fc.record({ path: values, type: values, size: values, sha256: values, state: fc.oneof(values, fc.constantFrom("pending", "partial", "linked", "embedded")), received: values, url: values, base64: values }, { requiredKeys: [] }), values, (entry, data) => {
        for (const value of [{ $media: { [ID]: entry }, $data: data }, { $media: data, $data: entry }, entry]) expect(["ok", "err"]).toContain(checkMediaDocument(value).tag);
      }),
      { seed: seedOf("media: a check of any value"), numRuns: 300 },
    );
  });
});

describe("addMediaAll", () => {
  const fileOf = (at: number, path: string): NewMedia => ({ path, type: "image/png", size: at, sha256: sha256Hex(new TextEncoder().encode(`file ${String(at)}`)) });

  it("gives the document of one addMedia for each file, or an error where one of them fails", () => {
    const paths = fc.array(fc.constantFrom("/list/-", "/list/0", "/list/1", "/list/2", "/named/a", "/named/b", "/gone/a"), { maxLength: 6 });
    const result = (run: () => MediaDocument): unknown => {
      try {
        return run();
      } catch {
        return "an error";
      }
    };
    fc.assert(
      fc.property(paths, (found) => {
        const files = found.map((path, at) => fileOf(at, path));
        expect(result(() => addMediaAll(EMPTY, files))).toEqual(result(() => files.reduce(addMedia, EMPTY)));
      }),
      { seed: seedOf("media: many files"), numRuns: 200 },
    );
  });

  it("checks the document one time for each count of files, and so does an embed of many files", () => {
    for (const count of [10, 20]) {
      counts.checks = 0;
      const files = Array.from({ length: count }, (_, at) => fileOf(at, "/list/-"));
      const document = addMediaAll(EMPTY, files);
      expect([document.$data, counts.checks]).toEqual([{ list: files.map(({ sha256 }) => sha256), named: {} }, 1]);
      const bytes = new Map(files.map(({ sha256, size }) => [sha256, new Uint8Array(size)]));
      expect(Object.values(embedMedia(document, bytes).$media).map(({ state }) => state)).toEqual(files.map(() => "embedded"));
      expect(counts.checks).toBeLessThanOrEqual(2);
    }
  });
});
