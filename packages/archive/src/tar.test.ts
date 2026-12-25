/** The extract of a tar after its check: the archive on the disk can change between the two. */
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createTar, extractTar } from "./tar.js";

let folder: string;
let file: string;
let target: string;

beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), "archive-tar-"));
  file = join(folder, "a.tar.gz");
  target = join(folder, "target");
  await mkdir(target);
  await writeFile(join(folder, "checked.txt"), "checked");
  await writeFile(join(folder, "late.txt"), "late");
  await createTar(file, folder, ["checked.txt", "late.txt"], true);
});
afterEach(() => rm(folder, { recursive: true, force: true }));

describe("extractTar", () => {
  it("writes the checked names", async () => {
    await extractTar(file, target, new Set(["checked.txt", "late.txt"]));
    expect(await readFile(join(target, "late.txt"), "utf8")).toBe("late");
  });

  it("refuses an entry that the check did not see, names it, and does not write it", async () => {
    await expect(extractTar(file, target, new Set(["checked.txt"]))).rejects.toMatchObject({
      code: "BAD_ARCHIVE",
      message: "The archive changed during the extract: late.txt was not in the check",
      entry: "late.txt",
    });
    expect(await readdir(target)).toEqual(["checked.txt"]);
  });

  it("gives BAD_ARCHIVE for a file that is cut after the check", async () => {
    const bytes = await readFile(file);
    await writeFile(file, bytes.subarray(0, bytes.length - 20));
    await expect(extractTar(file, target, new Set(["checked.txt", "late.txt"]))).rejects.toMatchObject({ code: "BAD_ARCHIVE", message: expect.stringContaining("The tar archive is damaged: ") });
  });
});
