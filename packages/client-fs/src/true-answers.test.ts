/**
 * The file procedures tell the truth about what they read and wrote: each case has its right answer or a coded error, with
 * and without a root.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { spawnSync } from "node:child_process";
import { chmodSync, chownSync, existsSync, linkSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, readlinkSync, realpathSync, renameSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { open } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { invokeProcedure, outputValue, pathToKey } from "@procedures/client";
import { editFile, NOT_UTF8 } from "./files/index.js";
import { createFsModule, fsModule } from "./module.js";
import { openRegularFile } from "./procedures/fs/open-file.js";
import { readOpenFile } from "./procedures/fs/read.js";
import { openWatch, WATCH_GONE } from "./procedures/fs/watch.js";
import { BAD_CONTENT } from "./procedures/fs/write.js";
import type { FsWatchOutput, GlobOutput, ReadOutput, ReaddirOutput, WriteOutput } from "./types.js";

const WINDOWS = process.platform === "win32";
/** The user root reads and writes each file, so a refusal of the system needs another user. */
const IS_ROOT = process.getuid?.() === 0;
/** A second group of this user, which the user can give to a folder. */
const OTHER_GROUP = process.getgroups?.().find((group) => group !== process.getegid?.());

let root: string;
const at = (...names: string[]): string => join(root, ...names);

beforeEach(() => {
  root = realpathSync.native(mkdtempSync(join(tmpdir(), "fs-true-")));
});

afterEach(() => {
  for (const name of readdirSync(root)) if (!lstatSync(at(name)).isSymbolicLink()) chmodSync(at(name), 0o700);
  rmSync(root, { recursive: true, force: true });
});

describe.each(["with no root", "with a root"])("%s", (kind) => {
  async function call<T>(key: string, input: Record<string, unknown>): Promise<T> {
    const { procedures } = kind === "with a root" ? createFsModule({ root }) : fsModule;
    const procedure = procedures.find((candidate) => pathToKey(candidate.path) === key)!;
    return (await outputValue(await invokeProcedure(procedure, input))) as T;
  }

  describe("fs.exists", () => {
    it("gives false for a missing path, for a path below a file and for a link that leads nowhere", async () => {
      writeFileSync(at("file"), "");
      if (!WINDOWS) symlinkSync("nothing", at("link"));
      for (const path of [at("missing"), at("file", "below"), at("link")]) expect(await call("fs.exists", { path })).toEqual({ exists: false });
      expect(await call("fs.exists", { path: at("file") })).toMatchObject({ exists: true });
    });

    it.skipIf(WINDOWS || IS_ROOT)("gives the error of the system for a path that it does not let it examine", async () => {
      mkdirSync(at("closed"));
      writeFileSync(at("closed", "file"), "");
      chmodSync(at("closed"), 0o000);
      await expect(call("fs.exists", { path: at("closed", "file") })).rejects.toMatchObject({ code: "EACCES" });
    });

    it.skipIf(WINDOWS)("gives an error for a link that leads to itself", async () => {
      symlinkSync("loop", at("loop"));
      await expect(call("fs.exists", { path: at("loop") })).rejects.toMatchObject({ code: "ELOOP" });
    });
  });

  describe("fs.readdir", () => {
    it.skipIf(WINDOWS)("gives each entry, and no stats for a link that leads nowhere", async () => {
      writeFileSync(at("file"), "abc");
      symlinkSync("nothing", at("dead"));
      symlinkSync("loop", at("loop"));
      const { entries } = await call<ReaddirOutput>("fs.readdir", { path: root, includeStats: true });
      expect(entries.map(({ name, stats }) => [name, stats?.size]).sort()).toEqual([["dead", undefined], ["file", 3], ["loop", undefined]]);
    });
  });

  describe("fs.glob", () => {
    it("gives the error of a working folder that does not exist or that is a file", async () => {
      writeFileSync(at("file"), "");
      await expect(call("fs.glob", { pattern: "*", cwd: at("missing") })).rejects.toMatchObject({ code: "ENOENT" });
      await expect(call("fs.glob", { pattern: "*", cwd: at("file") })).rejects.toMatchObject({ code: "ENOTDIR" });
    });

    it.skipIf(WINDOWS || IS_ROOT)("names the folders that the system does not let it read, for both values of dot", async () => {
      for (const folder of ["open", "closed"]) mkdirSync(at(folder));
      writeFileSync(at("open", "a.ts"), "");
      chmodSync(at("closed"), 0o000);
      for (const dot of [false, true]) {
        expect(await call<GlobOutput>("fs.glob", { pattern: "**/*.ts", cwd: root, dot })).toEqual({ pattern: "**/*.ts", matches: ["open/a.ts"], skipped: ["closed"] });
        expect(await call<GlobOutput>("fs.glob", { pattern: "closed/*", cwd: root, dot, absolute: true })).toEqual({ pattern: "closed/*", matches: [], skipped: [at("closed")] });
        expect(await call<GlobOutput>("fs.glob", { pattern: "closed/a.ts", cwd: root, dot })).toEqual({ pattern: "closed/a.ts", matches: [], skipped: ["closed"] });
      }
      // A folder that an ignore pattern names is not read, so it is not skipped
      expect(await call<GlobOutput>("fs.glob", { pattern: "**/*.ts", cwd: root, ignore: ["closed"] })).toEqual({ pattern: "**/*.ts", matches: ["open/a.ts"] });
      await expect(call("fs.glob", { pattern: "*", cwd: at("closed") })).rejects.toMatchObject({ code: "EACCES" });
    });

    it.skipIf(WINDOWS || IS_ROOT)("names a folder that is below a closed folder, also through a link", async () => {
      mkdirSync(at("closed", "sub"), { recursive: true });
      symlinkSync(at("closed", "sub"), at("link"));
      chmodSync(at("closed"), 0o000);
      for (const folder of ["closed/sub", "closed/missing/sub", "link", "link/deep"]) {
        for (const name of ["*", "a.ts"]) {
          const pattern = `${folder}/${name}`;
          expect(await call<GlobOutput>("fs.glob", { pattern, cwd: root })).toEqual({ pattern, matches: [], skipped: [folder] });
        }
      }
    });

    it.skipIf(WINDOWS || IS_ROOT)("names a link when the search must know its target and a closed folder is on the way", async () => {
      mkdirSync(at("closed", "sub"), { recursive: true });
      mkdirSync(at("sub"));
      writeFileSync(at("sub", "a.ts"), "");
      symlinkSync(at("closed", "sub"), at("link"));
      chmodSync(at("closed"), 0o000);
      // The system stops in the middle of this target, and not at its last name
      mkdirSync(at("links"));
      symlinkSync(at("closed", "sub", "deep"), at("links", "far"));
      const search = (pattern: string, ignore: string[] = []): Promise<GlobOutput> => call("fs.glob", { pattern, cwd: root, ignore });
      expect(await search("links/far/")).toEqual({ pattern: "links/far/", matches: [], skipped: ["links/far"] });
      expect(await search("link/")).toEqual({ pattern: "link/", matches: [], skipped: ["link"] });
      expect(await search("{link,sub}/")).toEqual({ pattern: "{link,sub}/", matches: ["sub"], skipped: ["link"] });
      expect(await search("link/", ["link"])).toEqual({ pattern: "link/", matches: [] });
      // A wildcard goes through no link. With a root, the search must know that the target of a match is in the root.
      const all = { pattern: "*", matches: ["closed", "links", "sub"], skipped: ["link"] };
      expect(await search("*")).toEqual(kind === "with a root" ? all : { pattern: "*", matches: ["closed", "link", "links", "sub"] });
      // With no root, a name in braces goes through a link. The ignore pattern keeps the walk out of the closed folder itself.
      const inBraces = { pattern: "{link,sub}/*", matches: ["sub/a.ts"] };
      expect(await search("{link,sub}/*", ["closed"])).toEqual(kind === "with a root" ? inBraces : { ...inBraces, skipped: ["link"] });
    });

    it.skipIf(WINDOWS || IS_ROOT)("does not tell of a closed folder outside the root", async () => {
      const outside = realpathSync.native(mkdtempSync(join(tmpdir(), "fs-true-outside-")));
      try {
        mkdirSync(join(outside, "closed", "sub"), { recursive: true });
        symlinkSync(join(outside, "closed", "sub"), at("link"));
        symlinkSync(join(outside, "closed"), at("folder"));
        chmodSync(join(outside, "closed"), 0o000);
        for (const folder of ["link", "link/deep", "folder", "folder/sub"]) {
          const pattern = `${folder}/*`;
          const expected = kind === "with a root" ? { pattern, matches: [] } : { pattern, matches: [], skipped: [folder] };
          expect(await call<GlobOutput>("fs.glob", { pattern, cwd: root })).toEqual(expected);
        }
        if (kind === "with a root") expect(await call<GlobOutput>("fs.glob", { pattern: "*", cwd: root })).toEqual({ pattern: "*", matches: [] });
      } finally {
        chmodSync(join(outside, "closed"), 0o700);
        rmSync(outside, { recursive: true, force: true });
      }
    });

    it("gives no field skipped when it read each folder", async () => {
      expect(await call<GlobOutput>("fs.glob", { pattern: "*", cwd: root })).toEqual({ pattern: "*", matches: [] });
    });
  });

  describe("fs.read and fs.read.json with allowMissing", () => {
    it("give null for a missing file, and the error without the option", async () => {
      const path = at("missing.json");
      expect(await call("fs.read", { path, allowMissing: true })).toEqual({ path, content: null, stats: null });
      expect(await call("fs.read.json", { path, allowMissing: true })).toEqual({ path, data: null, stats: null });
      for (const key of ["fs.read", "fs.read.json"]) await expect(call(key, { path })).rejects.toMatchObject({ code: "ENOENT" });
    });

    it("give a file that exists, also the JSON null with its stats", async () => {
      writeFileSync(at("null.json"), "null");
      expect(await call("fs.read", { path: at("null.json"), allowMissing: true })).toMatchObject({ content: "null", stats: { size: 4 } });
      expect(await call("fs.read.json", { path: at("null.json"), allowMissing: true })).toMatchObject({ data: null, stats: { size: 4 } });
    });

    it("hide no other failure", async () => {
      await expect(call("fs.read", { path: root, allowMissing: true })).rejects.toMatchObject({ code: "EISDIR" });
      writeFileSync(at("bad.json"), "{");
      await expect(call("fs.read.json", { path: at("bad.json"), allowMissing: true })).rejects.toThrow();
    });
  });

  describe("fs.write", () => {
    it.each([
      ["hex", "zz"], ["hex", "abc"], ["hex", "61 62"], ["base64", "a*b="], ["base64", "YWJj\nYWJj"], ["base64", "YQ==YQ=="], ["base64url", "a.b"],
    ])("refuses a content that is not correct %s, and keeps the file: %j", async (encoding, content) => {
      writeFileSync(at("file"), "old");
      await expect(call("fs.write", { path: at("file"), content, encoding })).rejects.toMatchObject({ code: BAD_CONTENT });
      expect(readFileSync(at("file"), "utf8")).toBe("old");
    });

    it.each([
      ["hex", "6F4b", "oK"], ["base64", "YWI=", "ab"], ["base64", "YWI", "ab"], ["base64", "-_8", "\u{fb}\u{ff}"], ["base64url", "-_8=", "\u{fb}\u{ff}"], ["utf8", "é", "Ã©"],
    ])("writes a correct %s, and tells the count of the bytes: %j", async (encoding, content, text) => {
      const { bytesWritten } = await call<WriteOutput>("fs.write", { path: at("file"), content, encoding });
      expect(readFileSync(at("file"), "latin1")).toBe(text);
      expect(bytesWritten).toBe(statSync(at("file")).size);
    });

    it("replaces a file in one step: an open reader keeps the old file", async () => {
      writeFileSync(at("file"), "old content");
      const reader = await open(at("file"));
      try {
        await call("fs.write", { path: at("file"), content: "new" });
        // On Windows, the open file blocks the rename, so the bytes go into the file itself
        expect(await reader.readFile("utf8")).toBe(WINDOWS ? "new" : "old content");
      } finally {
        await reader.close();
      }
      expect(readFileSync(at("file"), "utf8")).toBe("new");
      expect(readdirSync(root)).toEqual(["file"]);
    });

    it("puts a new file in the place of a file that no program holds open", async () => {
      writeFileSync(at("file"), "old content");
      const before = statSync(at("file"), { bigint: true }).ino;
      await call("fs.write", { path: at("file"), content: "new" });
      expect(statSync(at("file"), { bigint: true }).ino).not.toBe(before);
      expect(readFileSync(at("file"), "utf8")).toBe("new");
    });

    it.skipIf(WINDOWS)("keeps the permissions, a link and the other names of the file", async () => {
      writeFileSync(at("file"), "old");
      chmodSync(at("file"), 0o640);
      symlinkSync("file", at("link"));
      await call("fs.write", { path: at("link"), content: "new" });
      expect([readlinkSync(at("link")), readFileSync(at("file"), "utf8"), statSync(at("file")).mode & 0o777]).toEqual(["file", "new", 0o640]);
      linkSync(at("file"), at("second"));
      await call("fs.write", { path: at("file"), content: "both" });
      expect(readFileSync(at("second"), "utf8")).toBe("both");
    });

    it.skipIf(WINDOWS)("makes the file where a link leads, and the link stays", async () => {
      for (const [key, input] of [["fs.write", { content: "1\n" }], ["fs.write.json", { value: 1 }]] as const) {
        symlinkSync(`target of ${key}`, at(key));
        await call(key, { path: at(key), ...input });
        expect([readlinkSync(at(key)), readFileSync(at(`target of ${key}`), "utf8")]).toEqual([`target of ${key}`, "1\n"]);
      }
    });

    it.skipIf(WINDOWS || IS_ROOT)("writes a file whose folder takes no new file, and refuses a file that is closed for writes", async () => {
      mkdirSync(at("folder"));
      writeFileSync(at("folder", "file"), "old");
      chmodSync(at("folder"), 0o500);
      await call("fs.write", { path: at("folder", "file"), content: "new" });
      expect(readFileSync(at("folder", "file"), "utf8")).toBe("new");
      writeFileSync(at("closed"), "old", { mode: 0o400 });
      await expect(call("fs.write", { path: at("closed"), content: "new" })).rejects.toMatchObject({ code: "EACCES" });
      expect(readFileSync(at("closed"), "utf8")).toBe("old");
    });

    it.skipIf(WINDOWS).each(["geteuid", "getegid"] as const)("writes in place to a file that is not of the %s of the process, so it keeps its owner", async (name) => {
      // A folder that gives its own group to a new file has the right group for each process
      if (name === "getegid" && process.platform !== "linux") return;
      writeFileSync(at("file"), "old and longer");
      const { ino } = statSync(at("file"));
      const other = vi.spyOn(process as Required<NodeJS.Process>, name).mockReturnValue(process[name]!() + 1);
      try {
        await call("fs.write", { path: at("file"), content: "new" });
      } finally {
        other.mockRestore();
      }
      expect([readFileSync(at("file"), "utf8"), statSync(at("file")).ino]).toEqual(["new", ino]);
    });

    it.skipIf(WINDOWS)("replaces a file in one step in a folder that gives its group to each new file", async () => {
      chmodSync(root, 0o2700);
      writeFileSync(at("file"), "old");
      const { ino, gid } = statSync(at("file"));
      const other = vi.spyOn(process as Required<NodeJS.Process>, "getegid").mockReturnValue(gid + 1);
      try {
        await call("fs.write", { path: at("file"), content: "new" });
      } finally {
        other.mockRestore();
      }
      expect(statSync(at("file")).ino).not.toBe(ino);
    });

    it.skipIf(process.platform !== "linux" || OTHER_GROUP === undefined)("keeps the group of a file in a folder that gives a different group to each new file", async (test) => {
      writeFileSync(at("file"), "old");
      const { ino, gid } = statSync(at("file"));
      try {
        chownSync(root, -1, OTHER_GROUP!);
      } catch {
        // A user namespace can show a group that it does not let the user give
        test.skip();
      }
      chmodSync(root, 0o2700);
      await call("fs.write", { path: at("file"), content: "new" });
      expect([readFileSync(at("file"), "utf8"), statSync(at("file")).ino, statSync(at("file")).gid]).toEqual(["new", ino, gid]);
    });

    it("appends to a file, and writes the bytes of the encoding", async () => {
      writeFileSync(at("file"), "a");
      expect(await call("fs.write", { path: at("file"), content: "Yg==", encoding: "base64", mode: "append" })).toEqual({ path: at("file"), bytesWritten: 1 });
      expect(readFileSync(at("file"), "utf8")).toBe("ab");
    });
  });

  describe("the mode create", () => {
    it.each([["fs.write", { content: "1\n" }], ["fs.write.json", { value: 1 }]])("makes a new file, and refuses a name that exists: %s", async (key, input) => {
      await call(key, { path: at("file"), mode: "create", ...input });
      expect(readFileSync(at("file"), "utf8")).toBe("1\n");
      writeFileSync(at("file"), "old");
      await expect(call(key, { path: at("file"), mode: "create", ...input })).rejects.toMatchObject({ code: "EEXIST" });
      expect(readFileSync(at("file"), "utf8")).toBe("old");
      if (!WINDOWS) {
        symlinkSync("nothing", at("dead"));
        await expect(call(key, { path: at("dead"), mode: "create", ...input })).rejects.toMatchObject({ code: "EEXIST" });
        expect(existsSync(at("nothing"))).toBe(false);
      }
    });

    it("lets only one of many calls make the file", async () => {
      const contents = Array.from({ length: 12 }, (_, index) => `writer ${index}`);
      const ends = await Promise.allSettled(contents.map((content) => call("fs.write", { path: at("file"), content, mode: "create" })));
      const winners = ends.flatMap((end, index) => (end.status === "fulfilled" ? [contents[index]] : []));
      expect(winners).toEqual([readFileSync(at("file"), "utf8")]);
      for (const end of ends) if (end.status === "rejected") expect((end.reason as { code?: string }).code).toBe("EEXIST");
      expect(readdirSync(root)).toEqual(["file"]);
    });
  });

  describe("fs.watch", () => {
    /** This function starts a watch, does the work after the watcher is open, and gives the changes until `count`. */
    async function changesOf(path: string, count: number, work: () => void): Promise<FsWatchOutput[]> {
      const stop = new AbortController();
      const timer = setTimeout(() => stop.abort(), 3_000);
      const changes: FsWatchOutput[] = [];
      const again = setInterval(work, 50);
      try {
        const { procedures } = kind === "with a root" ? createFsModule({ root }) : fsModule;
        const procedure = procedures.find((candidate) => pathToKey(candidate.path) === "fs.watch")!;
        const output = await invokeProcedure(procedure, { path }, { signal: stop.signal });
        if (output.kind !== "stream") throw new Error("fs.watch gave no stream");
        for await (const change of output.items as AsyncIterable<FsWatchOutput>) {
          changes.push(change);
          if (changes.length >= count) break;
        }
      } finally {
        clearTimeout(timer);
        clearInterval(again);
      }
      return changes;
    }

    it("goes on after another file takes the name, and gives only the changes of that name", async () => {
      writeFileSync(at("file"), "");
      let turn = 0;
      const replace = (): void => {
        turn++;
        writeFileSync(at("other"), String(turn));
        writeFileSync(at("new"), String(turn));
        renameSync(at("new"), at("file"));
      };
      const changes = await changesOf(at("file"), 4, replace);
      expect(changes).toHaveLength(4);
      expect(new Set(changes.map(({ filename }) => filename))).toEqual(new Set(["file"]));
      expect(turn).toBeGreaterThan(1);
    });

    it.skipIf(WINDOWS)("ends with a coded error when the folder goes away", async () => {
      mkdirSync(at("folder"));
      writeFileSync(at("folder", "file"), "");
      const removed = changesOf(at("folder"), 100, () => rmSync(at("folder"), { recursive: true, force: true }));
      await expect(removed).rejects.toMatchObject({ code: WATCH_GONE });
      mkdirSync(at("folder"));
      writeFileSync(at("folder", "file"), "");
      const moved = changesOf(at("folder", "file"), 100, () => {
        if (existsSync(at("folder"))) renameSync(at("folder"), at("away"));
      });
      await expect(moved).rejects.toMatchObject({ code: WATCH_GONE });
    });
  });
});

describe("the stats of a read", () => {
  it.skipIf(WINDOWS)("are those of the open file, also when another file takes the name during the read", async () => {
    writeFileSync(at("file"), "first");
    const handle = await openRegularFile(at("file"), ["fs", "read"]);
    writeFileSync(at("new"), "the second file");
    renameSync(at("new"), at("file"));
    const { content, stats } = await readOpenFile(handle, { path: at("file"), encoding: "utf8" });
    expect([content, stats.size]).toEqual(["first", "first".length] satisfies [ReadOutput["content"], number]);
  });
});

describe("openWatch", () => {
  it("gives no item and opens no watcher for a signal that has already stopped", async () => {
    expect(await (await openWatch({ path: at("missing") }, AbortSignal.abort())).next()).toEqual({ done: true, value: undefined });
  });
});

describe("editFile", () => {
  it("refuses a file that is not UTF-8 text, and the file keeps its bytes", async () => {
    const bytes = Buffer.from([0x61, 0xff, 0xfe, 0x62]);
    writeFileSync(at("file"), bytes);
    await expect(editFile(at("file"), (text) => `${text}!`)).rejects.toMatchObject({ code: NOT_UTF8 });
    expect(readFileSync(at("file"))).toEqual(bytes);
  });

  it.skipIf(WINDOWS)("does the edits of two names of one file one after the other", async () => {
    writeFileSync(at("file"), "");
    symlinkSync("file", at("link"));
    mkdirSync(at("folder"));
    symlinkSync("folder", at("door"));
    writeFileSync(at("folder", "file"), "");
    const slow = async (text: string | undefined): Promise<string> => {
      await new Promise((resolve) => setTimeout(resolve, 2));
      return `${text ?? ""}x`;
    };
    for (const [one, two] of [[at("file"), at("link")], [at("folder", "file"), at("door", "file")]] as const) {
      await Promise.all(Array.from({ length: 10 }, (_, index) => editFile(index % 2 === 0 ? one : two, slow)));
      expect(readFileSync(one, "utf8")).toBe("x".repeat(10));
    }
  });
});

describe.skipIf(WINDOWS)("a pipe", () => {
  it("gives a coded error for a write, and the write does not wait", async (test) => {
    test.skip(spawnSync("mkfifo", [at("pipe")]).status !== 0, "The system has no mkfifo");
    const write = fsModule.procedures.find((procedure) => pathToKey(procedure.path) === "fs.write")!;
    await expect(invokeProcedure(write, { path: at("pipe"), content: "x" }).then(outputValue)).rejects.toMatchObject({ code: "ERR_FS_NOT_A_FILE" });
  });
});
