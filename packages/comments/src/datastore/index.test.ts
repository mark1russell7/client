/** The store of the comments on a datastore: the contract, the checks of the catalog, and the procedures over it. */

import { describe, expect, it } from "vitest";
import type { Catalog } from "@procedures/datastore/catalog";
import { openDatastore, type Datastore, type StoreAdapter } from "@procedures/datastore/contract";
import { MEMORY_CAPABILITIES, memoryAdapter } from "@procedures/datastore/memory";
import { BEDS, commentDoc, testHost } from "../../test/comments.js";
import { describeCommentStoreContract } from "../../test/store-contract.js";
import { COMMENT_COLUMNS, COMMENT_TABLE, datastoreCommentStore, withCommentTable } from "./index.js";

/** The catalog of a host with one table of its own. */
const HOST_CATALOG: Catalog = {
  workspace: "garden",
  tables: [{ id: "tbl-beds000000", name: "beds", title: "Beds", kind: "table", stored: "beds" }],
  columns: [{ id: "col-bedsname00", table: "tbl-beds000000", name: "name", stored: "name", type: "text", order: 0 }],
  links: [],
};

const open = (catalog: Catalog = withCommentTable(HOST_CATALOG), adapter: StoreAdapter = memoryAdapter()): Datastore => openDatastore({ catalog, adapter });

describeCommentStoreContract("the memory adapter of the datastore", () => datastoreCommentStore(open()));

describe("the table of the comments", () => {
  it("goes into the catalog of a host one time", () => {
    const catalog = withCommentTable(HOST_CATALOG);
    expect(catalog.tables.map(({ id }) => id)).toEqual(["tbl-beds000000", COMMENT_TABLE.id]);
    expect(withCommentTable(catalog)).toBe(catalog);
  });

  it("can have different names in the catalog", async () => {
    const catalog = withCommentTable(HOST_CATALOG);
    const renamed: Catalog = {
      ...catalog,
      tables: catalog.tables.map((table) => (table.id === COMMENT_TABLE.id ? { ...table, name: "remarks" } : table)),
      columns: catalog.columns.map((column) => (column.id === COMMENT_COLUMNS[1]!.id ? { ...column, name: "about" } : column)),
    };
    const store = datastoreCommentStore(open(renamed));
    await store.commit({ doc: commentDoc("c0"), before: null });
    expect(await store.comments(BEDS)).toEqual([commentDoc("c0")]);
  });

  it("is an error at the start when the catalog does not have it", () => {
    expect(() => datastoreCommentStore(open(HOST_CATALOG))).toThrow(`no live table ${COMMENT_TABLE.id}`);
    const catalog = withCommentTable(HOST_CATALOG);
    const dropped: Catalog = { ...catalog, columns: catalog.columns.map((column) => (column.id === COMMENT_COLUMNS[2]!.id ? { ...column, dropped: true } : column)) };
    expect(() => datastoreCommentStore(open(dropped))).toThrow(`no live column ${COMMENT_COLUMNS[2]!.id}`);
  });

  it.each(["commit", "version"] as const)("is an error at the start when the store does not do the capability %s", (capability) => {
    const datastore = open();
    const weak = Object.create(datastore, { capabilities: { value: { ...MEMORY_CAPABILITIES, [capability]: { ...MEMORY_CAPABILITIES[capability], level: "absent" } } } }) as Datastore;
    expect(() => datastoreCommentStore(weak)).toThrow(`the capability ${capability}`);
  });
});

describe("the writes on a datastore", () => {
  it("give false when a different write comes between the read and the write", async () => {
    const datastore = open();
    const store = datastoreCommentStore(datastore);
    await store.commit({ doc: commentDoc("c0"), before: null });
    // The version of the row is not the one that the datastore has, as after a write of a different process
    const late = datastoreCommentStore(datastore, { versionOf: () => "an old version" });
    expect(await late.commit({ doc: commentDoc("c0", { text: "Two", revision: 2 }), before: 1 })).toBe(false);
    expect(await store.comment(BEDS, "c0")).toEqual(commentDoc("c0"));
  });

  it("give each other error of the datastore to the caller", async () => {
    const datastore = open();
    const broken = Object.create(datastore, { write: { value: () => Promise.reject(new Error("the disk is full")) } }) as Datastore;
    await expect(datastoreCommentStore(broken).commit({ doc: commentDoc("c0"), before: null })).rejects.toThrow("the disk is full");
  });

  it("keep each comment and each reaction of concurrent calls of the procedures", async () => {
    const host = testHost({ store: datastoreCommentStore(open()) });
    const first = await host.add("Which beds are free?");
    await Promise.all(["ana", "ben"].flatMap((who) => ["+1", "eyes", "heart"].map((reaction) => host.call("react", { target: BEDS, id: first, reaction, on: true }, who))));
    await Promise.all(Array.from({ length: 6 }, (_, index) => host.add(`Reply ${index}`, index % 2 === 0 ? "ana" : "ben", { thread: first })));
    const { threads } = await host.call("list", { target: BEDS }, "ana");
    expect(threads).toHaveLength(1);
    expect(threads[0].comments).toHaveLength(7);
    expect(new Set(threads[0].comments[0].reactions.map(({ by }: { by: string[] }) => by.join()))).toEqual(new Set(["ana,ben"]));
    expect(threads[0].comments[0].reactions).toHaveLength(3);
  });
});
