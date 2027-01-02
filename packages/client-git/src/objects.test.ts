/**
 * The reader of `git cat-file --batch` (`objects.ts`) and the procedure `git.objects.read`. The property tests take their
 * seeds from `rigor-generators`, so each run reads the same cases.
 */

import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { seedOf } from "@mark1russell7/rigor-generators";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { call, git, useRepos } from "../test/repos.js";
import { catFileReader, objectNames, parseObjects, readObjects, readObjectsOrThrow, readObjectsOrThrowSync, readObjectsSync, runGitSync, type GitSyncRunner } from "./objects.js";
import type { GitObjectsReadOutput } from "./types.js";

const SHA = "a".repeat(40);
const RUNS = 300;

/** The name of the object at a place of the list */
const nameOf = (n: number): string => `HEAD:file ${n}.json`;

/** The output of git for a list of objects: a text, or null for a name that git does not find */
const outputOf = (texts: readonly (string | null)[]): Buffer =>
  Buffer.from(texts.map((text, n) => (text === null ? `${nameOf(n)} missing\n` : `${SHA} blob ${Buffer.byteLength(text)}\n${text}\n`)).join(""));

const text = fc.string({ unit: fc.constantFrom("a", "é", "😀", "\n", "\r", " ", "{"), maxLength: 30 });
const texts = fc.array(fc.option(text), { maxLength: 8 });

describe("catFileReader", () => {
  it("gives each object by its byte size: line ends, a carriage return, an empty object and a text that looks like a head line", () => {
    const list = ["é\r\n|x|\n", null, "", `${SHA} blob 3\nabc\nHEAD:x missing\n`];
    const reader = catFileReader();
    expect(reader.push(outputOf(["a"]))).toEqual(["a"]);
    // A name with no space is `<name> missing`, so it has two parts
    expect(reader.push(Buffer.from("HEAD:none.json missing\n"))).toEqual([null]);
    expect(reader.push(Buffer.concat([outputOf([list[0]!]), outputOf([list[2]!]), outputOf([list[3]!])]))).toEqual([list[0], list[2], list[3]]);
    expect(reader.atEnd()).toBe(true);
  });

  it("is not at its end while a head line or an object is open", () => {
    const reader = catFileReader();
    expect([reader.push(Buffer.from(`${SHA} blob 3`)), reader.atEnd()]).toEqual([[], false]);
    expect([reader.push(Buffer.from("\n")), reader.atEnd()]).toEqual([[], false]);
    expect([reader.push(Buffer.from("abc")), reader.atEnd()]).toEqual([[], false]);
    expect([reader.push(Buffer.from("\n")), reader.atEnd()]).toEqual([["abc"], true]);
  });

  it("gives the same objects as the read of the whole output, for each cut of the output into chunks", () => {
    fc.assert(
      fc.property(texts, fc.array(fc.integer({ min: 1, max: 9 }), { minLength: 1, maxLength: 20 }), (list, sizes) => {
        const bytes = outputOf(list);
        const reader = catFileReader();
        const seen: (string | null)[] = [];
        for (let at = 0, n = 0; at < bytes.length; n += 1) {
          const size = sizes[n % sizes.length] ?? 1;
          seen.push(...reader.push(bytes.subarray(at, at + size)));
          at += size;
        }
        expect(seen).toEqual(list);
        const whole = parseObjects(bytes, list.map((_, n) => nameOf(n)));
        expect(seen).toEqual(list.map((_, n) => whole?.get(nameOf(n))?.body?.toString("utf8") ?? null));
        expect(reader.atEnd()).toBe(true);
      }),
      { seed: seedOf("git objects: chunks"), numRuns: RUNS },
    );
  });
});

describe("parseObjects", () => {
  it("gives null for each output that ends too early", () => {
    fc.assert(
      fc.property(fc.array(fc.option(text), { minLength: 1, maxLength: 5 }), fc.nat(), (list, cut) => {
        const bytes = outputOf(list);
        const names = list.map((_, n) => nameOf(n));
        expect(parseObjects(bytes, names)?.size).toBe(list.length);
        expect(parseObjects(bytes.subarray(0, cut % bytes.length), names)).toBeNull();
      }),
      { seed: seedOf("git objects: cut"), numRuns: RUNS },
    );
  });

  it("gives null for a head line that is no head line of an object", () => {
    for (const head of ["", "HEAD:y ambiguous", `${SHA} blob`, `${SHA} blob -1`, `${SHA} blob 1.5`, `${SHA} blob x`]) expect(parseObjects(Buffer.from(`${head}\nabc\n`), ["HEAD:x"]), head).toBeNull();
  });

  it("does not take an object whose content ends in the word missing as a missing name", () => {
    const objects = parseObjects(Buffer.from(`${SHA} blob 14\nHEAD:x missing\n`), ["HEAD:x"]);
    expect(objects?.get("HEAD:x")).toEqual({ type: "blob", oid: SHA, body: Buffer.from("HEAD:x missing") });
  });
});

describe("the reads of objects", () => {
  const repos = useRepos();

  it("give the same objects in the sync form and in the async form, with the bytes as they are", async () => {
    const bytes = Buffer.from([0, 255, 254, 10, 13, 10, 195]);
    writeFileSync(join(repos.repo, "with space.bin"), bytes);
    git(repos.repo, "add", "-A");
    git(repos.repo, "commit", "-q", "-m", "bytes");
    const names = ["HEAD", "HEAD:with space.bin", "HEAD:none here.txt", "HEAD:a.txt", "HEAD:a.txt"];
    const sync = readObjectsSync(repos.repo, names);
    expect(await readObjects(names, { cwd: repos.repo })).toEqual(sync);
    expect([...(sync?.keys() ?? [])]).toEqual(names.slice(0, 4));
    expect(sync?.get("HEAD")?.type).toBe("commit");
    expect(sync?.get("HEAD:with space.bin")).toEqual({ type: "blob", oid: git(repos.repo, "rev-parse", "HEAD:with space.bin").trim(), body: bytes });
    expect(sync?.get("HEAD:none here.txt")).toEqual({ type: "missing", oid: null, body: null });
  });

  it("start one git for many names, and no git for no name", async () => {
    const calls: (readonly string[])[] = [];
    const run: GitSyncRunner = (root, args, input) => {
      calls.push([...args, input ?? ""]);
      return runGitSync(root, args, input);
    };
    expect(readObjectsSync(repos.repo, ["HEAD:a.txt", "HEAD", "HEAD"], run)?.size).toBe(2);
    expect(calls).toEqual([["cat-file", "--batch", "HEAD:a.txt\nHEAD\n"]]);
    expect(readObjectsSync(repos.repo, ["a\nb"], run)).toEqual(new Map());
    expect(await readObjects([], { cwd: repos.repo })).toEqual(new Map());
    expect(calls).toHaveLength(1);
  });

  it("drop a name with a line end, because git reads it as two names", () => {
    expect(objectNames(["a", "b\nc", "d\r", "a"])).toEqual(["a"]);
  });

  it("give a state of its own to an ambiguous short hash, and read the other names", async () => {
    // Two blobs whose hashes start with the same 4 digits
    for (const text of ["142", "784"]) {
      writeFileSync(join(repos.repo, "blob"), text);
      git(repos.repo, "hash-object", "-w", "blob");
    }
    const short = git(repos.repo, "hash-object", "blob").slice(0, 4);
    const objects = readObjectsSync(repos.repo, [short, "HEAD:a.txt"]);
    expect(objects?.get(short)).toEqual({ type: "ambiguous", oid: null, body: null });
    expect(objects?.get("HEAD:a.txt")?.type).toBe("blob");
    expect(await readObjects([short, "HEAD:a.txt"], { cwd: repos.repo })).toEqual(objects);
  });

  it("read a name with a line end and give the error of git, in the forms that throw", async () => {
    const names = ["HEAD:none\nhere", "HEAD:a.txt", "HEAD:a.txt"];
    const sync = readObjectsOrThrowSync(repos.repo, names);
    expect([...sync].map(([name, object]) => [name, object.type])).toEqual([["HEAD:none\nhere", "missing"], ["HEAD:a.txt", "blob"]]);
    expect(await readObjectsOrThrow(names, { cwd: repos.repo })).toEqual(sync);
    expect(() => readObjectsOrThrowSync(repos.base, ["HEAD"])).toThrow(/not a git repository/);
    // Git ends before it reads this input, and its own text stays the reason
    expect(() => readObjectsOrThrowSync(repos.base, ["HEAD", "x".repeat(4_000_000)])).toThrow(/not a git repository/);
    await expect(readObjectsOrThrow(["HEAD"], { cwd: repos.base })).rejects.toThrow(/not a git repository/);
    await expect(readObjectsOrThrow(["HEAD"], { cwd: repos.repo, signal: AbortSignal.abort() })).rejects.toMatchObject({ name: "AbortError" });
    expect(() => readObjectsOrThrowSync(repos.repo, ["HEAD"], () => ({ exitCode: 0, stdout: Buffer.from("x"), stderr: "" }))).toThrow(/not complete/);
  });

  it("give null outside a repository", async () => {
    expect(readObjectsSync(repos.base, ["HEAD"])).toBeNull();
    expect(await readObjects(["HEAD"], { cwd: repos.base })).toBeNull();
  });

  it("give the start error of git as the text of the sync runner", () => {
    const result = runGitSync(join(repos.base, "none"), ["status"]);
    expect(result.exitCode).not.toBe(0);
    expect(result.stderr).toContain("none");
  });
});

describe("git.objects.read", () => {
  const repos = useRepos();

  it("gives one entry for each different name, in the order of the names", async () => {
    const hash = git(repos.repo, "rev-parse", "HEAD:a.txt").trim();
    const out = await call<GitObjectsReadOutput>(["git", "objects", "read"], { cwd: repos.repo, names: ["HEAD:none.txt", "HEAD:a.txt", hash, "HEAD:a.txt"] });
    expect(out.objects).toEqual([
      { name: "HEAD:none.txt", found: false },
      { name: "HEAD:a.txt", found: true, type: "blob", hash, size: 4, content: "one\n" },
      { name: hash, found: true, type: "blob", hash, size: 4, content: "one\n" },
    ]);
  });

  it("gives bytes in base64", async () => {
    const bytes = Buffer.from([0, 255, 128]);
    writeFileSync(join(repos.repo, "b.bin"), bytes);
    git(repos.repo, "add", "-A");
    git(repos.repo, "commit", "-q", "-m", "bytes");
    const out = await call<GitObjectsReadOutput>(["git", "objects", "read"], { cwd: repos.repo, names: ["HEAD:b.bin"], encoding: "base64" });
    expect(out.objects[0]).toMatchObject({ size: 3, content: bytes.toString("base64") });
  });

  it("refuses an empty name and a name with a line end, and fails outside a repository", async () => {
    for (const name of ["", "HEAD:a\nb"]) await expect(call(["git", "objects", "read"], { cwd: repos.repo, names: [name] })).rejects.toThrow(/no line end/);
    await expect(call(["git", "objects", "read"], { cwd: repos.base, names: ["HEAD"] })).rejects.toThrow(/no complete answer/);
  });
});
