/** The steps of a person who makes a container of documents through the procedures. A fake server and a real server run the same steps. */

import { rejects } from "@mark1russell7/rigor-testkit";
import { createRegistry, invokePath, outputValue, type ProcedureRegistry } from "@procedures/client";
import { expect } from "vitest";
import type { Catalog, SchemaChange } from "../src/catalog/index.js";
import type { Datastore } from "../src/contract/index.js";
import type { StoreChangeOutput } from "../src/document/procedure-schemas.js";
import type { OpenStoreHost } from "../src/document/procedures.js";
import { createDatastoreModule } from "../src/module.js";
import { DOCS, documentCatalog, NESTED } from "./documents.js";

/** This function gives the procedures of a host with a function for its open stores. */
export const openStoreHost = (openStoreOf?: OpenStoreHost): ProcedureRegistry => createRegistry(createDatastoreModule(openStoreOf === undefined ? {} : { openStoreOf }));

/** This function starts one procedure of a host and gives its answer. */
export const callIn = async <T = unknown>(host: ProcedureRegistry, path: string, input: unknown): Promise<T> => (await outputValue(await invokePath(path.split("."), input, { registry: host }))) as T;

/** The changes that make a container with the records of a catalog. A change gives no stored name, because the catalog makes it from the name. */
export const making = (catalog: Catalog): SchemaChange[] =>
  (["containers", "fields", "rules", "keys", "indexes"] as const).flatMap((collection) =>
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
