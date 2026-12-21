/**
 * The tests of the store of the pages on a datastore. The contract suite of the page store examines three stores. These
 * are the memory store of the tests, and a datastore with the memory adapter or the SQLite adapter.
 *
 * The other cases test the checks of the catalog and the capabilities, the errors of the datastore, and the procedures.
 */

import { describe, expect, it } from "vitest";
import { schemaAlgebra, type Catalog, type SchemaChange } from "@procedures/datastore/catalog";
import { openDatastore, type StoreAdapter } from "@procedures/datastore/contract";
import { memoryAdapter } from "@procedures/datastore/memory";
import { sqliteAdapter } from "@procedures/datastore/sqlite";
import { describePageStoreContract, nextOf } from "../../test/page-store-contract.js";
import { HOST_CATALOG, pageDatastore } from "../../test/page-datastore.js";
import { firstVersion, GARDEN, memoryStore, pageOf, testHost } from "../../test/pages.js";
import { addPage, datastorePageStore, PAGE_COLUMNS, PAGE_TABLE, pageRowId, withPageTable } from "./index.js";

describePageStoreContract("the memory store of the tests", (pages) => memoryStore(...pages));
describePageStoreContract("a datastore with the memory adapter", async (pages) => datastorePageStore(await pageDatastore(pages)));
describePageStoreContract("a datastore with the SQLite adapter", async (pages) => datastorePageStore(await pageDatastore(pages, (catalog) => sqliteAdapter({ catalog }))));

const garden = pageOf("garden", "garden", GARDEN);

describe("the table of the page documents", () => {
  it("adds the table and its columns to a catalog one time", () => {
    const catalog = withPageTable(HOST_CATALOG);
    expect(catalog.tables).toEqual([...HOST_CATALOG.tables, PAGE_TABLE]);
    expect(catalog.columns).toEqual([...HOST_CATALOG.columns, ...PAGE_COLUMNS]);
    expect(withPageTable(catalog)).toBe(catalog);
  });

  it("keeps each document as one row with its kind and its page", async () => {
    const datastore = await pageDatastore([garden]);
    const rows = await datastore.collection(PAGE_TABLE.name).getAll();
    expect(rows.map(({ id, values }) => [id, values["kind"], values["page"]]).sort()).toEqual([
      [pageRowId("page", "garden"), "page", "garden"],
      [pageRowId("version", "garden-v1"), "version", "garden"],
    ]);
  });

  it("refuses a catalog with no table of the page documents, or with a dropped column", () => {
    expect(() => datastorePageStore(openDatastore({ catalog: HOST_CATALOG, adapter: memoryAdapter() }))).toThrow(/no live table tbl-pagedocs00/);
    const table = withPageTable(HOST_CATALOG);
    const dropped: Catalog = { ...table, tables: table.tables.map((record) => (record.id === PAGE_TABLE.id ? { ...record, dropped: true } : record)) };
    expect(() => datastorePageStore({ ...openDatastore({ catalog: table, adapter: memoryAdapter() }), catalog: dropped })).toThrow(/no live table/);
    const column: Catalog = { ...table, columns: table.columns.map((record) => (record.id === PAGE_COLUMNS[2]!.id ? { ...record, dropped: true } : record)) };
    expect(() => datastorePageStore(openDatastore({ catalog: column, adapter: memoryAdapter() }))).toThrow(/no live column col-pageddoc00/);
  });

  it("refuses a datastore that does not hold the commit or the row versions in the store", () => {
    const adapter = memoryAdapter();
    for (const capability of ["commit", "version"] as const) {
      const weak: StoreAdapter = { ...adapter, capabilities: { ...adapter.capabilities, [capability]: { level: "none", how: "The test says so.", evidence: "product" } } };
      expect(() => datastorePageStore(openDatastore({ catalog: withPageTable(HOST_CATALOG), adapter: weak }))).toThrow(new RegExp(`capability ${capability}`));
    }
  });

  it("follows a rename of the table and its columns, because it reads the stored names by id", async () => {
    const catalog = withPageTable(HOST_CATALOG);
    const datastore = openDatastore({ catalog, adapter: memoryAdapter(), changes: schemaAlgebra(catalog.workspace) });
    const store = datastorePageStore(datastore);
    expect(await addPage(datastore, garden, firstVersion(garden))).toBe(true);
    const renames: SchemaChange[] = [{ op: "rename-table", table: PAGE_TABLE.id, name: "documents" }, ...PAGE_COLUMNS.map(({ id, name }): SchemaChange => ({ op: "rename-column", column: id, name: `the-${name}` }))];
    expect(await datastore.change(renames)).toMatchObject({ ok: true });
    expect(datastore.catalog.tables.find(({ id }) => id === PAGE_TABLE.id)?.name).toBe("documents");
    expect(await store.page("garden")).toEqual(garden);
    expect(await store.versions("garden")).toEqual([firstVersion(garden)]);
  });
});

describe("the writes of the store of the pages", () => {
  it("adds a page only one time, and refuses a version document of a different page or version", async () => {
    const datastore = await pageDatastore([garden]);
    expect(await addPage(datastore, garden, firstVersion(garden))).toBe(false);
    const meadow = pageOf("meadow", "garden", GARDEN);
    await expect(addPage(datastore, meadow, firstVersion(garden))).rejects.toThrow(RangeError);
    await expect(addPage(datastore, { ...meadow, version: 2 }, firstVersion(meadow))).rejects.toThrow(RangeError);
  });

  it("gives an error of the datastore that is not a version conflict to the caller", async () => {
    const datastore = await pageDatastore([garden]);
    const failing = { ...datastore, write: () => Promise.reject(new TypeError("the store failed")) };
    const next = nextOf(garden, "Beds");
    await expect(datastorePageStore(failing).commit({ id: "garden", head: 1, page: next.page, version: next.version })).rejects.toThrow("the store failed");
    await expect(addPage(failing, pageOf("meadow", "garden", GARDEN), firstVersion(pageOf("meadow", "garden", GARDEN)))).rejects.toThrow("the store failed");
  });

  it("gives an error when the datastore cannot find the documents of a page", async () => {
    const datastore = await pageDatastore([garden]);
    const stopped = { ...datastore, query: () => Promise.resolve({ ok: false as const, problems: [{ path: "", problem: "too many rows" }], stopped: "rows" as const }) };
    await expect(datastorePageStore(stopped).versions("garden")).rejects.toThrow(/did not find the version documents of a page: too many rows/);
  });

  it("writes a page change of the procedure pages.change into the datastore", async () => {
    const datastore = await pageDatastore([garden]);
    const host = testHost({ pages: { store: datastorePageStore(datastore) } });
    expect(await host.call("pages.change", { id: "garden", base: 1, changes: [{ op: "title.set", title: "Beds" }] }, "ana")).toMatchObject({ ok: true, version: 2 });
    expect(await host.call("pages.read", { id: "garden" }, "ana")).toMatchObject({ ok: true, page: { version: 2, value: { title: "Beds" } } });
    // A second change from the old base is a conflict
    expect(await host.call("pages.change", { id: "garden", base: 1, changes: [{ op: "title.set", title: "Paths" }] }, "ana")).toMatchObject({ ok: false });
    const stored = await datastore.collection(PAGE_TABLE.id).get(pageRowId("version", "garden-v2"));
    expect(stored?.values["page"]).toBe("garden");
  });
});
