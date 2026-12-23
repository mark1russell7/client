/** The checks of the core on the documents of a container, and on the change of a container that has documents. */

import { rejects } from "@mark1russell7/rigor-testkit";
import { describe, expect, it } from "vitest";
import { documentCatalog, fieldRecord } from "../../test/documents.js";
import type { Catalog, KeyRecord } from "../catalog/index.js";
import { memoryAdapter } from "../memory/index.js";
import { TO_CATALOG } from "../testing/fixtures.js";
import { CORE_ROWS, openDatastore, type Datastore, type Documents, type StoreAdapter } from "./index.js";
import { PAGE_LIMIT } from "./key-space.js";

let time = Date.parse("2026-01-01T00:00:00Z");
const open = (catalog: Catalog, adapter: StoreAdapter = memoryAdapter({ now: () => time })): Datastore<Catalog> => openDatastore({ catalog, adapter, changes: TO_CATALOG });
const codeOf = async (run: () => Promise<unknown>): Promise<unknown> => ((await rejects(run, "the call")) as { code?: unknown }).code;

const N = fieldRecord("n", { type: "integer" });
const DAY = fieldRecord("day", { type: "string" });
const KEY: KeyRecord = { id: "key-n000000000", container: N.container, name: "n", fields: [N.id] };
const plain = documentCatalog({ fields: [N, DAY] });

/** This function writes documents with the numbers from 0. */
const fill = async (docs: Documents, count: number): Promise<void> => {
  for (let n = 0; n < count; n += 1) await docs.set(`d${String(n).padStart(6, "0")}`, { n });
};

describe("a container that no store of documents can hold", () => {
  const bad = documentCatalog({ fields: [fieldRecord("a", {}, { stored: "a.b" })] });

  it("is refused at the open and in a change", async () => {
    expect(await codeOf(async () => open(bad))).toBe("BAD_CATALOG");
    const store = open(documentCatalog());
    expect(await store.change([bad])).toEqual({ ok: false, problems: [expect.stringContaining("has a dot or starts with $")] });
    expect(store.catalog).toEqual(documentCatalog());
  });
});

describe("a query of documents in the core", () => {
  it("reads each page of the documents", async () => {
    const docs = open(plain).documents("docs");
    await fill(docs, PAGE_LIMIT + 1);
    const query = { format: "document-query/1", group: { totals: [{ as: "all", fn: "sum", column: "doc.n" }] }, select: [{ column: "all", as: "all" }] };
    expect(await docs.query(query)).toMatchObject({ ok: true, rows: [{ all: (PAGE_LIMIT * (PAGE_LIMIT + 1)) / 2 }] });
  });
});

describe("the write of a document", () => {
  it("needs an id", async () => {
    expect(await codeOf(() => open(plain).documents("docs").set("", { n: 1 }))).toBe("BAD_ROWS");
  });

  it("has no end of its own in a container with a size limit or a field of the time", async () => {
    for (const settings of [{ sizeLimit: { bytes: 5000 } }, { timeField: DAY.id }]) {
      const docs = open(documentCatalog({ fields: [N, DAY] }, settings)).documents("docs");
      expect(await codeOf(() => docs.set("a", { day: "2026-01-01" }, { seconds: 5 }))).toBe("BAD_ROWS");
      await docs.set("a", { day: "2026-01-01" });
      expect((await docs.get("a"))?.value).toEqual({ day: "2026-01-01" });
    }
  });

  it("starts the time limit at the field, and an empty field gives no end", async () => {
    const docs = open(documentCatalog({ fields: [N, DAY] }, { timeLimit: { seconds: 60, field: DAY.id } })).documents("docs");
    await docs.set("ends", { day: "2026-01-01" });
    await docs.set("stays", { n: 1 });
    time += 61_000;
    expect((await docs.list()).map(({ id }) => id)).toEqual(["stays"]);
  });

  it("removes the oldest documents of a container with only a limit of the bytes", async () => {
    const docs = open(documentCatalog({ fields: [N] }, { sizeLimit: { bytes: 30 } })).documents("docs");
    await fill(docs, 9);
    const kept = (await docs.list()).map(({ value }) => value["n"]);
    expect(kept).toEqual([5, 6, 7, 8]);
  });
});

describe("a change of a container that has documents", () => {
  it("reads each page, and names each document with the values of a key of a different one", async () => {
    const store = open(plain);
    const docs = store.documents("docs");
    await fill(docs, PAGE_LIMIT + 1);
    const withKey: Catalog = { ...plain, keys: [KEY] };
    await docs.set("z", { n: 0 });
    expect(await store.change([withKey])).toMatchObject({ ok: false, rows: [{ row: "z", capability: "unique", problem: "two documents have the values of a key" }] });
    // A document with an empty value is not in the key.
    await docs.set("z", { n: null });
    await docs.set("zz", {});
    expect(await store.change([withKey])).toMatchObject({ ok: true });
  });

  it("stops at the limit of the core", async () => {
    let pages = 0;
    const base = memoryAdapter();
    const page = Array.from({ length: PAGE_LIMIT }, (_, n) => ({ id: String(n), value: {}, version: "1" }));
    const store = open(plain, { ...base, documents: (container, form) => ({ ...base.documents!(container, form), list: async () => ((pages += 1), page) }) });
    expect(await codeOf(() => store.change([{ ...plain, keys: [KEY] }]))).toBe("TOO_MANY_ROWS");
    expect(pages).toBe(CORE_ROWS / PAGE_LIMIT + 1);
  });
});
