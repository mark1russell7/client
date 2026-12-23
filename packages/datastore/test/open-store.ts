/** The steps of a person who makes a container of documents through the procedures. A fake server and a real server run the same steps. */

import { rejects } from "@mark1russell7/rigor-testkit";
import { createRegistry, invokePath, outputValue, type ProcedureRegistry } from "@procedures/client";
import { expect } from "vitest";
import type { Catalog, SchemaChange } from "../src/catalog/index.js";
import type { Datastore } from "../src/contract/index.js";
import type { StoreChangeOutput } from "../src/document/procedure-schemas.js";
import type { OpenStoreHost } from "../src/document/procedures.js";
import { createDatastoreModule, type DatastoreHostOptions } from "../src/module.js";
import { DOCS, documentCatalog, NESTED } from "./documents.js";

/** This function gives the procedures of a host with a function for its open stores, and its other options. */
export const openStoreHost = (openStoreOf?: OpenStoreHost, more: DatastoreHostOptions = {}): ProcedureRegistry => createRegistry(createDatastoreModule({ ...more, ...(openStoreOf !== undefined && { openStoreOf }) }));

/** This function starts one procedure of a host and gives its answer. */
export const callIn = async <T = unknown>(host: ProcedureRegistry, path: string, input: unknown): Promise<T> => (await outputValue(await invokePath(path.split("."), input, { registry: host }))) as T;

/** The changes that make a container with the records of a catalog. A change gives no stored name, because the catalog makes it from the name. */
export const making = (catalog: Catalog): SchemaChange[] =>
  (["containers", "fields", "rules", "keys", "indexes", "relations"] as const).flatMap((collection) =>
    (catalog[collection] ?? []).map((record) => ({ op: "add-record", collection, record: Object.fromEntries(Object.entries(record).filter(([field]) => field !== "stored")) }) as unknown as SchemaChange),
  );

/** A container with nested fields, a rule, a key, an index on a nested field and an index of the words. */
export const RULED = documentCatalog({ ...NESTED, rules: [{ id: "rul-title00000", container: DOCS, name: "short", field: "fld-title00000", schema: { maxLength: 5 } }] });

/** This function makes the container `RULED` in an empty store through the procedures. Then it writes good and bad documents. */
export async function makeAndRefuse(store: Datastore<SchemaChange>): Promise<void> {
  const host = openStoreHost(({ store: id }) => (id === "garden" ? store : undefined));
  const answer = await callIn<StoreChangeOutput>(host, "datastore.store.change", { store: "garden", changes: making(RULED) });
  expect(answer).toMatchObject({ ok: true, records: making(RULED).length });
  expect(JSON.parse(JSON.stringify(answer))).toEqual(answer);
  expect(answer.ok && answer.catalog).toEqual(store.catalog);

  const docs = store.documents("docs");
  const buyer = { mail: "a@x", active: true };
  await docs.set("a", { title: "one", buyer, lines: [{ sku: "s", n: 1 }] });
  for (const bad of [{}, { title: "too long" }, { title: "two", lines: [{ sku: "s", n: "1" }] }, { title: "two", buyer: { other: 1 } }, { title: "two", buyer }]) {
    expect(await rejects(() => docs.set("b", bad), JSON.stringify(bad))).toMatchObject({ code: "BAD_ROWS" });
  }
  expect((await docs.list()).map(({ id }) => id)).toEqual(["a"]);

  const { indexes } = await callIn<{ indexes: { id: string }[] }>(host, "datastore.document.indexes", { store: "garden", container: "docs" });
  expect([...indexes].sort((a, b) => (a.id < b.id ? -1 : 1))).toEqual([
    { id: "idx-lines00000", kind: "value" },
    { id: "idx-words00000", kind: "text" },
    { id: "key-buyer00000", kind: "key" },
  ]);
  expect(await callIn(host, "datastore.document.search", { store: "garden", container: "docs", text: "ONE" })).toMatchObject({ ok: true, documents: [{ id: "a" }] });
}

/** This function makes a graph with two kinds of nodes and one kind of edges in an empty store through the procedures. Then it writes good and bad edges. */
export async function makeGraphAndRefuse(store: Datastore<SchemaChange>): Promise<void> {
  const host = openStoreHost(({ store: id }) => (id === "garden" ? store : undefined));
  const [container, own] = ["ctr-map0000000", { container: "ctr-map0000000", order: 0 }];
  const kind = (id: string, name: string, type: "node" | "edge") => ({ ...own, id, kind: type, name });
  const add = (collection: string, records: readonly object[]) => records.map((record) => ({ op: "add-record", collection, record }));
  const changes = [
    ...add("containers", [{ id: container, shape: "graph", name: "map", title: "Map" }]),
    ...add("fields", [
      kind("fld-person0000", "person", "node"),
      kind("fld-town000000", "town", "node"),
      kind("fld-livesin000", "lives in", "edge"),
      { ...own, id: "fld-name000000", parent: "fld-person0000", kind: "field", name: "name", value: { type: "string" }, required: true },
      { ...own, id: "fld-since00000", parent: "fld-livesin000", kind: "field", name: "since", value: { type: "integer" } },
    ]),
    ...add("indexes", [{ id: "idx-name000000", container, name: "by name", fields: ["fld-name000000"], kind: "value" }]),
    ...add("rules", [{ id: "rul-since00000", container, name: "after 1900", field: "fld-since00000", schema: { minimum: 1900 } }]),
    ...add("relations", [{ id: "rel-livesin000", name: "lives in", left: { container, part: "fld-person0000" }, right: { container, part: "fld-town000000" }, via: "fld-livesin000", cardinality: "many-to-many" }]),
  ];
  expect(await callIn(host, "datastore.store.change", { store: "garden", changes })).toMatchObject({ ok: true, records: changes.length });
  const call = <T = unknown>(name: string, input: object): Promise<T> => callIn<T>(host, `datastore.graph.${name}`, { store: "garden", container: "map", ...input });
  const [person, town, lives] = [{ part: "node", kind: "person" }, { part: "node", kind: "town" }, { part: "edge", kind: "lives in" }];
  const [ada, bern] = [{ kind: "person", id: "a" }, { kind: "town", id: "b" }];
  for (const input of [{ ...person, id: "a", value: { name: "Ada" } }, { ...town, id: "b", value: {} }, { ...lives, id: "1", value: { since: 1999 }, from: ada, to: bern }]) expect(await call("set", input)).toEqual({ ok: true, changed: true });
  for (const [bad, input] of Object.entries({
    "an edge between wrong kinds": { value: {}, from: bern, to: ada },
    "an edge to a node that is not there": { value: {}, from: ada, to: { kind: "town", id: "c" } },
    "an edge with a value that breaks a rule": { value: { since: 1 }, from: ada, to: bern },
  })) expect(await call("set", { ...lives, id: "2", ...input }), bad).toMatchObject({ ok: false, code: "BAD_ROWS" });
  const edge = { id: "1", value: { since: 1999 }, version: expect.any(String), from: { kind: "fld-person0000", id: "a" }, to: { kind: "fld-town000000", id: "b" } };
  expect(await call("get", { ...lives, id: "1" })).toEqual({ ok: true, entry: edge });
  expect(await call("get", { ...lives, id: "2" })).toEqual({ ok: true, entry: null });
  expect(await call("list", lives)).toEqual({ ok: true, entries: [edge] });
  expect(await call("find", { ...person, index: "by name", values: ["Ada"] })).toMatchObject({ ok: true, entries: [{ id: "a", value: { name: "Ada" } }] });
  expect(await call("indexes", {})).toEqual({ ok: true, indexes: [{ id: "idx-name000000", kind: "value" }] });
  expect(await call("delete", { ...person, id: "a" })).toMatchObject({ ok: false, code: "BAD_ROWS" });
  expect([await call("delete", { ...lives, id: "1" }), await call("delete", { ...person, id: "a" }), await call("delete", { ...person, id: "a" })]).toEqual([true, true, false].map((changed) => ({ ok: true, changed })));
}
