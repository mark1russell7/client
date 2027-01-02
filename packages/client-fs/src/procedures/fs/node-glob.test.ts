/**
 * `fs.glob` on an early Node.js 22. Its `glob()` refuses a list in `exclude`, and its `node:path` has no `matchesGlob`.
 * The test gives the running Node.js these two limits. It does not run on a real 22.0.0. `scripts/oldest-node.ts` calls the
 * build on the Node.js that starts it, and CI has no job with 22.0.0 for it: `notes/oldest-node-ci.patch` adds that job.
 */

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { invokeProcedure, outputValue } from "@procedures/client";
import { createFsModule } from "../../module.js";
import { takesIgnoreList } from "./node-glob.js";

vi.mock("node:fs/promises", async (importOriginal) => {
  const actual = await importOriginal<typeof import("node:fs/promises")>();
  const glob = (pattern: string, options?: { exclude?: unknown }): unknown => {
    if (options?.exclude !== undefined && typeof options.exclude !== "function") {
      throw Object.assign(new TypeError('The "options.exclude" property must be of type function.'), { code: "ERR_INVALID_ARG_TYPE" });
    }
    return actual.glob(pattern, options as never);
  };
  return { ...actual, glob };
});

vi.mock("node:path", async (importOriginal) => {
  const actual = await importOriginal<typeof import("node:path")>();
  const posix = { ...actual.posix, matchesGlob: undefined };
  return { ...actual, posix, default: { ...actual, posix } };
});

const FILES = ["a.txt", "sub/b.txt", "sub/deep/c.json", "moved/d.txt", "x/moved/e.txt", ".hidden/f.txt", ".env"];
const version = Object.getOwnPropertyDescriptor(process, "version")!;
let root: string;

beforeAll(() => {
  Object.defineProperty(process, "version", { ...version, value: "v22.0.0" });
  root = mkdtempSync(join(tmpdir(), "fs-old-glob-"));
  for (const file of FILES) {
    mkdirSync(join(root, file, ".."), { recursive: true });
    writeFileSync(join(root, file), "");
  }
});

afterAll(() => {
  Object.defineProperty(process, "version", version);
  rmSync(root, { recursive: true, force: true });
});

describe("the versions of Node.js that take a list to exclude", () => {
  it.each([
    ["v22.0.0", false],
    ["v22.13.1", false],
    ["v22.14.0", true],
    ["v23.0.0", false],
    ["v23.6.1", false],
    ["v23.7.0", true],
    ["v24.0.0", true],
    ["v26.1.0", true],
    ["another", true],
  ])("%s: %s", (one, takes) => {
    expect(takesIgnoreList(one)).toBe(takes);
  });
});

describe.each(["with no root", "with a root"])("fs.glob on Node.js 22.0, %s", (kind) => {
  const matchesOf = async (input: object): Promise<string[]> => {
    const fs = createFsModule(kind === "with a root" ? { root } : {});
    const glob = fs.procedures.find(({ path }) => path.join(".") === "fs.glob")!;
    return ((await outputValue(await invokeProcedure(glob, { cwd: root, ...input }))) as { matches: string[] }).matches;
  };

  it("finds the files, and no dot entry", async () => {
    expect(await matchesOf({ pattern: "**/*.{txt,json}" })).toEqual(["a.txt", "moved/d.txt", "sub/b.txt", "sub/deep/c.json", "x/moved/e.txt"]);
    expect(await matchesOf({ pattern: "*" })).toEqual(["a.txt", "moved", "sub", "x"]);
    expect(await matchesOf({ pattern: ".hidden/*" })).toEqual([".hidden/f.txt"]);
  });

  it("applies the ignore patterns to the whole relative path", async () => {
    expect(await matchesOf({ pattern: "**/*.txt", ignore: ["moved/**"] })).toEqual(["a.txt", "sub/b.txt", "x/moved/e.txt"]);
    expect(await matchesOf({ pattern: "**/*.txt", ignore: ["**/moved/**"] })).toEqual(["a.txt", "sub/b.txt"]);
  });

  it("stops at the limit of the entries", async () => {
    await expect(matchesOf({ pattern: "**/*.txt", maxEntries: 2 })).rejects.toMatchObject({ code: "ERR_FS_TOO_MANY_ENTRIES" });
  });
});
