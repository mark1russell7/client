/** The tests of the value of a file cell: its form, the check of a write, and a change of the type of a column. */

import { seedOf } from "@mark1russell7/rigor-generators";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { cellOf, garden, LABEL, PHOTOS, PLANTS } from "../../test/file-cells.js";
import { acceptsType } from "../contract/schema.js";
import { isFileCellValue, MAX_CELL_FILES, recordForCell, withCellFiles, withoutCellFile, type FileCell } from "./index.js";

const names = fc.uniqueArray(fc.stringMatching(/^[A-Za-z0-9_+-]{1,40}$/), { minLength: 1, maxLength: 8 });

describe("the value of a file cell", () => {
  it.each<[string, unknown, boolean]>([
    ["one name", ["cell-1"], true],
    ["the most names", Array.from({ length: MAX_CELL_FILES }, (_, i) => `f${i}`), true],
    ["too many names", Array.from({ length: MAX_CELL_FILES + 1 }, (_, i) => `f${i}`), false],
    ["no name", [], false],
    ["a name two times", ["a", "a"], false],
    ["a path in place of a name", ["../a"], false],
    ["a number", [1], false],
    ["a text", "cell-1", false],
    ["an object", { 0: "a", length: 1 }, false],
  ])("checks %s", (_name, value, good) => {
    expect(isFileCellValue(value)).toBe(good);
  });

  it("stays correct for each add and each removal", () => {
    fc.assert(
      fc.property(names, names, (first, more) => {
        const all = withCellFiles(first, more);
        expect(isFileCellValue(all)).toBe(true);
        expect(new Set(all)).toEqual(new Set([...first, ...more]));
        expect(all!.slice(0, first.length)).toEqual(first);
        // The removal of each name gives an empty cell, not an empty list.
        expect(all!.reduce<unknown>((value, name) => withoutCellFile(value, name), all)).toBeNull();
      }),
      { seed: seedOf("datastore: a file cell"), numRuns: 100 },
    );
    expect(withCellFiles(undefined, [])).toBeNull();
    expect(withoutCellFile("a text", "a")).toBeNull();
  });

  it("names its cell: a document for a cell with one different part gives no record", () => {
    const cell = cellOf("r1");
    const document = { $media: {}, $data: { cell: { ...cell }, name: "a.txt", file: "f" } };
    expect(recordForCell(document, cell)).toEqual({ cell, name: "a.txt", file: "f" });
    for (const part of Object.keys(cell) as (keyof FileCell)[]) expect(recordForCell(document, { ...cell, [part]: "x" })).toBeUndefined();
    for (const $data of [null, "text", {}, { cell: "r1", name: "a", file: "f" }, { cell: { ...cell }, name: 1, file: "f" }, { cell: { ...cell }, name: "a" }]) {
      expect(recordForCell({ $media: {}, $data }, cell)).toBeUndefined();
    }
  });
});

describe("a column of the type file", () => {
  it("takes a list of names, and refuses each other value", async () => {
    const { save, store } = garden();
    await save("r1", ["cell-1", "cell-2"]);
    await save("r2", null);
    expect((await store.collection(PLANTS).get("r1"))?.values["s_photos"]).toEqual(["cell-1", "cell-2"]);
    for (const bad of ["cell-1", [], ["a", "a"], [{ name: "a" }]]) {
      await expect(save("r1", bad)).rejects.toMatchObject({ code: "BAD_ROWS", problems: [{ row: "r1", column: PHOTOS, problem: "the value is not of the type file" }] });
    }
  });

  it("needs a file when the column is required", async () => {
    const { save, store } = garden();
    await save("r1", ["cell-1"]);
    expect(await store.change([{ op: "set-column", column: PHOTOS, required: true }])).toMatchObject({ ok: true });
    await expect(save("r1", withoutCellFile(["cell-1"], "cell-1"))).rejects.toMatchObject({ code: "BAD_ROWS" });
  });

  it("reads the rows before a text column becomes a file column", async () => {
    const { save, store } = garden();
    await save("r1", null);
    expect(acceptsType("text", "file")).toBe(false);
    expect(acceptsType("file", "text")).toBe(false);
    expect(acceptsType("file", "file")).toBe(true);
    expect(await store.change([{ op: "set-column", column: LABEL, type: "file" }])).toMatchObject({ ok: false, problems: [expect.stringContaining("the value is not of the type file (1 row)")] });
  });
});
