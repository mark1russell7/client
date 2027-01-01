/**
 * The limits of the patterns of `fs.glob`: what the search refuses before it starts, the time of a match, and the one
 * language of all the options.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import fc from "fast-check";
import { seedOf } from "@mark1russell7/rigor-generators";
import { rootedHandlers } from "../../handlers.js";
import { glob } from "./glob.js";
import { MatchTime, starsOf, stepsOf } from "./match-time.js";
import { ignoreOf } from "./pattern.js";
import { alternativesOf, PATTERN_LIMITS } from "./pattern-limits.js";

let folder: string;

beforeEach(() => {
  folder = realpathSync.native(mkdtempSync(join(tmpdir(), "client-fs-limits-")));
});

afterEach(() => {
  rmSync(folder, { recursive: true, force: true });
});

/** This function makes empty files under the folder. */
function makeFiles(...files: string[]): void {
  for (const file of files) {
    mkdirSync(join(folder, file, ".."), { recursive: true });
    writeFileSync(join(folder, file), "");
  }
}

/** The input of a search in the folder. */
const input = (pattern: string, more: { dot?: boolean; ignore?: string[]; maxEntries?: number } = {}) => ({ pattern, cwd: folder, absolute: false, dot: false, ...more });

/** A search with no root, and a search with the folder as its root. */
const ENGINES = [
  ["no root", (...values: Parameters<typeof input>) => glob(input(...values))],
  ["a root", (...values: Parameters<typeof input>) => rootedHandlers(folder).glob(input(...values))],
] as const;

describe.each(ENGINES)("a pattern that the search refuses, with %s", (_name, search) => {
  it.each(["+(a|b).ts", "!(a).ts", "@(sub|lib)/*", "*(a).ts", "?(a).ts", "{a..c}.ts", "{1..20000}", "{01..10..2}", "[[:alpha:]].ts", "[z-a].ts", "*/../a.ts", "{a,..}/*"])(
    "refuses a part that is not in the language: %j",
    async (pattern) => {
      // With a root, a pattern that goes up is first a pattern outside the root
      const code = pattern.includes("..") && !/\w\.\.\w/.test(pattern) && _name === "a root" ? "FORBIDDEN" : "ERR_FS_BAD_PATTERN";
      await expect(search(pattern)).rejects.toMatchObject({ code });
      if (code !== "FORBIDDEN") await expect(search("*", { ignore: [pattern] })).rejects.toMatchObject({ code });
    },
  );

  it("refuses a .. after a wildcard in an absolute pattern too", async () => {
    makeFiles("a.ts");
    const pattern = `${folder}/**/../a.ts`;
    // With a root, a pattern that goes up is first a pattern outside the root
    await expect(search(pattern)).rejects.toMatchObject({ code: _name === "a root" ? "FORBIDDEN" : "ERR_FS_BAD_PATTERN" });
    await expect(search("*", { ignore: [pattern] })).rejects.toMatchObject({ code: "ERR_FS_BAD_PATTERN" });
    if (_name === "no root") expect((await search(`${folder}/sub/../*.ts`)).matches).toEqual(["a.ts"]);
  });

  it("takes an absolute pattern that goes up from a folder whose name has a wildcard", async () => {
    makeFiles("[slug]/page.ts", "a.ts");
    const cwd = join(folder, "[slug]");
    for (const text of ["../*.ts", `${cwd}/../*.ts`]) expect((await glob({ ...input(text), cwd })).matches).toEqual(["../a.ts"]);
    expect((await glob({ ...input("../*.ts", { ignore: [`${cwd}/../a.ts`] }), cwd })).matches).toEqual([]);
  });

  it.each([
    ["letters", "a".repeat(PATTERN_LIMITS.letters + 1)],
    ["stars", "a*".repeat(PATTERN_LIMITS.stars + 1)],
    ["alternatives", "{a,b}".repeat(11)],
    ["nested alternatives", "{a,{b,{c,d}}}".repeat(6)],
  ])("refuses too many %s, also in ignore", async (_what, pattern) => {
    await expect(search(pattern)).rejects.toMatchObject({ code: "ERR_FS_PATTERN_TOO_LARGE" });
    await expect(search("*", { ignore: [pattern] })).rejects.toMatchObject({ code: "ERR_FS_PATTERN_TOO_LARGE" });
  });

  it("refuses a long list of ignore patterns", async () => {
    await expect(search("*", { ignore: Array.from({ length: PATTERN_LIMITS.ignore + 1 }, () => "a") })).rejects.toMatchObject({ code: "ERR_FS_PATTERN_TOO_LARGE" });
  });

  it("takes a pattern at each limit", async () => {
    makeFiles("ab.ts");
    expect((await search("{a,b}".repeat(2) + "{.ts,}".repeat(8))).matches).toEqual(["ab.ts"]);
    expect((await search(`{${"x,".repeat(PATTERN_LIMITS.alternatives - 1)}ab.ts}`)).matches).toEqual(["ab.ts"]);
    expect((await search(`{${"*.x,".repeat(PATTERN_LIMITS.stars - 1)}*.ts}`)).matches).toEqual(["ab.ts"]);
  });

  it("finds a name with the characters of a group by a set", async () => {
    makeFiles("a(1).ts", "b+(2).ts", "(group)/page.ts");
    expect((await search("*[(]1).ts")).matches).toEqual(["a(1).ts"]);
    expect((await search("b+[(]2).ts")).matches).toEqual(["b+(2).ts"]);
    expect((await search("**/(group)/*")).matches).toEqual(["(group)/page.ts"]);
  });
});

describe("the time of a match", () => {
  it.each(ENGINES)("ends a pattern that needs too many steps, with %s", async (_name, search) => {
    makeFiles("a".repeat(200));
    for (const search_ of [() => search("*a*a*a*a*a*a*b"), () => search("*", { ignore: ["*a*a*a*a*a*a*b"] })]) {
      const start = performance.now();
      await expect(search_()).rejects.toMatchObject({ code: "ERR_FS_PATTERN_TOO_SLOW" });
      // The limit is 100 milliseconds. The expression alone needs minutes.
      expect(performance.now() - start).toBeLessThan(5000);
    }
  });

  it("gives the matches of a pattern with many stars that is fast", async () => {
    const name = `${"ab".repeat(60)}.ts`;
    makeFiles(name, "b.ts");
    expect(stepsOf(starsOf("*a*b*a*b*.ts"), name)).toBeGreaterThan(100_000);
    expect((await glob(input("*a*b*a*b*.ts"))).matches).toEqual([name]);
  });

  it("estimates few steps for the patterns of each day", () => {
    const path = "packages/some-long-name/src/procedures/a-file-with-a-long-name.test.ts";
    for (const pattern of ["**/*.ts", "packages/*/src/**/*.test.*", "**/node_modules/**", "**/*.{ts,tsx,js,jsx}", "*/*/*/*/*"]) {
      expect({ pattern, direct: stepsOf(starsOf(pattern), path) <= 100_000 }).toEqual({ pattern, direct: true });
    }
  });

  it("counts the stars of a pattern", () => {
    expect(starsOf("**/a*b*/{**,c*}/a**/***")).toEqual({ alternatives: 2, deep: 2, names: [0, 2, 1, 1, 1] });
    expect(alternativesOf("{a,b}{c,{d,e}}")).toBe(6);
    expect(alternativesOf("a,b}")).toBe(1);
  });

  it("lets the other work of the process run in a folder with many entries, so an abort arrives", async () => {
    // Each match has just fewer steps than a match with a time limit
    const name = (index: number): string => `${"a".repeat(80)}${String(index)}`;
    makeFiles(...Array.from({ length: 1500 }, (_, index) => name(index)));
    const pattern = "*a*a*b";
    expect(stepsOf(starsOf(pattern), name(1))).toBeLessThan(100_000);
    // A clock that goes 10 ms at each read, so the test does not depend on the speed of the computer
    let reads = 0;
    const clock = vi.spyOn(performance, "now").mockImplementation(() => (reads += 1) * 10);
    const stop = new AbortController();
    // The other work of the process: it stops the search when the search made some hundreds of its 1500 matches
    let work = setImmediate(function look() {
      if (reads >= 500) stop.abort(new Error("enough"));
      else work = setImmediate(look);
    });
    try {
      await expect(rootedHandlers(folder).glob(input(pattern), { signal: stop.signal })).rejects.toThrow();
      expect(stop.signal.aborted).toBe(true);
      // A search that gives no turn makes each match before the other work runs
      expect(reads).toBeLessThan(1000);
    } finally {
      clearImmediate(work);
      clock.mockRestore();
    }
  });
});

describe("the turns of a search", () => {
  afterEach(() => vi.restoreAllMocks());

  it("ends at the abort between two ignore patterns of one entry", async () => {
    makeFiles("a");
    let reads = 0;
    vi.spyOn(performance, "now").mockImplementation(() => (reads += 1) * 10);
    const stop = new AbortController();
    const ignore = Array.from({ length: PATTERN_LIMITS.ignore }, (_, index) => `b${String(index)}`);
    // The other work of the process stops the search after some of the patterns
    setImmediate(function look() {
      if (reads >= 20) stop.abort(new Error("enough"));
      else setImmediate(look);
    });
    await expect(rootedHandlers(folder).glob(input("*", { ignore }), { signal: stop.signal })).rejects.toThrow();
    // The caller has its answer, so the search can only continue behind it. Each turn of the process gives it one pattern.
    for (let turn = 0; turn < PATTERN_LIMITS.ignore * 2; turn += 1) await new Promise((resolve) => setImmediate(resolve));
    // A search that looks at the signal only between two entries tests each pattern first
    expect(reads).toBeLessThan(PATTERN_LIMITS.ignore);
  });

  it("gives a turn between two ignore patterns, and the abort ends the search there", async () => {
    // A clock that goes 10 ms at each read, so each look finds that a turn is due
    let reads = 0;
    vi.spyOn(performance, "now").mockImplementation(() => (reads += 1) * 10);
    let turns = 0;
    const time = new MatchTime(() => {
      turns += 1;
      if (turns === 3) throw new Error("stopped");
    });
    const isIgnored = ignoreOf(["b", "c", "d", "e", "f"], folder, time);
    await expect(isIgnored("a", true)).rejects.toThrow("stopped");
    expect(turns).toBe(3);
  });
});

describe("one language for all the options", () => {
  const FILES = ["a.ts", "b.js", "ab.ts", "sub/c.ts", "sub/deep/d.ts", "sub/deep/a.js", "lib/x/y/z.ts", "lib/a.ts", "b/b"];
  /** One name of a pattern. */
  const name = fc.oneof(
    fc.constantFrom("**", "*", "sub", "lib", "deep", "a.ts", "b", ".", "{sub,lib}", "{sub/deep,lib}", "{*,a}.ts"),
    fc.array(fc.constantFrom("*", "?", "a", "b", "[ab]", "[!a]", "{a,b}", ".ts", "{.ts,.js}", "**"), { minLength: 1, maxLength: 4 }).map((parts) => parts.join("")),
  );
  const pattern = fc.tuple(fc.array(name, { minLength: 1, maxLength: 4 }), fc.boolean()).map(([names, slash]) => names.join("/") + (slash ? "/" : ""));

  it("gives the same answer with and without dot, and with and without a root, when no name starts with a dot", async () => {
    makeFiles(...FILES);
    const handlers = rootedHandlers(folder);
    await fc.assert(
      fc.asyncProperty(pattern, fc.array(pattern, { maxLength: 2 }), async (text, ignore) => {
        const first = (await glob(input(text, { ignore }))).matches;
        expect((await glob(input(text, { ignore, dot: true }))).matches).toEqual(first);
        expect((await handlers.glob(input(text, { ignore }))).matches).toEqual(first);
        expect((await handlers.glob(input(text, { ignore, dot: true }))).matches).toEqual(first);
        // The absolute form of a pattern and of its answer is the same search
        const absolute = await glob({ ...input(`${folder}/${text}`, { ignore }), absolute: true });
        expect(absolute.matches).toEqual(first.map((match) => join(folder, match)));
      }),
      { seed: seedOf("fs/search/dot-and-root"), numRuns: 300 },
    );
  });

  it("gives no match twice, and an ignored match is not in the answer", async () => {
    makeFiles(...FILES);
    await fc.assert(
      fc.asyncProperty(pattern, pattern, async (text, ignore) => {
        const all = (await glob(input(text))).matches;
        expect(new Set(all).size).toBe(all.length);
        const kept = (await glob(input(text, { ignore: [ignore] }))).matches;
        const ignored = new Set((await glob(input(ignore, { dot: true }))).matches);
        expect(kept.filter((match) => ignored.has(match))).toEqual([]);
        expect(all).toEqual(expect.arrayContaining(kept));
      }),
      { seed: seedOf("fs/search/ignore"), numRuns: 300 },
    );
  });
});
