/**
 * These tests examine the folder ETag store and the count file in a temporary folder. Two clients share one folder,
 * as two processes do.
 */

import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createConditionalGet, type FetchGet } from "./conditional-get.js";
import { etagFileName, fileCountSink, fileEtagStore, parseEtagFile, readCallCountFile } from "./conditional-get-node.js";

let dir = "";
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "gh-conditional-"));
});
afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

/** This fetch answers a GET with no ETag with a 200 and an ETag of its URL, and a GET with an ETag with a 304. */
const etagged = (sent: string[] = []): FetchGet => async (url, init) => {
  const ask = init.headers["if-none-match"];
  sent.push(ask ?? "-");
  return ask
    ? { status: 304, headers: new Headers(), text: async () => "" }
    : { status: 200, headers: new Headers({ etag: `W/"${url}"` }), text: async () => JSON.stringify({ url }) };
};

const old = new Date("2026-11-01T00:00:00Z");

describe("fileEtagStore", () => {
  it("parses the files and names them by hash", () => {
    expect(etagFileName("k")).toMatch(/^[0-9a-f]{32}$/);
    expect(parseEtagFile('W/"x"\n{"a":1}')).toEqual({ etag: 'W/"x"', text: '{"a":1}' });
    expect(parseEtagFile("no line")).toBeUndefined();
    expect(parseEtagFile("\nbody")).toBeUndefined();
  });

  it("two clients share the answers of the folder, and a 304 does not count", async () => {
    const store = join(dir, "etags");
    const a = createConditionalGet({ by: "a", token: "t", fetch: etagged(), store: fileEtagStore({ dir: store }) });
    await a.get("one");
    await a.get("two");
    await a.flush();
    expect(readdirSync(store)).toHaveLength(2);
    const sent: string[] = [];
    const b = createConditionalGet({ by: "b", token: "t", fetch: etagged(sent), store: fileEtagStore({ dir: store }) });
    expect(await b.get("two")).toEqual({ url: "https://api.github.com/two" });
    expect(sent).toEqual(['W/"https://api.github.com/two"']);
    expect(b.stats()).toMatchObject({ calls: 0, notModified: 1 });
  });

  it("a prune keeps the newest files up to the count and the size, and a 304 makes a file new", async () => {
    const path = join(dir, "etags");
    const seed = fileEtagStore({ dir: path });
    for (const key of ["one", "two", "three"]) await seed.set(key, { etag: key, text: "x".repeat(10) });
    writeFileSync(join(path, ".temp.tmp"), "kept");
    for (const name of readdirSync(path)) utimesSync(join(path, name), old, old);
    await seed.touch?.("one");
    const small = fileEtagStore({ dir: path, maxEntries: 2, pruneEvery: 1 });
    await small.set("four", { etag: "four", text: "x" });
    expect(await small.get("one")).toBeDefined();
    expect(await small.get("four")).toBeDefined();
    expect(await small.get("two")).toBeUndefined();
    expect(readdirSync(path)).toContain(".temp.tmp");
    utimesSync(join(path, etagFileName("one")), old, old);
    const tight = fileEtagStore({ dir: path, maxBytes: 10 });
    // A flush with no write reads no file state, so the folder stays over the limit of the store.
    await tight.flush?.();
    expect(readdirSync(path)).toContain(etagFileName("one"));
    await tight.set("four", { etag: "four", text: "x" });
    await tight.flush?.();
    expect(readdirSync(path).filter((n) => !n.startsWith("."))).toEqual([etagFileName("four")]);
    await expect(seed.touch?.("missing")).rejects.toThrow();
  });

  it("a 304 keeps the answer of a client through a prune", async () => {
    const path = join(dir, "etags");
    const reader = createConditionalGet({ by: "a", token: "t", fetch: etagged(), store: fileEtagStore({ dir: path }) });
    await reader.get("read-often");
    await reader.get("read-one-time");
    for (const name of readdirSync(path)) utimesSync(join(path, name), old, old);
    await reader.get("read-often");
    const store = fileEtagStore({ dir: path, maxEntries: 2, pruneEvery: 1 });
    await store.set("new", { etag: "new", text: "x" });
    const sent: string[] = [];
    const next = createConditionalGet({ by: "b", token: "t", fetch: etagged(sent), store });
    await next.get("read-often");
    await next.get("read-one-time");
    expect(sent).toEqual(['W/"https://api.github.com/read-often"', "-"]);
  });

  it("a prune removes an answer that does not fit, and keeps the smaller answers after it", async () => {
    const path = join(dir, "etags");
    const seed = fileEtagStore({ dir: path });
    const names = ["new", "too-big", "small", "old"];
    for (const [i, key] of names.entries()) {
      await seed.set(key, { etag: "e", text: "x".repeat(key === "too-big" ? 500 : 8) });
      const at = new Date(Date.parse("2026-11-01T00:00:00Z") - i * 60_000);
      utimesSync(join(path, etagFileName(key)), at, at);
    }
    const store = fileEtagStore({ dir: path, maxBytes: 30, pruneEvery: 1 });
    await store.set("new", { etag: "e", text: "x".repeat(8) });
    const kept: string[] = [];
    for (const key of names) if ((await store.get(key)) !== undefined) kept.push(key);
    expect(kept).toEqual(["new", "small", "old"]);
  });

  it("a prune removes the temporary files of stopped writes, and no other file", async () => {
    const path = join(dir, "etags");
    const store = fileEtagStore({ dir: path, pruneEvery: 1 });
    await store.set("one", { etag: "one", text: "x" });
    const temporary = (n: string): string => `.${etagFileName("two")}.${n.repeat(16)}.tmp`;
    for (const name of [temporary("a"), temporary("b"), ".other.tmp"]) writeFileSync(join(path, name), "part");
    utimesSync(join(path, temporary("a")), old, old);
    utimesSync(join(path, ".other.tmp"), old, old);
    await store.set("one", { etag: "one", text: "x" });
    expect(readdirSync(path).sort()).toEqual([temporary("b"), ".other.tmp", etagFileName("one")].sort());
  });

  it.skipIf(process.platform === "win32")("writes files that only the user can read", async () => {
    const path = join(dir, "etags");
    await fileEtagStore({ dir: path }).set("one", { etag: "one", text: "private" });
    expect(statSync(join(path, etagFileName("one"))).mode & 0o777).toBe(0o600);
  });

  it("a prune of a missing folder does nothing, and the options are checked", async () => {
    await fileEtagStore({ dir: join(dir, "none") }).flush?.();
    expect(() => fileEtagStore({ dir, maxEntries: 0 })).toThrow(RangeError);
    expect(() => fileEtagStore({ dir, maxBytes: 1.5 })).toThrow(/size/);
    expect(() => fileEtagStore({ dir, pruneEvery: -1 })).toThrow(/prune count/);
  });
});

describe("fileCountSink", () => {
  it("adds one line for each record, and the reader gives them back", async () => {
    const file = join(dir, "counts", "calls.jsonl");
    expect(await readCallCountFile(file)).toEqual([]);
    const client = createConditionalGet({ by: "release-check", token: "t", fetch: etagged(), sink: fileCountSink(file) });
    await client.get("a");
    await client.get("a");
    await client.flush();
    await client.get("b");
    await client.flush();
    const records = await readCallCountFile(file);
    expect(records.map((r) => [r.by, r.calls, r.notModified])).toEqual([["release-check", 1, 1], ["release-check", 1, 0]]);
  });

  it("gives the error of a file that it cannot read", async () => {
    await expect(readCallCountFile(dir)).rejects.toMatchObject({ code: "EISDIR" });
  });

  it("keeps the newest half of the lines past its size", async () => {
    const file = join(dir, "calls.jsonl");
    const sink = fileCountSink(file, { maxBytes: 400 });
    for (let i = 0; i < 6; i++) await sink({ from: "2026-12-05T22:00:00Z", at: "2026-12-05T22:01:00Z", by: `c${i}`, calls: i, notModified: 0 });
    const kept = readFileSync(file, "utf8").trim().split("\n").map((line) => (JSON.parse(line) as { by: string }).by);
    expect(kept.at(-1)).toBe("c5");
    expect(kept.length).toBeLessThan(6);
    expect(() => fileCountSink(file, { maxBytes: 0 })).toThrow(RangeError);
  });
});
