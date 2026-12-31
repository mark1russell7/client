/**
 * The file procedures on a path that is not a plain file or folder: a pipe, a socket, a device, and
 * a path below a file. The open of a pipe waits for its other side, so each open is refused at once.
 */

import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
import { closeSync, constants, lstatSync, mkdtempSync, openSync, readFileSync, readlinkSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { createServer, type Server } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { rootedHandlers, type FsHandlers } from "./handlers.js";
import { copy } from "./procedures/fs/copy.js";
import { fsHash } from "./procedures/fs/hash.js";
import { readJson } from "./procedures/fs/json.js";
import { mkdir } from "./procedures/fs/mkdir.js";
import { NOT_A_FILE } from "./procedures/fs/open-file.js";
import { read } from "./procedures/fs/read.js";
import { stat } from "./procedures/fs/stat.js";
import { write } from "./procedures/fs/write.js";

/** Windows has no `/dev/null`, and it gives `ENOENT` for a path below a file. */
const WINDOWS = process.platform === "win32";

let folder: string;
beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), "fs-special-"));
});
afterEach(() => {
  rmSync(folder, { recursive: true, force: true });
});

describe.skipIf(WINDOWS)("a path that is not a plain file or folder", () => {
  it("fs.stat gives the type `other` for a device", async () => {
    expect(await stat({ path: "/dev/null" })).toMatchObject({ path: "/dev/null", type: "other" });
  });

  it("fs.mkdir gives the error of a path below a file, and does not change the file", async () => {
    const file = join(folder, "file.txt");
    writeFileSync(file, "text");
    await expect(mkdir({ path: join(file, "below"), recursive: true })).rejects.toMatchObject({ code: "ENOTDIR" });
    expect(readFileSync(file, "utf8")).toBe("text");
  });
});

/** The handlers with no root that open a file. */
const PLAIN = { read, readJson, hash: fsHash, copy, write };

describe.skipIf(WINDOWS)("a pipe, a socket and a device", () => {
  let server: Server;
  let rooted: FsHandlers;

  beforeEach(async () => {
    execFileSync("mkfifo", [join(folder, "pipe")]);
    symlinkSync("pipe", join(folder, "link"));
    writeFileSync(join(folder, "file.txt"), "text");
    server = createServer();
    await new Promise<void>((resolve) => server.listen(join(folder, "socket"), resolve));
    rooted = rootedHandlers(folder);
  });

  afterEach(async () => {
    // After a failure, the opens of the pipe wait. This open is their other side, so they end.
    closeSync(openSync(join(folder, "pipe"), constants.O_RDWR | constants.O_NONBLOCK));
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  describe.each(["without a root", "with a root"])("%s", (kind) => {
    const handlers = (): Pick<FsHandlers, keyof typeof PLAIN> => (kind === "with a root" ? rooted : PLAIN);

    it.each(["pipe", "link", "socket"])("refuses the read of a %s at once", async (name) => {
      const path = join(folder, name);
      const { read: readOne, readJson: readOneJson, hash, copy: copyOne } = handlers();
      const refused = { code: NOT_A_FILE };
      await expect(readOne({ path, encoding: "utf8" })).rejects.toMatchObject(refused);
      await expect(readOneJson({ path })).rejects.toMatchObject(refused);
      await expect(hash({ path })).rejects.toMatchObject(refused);
      for (const recursive of [false, true]) {
        const end = copyOne({ src: path, dest: join(folder, "copy"), recursive, overwrite: true });
        // The copy of a link opens nothing: it makes the same link
        if (name === "link") expect(await end.then(() => readlinkSync(join(folder, "copy")))).toBe("pipe");
        else await expect(end).rejects.toMatchObject(refused);
      }
    });

    it.each(["pipe", "link", "socket"])("refuses the write of a %s at once", async (name) => {
      const path = join(folder, name);
      for (const mode of ["write", "append"] as const) {
        await expect(handlers().write({ path, content: "x", encoding: "utf8", mode })).rejects.toMatchObject({ code: NOT_A_FILE });
      }
      const end = handlers().copy({ src: join(folder, "file.txt"), dest: path, recursive: false, overwrite: true });
      // The file replaces the link, and the pipe stays
      if (name === "link") expect(await end.then(() => lstatSync(path).isFile())).toBe(true);
      else await expect(end).rejects.toMatchObject({ code: NOT_A_FILE });
      expect(lstatSync(join(folder, "pipe")).isFIFO()).toBe(true);
    });
  });

  it("refuses the read of a device that has no end", async () => {
    const refused = { code: NOT_A_FILE };
    await expect(read({ path: "/dev/zero", encoding: "utf8" })).rejects.toMatchObject(refused);
    await expect(fsHash({ path: "/dev/zero" })).rejects.toMatchObject(refused);
    await expect(copy({ src: "/dev/zero", dest: join(folder, "copy"), recursive: false, overwrite: true })).rejects.toMatchObject(refused);
  });

  it("writes to the null device, as before", async () => {
    expect(await write({ path: "/dev/null", content: "x", encoding: "utf8", mode: "write" })).toMatchObject({ bytesWritten: 1 });
  });

  it("does not stop the other calls: eight reads of a pipe and then a read of a file", async () => {
    const pipes = Array.from({ length: 8 }, () => rooted.read({ path: "pipe", encoding: "utf8" }));
    const file = rooted.read({ path: "file.txt", encoding: "utf8" });
    for (const end of await Promise.allSettled(pipes)) expect(end.status).toBe("rejected");
    expect(await file).toMatchObject({ content: "text" });
  });
});
