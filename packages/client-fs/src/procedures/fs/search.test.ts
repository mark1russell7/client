/**
 * The search of `fs.glob` under a root: it gives the matches of the search with no root, and it
 * opens no folder outside the root.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mkdirSync, mkdtempSync, readdirSync, realpathSync, rmSync, statSync, symlinkSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { rootedHandlers, type FsHandlers } from "../../handlers.js";
import { isInside } from "../../root.js";
import { glob } from "./glob.js";

const WINDOWS = process.platform === "win32";

let base: string;
let root: string;
let outside: string;
let handlers: FsHandlers;

/** A link to a folder: a junction on Windows (no privilege needed), a symlink elsewhere. */
function linkFolder(target: string, path: string): void {
  symlinkSync(target, path, WINDOWS ? "junction" : "dir");
}

/** The real path of each folder that a search opened, through the functions of `node:fs/promises`. */
const opened = vi.hoisted(() => [] as string[]);

vi.mock("node:fs/promises", async (importOriginal) => {
  const actual = await importOriginal<typeof import("node:fs/promises")>();
  const record =
    <A extends unknown[], R>(open: (...values: A) => R) =>
    (...values: A): R => {
      opened.push(realpathSync.native(String(values[0])));
      return open(...values);
    };
  // The search with no root starts `glob`, and that function opens its folders by itself
  const glob = (pattern: string, options: { cwd?: string }): unknown => {
    opened.push(`glob of ${String(options.cwd)}`);
    return actual.glob(pattern, options);
  };
  return { ...actual, glob, opendir: record(actual.opendir as never), readdir: record(actual.readdir as never) };
});

/** A time before the change of each folder of a test, so the system records the next read. */
const LONG_AGO = new Date("2001-01-01T00:00:00Z");

/** This function tells if a folder was read after `forget()`. */
const wasRead = (folder: string): boolean => statSync(folder).atime.getTime() !== LONG_AGO.getTime();

/** This function sets the read time of a folder to a time long ago. */
const forget = (folder: string): void => utimesSync(folder, LONG_AGO, statSync(folder).mtime);

/** True when the file system records the read of a folder. */
const RECORDS_READS = ((): boolean => {
  const probe = mkdtempSync(join(tmpdir(), "client-fs-read-probe-"));
  try {
    forget(probe);
    readdirSync(probe);
    return wasRead(probe);
  } finally {
    rmSync(probe, { recursive: true, force: true });
  }
})();

const FILES = ["a.ts", "b.js", "ab.ts", ".hidden.ts", "sub/c.ts", "sub/.dot.ts", "sub/deep/d.ts", "sub/deep/e.js", "lib/x/y/z.ts", ".config/k.ts", "(group)/page.ts", "node_modules/p/i.ts"];

beforeEach(() => {
  base = realpathSync.native(mkdtempSync(join(tmpdir(), "client-fs-search-")));
  root = join(base, "root");
  outside = join(base, "outside");
  mkdirSync(join(outside, "deep"), { recursive: true });
  writeFileSync(join(outside, "secret.ts"), "");
  writeFileSync(join(outside, "deep", "secret.ts"), "");
  for (const file of FILES) {
    mkdirSync(join(root, file, ".."), { recursive: true });
    writeFileSync(join(root, file), "");
  }
  handlers = rootedHandlers(root);
});

afterEach(() => {
  rmSync(base, { recursive: true, force: true });
});

/** The matches of a search under the root. */
async function search(pattern: string, more: { dot?: boolean; ignore?: string[]; cwd?: string } = {}): Promise<string[]> {
  return (await handlers.glob({ pattern, absolute: false, dot: false, ...more })).matches;
}

describe("a search under a root", () => {
  const PATTERNS = [
    "*", "**", "**/*", "**/*.ts", "*.ts", "{a,b}.*", "[ab].*", "[!a]*.js", "?.ts", "+(a|b).ts", "!(a).ts", "@(sub|lib)/*", "{a..c}.ts",
    "sub", "sub/", "sub/*", "sub/**", "sub/**/*.ts", "*/", "*/*", "*/deep/*", "s*/**", "**/deep/**", "./*.ts", "sub//c.ts", "sub/./c.ts",
    "{sub,lib/x}/*", "{sub/deep,sub}/*.ts", "lib/*/y/*.ts", ".*", ".config/*", "**/.*", "sub/.dot.ts", "(group)/*", "a.ts", "nothing", "nothing/*", "a.ts/*", "",
  ];

  it.each(PATTERNS)("gives the matches of a search with no root: %j", async (pattern) => {
    // The search with no root gives no match for "*/" with dot entries. Under a root, it gives the folders.
    for (const dot of pattern === "*/" ? [false] : [false, true]) {
      for (const ignore of [[], ["**/node_modules/**"], ["sub/deep/**", "a.ts"], ["sub"], ["*.js", "lib/x"]]) {
        const plain = await glob({ pattern, cwd: root, absolute: false, dot, ignore });
        expect({ dot, ignore, matches: await search(pattern, { dot, ignore }) }).toEqual({ dot, ignore, matches: [...new Set(plain.matches)] });
      }
    }
  });

  it("gives absolute paths with absolute", async () => {
    expect((await handlers.glob({ pattern: "*.ts", cwd: "sub", absolute: true, dot: false })).matches).toEqual([join(root, "sub", "c.ts")]);
  });

  it("gives the folders for a pattern that ends with a slash, also with dot entries", async () => {
    expect(await search("*/", { dot: true })).toEqual(["(group)", ".config", "lib", "node_modules", "sub"]);
  });

  it("follows a link that the names of the pattern give, when it stays in the root", async () => {
    linkFolder(join(root, "sub"), join(root, "inner"));
    expect(await search("inner/*.ts")).toEqual(["inner/c.ts"]);
    expect(await search("inner/deep/**")).toEqual(["inner/deep", "inner/deep/d.ts", "inner/deep/e.js"]);
    // A wildcard gives the link and does not enter it
    expect(await search("i*/**")).toEqual(["inner"]);
  });

  it.each([
    "door/*", "door/**", "door/deep/*", "*/*", "**", "**/*.ts", "{door,sub}/*", "{door,sub}/**", "[d]oor/*", "@(door)/*", "?oor/**", "door/secret.ts", "{door/deep,sub}/*",
  ])("opens no folder outside the root: %j", async (pattern) => {
    linkFolder(outside, join(root, "door"));
    for (const dot of [false, true]) {
      for (const folder of [outside, join(outside, "deep")]) forget(folder);
      opened.length = 0;
      const matches = await search(pattern, { dot });
      expect(matches.filter((match) => match.includes("secret") || match.startsWith("door"))).toEqual([]);
      expect(opened.filter((folder) => !isInside(root, folder))).toEqual([]);
      // The read times also show an open that does not go through `node:fs/promises`. Not each system records them.
      if (RECORDS_READS) expect({ dot, outside: wasRead(outside), deep: wasRead(join(outside, "deep")) }).toEqual({ dot, outside: false, deep: false });
    }
  });

  it("opens the folders of the root through the recorded functions", async () => {
    opened.length = 0;
    await search("sub/**");
    expect(opened).toEqual([join(root, "sub"), join(root, "sub", "deep")]);
  });

  it.skipIf(WINDOWS)("leaves out a link that leads to itself, and gives the other matches", async () => {
    symlinkSync("loop", join(root, "loop"));
    for (const dot of [false, true]) {
      expect(await search("**/*.js", { dot })).toEqual(["b.js", "sub/deep/e.js"]);
      expect(await search("*", { dot, ignore: [".*"] })).toEqual(["(group)", "a.ts", "ab.ts", "b.js", "lib", "node_modules", "sub"]);
      expect(await search("loop", { dot })).toEqual([]);
      expect(await search("loop/*", { dot })).toEqual([]);
    }
  });
});
