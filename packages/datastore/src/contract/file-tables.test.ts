/** The files of a container as rows of a query: the metadata, the link to a table, and the pages of the list. */

import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { rowsOf } from "../../test/imports.js";
import type { Catalog } from "../catalog/index.js";
import { memoryAdapter } from "../memory/index.js";
import type { StoreBucket } from "./bucket.js";
import { openDatastore, PAGE_LIMIT, type StoreAdapter } from "./index.js";

const FILES = "ctr-photos0000";
const field = (name: string, type: "string" | "number" | "boolean", order: number) => ({ id: `fld-${name.padEnd(10, "0")}`, container: FILES, kind: "field" as const, name, stored: name, order, value: { type } });

const CATALOG: Catalog = {
  workspace: "test",
  tables: [{ id: "tbl-plants0000", name: "plants", title: "Plants", kind: "table", stored: "plants" }],
  columns: [{ id: "col-plantname0", table: "tbl-plants0000", name: "name", stored: "name", type: "text", order: 0 }],
  links: [],
  containers: [{ id: FILES, shape: "file", name: "photos", title: "Photos", stored: "photos" }],
  fields: [field("plant", "string", 0), field("width", "number", 1), field("shared", "boolean", 2)],
};

/** The calls of a list that the core made. */
type Lists = Parameters<NonNullable<StoreBucket["list"]>>[0][];

/** This function opens a store in memory, with the calls of a list. */
function opened(now = () => Date.UTC(2026, 0, 2, 8)) {
  const lists: Lists = [];
  const adapter = memoryAdapter({ now });
  const bucket: NonNullable<StoreAdapter["bucket"]> = (container) => {
    const own = adapter.bucket!(container);
    return { ...own, list: (options) => (lists.push(options), own.list!(options)) };
  };
  const store = openDatastore({ catalog: CATALOG, adapter: { ...adapter, bucket } });
  return { adapter, store, files: store.bucket("photos"), lists };
}

const bytes = (count: number): Uint8Array => new Uint8Array(count);
const type = "image/png";

describe("the files of a container in a query", () => {
  it("gives the ten largest files of a folder, and the row that each file belongs to", async () => {
    const { store, files, lists } = opened();
    for (const [id, name] of [["p1", "Rose"], ["p2", "Fern"]] as const) await store.collection("plants").set(id, { id, values: { name } });
    for (let n = 1; n <= 12; n++) await files.put(`2026/${n}.png`, bytes(n), { type, metadata: { plant: n % 2 === 0 ? "p2" : "p1" } });
    await files.put("2025/old.png", bytes(99), { type, metadata: { plant: "p1" } });
    await files.put("2026/more/deep.png", bytes(98), { type, metadata: { plant: "p1" } });
    const query = {
      format: "query/1",
      from: { table: "photos" },
      joins: [{ table: "plants", on: [{ left: "photos.plant", right: "plants._id" }] }],
      where: { "photos.folder": "2026" },
      order: [{ column: "photos.size", direction: "desc" }],
      limit: 10,
      select: [{ column: "photos.name", as: "file" }, { column: "photos.size", as: "size" }, { column: "plants.name", as: "plant" }],
    };
    expect(await rowsOf(store, query)).toEqual([12, 11, 10, 9, 8, 7, 6, 5, 4, 3].map((size) => ({ file: `2026/${size}.png`, size, plant: size % 2 === 0 ? "Fern" : "Rose" })));
    // The bucket gives only the files of the folder and of the folders in it.
    expect(lists).toEqual([{ prefix: "2026/", limit: PAGE_LIMIT }]);
    const plan = await store.explain({ ...query, where: { "photos.folder": "2026", "photos.size": { $gt: 1 } } });
    expect(plan.ok && plan.conditions).toEqual([
      { table: "photos", column: "folder", operator: "$eq", by: "store" },
      { table: "photos", column: "size", operator: "$gt", by: "core", why: "A bucket lists its files by the start of the name only." },
    ]);
  });

  it("follows a link from a row to its file, and a row with no file stays in the result", async () => {
    const { store, files } = opened();
    for (const [id, name] of [["p1", "2026/rose.png"], ["p2", "2026/gone.png"]] as const) await store.collection("plants").set(id, { id, values: { name } });
    await files.put("2026/rose.png", bytes(7), { type });
    const query = {
      format: "query/1",
      from: { table: "plants" },
      joins: [{ table: "photos", kind: "left", on: [{ left: "plants.name", right: "photos._id" }] }],
      order: [{ column: "plants.name", direction: "desc" }],
      select: [{ column: "plants.name", as: "plant" }, { column: "photos.size", as: "size" }],
    };
    expect(await rowsOf(store, query)).toEqual([{ plant: "2026/rose.png", size: 7 }, { plant: "2026/gone.png", size: null }]);
  });

  it("answers a filter, an order, a total and a link in a store that keeps files and no tables", async () => {
    const { adapter } = opened();
    const none = { level: "none", how: "The adapter keeps no tables.", evidence: "contract" } as const;
    const store = openDatastore({ catalog: CATALOG, adapter: { ...adapter, capabilities: { ...adapter.capabilities, filter: none, totals: none, link: none } } });
    const files = store.bucket("photos");
    for (const [name, size, width] of [["a.png", 1, "1"], ["b.png", 2, "1"], ["c.png", 3, "2"]] as const) await files.put(name, bytes(size), { type, metadata: { width } });
    const large = { format: "query/1", from: { table: "photos" }, where: { "photos.size": { $gt: 1 } }, order: [{ column: "photos.size", direction: "desc" }], limit: 1, select: [{ column: "photos.name", as: "name" }] };
    expect(await rowsOf(store, large)).toEqual([{ name: "c.png" }]);
    expect(await store.explain(large)).toMatchObject({ ok: true, steps: ["from", "where", "order", "limit", "select"].map((step) => ({ step, by: "core" })) });
    const linked = { format: "query/1", from: { table: "photos" }, joins: [{ table: "photos", as: "other", on: [{ left: "photos.width", right: "other.width" }] }], group: { totals: [{ as: "pairs", fn: "count" }] } };
    expect(await rowsOf(store, linked)).toEqual([{ pairs: 5 }]);
  });

  it("gives each metadata text the type of its column, and a text that is not of the type is empty in a query", async () => {
    const { store, files } = opened();
    await files.put("a.png", bytes(1), { type, metadata: { width: "640", shared: "true", other: "x" } });
    await files.put("b.png", bytes(2), { type, metadata: { width: "wide", shared: "yes" } });
    await files.put("c.png", bytes(3), { type });
    await files.put("d.png", bytes(4), { type, metadata: { width: " ", shared: "false" } });
    const time = "2026-01-02T08:00:00.000Z";
    const photos = store.collection("photos");
    expect(await photos.get("a.png")).toEqual({ id: "a.png", values: { width: 640, shared: true, $name: "a.png", $folder: "", $type: type, $size: 1, $time: time, $metadata: { width: "640", shared: "true", other: "x" } } });
    expect(await photos.get("c.png")).toEqual({ id: "c.png", values: { $name: "c.png", $folder: "", $type: type, $size: 3, $time: time } });
    expect(await photos.get("z.png")).toBeUndefined();
    expect(await rowsOf(store, { from: { table: "photos" }, order: [{ column: "photos.size" }], select: ["width", "shared"].map((name) => ({ column: `photos.${name}`, as: name })) })).toEqual([
      { width: 640, shared: true },
      { width: null, shared: null },
      { width: null, shared: null },
      { width: null, shared: false },
    ]);
  });

  it("refuses the metadata of a file when the store does not keep it", async () => {
    const adapter = memoryAdapter();
    const bucket: NonNullable<StoreAdapter["bucket"]> = (container) => {
      const { metadata: _keeps, ...own } = adapter.bucket!(container);
      return own;
    };
    const files = openDatastore({ catalog: CATALOG, adapter: { ...adapter, bucket } }).bucket("photos");
    await expect(files.put("a.png", bytes(1), { type, metadata: { width: "1" } })).rejects.toMatchObject({ code: "BAD_ROWS", message: expect.stringContaining("the store keeps no metadata of a file") });
    expect(await files.put("a.png", bytes(1), { type })).toMatchObject({ name: "a.png" });
  });

  it("refuses a write and has no feed, because a file has its own calls", async () => {
    const { store } = opened();
    const photos = store.collection("photos");
    expect(photos.observe).toBeUndefined();
    for (const write of [() => photos.set("a", { id: "a", values: {} }), () => photos.delete("a"), () => photos.clear()]) {
      await expect(write()).rejects.toMatchObject({ code: "READ_ONLY", message: "The table takes no write. The rows are the metadata of files. Write a file through its bucket." });
    }
  });

  it("reads each page of a long list, and refuses more files than the core reads", async () => {
    const { store, files, lists } = opened();
    for (let n = 0; n < PAGE_LIMIT + 1; n++) await files.put(`f${String(n).padStart(5, "0")}`, bytes(0), { type });
    expect(await store.collection("photos").size()).toBe(PAGE_LIMIT + 1);
    expect(lists).toEqual([{ prefix: "", limit: PAGE_LIMIT }, { prefix: "", limit: PAGE_LIMIT, after: `f${String(PAGE_LIMIT - 1).padStart(5, "0")}` }]);
    const list: StoreBucket["list"] = async ({ after = "0" }) => Array.from({ length: PAGE_LIMIT }, (_, n) => ({ name: `${after}${n}`, type, size: 0, version: "1" }));
    const adapter = memoryAdapter();
    const endless = openDatastore({ catalog: CATALOG, adapter: { ...adapter, bucket: (container) => ({ ...adapter.bucket!(container), list }) } });
    expect(await endless.query({ format: "query/1", from: { table: "photos" } })).toMatchObject({ ok: false, stopped: "rows" });
  });

  it("gives the same rows with a narrowed list as with the full one", async () => {
    const names = fc.constantFrom("a", "a/b", "a/b/c", "a/c", "ab/c", "b/a", "");
    const condition = fc.tuple(fc.constantFrom("photos.name", "photos.folder", "photos._id"), fc.constantFrom("$eq", "$gt", "$lte"), names);
    await fc.assert(
      fc.asyncProperty(fc.uniqueArray(names.filter((name) => name !== ""), { minLength: 1 }), fc.array(condition, { minLength: 1, maxLength: 3 }), async (stored, conditions) => {
        const { store, files } = opened();
        for (const name of stored) await files.put(name, bytes(1), { type });
        const where = { $and: conditions.map(([column, operator, value]) => ({ [column]: { [operator]: value } })) };
        const select = [{ column: "photos._id", as: "id" }];
        const order = [{ column: "photos._id" }];
        // A filter in `$or` is not a plain condition, so the core reads each file.
        const full = await rowsOf(store, { from: { table: "photos" }, where: { $or: [where] }, order, select });
        expect(await rowsOf(store, { from: { table: "photos" }, where, order, select })).toEqual(full);
      }),
      { seed: 17, numRuns: 200 },
    );
  });
});
