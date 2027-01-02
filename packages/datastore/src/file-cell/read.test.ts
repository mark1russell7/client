/**
 * The tests of `datastore.file.list` and `datastore.file.read`: a file has the rights of its row. A caller with no right
 * gets the answer of a row that is not there, and the host reads no media document for that caller.
 */

import type { ProcedureContext } from "@procedures/client";
import { encodeBase64, MediaStoreError } from "@procedures/media";
import { describe, expect, it } from "vitest";
import { cellOf, garden, LABEL, PHOTOS, PLANTS, sourceFile, type Garden } from "../../test/file-cells.js";
import { cellDocument, uploadCellFiles, withCellFiles, type FileCell } from "./index.js";
import { readFile, type FileCellHost } from "./read.js";

const NOT_FOUND = { ok: false, code: "NOT_FOUND" };
const LIST = ["datastore", "file", "list"];
const READ = ["datastore", "file", "read"];
const base64 = (text: string): string => encodeBase64(new TextEncoder().encode(text));

/** This function puts files into the cell of a row, as an editor does it. */
async function drop(host: Garden, row: string, ...files: [name: string, content: string][]): Promise<string[]> {
  const names = await uploadCellFiles(host.as("ada"), { cell: cellOf(row), files: files.map(([name, content]) => sourceFile(name, "text/plain", content)) });
  await host.save(row, withCellFiles(null, names));
  return names;
}

describe("the files of a cell", () => {
  it("come in the order of the cell, with their names, types and sizes, and no SHA-256", async () => {
    const host = garden();
    const [a, b] = await drop(host, "r1", ["b.txt", "leaf"], ["a.txt", "a root"]);
    expect(await host.as("ada")(LIST, cellOf("r1"))).toEqual({
      ok: true,
      files: [
        { document: a, name: "b.txt", type: "text/plain", size: 4, state: "complete", received: 4 },
        { document: b, name: "a.txt", type: "text/plain", size: 6, state: "complete", received: 6 },
      ],
      missing: [],
    });
    expect(await host.as("ada")(READ, { ...cellOf("r1"), document: b, offset: 2 })).toEqual({ ok: true, type: "text/plain", size: 6, offset: 2, base64: base64("root") });
    expect(await host.as("ada")(READ, { ...cellOf("r1"), document: b, offset: 2, length: 1 })).toMatchObject({ base64: base64("r") });
  });

  it("are an empty list for a row with no file", async () => {
    const host = garden();
    await host.save("r1", null);
    expect(await host.as("ada")(LIST, cellOf("r1"))).toEqual({ ok: true, files: [], missing: [] });
  });

  it("do not go to a reader without the right on the row, and no media document is read for that reader", async () => {
    const host = garden();
    const [shut] = await drop(host, "shut", ["a.txt", "secret"]);
    const [open] = await drop(host, "open", ["b.txt", "public"]);
    expect(await host.as("ben")(READ, { ...cellOf("open"), document: open })).toMatchObject({ ok: true, base64: base64("public") });
    host.touched.length = 0;
    expect(await host.as("ben")(LIST, cellOf("shut"))).toEqual(NOT_FOUND);
    expect(await host.as("ben")(READ, { ...cellOf("shut"), document: shut })).toEqual(NOT_FOUND);
    // The name of the document does not help in a cell that the reader can read.
    expect(await host.as("ben")(READ, { ...cellOf("open"), document: shut })).toEqual(NOT_FOUND);
    expect(host.touched).toEqual([]);
  });

  it("do not move to a different row with the name of the document", async () => {
    const host = garden();
    const [shut] = await drop(host, "shut", ["a.txt", "secret"]);
    // Ben can write the row `open`, and he knows the name of the document.
    await host.save("open", [shut]);
    expect(await host.as("ben")(LIST, cellOf("open"))).toEqual({ ok: true, files: [], missing: [shut] });
    expect(await host.as("ben")(READ, { ...cellOf("open"), document: shut })).toEqual(NOT_FOUND);
    expect(host.touched).not.toContain("read");
  });

  it.each<[string, Partial<FileCell>]>([
    ["a different store", { store: "shed" }],
    ["a row that is not there", { row: "r9" }],
    ["a table that is not there", { table: "tbl-nothing000" }],
    ["the name of the table", { table: "plants" }],
    ["a column that is not there", { column: "col-nothing000" }],
    ["a column that has no files", { column: LABEL }],
  ])("have one answer for %s", async (_name, part) => {
    const host = garden();
    const [name] = await drop(host, "r1", ["a.txt", "leaf"]);
    host.touched.length = 0;
    expect(await host.as("ada")(LIST, { ...cellOf("r1"), ...part })).toEqual(NOT_FOUND);
    expect(await host.as("ada")(READ, { ...cellOf("r1"), ...part, document: name })).toEqual(NOT_FOUND);
    expect(host.touched).toEqual([]);
  });

  it("go with a drop of the column or the table, and come back with a restore", async () => {
    const host = garden();
    const [name] = await drop(host, "r1", ["a.txt", "leaf"]);
    const read = () => host.as("ada")(READ, { ...cellOf("r1"), document: name });
    await host.store.change([{ op: "drop-column", column: PHOTOS }]);
    expect(await read()).toEqual(NOT_FOUND);
    await host.store.change([{ op: "restore", record: PHOTOS, parts: [] }]);
    expect(await read()).toMatchObject({ ok: true });
    await host.store.change([{ op: "rename-column", column: PHOTOS, name: "pictures" }, { op: "rename-table", table: PLANTS, name: "trees" }]);
    expect(await read()).toMatchObject({ ok: true });
  });

  it("give a code for an upload that is not complete and for a range that is not in the file", async () => {
    const host = garden();
    const ada = host.as("ada");
    const [name] = await drop(host, "r1", ["a.txt", "leaf"]);
    expect(await ada(READ, { ...cellOf("r1"), document: name, offset: 5 })).toEqual({ ok: false, code: "BAD_RANGE" });
    expect(await ada(READ, { ...cellOf("r1"), document: name, length: 5 })).toEqual({ ok: false, code: "BAD_RANGE" });
    await ada(["media", "put"], { name: "cell-part", document: await cellDocument(cellOf("r1"), sourceFile("b.txt", "", "branch")) });
    await host.save("r1", ["cell-part"]);
    expect(await ada(LIST, cellOf("r1"))).toMatchObject({ files: [{ name: "b.txt", type: "application/octet-stream", state: "pending", received: 0 }] });
    expect(await ada(READ, { ...cellOf("r1"), document: "cell-part" })).toEqual({ ok: false, code: "NOT_COMPLETE" });
  });

  it("give no bytes of another person while the store waits for the bytes of the owner", async () => {
    const host = garden({ proof: "bytes" });
    const ada = host.as("ada");
    await drop(host, "r1", ["a.txt", "branch"]);
    // A different owner names the same bytes and sends none
    await ada(["media", "put"], { name: "cell-claim", document: await cellDocument(cellOf("open"), sourceFile("b.txt", "text/plain", "branch")) });
    await host.save("open", ["cell-claim"]);
    expect(await ada(LIST, cellOf("open"))).toMatchObject({ files: [{ state: "pending", received: 0 }] });
    host.touched.length = 0;
    expect(await ada(READ, { ...cellOf("open"), document: "cell-claim" })).toEqual({ ok: false, code: "NOT_COMPLETE" });
    expect(host.touched).not.toContain("read");
  });

  it("can be in the document or at a URL", async () => {
    const host = garden();
    const ada = host.as("ada");
    const document = await cellDocument(cellOf("r1"), sourceFile("a.txt", "text/plain", "leaf"));
    const [[id, entry]] = Object.entries(document.$media) as [[string, object]];
    await ada(["media", "put"], { name: "in", document: { ...document, $media: { [id]: { ...entry, state: "embedded", base64: base64("leaf") } } } });
    await ada(["media", "put"], { name: "at", document: { ...document, $media: { [id]: { ...entry, state: "linked", url: "https://example.com/a.txt" } } } });
    await host.save("r1", ["in", "at"]);
    expect(await ada(LIST, cellOf("r1"))).toMatchObject({ files: [{ state: "embedded" }, { state: "linked" }], missing: [] });
    const read = (name: string, range: object = {}) => ada(READ, { ...cellOf("r1"), document: name, ...range });
    expect(await read("in")).toMatchObject({ ok: true, base64: base64("leaf") });
    expect(await read("in", { offset: 1, length: 2 })).toMatchObject({ base64: base64("ea") });
    expect(await read("in", { offset: 4 })).toMatchObject({ ok: true, base64: "" });
    expect(await read("in", { offset: 5 })).toEqual({ ok: false, code: "BAD_RANGE" });
    expect(await read("in", { offset: 1, length: 4 })).toEqual({ ok: false, code: "BAD_RANGE" });
    expect(await read("at")).toEqual(NOT_FOUND);
  });

  describe("when the media store fails in the read of the bytes", () => {
    /** This function makes a host whose read of bytes fails with the given error. The rights are those of Ada. */
    async function failing(error: unknown): Promise<{ readonly files: FileCellHost; readonly name: string }> {
      const host = garden();
      const [name] = await drop(host, "r1", ["a.txt", "leaf"]);
      const files: FileCellHost = {
        rowOf: async (place) => {
          const row = await host.store.collection(PLANTS).get(place.row);
          return row && { catalog: host.store.catalog, row };
        },
        media: {
          open: (document) => host.media.open(document),
          read: async () => {
            throw error;
          },
        },
      };
      return { files, name: name! };
    }
    const context = { metadata: {} } as unknown as ProcedureContext;

    it.each(["NO_FILE", "NOT_COMPLETE"] as const)("gives the one answer of a missing file when the store gives %s after the state", async (code) => {
      const { files, name } = await failing(new MediaStoreError(code, "The store has no bytes of the file."));
      expect(await readFile(files, { ...cellOf("r1"), document: name }, context)).toEqual(NOT_FOUND);
    });

    it("does not hide a fault that is not of the media store", async () => {
      const fault = new Error("The disk is not there.");
      const { files, name } = await failing(fault);
      await expect(readFile(files, { ...cellOf("r1"), document: name }, context)).rejects.toBe(fault);
    });

    it("does not hide a fault of the media store that has a code with no answer of its own", async () => {
      const fault = new MediaStoreError("BAD_HASH", "The bytes have the wrong hash.");
      const { files, name } = await failing(fault);
      await expect(readFile(files, { ...cellOf("r1"), document: name }, context)).rejects.toBe(fault);
    });
  });
});
