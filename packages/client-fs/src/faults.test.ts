/**
 * The edges of the file procedures: a byte order mark, a broken JSON file, a link at the end of a path,
 * two calls at the same time, and the path in an error.
 */

import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { chmodSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { isMainThread } from "node:worker_threads";
import { createRegistry, InvocationError, invokePath, outputItems, outputValue, type ProcedureRegistry } from "@procedures/client";
import { confineFsProcedures, createFsModule, fsModule } from "./module.js";
import { rm } from "./procedures/fs/rm.js";
import { isOtherShare, isOutsideRoot, OUTSIDE_ROOT, type ResolvedRoot } from "./root.js";
import type { FsWatchOutput, MkdirOutput, ReadJsonOutput, RmOutput } from "./types.js";

const WINDOWS = process.platform === "win32";
/** True for a process that no mode bits stop. */
const SUPERUSER = process.getuid?.() === 0;

let base: string;
let root: string;
let outside: string;
let rooted: ProcedureRegistry;
const plain: ProcedureRegistry = createRegistry(fsModule);

beforeEach(() => {
  base = mkdtempSync(join(tmpdir(), "client-fs-faults-"));
  root = join(base, "root");
  outside = join(base, "outside");
  mkdirSync(join(root, "sub"), { recursive: true });
  mkdirSync(outside);
  writeFileSync(join(outside, "secret.txt"), "secret");
  rooted = createRegistry(createFsModule({ root }));
});

afterEach(() => {
  rmSync(base, { recursive: true, force: true });
});

/** A link to a folder: a junction on Windows, a symlink elsewhere. */
function linkFolder(target: string, path: string): void {
  symlinkSync(target, path, WINDOWS ? "junction" : "dir");
}

async function call<T>(key: string, input: unknown, registry: ProcedureRegistry = plain): Promise<T> {
  const path = key.split(".");
  return outputValue(await invokePath<T>(path, input, { registry }), path);
}

/** The error of a call that fails. */
async function failure(key: string, input: unknown, registry: ProcedureRegistry = plain): Promise<Error & Record<string, unknown>> {
  return call(key, input, registry).then(
    () => expect.fail(`${key} gave a result`),
    (error: unknown) => error as Error & Record<string, unknown>,
  );
}

describe("fs.read.json", () => {
  it("reads a file that starts with a byte order mark, and removes only one", async () => {
    const path = join(root, "bom.json");
    writeFileSync(path, '\uFEFF{"a":1}');
    expect((await call<ReadJsonOutput>("fs.read.json", { path })).data).toEqual({ a: 1 });
    writeFileSync(path, "\uFEFF\uFEFF{}");
    expect(await failure("fs.read.json", { path })).toMatchObject({ code: "ERR_FS_INVALID_JSON" });
  });

  it("names the file and the position of a fault, and shows no content", async () => {
    const path = join(root, "broken.json");
    writeFileSync(path, '{"token":"hunter2" "b":1}');
    const error = await failure("fs.read.json", { path });
    expect(error).toBeInstanceOf(SyntaxError);
    expect(error).toMatchObject({ code: "ERR_FS_INVALID_JSON", path, position: 19 });
    expect(error.message).toContain(JSON.stringify(path));
    writeFileSync(path, "hunter2");
    const word = await failure("fs.read.json", { path });
    expect(word).toMatchObject({ code: "ERR_FS_INVALID_JSON", path });
    writeFileSync(path, "x at position 4821");
    const quoted = await failure("fs.read.json", { path });
    expect(quoted).toMatchObject({ code: "ERR_FS_INVALID_JSON", path });
    expect(quoted).not.toHaveProperty("position");
    expect(quoted.message).not.toContain("4821");
    for (const shown of [error, word]) expect(`${shown.message} ${String(shown.stack)} ${String(shown.cause)}`).not.toContain("hunter2");
  });
});

describe("fs.mkdir", () => {
  it.each([true, false])("gives created: true to one of the calls that run together, with recursive: %s", async (recursive) => {
    for (let round = 0; round < 20; round++) {
      const path = recursive ? join(root, `new${round}`, "a", "b") : join(root, `new${round}`);
      const results = await Promise.all(Array.from({ length: 4 }, () => call<MkdirOutput>("fs.mkdir", { path, recursive })));
      expect(results.filter((result) => result.created)).toHaveLength(1);
    }
  });

  it.each(["build/.", "build/x/.."])("gives created: true for the new folder %s", async (name) => {
    const path = `${root}/${name}`;
    expect(await call<MkdirOutput>("fs.mkdir", { path, recursive: true })).toEqual({ path, created: true });
    expect(await call<MkdirOutput>("fs.mkdir", { path, recursive: true })).toEqual({ path, created: false });
  });
});

describe("fs.rm with no root", () => {
  // A worker thread has no `chdir`, and the mutation lane starts the tests in one. A false `cwd` is no answer here:
  // a fault then removes the real working folder.
  it.skipIf(!isMainThread).each([true, false])("removes nothing for an empty path, with force: %s", async (force) => {
    const before = process.cwd();
    process.chdir(root);
    try {
      // The working folder of the process is the temporary folder, so a fault removes only that one
      expect(process.cwd()).toMatch(/client-fs-faults-/);
      const removal = call<RmOutput>("fs.rm", { path: "", recursive: true, force });
      if (force) expect(await removal).toEqual({ path: "", removed: false });
      else await expect(removal).rejects.toThrow("ENOENT");
      expect(await rm({ path: "", recursive: true, force: true })).toEqual({ path: "", removed: false });
    } finally {
      process.chdir(before);
    }
    expect(existsSync(join(root, "sub"))).toBe(true);
  });

  it.skipIf(WINDOWS)("removes the entry that the system finds behind a link and two dots", async () => {
    mkdirSync(join(outside, "target"));
    mkdirSync(join(outside, "old"));
    mkdirSync(join(root, "old"));
    linkFolder(join(outside, "target"), join(root, "link"));
    await call<RmOutput>("fs.rm", { path: `${root}/link/../old`, recursive: true });
    expect(existsSync(join(outside, "old"))).toBe(false);
    expect(existsSync(join(root, "old"))).toBe(true);
  });
});

describe("fs.rm of a path with a slash at its end", () => {
  it.skipIf(WINDOWS)("keeps a file with no root, because the path names a folder", async () => {
    const file = join(root, "notes");
    writeFileSync(file, "kept");
    for (const end of ["/", "//", "/.", "/./"]) {
      await expect(call<RmOutput>("fs.rm", { path: `${file}${end}`, recursive: true, force: true }), end).rejects.toThrow("ENOTDIR");
    }
    expect(readFileSync(file, "utf8")).toBe("kept");
  });

  it.skipIf(WINDOWS).each(["plain", "rooted"] as const)("removes a folder, and nothing for a missing path: %s", async (kind) => {
    const registry = kind === "plain" ? plain : rooted;
    expect(await call<RmOutput>("fs.rm", { path: `${root}/absent/`, recursive: true, force: true }, registry)).toMatchObject({ removed: false });
    // With a root, the path of the output is the absolute path of the entry
    const path = kind === "plain" ? `${root}/sub/` : join(root, "sub");
    expect(await call<RmOutput>("fs.rm", { path: `${root}/sub/`, recursive: true }, registry)).toEqual({ path, removed: true });
  });

  it.each(["notes/x/..", "sub/notes.txt/..", "sub/absent/.."])("reads two dots as text under a root: %s", async (path) => {
    writeFileSync(join(root, "notes"), "");
    writeFileSync(join(root, "sub", "notes.txt"), "");
    const removed = join(root, path.split("/")[0]!);
    expect(await call<RmOutput>("fs.rm", { path, recursive: true }, rooted)).toEqual({ path: removed, removed: true });
    expect(existsSync(removed)).toBe(false);
  });

  it.skipIf(WINDOWS).each(["plain", "rooted"] as const)("removes a file whose name ends with a backslash: %s", async (kind) => {
    const path = join(root, "odd\\");
    writeFileSync(path, "");
    expect(await call<RmOutput>("fs.rm", { path }, kind === "plain" ? plain : rooted)).toMatchObject({ removed: true });
  });
});

describe("fs.rm of a link", () => {
  it.each(["plain", "rooted"] as const)("removes a link whose path has a slash at its end, and keeps its target: %s", async (kind) => {
    linkFolder(join(root, "sub"), join(root, "alias"));
    writeFileSync(join(root, "sub", "kept.txt"), "kept");
    const path = `${join(root, "alias")}/`;
    expect(await call<RmOutput>("fs.rm", { path, recursive: true, force: true }, kind === "plain" ? plain : rooted)).toMatchObject({ removed: true });
    expect(lstatSync(join(root, "alias"), { throwIfNoEntry: false })).toBeUndefined();
    expect(readdirSync(join(root, "sub"))).toEqual(["kept.txt"]);
  });

  it("removes a link of the root that leads out of the root, and keeps its target", async () => {
    linkFolder(outside, join(root, "door"));
    linkFolder(join(outside, "gone"), join(root, "dangling"));
    for (const path of ["door", "dangling"]) {
      expect(await call<RmOutput>("fs.rm", { path, recursive: true }, rooted)).toMatchObject({ removed: true });
      expect(lstatSync(join(root, path), { throwIfNoEntry: false })).toBeUndefined();
    }
    expect(readFileSync(join(outside, "secret.txt"), "utf8")).toBe("secret");
  });

  it("refuses an entry behind such a link, a link outside the root, and the root", async () => {
    linkFolder(outside, join(root, "door"));
    linkFolder(root, join(outside, "back"));
    linkFolder(root, join(base, "alias"));
    for (const path of ["door/secret.txt", "door/back", join(outside, "back"), join(base, "alias"), ".", "door/..", "../outside/secret.txt"]) {
      const error = await failure("fs.rm", { path, recursive: true, force: true }, rooted);
      expect(error, path).toMatchObject({ code: "FORBIDDEN", reason: OUTSIDE_ROOT });
      // The error names the path of the call, and not its folder
      expect(error.message).toContain(JSON.stringify(path));
    }
    expect(existsSync(join(outside, "secret.txt"))).toBe(true);
    expect(existsSync(join(outside, "back"))).toBe(true);
  });
});

describe("fs.watch under a root", () => {
  it.skipIf(WINDOWS)("gives a new link that leads out of the root, when it does not watch the subfolders", async () => {
    const controller = new AbortController();
    const stream = await invokePath<FsWatchOutput>(["fs", "watch"], { path: ".", recursive: false }, { registry: rooted, signal: controller.signal });
    const end = setTimeout(() => controller.abort(), 5000);
    let step = 0;
    const writer = setInterval(() => linkFolder(outside, join(root, `door${(step += 1)}`)), 50);
    let first: string | null | undefined;
    try {
      for await (const change of outputItems<FsWatchOutput>(stream)) {
        first = change.filename;
        break;
      }
    } finally {
      clearInterval(writer);
      clearTimeout(end);
      controller.abort();
    }
    expect(first).toMatch(/^door\d+$/);
  });

  it.skipIf(WINDOWS)("gives no change of a place outside the root that a link leads to", async () => {
    linkFolder(outside, join(root, "door"));
    symlinkSync(join(outside, "secret.txt"), join(root, "secret-link"));
    const controller = new AbortController();
    const stream = await invokePath<FsWatchOutput>(["fs", "watch"], { path: ".", recursive: true }, { registry: rooted, signal: controller.signal });
    const names: Array<string | null> = [];
    const end = setTimeout(() => controller.abort(), 10_000);
    let step = 0;
    const writer = setInterval(() => {
      step += 1;
      writeFileSync(join(outside, `planted${step}.txt`), "x");
      writeFileSync(join(outside, "secret.txt"), `changed ${step}`);
      // The changes outside come first, so the stream has them before this one
      if (step > 5) writeFileSync(join(root, "sub", `inside${step}.txt`), "x");
    }, 50);
    try {
      for await (const change of outputItems<FsWatchOutput>(stream)) {
        names.push(change.filename);
        if (names.filter((name) => name?.includes("inside")).length >= 3) break;
      }
    } finally {
      clearInterval(writer);
      clearTimeout(end);
      controller.abort();
    }
    expect(names.some((name) => name?.includes("inside"))).toBe(true);
    expect(names.filter((name) => name?.startsWith("door") || name === "secret-link")).toEqual([]);
  });
});

describe("the errors of a call", () => {
  it("name the path of the call for a folder that is read as a file", async () => {
    for (const key of ["fs.read", "fs.read.json", "fs.hash"]) {
      const error = await failure(key, { path: root });
      expect(error, key).toMatchObject({ code: "EISDIR", path: root });
      expect(error.message, key).toContain(root);
    }
  });

  it("name the path of the call for a file over the limit", async () => {
    writeFileSync(join(root, "big.txt"), "12345");
    expect(await failure("fs.read", { path: join(root, "big.txt"), maxBytes: 2 })).toMatchObject({ code: "ERR_FS_FILE_TOO_LARGE", path: join(root, "big.txt") });
    expect(await failure("fs.hash", { path: join(root, "big.txt"), maxBytes: 2 })).toMatchObject({ code: "ERR_FS_FILE_TOO_LARGE", path: join(root, "big.txt") });
  });

  it.skipIf(WINDOWS || SUPERUSER)("name the file of fs.write.json, and not its temporary file", async () => {
    const path = join(root, "sub", "data.json");
    chmodSync(join(root, "sub"), 0o500);
    try {
      const error = await failure("fs.write.json", { path, value: 1 });
      expect(error).toMatchObject({ code: "EACCES", path });
      expect(error.message).toContain(path);
      expect(error.message).not.toContain(".tmp");
    } finally {
      chmodSync(join(root, "sub"), 0o700);
    }
  });

  it.skipIf(WINDOWS || SUPERUSER)("tell that a root has no access, and not that it does not exist", () => {
    const hidden = join(base, "hidden");
    mkdirSync(join(hidden, "root"), { recursive: true });
    chmodSync(hidden, 0o000);
    try {
      let error: (Error & { cause?: unknown }) | undefined;
      try {
        confineFsProcedures(createRegistry(fsModule), join(hidden, "root"));
      } catch (thrown) {
        error = thrown as Error;
      }
      expect(error?.message).toContain("EACCES");
      expect(error?.message).not.toContain("does not exist");
      expect(error?.cause).toMatchObject({ code: "EACCES" });
    } finally {
      chmodSync(hidden, 0o700);
    }
    expect(() => confineFsProcedures(createRegistry(fsModule), join(base, "missing"))).toThrow(/does not exist/);
  });
});

describe("isOutsideRoot", () => {
  it("knows the error of a second copy of the client package by its code and reason", () => {
    expect(isOutsideRoot(new InvocationError("FORBIDDEN", "no", ["fs", "read"], OUTSIDE_ROOT))).toBe(true);
    expect(isOutsideRoot(Object.assign(new Error("no"), { code: "FORBIDDEN", reason: OUTSIDE_ROOT }))).toBe(true);
    for (const other of [undefined, null, "FORBIDDEN", new Error("no"), { code: "FORBIDDEN" }, { code: "NOT_FOUND", reason: OUTSIDE_ROOT }]) {
      expect(isOutsideRoot(other)).toBe(false);
    }
  });
});

describe("the long form of a Windows path", () => {
  const drive: ResolvedRoot = { folder: "C:\\work", real: "C:\\work" };
  const share: ResolvedRoot = { folder: "\\\\host\\share\\work", real: "\\\\host\\share\\work" };

  it.each([
    [drive, "\\\\?\\C:\\work\\a.txt", false],
    [drive, "//?/c:/work/a.txt", false],
    [drive, "\\\\?\\UNC\\host\\share\\a.txt", true],
    [drive, "\\\\.\\C:", true],
    [drive, "\\\\.\\pipe\\name", true],
    [{ folder: "\\\\?\\C:\\work", real: "C:\\work" }, "C:\\work\\a.txt", false],
    [share, "\\\\?\\UNC\\HOST\\share\\work\\a.txt", false],
    [share, "\\\\?\\UNC\\other\\share\\a.txt", true],
  ] as const)("of the root %j: %s is on another share: %s", (from, path, other) => {
    expect(isOtherShare(from, path, "win32")).toBe(other);
  });
});
