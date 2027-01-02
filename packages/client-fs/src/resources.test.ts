/**
 * What a procedure leaves behind: no open file, no watcher, and the old file for a reader of an atomic write.
 * Also the values that a wrong read gives: the size of a file of more than one part, and the times and the mode.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createHash, randomBytes } from "node:crypto";
import { chmodSync, closeSync, mkdirSync, mkdtempSync, openSync, readdirSync, readFileSync, readlinkSync, realpathSync, rmSync, statSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fsHash, fsWatch, fsWriteJson, read, readJson, stat } from "./index.js";
import { openWatch } from "./procedures/fs/watch.js";

const WINDOWS = process.platform === "win32";

let folder: string;
beforeEach(() => {
  folder = realpathSync(mkdtempSync(join(tmpdir(), "client-fs-resources-")));
});
afterEach(() => {
  rmSync(folder, { recursive: true, force: true });
});

/** The count of the open descriptors of this process that lead to a file. */
function descriptorsOf(path: string): number {
  return readdirSync("/proc/self/fd").filter((fd) => {
    try {
      return readlinkSync(join("/proc/self/fd", fd)) === path;
    } catch {
      // The descriptor of this list is closed
      return false;
    }
  }).length;
}

/** The count of the watchers of this process. */
const watchers = (): number => process.getActiveResourcesInfo().filter((name) => name === "FSEventWrap").length;

describe.skipIf(process.platform !== "linux")("the open files of the process", () => {
  it("has the file of a read only during the read, also when the read fails", async () => {
    const path = join(folder, "a.json");
    writeFileSync(path, '{"a":1');
    const open = openSync(path, "r");
    expect(descriptorsOf(path)).toBe(1);
    closeSync(open);
    await read({ path });
    await fsHash({ path });
    await expect(read({ path, maxBytes: 1 })).rejects.toMatchObject({ code: "ERR_FS_FILE_TOO_LARGE" });
    await expect(readJson({ path })).rejects.toMatchObject({ code: "ERR_FS_INVALID_JSON" });
    expect(descriptorsOf(path)).toBe(0);
  });
});

describe("the watcher of fs.watch", () => {
  it("is closed when the reader stops, and when the signal stops", async () => {
    const before = watchers();
    for (const end of ["reader", "signal"] as const) {
      const controller = new AbortController();
      const changes = await openWatch({ path: folder }, controller.signal);
      expect(watchers()).toBeGreaterThan(before);
      writeFileSync(join(folder, `${end}.txt`), "");
      expect((await changes.next()).done).toBe(false);
      if (end === "reader") await changes.return(undefined);
      else controller.abort();
      await vi.waitFor(() => expect(watchers()).toBe(before));
    }
  });

  it("does not open for a signal that stopped before the call", async () => {
    const before = watchers();
    // A watcher of this path is an error, so an item or an error here is a start of the watcher
    const changes = fsWatch({ path: join(folder, "missing") }, AbortSignal.abort());
    expect(await changes.next()).toEqual({ done: true, value: undefined });
    expect(watchers()).toBe(before);
  });

  it("gives a change in a subfolder with recursive", async () => {
    mkdirSync(join(folder, "sub"));
    const controller = new AbortController();
    const changes = await openWatch({ path: folder, recursive: true }, controller.signal);
    writeFileSync(join(folder, "sub", "deep.txt"), "");
    for await (const { filename } of changes) if (filename === join("sub", "deep.txt")) controller.abort();
    expect(controller.signal.aborted).toBe(true);
  });
});

describe("the write of fs.write.json", () => {
  it.skipIf(WINDOWS)("puts a new file at the path, so a reader of the old file keeps the whole old content", async () => {
    const path = join(folder, "data.json");
    writeFileSync(path, "the old content");
    const { ino } = statSync(path);
    const reader = openSync(path, "r");
    try {
      await fsWriteJson({ path, value: "x" });
      expect(readFileSync(reader, "utf8")).toBe("the old content");
    } finally {
      closeSync(reader);
    }
    expect(statSync(path).ino).not.toBe(ino);
    expect(readFileSync(path, "utf8")).toBe('"x"\n');
  });
});

describe("the values of a file", () => {
  it("gives the hash and the size of a file of more than one part", async () => {
    const path = join(folder, "large.bin");
    const bytes = randomBytes(600 * 1024);
    writeFileSync(path, bytes);
    expect(await fsHash({ path })).toEqual({ path, algorithm: "sha256", size: bytes.length, hash: createHash("sha256").update(bytes).digest("hex") });
  });

  it.skipIf(WINDOWS)("gives the mode, and the time of the last status change as ctime", async () => {
    const path = join(folder, "a.txt");
    writeFileSync(path, "a");
    chmodSync(path, 0o640);
    utimesSync(path, new Date("2001-01-01T00:00:00.000Z"), new Date("2002-02-02T00:00:00.000Z"));
    const output = await stat({ path });
    expect(output.mode & 0o777).toBe(0o640);
    expect(output).toMatchObject({ atime: "2001-01-01T00:00:00.000Z", mtime: "2002-02-02T00:00:00.000Z", ctime: statSync(path).ctime.toISOString() });
    // A change of the mode changes only the ctime, and not the time of the birth of the file
    await vi.waitFor(() => {
      chmodSync(path, 0o600);
      expect(statSync(path).ctime.toISOString()).not.toBe(statSync(path).birthtime.toISOString());
    });
    expect((await stat({ path })).ctime).toBe(statSync(path).ctime.toISOString());
  });
});
