/**
 * fs.stat and fs.mkdir on a path that is not a plain file or folder: a device, and a path below a file.
 */

import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { mkdir } from "./procedures/fs/mkdir.js";
import { stat } from "./procedures/fs/stat.js";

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
