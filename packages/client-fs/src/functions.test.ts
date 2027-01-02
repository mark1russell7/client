/**
 * The public functions without the schemas, the list of a folder, and the memory of a read.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import type { FileHandle } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, relative, sep } from "node:path";
import { copy, glob, mkdir, move, read, readdir, rm, write } from "./index.js";
import { rootedHandlers } from "./handlers.js";
import { readOpenFile } from "./procedures/fs/read.js";
import { listFolder } from "./procedures/fs/readdir.js";
import { ReaddirOutputSchema, StatOutputSchema } from "./types.js";

/** The calls of the file system that a test counts, and the calls of `stat` that run together. */
const calls = vi.hoisted(() => ({ realpath: 0, stats: 0, together: 0, disorder: false, folders: [] as string[], drive: "", file: "", rival: "", gone: "" }));

vi.mock("node:fs/promises", async (importOriginal) => {
  const actual = await importOriginal<typeof import("node:fs/promises")>();
  // Windows gives ENOENT, and not ENOTDIR, for a path below a file
  const refuseBelowFile = (path: unknown): void => {
    if (calls.file !== "" && String(path).startsWith(join(calls.file, sep))) throw Object.assign(new Error("ENOENT"), { code: "ENOENT" });
  };
  const realpath = ((...args: Parameters<typeof actual.realpath>) => {
    calls.realpath += 1;
    return actual.realpath(...args);
  }) as typeof actual.realpath;
  const stat = (async (...args: Parameters<typeof actual.stat>) => {
    refuseBelowFile(args[0]);
    calls.stats += 1;
    calls.together = Math.max(calls.together, calls.stats);
    try {
      return await actual.stat(...args);
    } finally {
      calls.stats -= 1;
    }
  }) as typeof actual.stat;
  const list = (async (...args: Parameters<typeof actual.readdir>) => {
    calls.folders.push(String(args[0]));
    const entries = await actual.readdir(...args);
    // Another process removes this folder directly after the list of its parent
    if (calls.gone !== "") await actual.rm(calls.gone, { recursive: true, force: true });
    return calls.disorder ? [...entries].reverse() : entries;
  }) as unknown as typeof actual.readdir;
  const make = (async (...args: Parameters<typeof actual.mkdir>) => {
    // Windows refuses a recursive mkdir of the root of a drive
    if (args[0] === calls.drive) throw Object.assign(new Error("EPERM"), { code: "EPERM" });
    refuseBelowFile(args[0]);
    const made = await actual.mkdir(...args);
    // Another process makes this folder directly after the first folder of the call
    if (calls.rival !== "") await actual.mkdir(calls.rival, { recursive: true });
    return made;
  }) as typeof actual.mkdir;
  const mocked = { ...actual, realpath, stat, readdir: list, mkdir: make };
  return { ...mocked, default: mocked };
});

let root: string;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "client-fs-functions-"));
  Object.assign(calls, { realpath: 0, stats: 0, together: 0, disorder: false, folders: [], drive: "", file: "", rival: "", gone: "" });
});
afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

describe("a function of the package root", () => {
  it("has the defaults of its schema", async () => {
    const path = join(root, "a", "b", "c.txt");
    await mkdir({ path: join(root, "a", "b") });
    await write({ path, content: "text" });
    expect((await read({ path })).content).toBe("text");
    // Node.js gives an error for the encoding undefined, so an explicit undefined gets the default too
    expect((await read({ path, encoding: undefined })).content).toBe("text");
    await copy({ src: join(root, "a"), dest: join(root, "copy") });
    expect(readFileSync(join(root, "copy", "b", "c.txt"), "utf8")).toBe("text");
    await move({ src: path, dest: join(root, "moved.txt") });
    await expect(move({ src: join(root, "moved.txt"), dest: join(root, "copy", "b", "c.txt") })).rejects.toMatchObject({ code: "EEXIST" });
    expect((await readdir({ path: root })).entries.map((entry) => entry.name)).toEqual(["a", "copy", "moved.txt"]);
    expect((await glob({ pattern: "*.txt", cwd: root })).matches).toEqual(["moved.txt"]);
    await rm({ path: join(root, "moved.txt") });
    expect(existsSync(join(root, "moved.txt"))).toBe(false);
  });
});

describe("fs.mkdir", () => {
  it("does not make a parent that exists, because Windows refuses it for the root of a drive", async () => {
    calls.drive = root;
    const path = join(root, "build");
    expect(await mkdir({ path, recursive: true })).toEqual({ path, created: true });
  });

  it("gives ENOTDIR for a path below a file, also when the system gives ENOENT as Windows does", async () => {
    calls.file = join(root, "file.txt");
    writeFileSync(calls.file, "text");
    const path = join(calls.file, "below");
    await expect(mkdir({ path, recursive: true })).rejects.toMatchObject({ code: "ENOTDIR", syscall: "mkdir", path });
    expect(readFileSync(calls.file, "utf8")).toBe("text");
  });

  it("gives the error of a parent that the system refuses", async () => {
    calls.drive = join(root, "refused");
    await expect(mkdir({ path: join(calls.drive, "below"), recursive: true })).rejects.toMatchObject({ code: "EPERM" });
  });
});

describe("fs.mkdir of a path that ends with a dot", () => {
  it.each(["a/b", "a/b/.", "a/b/./."])("gives created: false when another process makes the last folder: %s", async (name) => {
    calls.rival = join(root, "a", "b");
    // The call makes `a`, and the other process makes `a/b`
    const path = `${root}/${name}`;
    expect(await mkdir({ path, recursive: true })).toEqual({ path, created: false });
  });
});

describe("fs.readdir", () => {
  it.skipIf(process.platform === "win32").each(["plain", "rooted"] as const)("gives the other entries when a link has no target: %s", async (kind) => {
    writeFileSync(join(root, "file"), "12345");
    symlinkSync("loop", join(root, "loop"));
    symlinkSync("absent", join(root, "lost"));
    symlinkSync("file/below", join(root, "through"));
    const list = kind === "plain" ? readdir : rootedHandlers(root).readdir;
    const { entries } = await list({ path: root, recursive: false, includeStats: true });
    expect(entries.map((entry) => [entry.name, entry.type, entry.stats?.size])).toEqual([
      ["file", "file", 5],
      ["loop", "symlink", undefined],
      ["lost", "symlink", undefined],
      ["through", "symlink", undefined],
    ]);
  });

  it("sorts the entries of each folder by name, whatever the order of the disk", async () => {
    calls.disorder = true;
    for (const name of ["b", "a", "C"]) mkdirSync(join(root, name));
    for (const name of ["a/z", "a/y", "b/x", "1"]) writeFileSync(join(root, name), "");
    const { entries } = await readdir({ path: root, recursive: true });
    expect(entries.map((entry) => relative(root, entry.path).replaceAll("\\", "/"))).toEqual(["1", "C", "a", "a/y", "a/z", "b", "b/x"]);
  });

  it.skipIf(process.platform === "win32")("gives the type symlink for a symlink, and the stats of its target", async () => {
    writeFileSync(join(root, "file"), "12345");
    symlinkSync(join(root, "file"), join(root, "link"));
    const output = await readdir({ path: root, includeStats: true });
    expect(output.entries.map((entry) => [entry.name, entry.type, entry.stats?.type, entry.stats?.size])).toEqual([
      ["file", "file", "file", 5],
      ["link", "symlink", "file", 5],
    ]);
    expect(ReaddirOutputSchema.parse(output)).toEqual(output);
    // Only an entry of a list has the type symlink, so the contract of fs.stat does not change
    expect(StatOutputSchema.safeParse({ ...output.entries[1]?.stats, type: "other" }).success).toBe(true);
    expect(StatOutputSchema.safeParse({ ...output.entries[1]?.stats, type: "symlink" }).success).toBe(false);
  });

  it("keeps an entry with no stats when its target is gone, and gives the other entries", async () => {
    for (const name of ["a", "gone", "z"]) writeFileSync(join(root, name), name);
    // The entry goes away after the walk and before its stats
    const output = await listFolder({ path: root, recursive: false, includeStats: true }, undefined, async (path) => {
      if (path.endsWith("gone")) rmSync(path);
      return true;
    });
    expect(output.entries.map((entry) => [entry.name, entry.stats?.size])).toEqual([["a", 1], ["gone", undefined], ["z", 1]]);
    expect(ReaddirOutputSchema.parse(output)).toEqual(output);
  });

  it("keeps a subfolder that goes away before the list opens it, and gives the other entries", async () => {
    for (const name of ["a", "gone/deep"]) mkdirSync(join(root, name), { recursive: true });
    writeFileSync(join(root, "a", "file"), "12345");
    calls.gone = join(root, "gone");
    const { entries } = await readdir({ path: root, recursive: true, includeStats: true });
    expect(entries.map((entry) => [entry.name, entry.stats?.type])).toEqual([["a", "directory"], ["file", "file"], ["gone", undefined]]);
    // The folder of the call itself must exist
    await expect(readdir({ path: join(root, "gone"), recursive: true })).rejects.toMatchObject({ code: "ENOENT" });
  });

  it("gives each other error of the stats", async () => {
    writeFileSync(join(root, "a"), "");
    const errorOf = (code: string): Error => Object.assign(new Error(code), { code });
    const broken = errorOf("EIO");
    await expect(listFolder({ path: root, recursive: false, includeStats: true }, undefined, () => Promise.reject(broken))).rejects.toBe(broken);
    // An entry that the system does not let the list examine stays in the list with no stats
    const { entries } = await listFolder({ path: root, recursive: false, includeStats: true }, undefined, () => Promise.reject(errorOf("EACCES")));
    expect(entries.map(({ name, stats }) => [name, stats])).toEqual([["a", undefined]]);
  });

  it("reads the stats of some entries together, and keeps the order", async () => {
    const names = Array.from({ length: 100 }, (_, index) => `f${String(index).padStart(3, "0")}`);
    for (const name of names) writeFileSync(join(root, name), name);
    const { entries } = await readdir({ path: root, includeStats: true });
    expect(entries.map((entry) => entry.stats?.path)).toEqual(names.map((name) => join(root, name)));
    expect(calls.together).toBeGreaterThan(1);
    expect(calls.together).toBeLessThanOrEqual(16);
  });
});

describe("the memory of fs.read", () => {
  /** An open file with this content that gives `step` bytes at most for each read, and the sizes of its buffers. */
  function fileOf(content: Buffer, step: number, size = content.length): { handle: FileHandle; buffers: Map<ArrayBufferLike, number> } {
    const buffers = new Map<ArrayBufferLike, number>();
    let at = 0;
    const handle = {
      stat: async () => ({ size, isFile: () => true, isDirectory: () => false, mtime: new Date(0), ctime: new Date(0), atime: new Date(0), mode: 0 }),
      read: async (buffer: Buffer, offset: number, length: number) => {
        // A small buffer comes from the pool of Node.js, so its own length counts
        buffers.set(buffer.buffer, buffer.length);
        const bytesRead = content.copy(buffer, offset, at, at + Math.min(length, step));
        at += bytesRead;
        return { bytesRead, buffer };
      },
      close: async () => undefined,
    };
    return { handle: handle as unknown as FileHandle, buffers };
  }
  const sum = (buffers: Map<ArrayBufferLike, number>): number => [...buffers.values()].reduce((total, bytes) => total + bytes, 0);

  it("is the size of a small file, and not one piece of 1 MiB", async () => {
    const { handle, buffers } = fileOf(Buffer.alloc(20_000, "a"), Number.POSITIVE_INFINITY);
    expect((await readOpenFile(handle, { path: "x", encoding: "utf8" })).content).toHaveLength(20_000);
    expect(sum(buffers)).toBe(20_001);
  });

  it("does not grow with the count of the pieces that the system gives", async () => {
    const { handle, buffers } = fileOf(Buffer.alloc(300_000, "a"), 1_000);
    expect((await readOpenFile(handle, { path: "x", encoding: "utf8" })).content).toHaveLength(300_000);
    expect(sum(buffers)).toBe(300_001);
  });

  it("reads a file that grows, and a file with no size", async () => {
    const text = Buffer.from("0123456789".repeat(30_000));
    for (const size of [0, 10]) {
      const { handle } = fileOf(text, 7_001, size);
      expect((await readOpenFile(handle, { path: "x", encoding: "utf8" })).content).toBe(text.toString());
    }
  });
});

describe("the search under a root", () => {
  it("opens no folder that an ignore pattern matches", async () => {
    for (const path of ["src/a", "skip/deep/deeper"]) mkdirSync(join(root, path), { recursive: true });
    writeFileSync(join(root, "src", "a", "x.txt"), "");
    writeFileSync(join(root, "skip", "deep", "x.txt"), "");
    const { matches } = await rootedHandlers(root).glob({ pattern: "**/*.txt", absolute: false, dot: false, ignore: ["skip/**"] });
    expect(matches).toEqual(["src/a/x.txt"]);
    expect(calls.folders.map((path) => relative(root, path).replaceAll("\\", "/")).sort()).toEqual(["", "src", "src/a"]);
  });

  it("reads no real path for an entry that is not a symlink", async () => {
    for (let index = 0; index < 50; index++) {
      mkdirSync(join(root, `d${index}`));
      writeFileSync(join(root, `d${index}`, "a.txt"), "");
    }
    const handlers = rootedHandlers(root);
    const input = { pattern: "**/*.txt", absolute: false, dot: false };
    // The first call also reads the links of the root
    await handlers.glob(input);
    calls.realpath = 0;
    expect((await handlers.glob(input)).matches).toHaveLength(50);
    expect(calls.realpath).toBeLessThan(10);
  });
});
