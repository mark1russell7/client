/**
 * Property tests: with a root, no path of an input lets a procedure that reads see a file outside the root, and a write
 * then a read of one file gives the same bytes.
 *
 * Only the procedures that change nothing get a generated path. `root.test.ts` has the fixed cases of the others.
 */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve, sep } from "node:path";
import fc from "fast-check";
import { WINDOWS_RENAME_RETRY_MS } from "@mark1russell7/files/atomic";
import { seedOf } from "@mark1russell7/rigor-generators";
import { createRegistry, invokePath, outputValue, pathToKey } from "@procedures/client";
import { createFsModule, fsModule } from "./module.js";

const base = realpathSync.native(mkdtempSync(join(tmpdir(), "client-fs-properties-")));
const root = join(base, "root");
const outside = join(base, "outside");
/** A part of the name and of the content of each file outside the root */
const SECRET = "zq-outside";

beforeAll(() => {
  mkdirSync(join(root, "a", "b"), { recursive: true });
  mkdirSync(join(outside, "a"), { recursive: true });
  writeFileSync(join(root, "a", "file"), "[1]");
  writeFileSync(join(outside, "file"), JSON.stringify(SECRET));
  writeFileSync(join(outside, "a", SECRET), JSON.stringify(SECRET));
  // A junction on Windows needs no permission
  symlinkSync(outside, join(root, "link"), "junction");
  symlinkSync(join(root, "a"), join(root, "a", "b", "up"), "junction");
});
afterAll(() => rmSync(base, { recursive: true, force: true }));

/** A path that starts at the root, at the folder above it or at the folder outside it */
const path = fc
  .tuple(
    fc.constantFrom("./", `${root}/`, `${outside}/`, `${root}/../`),
    fc.array(fc.constantFrom("..", ".", "a", "b", "up", "link", "file", "outside", "root", "new", " ", "a\0b"), { maxLength: 6 }),
  )
  .map(([start, names]) => `${start}${names.join("/")}`);

/** Tells whether a path from the root names a thing that exists and is outside the root. */
const leadsOut = (one: string): boolean => {
  try {
    const real = realpathSync.native(resolve(root, one));
    return real !== root && !real.startsWith(root + sep);
  } catch {
    return false;
  }
};

/** The procedures that read. `other` is a second path. */
const READS: [string[], (path: string, other: string) => object][] = [
  [["fs", "read"], (one) => ({ path: one })],
  [["fs", "read", "json"], (one) => ({ path: one, allowMissing: true })],
  [["fs", "exists"], (one) => ({ path: one })],
  [["fs", "stat"], (one) => ({ path: one })],
  [["fs", "hash"], (one) => ({ path: one })],
  [["fs", "readdir"], (one) => ({ path: one, recursive: true, includeStats: true })],
  [["fs", "glob"], (one, other) => ({ pattern: `${one}/**`, cwd: other })],
];

describe("the root", () => {
  const registry = createRegistry(createFsModule({ root }));
  const inside = async (call: string[], input: object): Promise<unknown> => outputValue(await invokePath(call, input, { registry }));
  /** The hashes and the sizes that an answer from outside would have */
  const outsideFacts: unknown[] = [];

  beforeAll(async () => {
    const open = createRegistry(fsModule);
    const { hash } = (await outputValue(await invokePath(["fs", "hash"], { path: join(outside, "file") }, { registry: open }))) as { hash: string };
    outsideFacts.push(hash);
  });

  it.each(READS)("lets %s see no file outside it, for each path", async (call, inputOf) => {
    await fc.assert(
      fc.asyncProperty(path, path, async (one, other) => {
        // A refusal is an answer too: its code. What counts: no answer has a name, a content or a hash from outside.
        const answer = JSON.stringify((await inside(call, inputOf(one, other)).catch((error: unknown) => (error as { code?: unknown }).code)) ?? null);
        expect(answer).not.toContain(SECRET);
        for (const fact of outsideFacts) expect(answer).not.toContain(fact);
        if (call[1] !== "glob" && leadsOut(one)) expect(answer).toBe('"FORBIDDEN"');
      }),
      { seed: seedOf(`fs/properties/${pathToKey(call)}`), numRuns: 300 },
    );
  });

  it("gives an answer for a path in the root, and refuses a link that leads out, so the property is not empty", async () => {
    expect(await inside(["fs", "read"], { path: "a/b/up/file" })).toMatchObject({ content: "[1]" });
    await expect(inside(["fs", "read"], { path: "link/file" })).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
});

/** The count of the cases of each property of a write. */
const WRITE_RUNS = 60;

/**
 * The limit of a test of writes in a row. On Windows, each rename can wait `WINDOWS_RENAME_RETRY_MS` for a scan of the file
 * that another program does.
 */
const limitOf = (writes: number): number => (process.platform === "win32" ? writes * WINDOWS_RENAME_RETRY_MS : 0) + 5000;

describe("a write then a read", () => {
  const registry = createRegistry(fsModule);
  const call = async <T>(name: string[], input: object): Promise<T> => outputValue(await invokePath<T>(name, input, { registry }));
  const file = join(base, "bytes");

  it.each(["base64", "hex", "latin1"] as const)("gives the same bytes in %s, and each part of them", async (encoding) => {
    await fc.assert(
      fc.asyncProperty(fc.uint8Array({ maxLength: 300 }), fc.nat(320), fc.nat(320), async (bytes, offset, length) => {
        const content = Buffer.from(bytes).toString(encoding);
        await call(["fs", "write"], { path: file, content, encoding });
        expect(readFileSync(file)).toEqual(Buffer.from(bytes));
        expect(await call(["fs", "read"], { path: file, encoding })).toMatchObject({ content, stats: { size: bytes.length } });
        const part = Buffer.from(bytes.subarray(offset, offset + length)).toString(encoding);
        expect(await call(["fs", "read"], { path: file, encoding, offset, length })).toMatchObject({ content: part });
      }),
      { seed: seedOf(`fs/properties/write/${encoding}`), numRuns: WRITE_RUNS },
    );
  }, limitOf(WRITE_RUNS));

  it("gives the same text in utf8, and the same JSON value", async () => {
    await fc.assert(
      fc.asyncProperty(fc.string({ unit: "grapheme" }), fc.jsonValue(), async (content, value) => {
        await call(["fs", "write"], { path: file, content });
        expect(await call(["fs", "read"], { path: file })).toMatchObject({ content });
        await call(["fs", "write", "json"], { path: file, value });
        // JSON has one zero: -0 gives 0
        const { data } = await call<{ data: unknown }>(["fs", "read", "json"], { path: file });
        expect(data).toEqual(JSON.parse(JSON.stringify(value)));
      }),
      { seed: seedOf("fs/properties/write/text"), numRuns: WRITE_RUNS },
    );
  }, limitOf(2 * WRITE_RUNS));
});
