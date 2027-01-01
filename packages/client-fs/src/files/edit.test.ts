/**
 * editFile (roadmap O51): no lost update of parallel edits, parallel edits of two paths, no write
 * for the same text, and a missing file.
 */

import { AsyncLocalStorage } from "node:async_hooks";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mkdir, mkdtemp, readFile, readdir, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setImmediate as tick } from "node:timers/promises";
import { WINDOWS_RENAME_RETRY_MS } from "@mark1russell7/files/atomic";
import { sharedState } from "../shared-state.js";
import { editFile } from "./edit.js";
import { KeyedLock } from "./lock.js";

/**
 * The limit of a test of edits in a row. On Windows, each rename can wait `WINDOWS_RENAME_RETRY_MS` for a scan of the file
 * that the edit before it wrote. A Windows runner of the nightly run took over 5.2 s for 20 edits, and 0.45 s in the next job.
 */
const limitOf = (edits: number): number => edits * WINDOWS_RENAME_RETRY_MS + 5000;

let folder: string;
beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), "fs-edit-"));
});
afterEach(async () => {
  await rm(folder, { recursive: true, force: true });
});

describe("editFile", () => {
  it("serializes parallel edits of one path: 20 increments give 20", { timeout: limitOf(20) }, async () => {
    const path = join(folder, "count.txt");
    await writeFile(path, "0");
    const edits = Array.from({ length: 20 }, () =>
      editFile(path, async (current) => {
        // A wait between the read and the write: without the lock, the edits lose updates
        await tick();
        return String(Number(current) + 1);
      }),
    );
    await Promise.all(edits);
    expect(await readFile(path, "utf8")).toBe("20");
    expect(await readdir(folder)).toEqual(["count.txt"]);
  });

  it("serializes two spellings of one path", { timeout: limitOf(10) }, async () => {
    await mkdir(join(folder, "sub"));
    const path = join(folder, "sub", "count.txt");
    const other = join(folder, "sub", "..", "sub", ".", process.platform === "win32" ? "COUNT.TXT" : "count.txt");
    await writeFile(path, "0");
    const increment = async (current: string | undefined): Promise<string> => {
      await tick();
      return String(Number(current) + 1);
    };
    await Promise.all(Array.from({ length: 10 }, (_, n) => editFile(n % 2 === 0 ? path : other, increment)));
    expect(await readFile(path, "utf8")).toBe("10");
  });

  it.each([
    ["win32", "COUNT.TXT", 1],
    ["darwin", "COUNT.TXT", 1],
    ["darwin", "cou\u0301nt.txt", 1],
    ["linux", "COUNT.TXT", 2],
  ] as const)("knows on %s that %j is a second spelling or a second file", async (platform, other, locks) => {
    const host = Object.getOwnPropertyDescriptor(process, "platform")!;
    const acquire = vi.spyOn(KeyedLock.prototype, "acquire");
    Object.defineProperty(process, "platform", { ...host, value: platform });
    try {
      const path = join(folder, other.includes("\u0301") ? "co\u00FAnt.txt" : "count.txt");
      await Promise.all([path, join(folder, other)].map((name) => editFile(name, () => undefined)));
      expect(acquire).toHaveBeenCalledTimes(2);
      expect(new Set(acquire.mock.calls.map(([key]) => key)).size).toBe(locks);
    } finally {
      acquire.mockRestore();
      Object.defineProperty(process, "platform", host);
    }
  });

  it("writes the initial text of a missing file, and not the same text of a file", async () => {
    const path = join(folder, "new.txt");
    const same = (text: string): string => text;
    expect(await editFile(path, same, { initial: "start" })).toEqual({ changed: true, content: "start" });
    expect(await readFile(path, "utf8")).toBe("start");
    expect(await editFile(path, same, { initial: "start" })).toEqual({ changed: false, content: "start" });
  });

  it("runs the edits of two paths in parallel", async () => {
    let enterB = (): void => undefined;
    const bEntered = new Promise<void>((resolve) => {
      enterB = resolve;
    });
    // The edit of a waits for the edit of b. With one lock for all paths, this test does not end.
    const a = editFile(join(folder, "a.txt"), async () => {
      await bEntered;
      return "a";
    });
    const b = editFile(join(folder, "b.txt"), () => {
      enterB();
      return "b";
    });
    await Promise.all([a, b]);
    expect(await readFile(join(folder, "a.txt"), "utf8")).toBe("a");
  });

  it("does not write the same text", async () => {
    const path = join(folder, "same.txt");
    await writeFile(path, "same");
    const before = await stat(path);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(await editFile(path, (current) => current)).toEqual({ changed: false, content: "same" });
    const after = await stat(path);
    // A write replaces the file: a new inode and a new time
    expect(after.ino).toBe(before.ino);
    expect(after.mtimeMs).toBe(before.mtimeMs);
  });

  it("gives undefined or initial for a missing file, and writes nothing for undefined", async () => {
    const path = join(folder, "new.json");
    let seen: string | undefined = "not called";
    expect(
      await editFile(path, (current) => {
        seen = current;
        return undefined;
      }),
    ).toEqual({ changed: false, content: undefined });
    expect(seen).toBeUndefined();
    await expect(stat(path)).rejects.toMatchObject({ code: "ENOENT" });

    const result = await editFile(path, (current) => `${current.slice(0, -1)}"a":1}`, { initial: "{}" });
    expect(result).toEqual({ changed: true, content: '{"a":1}' });
    expect(await readFile(path, "utf8")).toBe('{"a":1}');
  });

  it("writes initial when the transform keeps it for a missing file", async () => {
    const path = join(folder, "made.txt");
    expect(await editFile(path, (current) => current, { initial: "start" })).toEqual({ changed: true, content: "start" });
    expect(await readFile(path, "utf8")).toBe("start");
  });

  it("lets the next edit run after a failed transform", async () => {
    const path = join(folder, "env");
    await writeFile(path, "A=1\n");
    const failed = editFile(path, () => {
      throw new Error("no");
    });
    const next = editFile(path, (current) => `${current}B=2\n`);
    await expect(failed).rejects.toThrow("no");
    await next;
    expect(await readFile(path, "utf8")).toBe("A=1\nB=2\n");
  });

  it("ignores the case of the letters of a path on Windows", async () => {
    const original = Object.getOwnPropertyDescriptor(process, "platform")!;
    Object.defineProperty(process, "platform", { ...original, value: "win32" });
    try {
      let inside = 0;
      let overlap = false;
      const edit = (name: string) =>
        editFile(join(folder, name), async () => {
          overlap ||= inside > 0;
          inside++;
          await tick();
          inside--;
          return name;
        });
      // On a file system that is not case-sensitive, the two names are one file. The lock is one key.
      await Promise.all([edit("Case.txt"), edit("CASE.TXT"), edit("case.txt")]);
      expect(overlap).toBe(false);
    } finally {
      Object.defineProperty(process, "platform", original);
    }
  });

  it("reads and writes with options.encoding", async () => {
    const path = join(folder, "latin1.txt");
    await writeFile(path, Buffer.from([0x63, 0x61, 0x66, 0xe9]));
    expect(await editFile(path, (current) => `${current}!`, { encoding: "latin1" })).toEqual({ changed: true, content: "café!" });
    expect([...(await readFile(path))]).toEqual([0x63, 0x61, 0x66, 0xe9, 0x21]);
  });

  it("fails the write for a folder that does not exist", async () => {
    let called = false;
    await expect(
      editFile(join(folder, "missing", "file.txt"), (current) => {
        called = current === undefined;
        return "x";
      }),
    ).rejects.toMatchObject({ code: "ENOENT" });
    expect(called).toBe(true);
  });

  it("throws a read error other than a missing file", async () => {
    // A folder at the path: the read fails with EISDIR, not ENOENT
    await mkdir(join(folder, "dir"));
    await expect(editFile(join(folder, "dir"), () => "x")).rejects.toMatchObject({ code: "EISDIR" });
  });

  it("gives the option tempName to the write", async () => {
    const path = join(folder, ".env");
    await writeFile(path, "A=1\n");
    // A file at the name of the temporary file stops the write, so the write used the name
    await writeFile(join(folder, ".env.next"), "other");
    await expect(editFile(path, (text) => `${text}B=2\n`, { tempName: () => ".env.next" })).rejects.toMatchObject({ code: "EEXIST" });
    expect(await readFile(path, "utf8")).toBe("A=1\n");
    expect(await editFile(path, (text) => `${text}B=2\n`, { tempName: () => ".env.edit" })).toEqual({ changed: true, content: "A=1\nB=2\n" });
    expect((await readdir(folder)).sort()).toEqual([".env", ".env.next"]);
  });
});

describe("an edit in the transform of an edit", () => {
  it("is an error for the same path, and it works for another path", async () => {
    const path = join(folder, "a.txt");
    const other = join(folder, "b.txt");
    const nested = { code: "ERR_FS_NESTED_EDIT", path };
    await expect(editFile(path, async () => (await editFile(path, () => "inner")).content, { initial: "" })).rejects.toMatchObject(nested);
    await editFile(path, async () => {
      // The path of the outer edit is in the chain of the third edit too
      await editFile(other, async () => {
        await expect(editFile(path, () => "inner")).rejects.toMatchObject(nested);
        return "other";
      });
      return "outer";
    });
    expect(await readFile(path, "utf8")).toBe("outer");
    expect(await readFile(other, "utf8")).toBe("other");
  });

  it.each(["outer", undefined])("is an error for an edit that the transform does not wait for, also when the outer edit gives %s", async (outer) => {
    const path = join(folder, "a.txt");
    await writeFile(path, "outer");
    let inner: Promise<unknown> = Promise.resolve();
    await editFile(path, () => {
      inner = editFile(path, () => "inner").catch((error: unknown) => error);
      return outer;
    });
    expect(await inner).toMatchObject({ code: "ERR_FS_NESTED_EDIT", path });
    await editFile(path, (text) => `${text} and later`);
    expect(await readFile(path, "utf8")).toBe("outer and later");
  });

  it("is an error for an edit that starts in the then() of the result of the transform", async () => {
    const path = join(folder, "a.txt");
    const signal = AbortSignal.timeout(2000);
    const lazy: PromiseLike<string> = {
      then: (done, failed) => editFile(path, () => "inner", { signal }).then(() => "outer").then(done, failed),
    };
    await expect(editFile(path, () => lazy)).rejects.toMatchObject({ code: "ERR_FS_NESTED_EDIT", path });
  });

  it("keeps no ended edit when each transform leaves the next edit behind", async () => {
    const path = join(folder, "a.txt");
    const counts: (number | undefined)[] = [];
    const next = async (left: number): Promise<void> => {
      const end = Promise.withResolvers<void>();
      let later: Promise<void> | undefined;
      await editFile(path, () => {
        counts.push(sharedState("edits", () => new AsyncLocalStorage()).getStore()?.length);
        if (left > 0) later = end.promise.then(() => next(left - 1));
        return String(left);
      });
      end.resolve();
      await later;
    };
    await next(3);
    expect(counts).toEqual([1, 1, 1, 1]);
  });

  it("works for the same path after the end of the outer edit", async () => {
    const path = join(folder, "a.txt");
    let later: Promise<unknown> | undefined;
    let start!: () => void;
    const ended = new Promise<void>((resolve) => (start = resolve));
    await editFile(path, () => {
      later = ended.then(() => editFile(path, (text) => `${text} later`, { initial: "" }));
      return "first";
    });
    start();
    await later;
    expect(await readFile(path, "utf8")).toBe("first later");
  });
});
