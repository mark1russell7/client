/**
 * The tests of the store of the apps on a datastore. The contract suite of the app store examines three stores. These
 * are the memory store of the tests, and a datastore with the memory adapter or the SQLite adapter.
 *
 * The other cases test the checks of the catalog and the capabilities, the errors of the datastore, and the procedures.
 */

import { describe, expect, it } from "vitest";
import { schemaAlgebra, type Catalog, type SchemaChange } from "@procedures/datastore/catalog";
import { openDatastore, type StoreAdapter } from "@procedures/datastore/contract";
import { memoryAdapter } from "@procedures/datastore/memory";
import { sqliteAdapter } from "@procedures/datastore/sqlite";
import { appDatastore, HOST_CATALOG } from "../../test/app-datastore.js";
import { describeAppStoreContract, documentsOf, firstWrite } from "../../test/app-store-contract.js";
import { STOCK, titled } from "../../test/apps.js";
import { memoryAppStore, testHost } from "../../test/engine.js";
import { APP_COLUMNS, APP_TABLE, appRowId, datastoreAppStore, withAppTable } from "./index.js";

describeAppStoreContract("the memory store of the tests", () => memoryAppStore());
describeAppStoreContract("a datastore with the memory adapter", () => datastoreAppStore(appDatastore()));
describeAppStoreContract("a datastore with the SQLite adapter", () => datastoreAppStore(appDatastore((catalog) => sqliteAdapter({ catalog }))));

const first = firstWrite("garden", "stock");

describe("the table of the app documents", () => {
  it("adds the table and its columns to a catalog one time", () => {
    const catalog = withAppTable(HOST_CATALOG);
    expect(catalog.tables).toEqual([...HOST_CATALOG.tables, APP_TABLE]);
    expect(catalog.columns).toEqual([...HOST_CATALOG.columns, ...APP_COLUMNS]);
    expect(withAppTable(catalog)).toBe(catalog);
  });

  it("keeps each document as one row with its kind, its workspace and its app", async () => {
    const datastore = appDatastore();
    expect(await datastoreAppStore(datastore).commit(first)).toBe(true);
    const rows = await datastore.collection(APP_TABLE.id).getAll();
    expect(rows.map(({ id, values }) => [id, values["kind"], values["workspace"], values["app"]]).sort()).toEqual([
      [appRowId("app", "garden", "stock"), "app", "garden", "stock"],
      [appRowId("version", "garden", "stock", 1), "version", "garden", "stock"],
    ]);
  });

  it("gives two apps two rows, also when the id of a workspace has the marks of a row id", () => {
    expect(appRowId("app", "a/b", "c")).not.toBe(appRowId("app", "a", "b/c"));
    expect(appRowId("version", "garden", "stock", 1)).not.toBe(appRowId("app", "garden", "stock/1"));
    expect(appRowId("version", "a%2Fb", "c", 1)).not.toBe(appRowId("version", "a/b", "c", 1));
  });

  it("refuses a catalog with no table of the app documents, or with a dropped column", () => {
    expect(() => datastoreAppStore(openDatastore({ catalog: HOST_CATALOG, adapter: memoryAdapter() }))).toThrow(/no live table tbl-appdocs000/);
    const table = withAppTable(HOST_CATALOG);
    const dropped: Catalog = { ...table, tables: table.tables.map((record) => (record.id === APP_TABLE.id ? { ...record, dropped: true } : record)) };
    expect(() => datastoreAppStore({ ...appDatastore(), catalog: dropped })).toThrow(/no live table/);
    const column: Catalog = { ...table, columns: table.columns.map((record) => (record.id === APP_COLUMNS[3]!.id ? { ...record, dropped: true } : record)) };
    expect(() => datastoreAppStore(openDatastore({ catalog: column, adapter: memoryAdapter() }))).toThrow(/no live column col-appdoc0000/);
  });

  it("refuses a datastore that does not hold the commit or the row versions in the store", () => {
    const adapter = memoryAdapter();
    for (const capability of ["commit", "version"] as const) {
      const weak: StoreAdapter = { ...adapter, capabilities: { ...adapter.capabilities, [capability]: { level: "none", how: "The test says so.", evidence: "product" } } };
      expect(() => datastoreAppStore(appDatastore(() => weak))).toThrow(new RegExp(`capability ${capability}`));
    }
  });

  it("follows a rename of the table and its columns, because it reads the stored names by id", async () => {
    const catalog = withAppTable(HOST_CATALOG);
    const datastore = openDatastore({ catalog, adapter: memoryAdapter(), changes: schemaAlgebra(catalog.workspace) });
    const store = datastoreAppStore(datastore);
    expect(await store.commit(first)).toBe(true);
    const renames: SchemaChange[] = [{ op: "rename-table", table: APP_TABLE.id, name: "documents" }, ...APP_COLUMNS.map(({ id, name }): SchemaChange => ({ op: "rename-column", column: id, name: `the-${name}` }))];
    expect(await datastore.change(renames)).toMatchObject({ ok: true });
    expect(await documentsOf(store, "garden", "stock")).toEqual({ app: first.record, versions: first.versions, proposals: [] });
    expect(await store.apps("garden")).toEqual([first.record]);
  });
});

describe("the writes of the store of the apps", () => {
  it("gives an error of the datastore that is not a version conflict to the caller", async () => {
    const failing = { ...appDatastore(), write: () => Promise.reject(new TypeError("the store failed")) };
    await expect(datastoreAppStore(failing).commit(first)).rejects.toThrow("the store failed");
  });

  it("gives an error when the datastore cannot find the documents, and no short list", async () => {
    const stopped = { ...appDatastore(), query: () => Promise.resolve({ ok: false as const, problems: [{ path: "", problem: "too many rows" }], stopped: "rows" as const }) };
    const store = datastoreAppStore(stopped);
    await expect(store.versions("garden", "stock")).rejects.toThrow(/did not find the version documents: too many rows/);
    await expect(store.apps("garden")).rejects.toThrow(/did not find the app documents: too many rows/);
  });

  it("refuses a write when a different write changes the record after the read of the commit", async () => {
    const datastore = appDatastore();
    const store = datastoreAppStore(datastore);
    expect(await store.commit(first)).toBe(true);
    // The other write comes between the read and the write of the commit
    const racing = { ...datastore, write: async (batch: Parameters<typeof datastore.write>[0]) => {
      await datastore.collection(APP_TABLE.id).delete(appRowId("app", "garden", "stock"));
      return datastore.write(batch);
    } };
    const next = { ...first, seq: 1, record: { ...first.record, seq: 2 }, versions: [] };
    expect(await datastoreAppStore(racing).commit(next)).toBe(false);
    expect(await store.app("garden", "stock")).toBeUndefined();
  });

  it("lets a second host with an empty datastore open an app and save a new version of it", async () => {
    const one = testHost({ store: datastoreAppStore(appDatastore()) });
    await one.call("save", { manifest: STOCK });
    const { manifest } = await one.call("read", { name: "stock" });

    const datastore = appDatastore((catalog) => sqliteAdapter({ catalog }));
    const two = testHost({ store: datastoreAppStore(datastore) });
    expect(await two.call("list", {})).toMatchObject({ ok: true, apps: [] });
    expect(await two.call("save", { manifest })).toMatchObject({ ok: true, rev: 1, version: 1 });
    expect(await two.call("save", { manifest: titled("Parts"), rev: 1 })).toMatchObject({ ok: true, rev: 2, version: 2 });
    expect(await two.call("propose", { name: "stock", base: 2, back: 1 }, "agent:ben")).toMatchObject({ ok: true, number: 1 });
    expect(await two.call("decide", { name: "stock", number: 1, head: 2, keep: [0] })).toMatchObject({ ok: true, version: 3 });
    // A new engine on the same datastore reads the same app, so the engine keeps no state
    const again = testHost({ store: datastoreAppStore(datastore) });
    expect(await again.call("read", { name: "stock" })).toMatchObject({ head: 3, manifest: STOCK });
    expect(await again.call("read", { name: "stock", version: 2 })).toMatchObject({ manifest: titled("Parts") });
    expect((await again.call("history", { name: "stock" })).proposals).toMatchObject([{ number: 1, by: "agent:ben", decided: { by: "ana", version: 3 } }]);
  });
});
