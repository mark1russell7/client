/**
 * A copy and a move give the same tree, or they change nothing.
 *
 * The tests use two folders as two disks: a `rename` and a `link` between them give `EXDEV`, as the system
 * does. Where the system has a second disk (`/dev/shm` on Linux), the same tests also use it.
 *
 * `faults.before` sees each operation of `node:fs/promises` before it starts. It can fail the operation,
 * or do the work of another process at that moment.
 */

import {
  chmodSync,
  existsSync,
  linkSync,
  lstatSync,
  lutimesSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  readlinkSync,
  realpathSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, sep } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { copy } from "./copy.js";
import { move } from "./move.js";
import { isSameEntry, leadsToFolder } from "./tree.js";

const WINDOWS = process.platform === "win32";

/** The faults of the fake file system. `disks` is the folder that holds one folder for each disk. */
const faults = vi.hoisted(() => ({
  disks: undefined as string | undefined,
  before: undefined as ((name: string, paths: string[]) => void) | undefined,
  numberOf: undefined as ((path: string) => bigint) | undefined,
}));

/** This function gives an error of the system. */
function systemError(code: string, name: string): Error {
  return Object.assign(new Error(`${code}: planted, ${name}`), { code });
}

vi.mock("node:fs/promises", async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  const diskOf = (path: string): string | undefined => (faults.disks !== undefined && path.startsWith(faults.disks) ? path.slice(faults.disks.length + 1).split(/[\\/]/)[0] : undefined);
  return Object.fromEntries(
    Object.entries(actual).map(([name, value]) => {
      if (typeof value !== "function") return [name, value];
      const start = value as (...values: unknown[]) => unknown;
      return [
        name,
        async (...values: unknown[]) => {
          const paths = values.slice(0, 2).filter((one) => typeof one === "string");
          faults.before?.(name, paths);
          if ((name === "rename" || name === "link") && diskOf(paths[0]!) !== diskOf(paths[1]!)) throw systemError("EXDEV", name);
          const result = await start(...values);
          if (name !== "lstat" && name !== "stat") return result;
          const stats = result as { dev: number | bigint; ino: number | bigint };
          const like = (exact: bigint): number | bigint => (typeof stats.ino === "bigint" ? exact : Number(exact));
          // The second disk has a device number of its own
          if (diskOf(paths[0]!) === "two") stats.dev = like(BigInt(stats.dev) + 1n);
          if (faults.numberOf !== undefined) stats.ino = like(faults.numberOf(paths[0]!));
          return result;
        },
      ];
    }),
  );
});

// The rename with retries of the home uses the file system of this test
vi.mock("@mark1russell7/files/atomic", async (importOriginal) => {
  const fs = await import("node:fs/promises");
  return { ...(await importOriginal<object>()), renameWithRetry: (from: string, to: string) => fs.rename(from, to) };
});

/** The time of each entry of the source: a second of the year 2020. */
const OLD = 1_600_000_000;

/** This function gives each entry under a path with its kind, its content or its target, its mode and its time. */
function treeOf(path: string): Record<string, string> {
  const tree: Record<string, string> = {};
  const add = (at: string, name: string): void => {
    const stats = lstatSync(at);
    const what = stats.isSymbolicLink() ? `link ${readlinkSync(at)}` : stats.isDirectory() ? "folder" : `file ${readFileSync(at, "utf8")}`;
    tree[name] = `${what} ${(stats.mode & 0o7777).toString(8)} ${stats.mtimeMs / 1000}`;
    if (stats.isDirectory()) for (const entry of readdirSync(at)) add(join(at, entry), `${name}/${entry}`);
  };
  if (lstatSync(path, { throwIfNoEntry: false }) !== undefined) add(path, "");
  return tree;
}

/** This function gives the names of the parts and the old entries in a folder. */
function restsIn(folder: string): string[] {
  return readdirSync(folder)
    .filter((name) => name.endsWith(".tmp"))
    .map((name) => join(folder, name));
}

/** This function makes a tree with old times: two files, a folder that is read-only, and symlinks. */
function makeTree(folder: string, content: string): void {
  mkdirSync(join(folder, "sub", "locked"), { recursive: true });
  writeFileSync(join(folder, "real.txt"), content);
  writeFileSync(join(folder, "sub", "run.sh"), `${content} run`);
  writeFileSync(join(folder, "sub", "locked", "in.txt"), `${content} in`);
  const entries = ["real.txt", "sub/run.sh", "sub/locked/in.txt"];
  if (!WINDOWS) {
    symlinkSync("../real.txt", join(folder, "sub", "current"));
    symlinkSync("nothing", join(folder, "dangling"));
    entries.push("sub/current", "dangling");
    chmodSync(join(folder, "sub", "run.sh"), 0o750);
  }
  for (const entry of [...entries, "sub/locked", "sub", "."]) lutimesSync(join(folder, entry), OLD, OLD + entry.length);
  if (!WINDOWS) chmodSync(join(folder, "sub", "locked"), 0o555);
}

let base: string;
let extra: string | undefined;

beforeEach(() => {
  base = realpathSync.native(mkdtempSync(join(tmpdir(), "client-fs-same-tree-")));
  extra = undefined;
  mkdirSync(join(base, "one"));
  mkdirSync(join(base, "two"));
  faults.disks = base;
});

afterEach(() => {
  faults.before = undefined;
  faults.numberOf = undefined;
  faults.disks = undefined;
  for (const folder of [base, extra]) {
    if (folder === undefined) continue;
    const open = (path: string): void => {
      chmodSync(path, 0o755);
      for (const entry of readdirSync(path, { withFileTypes: true })) if (entry.isDirectory()) open(join(path, entry.name));
    };
    open(folder);
    rmSync(folder, { recursive: true, force: true });
  }
});

/** This function makes a folder on the second disk of the system, or gives undefined when this user has no such disk. */
function onSecondDisk(): string | undefined {
  try {
    if (statSync("/dev/shm").dev === statSync(tmpdir()).dev) return undefined;
    return mkdtempSync("/dev/shm/client-fs-same-tree-");
  } catch {
    return undefined;
  }
}

const probe = onSecondDisk();
if (probe !== undefined) rmSync(probe, { recursive: true });

/** The places of the source and the destination. Each function gives the folder of the destination. */
const PLACES: Record<string, () => string> = {
  "on one disk": () => join(base, "one"),
  "to a second disk": () => join(base, "two"),
  ...(probe !== undefined && { "to a real second disk": () => (extra = onSecondDisk()!) }),
};

/** The two procedures with one form of the input. */
const TRANSFERS = {
  copy: (src: string, dest: string, overwrite: boolean) => copy({ src, dest, recursive: true, overwrite }),
  move: (src: string, dest: string, overwrite: boolean) => move({ src, dest, overwrite }),
};

type Transfer = keyof typeof TRANSFERS;

const CASES = Object.keys(PLACES).flatMap((place) => (["copy", "move"] as const).map((name) => ({ name, place })));

describe.each(CASES)("fs.$name $place", ({ name, place }) => {
  let src: string;
  let dest: string;

  beforeEach(() => {
    src = join(base, "one", "source");
    dest = join(PLACES[place]!(), "result");
    makeTree(src, "new");
  });

  it("gives the same tree: the links, the times and the modes", async () => {
    const before = treeOf(src);
    await TRANSFERS[name](src, dest, false);
    expect(treeOf(dest)).toEqual(before);
    expect(treeOf(src)).toEqual(name === "copy" ? before : {});
    expect([...restsIn(dirname(src)), ...restsIn(dirname(dest))]).toEqual([]);
  });

  it("keeps the time and the mode of one file, and a link that is the source", async () => {
    const file = treeOf(join(src, "sub", "run.sh"));
    await TRANSFERS[name](join(src, "sub", "run.sh"), `${dest}.sh`, false);
    expect(treeOf(`${dest}.sh`)).toEqual(file);
    if (WINDOWS) return;
    const link = treeOf(join(src, "sub", "current"));
    await TRANSFERS[name](join(src, "sub", "current"), `${dest}.link`, false);
    expect(treeOf(`${dest}.link`)).toEqual(link);
  });

  it("replaces a folder as a whole with overwrite: a file that is only in the old folder goes away", async () => {
    makeTree(dest, "old");
    writeFileSync(join(dest, "only-old.txt"), "old");
    const before = treeOf(src);
    await TRANSFERS[name](src, dest, true);
    expect(treeOf(dest)).toEqual(before);
    expect([...restsIn(dirname(src)), ...restsIn(dirname(dest))]).toEqual([]);
  });

  it("replaces a file with a file, and a link at the destination without its target", async () => {
    writeFileSync(dest, "old");
    await TRANSFERS[name](join(src, "real.txt"), dest, true);
    expect(readFileSync(dest, "utf8")).toBe("new");
    if (WINDOWS) return;
    writeFileSync(join(dirname(dest), "target.txt"), "target");
    symlinkSync("target.txt", `${dest}.link`);
    await TRANSFERS[name](join(src, "sub", "run.sh"), `${dest}.link`, true);
    expect(treeOf(`${dest}.link`)[""]).toMatch(/^file new run /);
    expect(readFileSync(join(dirname(dest), "target.txt"), "utf8")).toBe("target");
  });

  it("refuses a file onto a folder and a folder onto a file, also with overwrite, and changes nothing", async () => {
    makeTree(dest, "old");
    writeFileSync(`${dest}.txt`, "old");
    const before = [treeOf(src), treeOf(dirname(dest))];
    await expect(TRANSFERS[name](join(src, "real.txt"), dest, true)).rejects.toMatchObject({ code: "EISDIR", path: dest });
    await expect(TRANSFERS[name](src, `${dest}.txt`, true)).rejects.toMatchObject({ code: "ENOTDIR", path: `${dest}.txt` });
    expect([treeOf(src), treeOf(dirname(dest))]).toEqual(before);
  });

  it.each(["file", "folder", "link"])("does not write over a %s that another process makes at the last moment", async (kind) => {
    const from = kind === "file" ? join(src, "real.txt") : kind === "folder" ? src : join(src, "sub", "current");
    if (kind === "link" && WINDOWS) return;
    const before = treeOf(from);
    // The other process writes just before the operation that gives the name
    faults.before = (operation, paths) => {
      if (!paths.includes(dest) || ["lstat", "stat", "realpath", "readlink"].includes(operation)) return;
      faults.before = undefined;
      if (kind === "folder") mkdirSync(dest);
      else writeFileSync(dest, "of the other process");
    };
    await expect(TRANSFERS[name](from, dest, false)).rejects.toMatchObject({ code: "EEXIST", path: dest });
    expect(faults.before).toBeUndefined();
    if (kind === "folder") expect(readdirSync(dest)).toEqual([]);
    else expect(readFileSync(dest, "utf8")).toBe("of the other process");
    expect(treeOf(from)).toEqual(before);
    expect([...restsIn(dirname(from)), ...restsIn(dirname(dest))]).toEqual([]);
  });

  it.skipIf(name === "move" && place === "on one disk").each(["file", "folder"])("does not write over a %s that another process makes during the copy", async (kind) => {
    const from = kind === "file" ? join(src, "real.txt") : src;
    const before = treeOf(from);
    faults.before = (operation) => {
      if (operation !== "copyFile") return;
      faults.before = undefined;
      if (kind === "folder") mkdirSync(dest);
      else writeFileSync(dest, "of the other process");
    };
    await expect(TRANSFERS[name](from, dest, false)).rejects.toMatchObject({ code: "EEXIST", path: dest });
    expect(faults.before).toBeUndefined();
    expect(kind === "folder" ? readdirSync(dest) : readFileSync(dest, "utf8")).toEqual(kind === "folder" ? [] : "of the other process");
    expect(treeOf(from)).toEqual(before);
    expect([...restsIn(dirname(from)), ...restsIn(dirname(dest))]).toEqual([]);
  });

  it("keeps the time of a new file to a hundredth of a millisecond", async () => {
    const file = join(base, "one", "new.txt");
    writeFileSync(file, "new");
    const before = lstatSync(file).mtimeMs;
    await TRANSFERS[name](file, dest, false);
    expect(Math.abs(lstatSync(dest).mtimeMs - before)).toBeLessThan(0.01);
  });

  it.each(["file", "folder"])("gives a destination to one of two calls at the same time: a %s", async (kind) => {
    for (let round = 0; round < 20; round++) {
      const target = `${dest}-${round}`;
      const sources = ["a", "b"].map((letter) => {
        const path = join(base, "one", `${letter}-${round}`);
        if (kind === "folder") mkdirSync(path);
        writeFileSync(kind === "folder" ? join(path, "x.txt") : path, letter);
        return path;
      });
      const ends = await Promise.allSettled(sources.map((from) => TRANSFERS[name](from, target, false)));
      expect(ends.map((end) => end.status).sort()).toEqual(["fulfilled", "rejected"]);
      expect(ends.find((end) => end.status === "rejected")).toMatchObject({ reason: { code: "EEXIST" } });
      const winner = ends.findIndex((end) => end.status === "fulfilled");
      expect(readFileSync(kind === "folder" ? join(target, "x.txt") : target, "utf8")).toBe(["a", "b"][winner]);
      // The source of the other call is still there
      expect(existsSync(sources[1 - winner]!)).toBe(true);
    }
  });

  it("gives one whole tree when two calls replace a folder at the same time", async () => {
    makeTree(dest, "old");
    const other = join(base, "one", "other");
    makeTree(other, "other");
    const trees = [treeOf(src), treeOf(other)];
    await Promise.all([TRANSFERS[name](src, dest, true), TRANSFERS[name](other, dest, true)]);
    expect(trees).toContainEqual(treeOf(dest));
    expect([...restsIn(dirname(src)), ...restsIn(dirname(dest))]).toEqual([]);
  });

  it("refuses a folder in itself, and a source in the folder that it replaces", async () => {
    // One disk only: a folder is never in a folder of another disk
    const inside = join(src, "sub");
    const before = treeOf(src);
    await expect(TRANSFERS[name](src, join(inside, "deep", "copy"), false)).rejects.toMatchObject({ code: "EINVAL" });
    await expect(TRANSFERS[name](inside, src, true)).rejects.toMatchObject({ code: "EINVAL" });
    expect(treeOf(src)).toEqual(before);
  });
});

/**
 * The planted failures: the test counts the operations of a good call, and then fails each one of them in
 * a new call. After each failure, one of two things is true:
 * - The source and the destination are as they were, and no part stays.
 * - The new tree is whole at the destination. Only the delete of an old entry failed, and the error has
 *   the path of that entry.
 */
describe.each(
  Object.keys(PLACES)
    .slice(0, 2)
    .flatMap((place) => (Object.keys(TRANSFERS) as Transfer[]).flatMap((name) => ["file", "folder"].flatMap((kind) => [false, true].map((overwrite) => ({ name, place, kind, overwrite }))))),
)("fs.copy or fs.move with a failure: $name of a $kind $place, overwrite $overwrite", ({ name, place, kind, overwrite }) => {
  it("leaves the two folders as they were, or the new tree whole", async () => {
    const work = async (round: string): Promise<{ failure: NodeJS.ErrnoException | undefined; clean: boolean; whole: boolean; rests: string[] }> => {
      const from = join(base, "one", round);
      const to = join(PLACES[place]!(), `${round}-parent`);
      mkdirSync(from);
      mkdirSync(to);
      const [src, dest] = [join(from, "source"), join(to, "result")];
      const make = (path: string, content: string): void => {
        if (kind === "folder") return makeTree(path, content);
        writeFileSync(path, content);
        // A time in whole seconds, because some systems and Node versions write a time less exactly than they read it
        lutimesSync(path, OLD, OLD);
      };
      make(src, "new");
      if (overwrite) make(dest, "old");
      if (overwrite && kind === "folder") writeFileSync(join(dest, "only-old.txt"), "old");
      const before = [treeOf(src), treeOf(dest)];
      const failure = await TRANSFERS[name](src, dest, overwrite).then(
        () => undefined,
        (error: NodeJS.ErrnoException) => error,
      );
      const after = [treeOf(src), treeOf(dest)];
      const same = (left: unknown, right: unknown): boolean => JSON.stringify(left) === JSON.stringify(right);
      const sorted = (tree: object): unknown => Object.entries(tree).sort(([left], [right]) => (left < right ? -1 : 1));
      // The empty folder that takes the name of the destination can stay too, and the error then has its path
      if (failure?.path === dest && failure.code === "EIO" && after[1]![""]?.startsWith("folder") === true && Object.keys(after[1]!).length === 1) {
        rmSync(dest, { recursive: true });
        after[1] = {};
      }
      return {
        failure,
        clean: same(after, before),
        whole: same(sorted(after[1]!), sorted(before[0]!)) && same(after[0], name === "move" ? {} : before[0]),
        rests: [...restsIn(from), ...restsIn(to)],
      };
    };
    let operations: string[] = [];
    faults.before = (operation) => void operations.push(operation);
    expect(await work("good")).toEqual({ failure: undefined, clean: false, whole: true, rests: [] });
    const good = operations;
    const answers = new Set<string>();
    for (const [index, operation] of good.entries()) {
      operations = [];
      faults.before = (called) => {
        operations.push(called);
        if (operations.length === index + 1) throw systemError("EIO", called);
      };
      const end = await work(`fault-${index}`);
      const label = `operation ${index}, ${operation}`;
      expect(operations.slice(0, index + 1), label).toEqual(good.slice(0, index + 1));
      const answer = end.rests.length === 0 ? (end.clean ? "as before" : end.whole ? "whole" : "broken") : end.whole ? "whole, one rest" : "broken";
      answers.add(answer);
      expect(answer, `${label}: ${String(end.failure)}`).not.toBe("broken");
      if (answer !== "whole") expect(end.failure, label).toBeDefined();
      if (answer === "whole, one rest") expect(end.failure, label).toMatchObject({ code: "EIO", path: end.rests[0] });
    }
    expect(answers).toContain("as before");
  });
});

describe("fs.copy and fs.move on a file system with limits", () => {
  let src: string;
  let dest: string;

  beforeEach(() => {
    src = join(base, "one", "source");
    dest = join(base, "one", "result");
    makeTree(src, "new");
  });

  it.each(["copy", "move"] as const)("%s places a file on a disk with no hard links, and still refuses an existing name", async (name) => {
    faults.before = (operation) => {
      if (operation === "link") throw systemError("EPERM", operation);
    };
    const before = treeOf(join(src, "real.txt"));
    await TRANSFERS[name](join(src, "real.txt"), dest, false);
    expect(treeOf(dest)).toEqual(before);
    let made = false;
    faults.before = (operation) => {
      if (operation !== "link") return;
      made = true;
      writeFileSync(`${dest}.2`, "of the other process");
      throw systemError("EPERM", operation);
    };
    await expect(TRANSFERS[name](join(src, "sub", "run.sh"), `${dest}.2`, false)).rejects.toMatchObject({ code: "EEXIST" });
    expect(made).toBe(true);
    expect(readFileSync(`${dest}.2`, "utf8")).toBe("of the other process");
  });

  it("copies the content when the disk cannot keep a time", async () => {
    faults.before = (operation) => {
      if (operation === "lutimes") throw systemError("ENOTSUP", operation);
    };
    await TRANSFERS.copy(src, dest, false);
    expect(readFileSync(join(dest, "sub", "run.sh"), "utf8")).toBe("new run");
  });

  it("moves a folder that the system cannot rename: the delete starts after the whole copy has its name", async () => {
    const before = treeOf(src);
    let removed = false;
    faults.before = (operation, paths) => {
      if (operation === "rename" && paths[0] === src) throw systemError("EXDEV", operation);
      if (operation === "rm" && paths[0] === src) {
        removed = true;
        expect(treeOf(dest)).toEqual(before);
      }
    };
    await TRANSFERS.move(src, dest, false);
    expect(removed).toBe(true);
    expect(treeOf(dest)).toEqual(before);
    expect(existsSync(src)).toBe(false);
  });

  it("tells where an entry is when it can move it back to no name", async () => {
    makeTree(dest, "old");
    const old = treeOf(dest);
    let renames = 0;
    faults.before = (operation) => {
      // The first rename puts the old folder aside. The next two are the placing and the way back.
      if (operation === "rename" && ++renames > 1) throw systemError("EIO", operation);
    };
    const failure = await TRANSFERS.copy(src, dest, true).catch((error: NodeJS.ErrnoException) => error);
    const rest = (failure as NodeJS.ErrnoException).path!;
    expect(failure).toMatchObject({ code: "EIO", message: expect.stringContaining(rest) as unknown });
    expect(treeOf(rest)).toEqual(old);
  });
});

describe("the part of a failed fs.copy", () => {
  let src: string;
  let dest: string;

  beforeEach(() => {
    src = join(base, "one", "source");
    dest = join(base, "one", "result");
    makeTree(src, "new");
  });

  it("is in the error, with the first failure, when the call cannot remove it", async () => {
    faults.before = (operation) => {
      if (operation === "copyFile") throw systemError("ENOSPC", operation);
      if (operation === "rm") throw systemError("EIO", operation);
    };
    const failure = (await TRANSFERS.copy(src, dest, false).catch((error: unknown) => error)) as NodeJS.ErrnoException;
    expect(failure).toMatchObject({ code: "EIO", message: expect.stringContaining("ENOSPC") as unknown });
    expect(restsIn(join(base, "one"))).toEqual([failure.path]);
    expect(existsSync(dest)).toBe(false);
  });

  it("goes away at the second try when the system refuses the first delete", async () => {
    let refused = 0;
    faults.before = (operation) => {
      if (operation === "lutimes") throw systemError("EIO", operation);
      if (operation === "rm" && refused++ === 0) throw systemError("EPERM", operation);
    };
    await expect(TRANSFERS.copy(join(src, "real.txt"), dest, false)).rejects.toMatchObject({ code: "EIO" });
    expect(refused).toBe(2);
    expect(readdirSync(join(base, "one"))).toEqual(["source"]);
  });

  it("goes away, and the entry of another process stays, when that process fills the new folder at the last moment", async () => {
    faults.before = (operation, paths) => {
      if (operation !== "rename" || paths[1] !== dest) return;
      // Windows gets no empty folder before the rename
      mkdirSync(dest, { recursive: true });
      writeFileSync(join(dest, "other.txt"), "of the other process");
    };
    await expect(TRANSFERS.copy(src, dest, false)).rejects.toMatchObject({ code: "EEXIST" });
    expect(readdirSync(dest)).toEqual(["other.txt"]);
    expect(restsIn(join(base, "one"))).toEqual([]);
  });
});

describe("leadsToFolder", () => {
  it("is true for a folder and for a link to a folder, and false for a file and for no entry", async () => {
    const [folder, link, file] = ["folder", "link", "file"].map((name) => join(base, "one", name)) as [string, string, string];
    mkdirSync(folder);
    symlinkSync(folder, link, WINDOWS ? "junction" : "dir");
    writeFileSync(file, "a");
    expect(await Promise.all([folder, link, file, join(base, "nothing")].map(leadsToFolder))).toEqual([true, true, false, false]);
  });

  it("throws each other error of the system", async () => {
    faults.before = (operation) => {
      if (operation === "stat") throw systemError("EIO", operation);
    };
    await expect(leadsToFolder(base)).rejects.toMatchObject({ code: "EIO" });
  });
});

describe("isSameEntry", () => {
  it("is true for two hard links of a file, and false for two files and for a path with no entry", async () => {
    const [file, link, other] = ["file", "link", "other"].map((name) => join(base, "one", name)) as [string, string, string];
    writeFileSync(file, "a");
    linkSync(file, link);
    writeFileSync(other, "a");
    expect(await isSameEntry(file, link)).toBe(true);
    expect(await isSameEntry(file, other)).toBe(false);
    expect(await isSameEntry(file, join(base, "nothing"))).toBe(false);
    faults.before = (operation) => {
      if (operation === "lstat") throw systemError("EIO", operation);
    };
    await expect(isSameEntry(file, link)).rejects.toMatchObject({ code: "EIO" });
  });
});

describe("the options of fs.copy", () => {
  it("copies one file or one link without recursive, and refuses a folder", async () => {
    const src = join(base, "one", "source");
    makeTree(src, "new");
    const dest = join(base, "one", "result");
    await expect(copy({ src, dest, recursive: false, overwrite: false })).rejects.toMatchObject({ code: "EISDIR" });
    expect(existsSync(dest)).toBe(false);
    if (WINDOWS) return;
    const link = join(src, "sub", "current");
    await copy({ src: link, dest, recursive: false, overwrite: false });
    expect(treeOf(dest)).toEqual(treeOf(link));
  });

  it("refuses the copy of a file onto itself, also through a hard link", async () => {
    const path = join(base, "one", "a.txt");
    writeFileSync(path, "a");
    linkSync(path, join(base, "one", "b.txt"));
    await expect(TRANSFERS.copy(path, path, true)).rejects.toMatchObject({ code: "EINVAL" });
    await expect(TRANSFERS.copy(path, join(base, "one", "b.txt"), true)).rejects.toMatchObject({ code: "EINVAL" });
    // A move of a folder to its own name changes nothing
    makeTree(join(base, "one", "source"), "new");
    const before = treeOf(join(base, "one", "source"));
    await TRANSFERS.move(join(base, "one", "source"), join(base, "one", `source${sep}`), true);
    expect(treeOf(join(base, "one", "source"))).toEqual(before);
  });

  it.each(["copy", "move"] as const)("%s replaces an entry whose long file number is the same only after the rounding", async (name) => {
    for (const kind of ["file", "folder"]) {
      const [src, dest] = [join(base, "one", `${kind}-source`), join(base, "one", `${kind}-result`)] as const;
      if (kind === "folder") [src, dest].forEach((path) => makeTree(path, path === src ? "new" : "old"));
      else [src, dest].forEach((path) => writeFileSync(path, path === src ? "new" : "old"));
      // A number of Windows. As a JavaScript number, the two are equal
      faults.numberOf = (path) => 2n ** 60n + (path === src ? 1n : path === dest ? 2n : 3n);
      expect(Number(faults.numberOf(src))).toBe(Number(faults.numberOf(dest)));
      await TRANSFERS[name](src, dest, true);
      faults.numberOf = undefined;
      expect(readFileSync(kind === "folder" ? join(dest, "real.txt") : dest, "utf8")).toBe("new");
    }
  });

  it("removes the old name when a hard link moves onto another link of its file", async () => {
    const [from, to] = [join(base, "one", "a.txt"), join(base, "one", "b.txt")];
    writeFileSync(from, "a");
    linkSync(from, to);
    await TRANSFERS.move(from, to, true);
    expect(readdirSync(join(base, "one"))).toEqual(["b.txt"]);
    expect(readFileSync(to, "utf8")).toBe("a");
  });

  it("keeps a file with two hard links that moves to its own name, also through a second path of its folder", async () => {
    const path = join(base, "one", "a.txt");
    writeFileSync(path, "a");
    linkSync(path, join(base, "two", "b.txt"));
    await TRANSFERS.move(path, path, true);
    if (!WINDOWS) {
      symlinkSync(join(base, "one"), join(base, "one", "again"));
      await TRANSFERS.move(path, join(base, "one", "again", "a.txt"), true);
    }
    expect(readFileSync(path, "utf8")).toBe("a");
  });

  it("removes the folders that a failed copy made above its destination", async () => {
    faults.before = (operation) => {
      if (operation === "copyFile") throw systemError("ENOSPC", operation);
    };
    writeFileSync(join(base, "one", "a.txt"), "a");
    await expect(TRANSFERS.copy(join(base, "one", "a.txt"), join(base, "two", "x", "y", "a.txt"), false)).rejects.toMatchObject({ code: "ENOSPC" });
    expect(readdirSync(join(base, "two"))).toEqual([]);
    // A folder that the call cannot remove is in the error, with the first failure
    faults.before = (operation) => {
      if (operation === "copyFile") throw systemError("ENOSPC", operation);
      if (operation === "rmdir") throw systemError("EIO", operation);
    };
    const stays = join(base, "two", "x", "y");
    await expect(TRANSFERS.copy(join(base, "one", "a.txt"), join(stays, "a.txt"), false)).rejects.toMatchObject({
      code: "EIO",
      path: stays,
      message: expect.stringContaining("ENOSPC") as unknown,
    });
  });

  it("keeps the source at its name until the copy has its name", async () => {
    const src = join(base, "one", "source");
    makeTree(src, "new");
    const before = treeOf(src);
    const dest = join(base, "two", "result");
    faults.before = () => {
      // At each moment, one of the two names has the whole tree
      if (existsSync(src)) expect(treeOf(src)).toEqual(before);
      else expect(treeOf(dest)).toEqual(before);
    };
    await TRANSFERS.move(src, dest, false);
    expect(existsSync(src)).toBe(false);
  });

  it.skipIf(WINDOWS)("refuses a device as the destination, and does not replace the device", async () => {
    const path = join(base, "one", "a.txt");
    writeFileSync(path, "a");
    for (const name of ["copy", "move"] as const) {
      await expect(TRANSFERS[name](path, "/dev/null", true)).rejects.toMatchObject({ code: "ERR_FS_NOT_A_FILE" });
    }
    // A link to the device is a link: the file replaces it
    symlinkSync("/dev/null", join(base, "one", "null"));
    await TRANSFERS.copy(path, join(base, "one", "null"), true);
    expect(readFileSync(join(base, "one", "null"), "utf8")).toBe("a");
    expect(lstatSync("/dev/null").isCharacterDevice()).toBe(true);
  });
});
