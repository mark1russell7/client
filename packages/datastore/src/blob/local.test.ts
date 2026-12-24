/** The local copies of the files of a bucket. */

import { mkdir, mkdtemp, readFile, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { rejects } from "@mark1russell7/rigor-testkit";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { openDatastore } from "../contract/index.js";
import { folderAdapter } from "../folder/index.js";
import { SHAPES_CATALOG } from "../testing/shape-proofs.js";
import { localFiles } from "./index.js";

describe("the local copies of the files of a bucket", () => {
  let root = "";
  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), "local-files-"));
  });
  afterEach(() => rm(root, { recursive: true, force: true }));

  it("have a path for each file, and a file with no change is not copied again", async () => {
    const [store, folder] = [join(root, "store"), join(root, "copies")];
    await Promise.all([mkdir(store), mkdir(folder)]);
    const files = openDatastore({ catalog: SHAPES_CATALOG, adapter: await folderAdapter({ root: store }) });
    const papers = files.bucket("papers");
    const type = "application/vnd.apache.parquet";
    await papers.put("a [1]*.parquet", Buffer.from("first"), { type });
    await papers.put("b.[*]", Buffer.from("second"), { type });
    const names = ["a [1]*.parquet", "b.[*]"];
    const first = await localFiles(papers, { names, folder });
    // DuckDB reads a mark in a path as a pattern, so no path has one.
    expect(first).toEqual([expect.stringMatching(/^[^*?[]+\.parquet$/), expect.stringMatching(/^[^*?[]+$/)]);
    expect(await Promise.all(first.map((path) => readFile(path, "utf8")))).toEqual(["first", "second"]);

    const made = await Promise.all(first.map(async (path) => (await stat(path)).ino));
    await papers.put("b.[*]", Buffer.from("third"), { type });
    const next = await localFiles(papers, { names, folder });
    expect(await Promise.all(next.map((path) => readFile(path, "utf8")))).toEqual(["first", "third"]);
    expect([next[0], (await stat(next[0]!)).ino, next[1] === first[1]]).toEqual([first[0], made[0], false]);
    expect(await rejects(() => localFiles(papers, { names: ["none.csv"], folder }), "a file that is not there")).toMatchObject({ code: "BAD_ROWS", message: expect.stringMatching(/none\.csv/) });
    await files.close();
  });
});
