/**
 * The one program of the data operations. It writes, patches, lists and deletes the records of a container, and it does
 * not read the shape. The suite starts it on each shape that an adapter keeps.
 */

import assert from "node:assert/strict";
import type { Catalog } from "../catalog/records.js";
import type { CapabilityId } from "../contract/capabilities.js";
import type { ContainerData, DataRecord } from "../contract/operations.js";
import { CONTRACT_CATALOG } from "./fixtures.js";

/** One shape for the program: its container, and the values of its records. */
export interface OperationsCase {
  readonly shape: ContainerData["shape"];
  readonly container: string;
  /** The lines that the program uses. A store that has one of them as `none` does not keep the shape. */
  readonly needs: readonly CapabilityId[];
  readonly catalog: Catalog;
  readonly first: unknown;
  readonly fields: Readonly<Record<string, unknown>>;
  /** The value after the patch. */
  readonly next: unknown;
  /** The value in a list, with only the parts that each store gives. */
  readonly listed: Readonly<Record<string, unknown>>;
}

/** This function gives the catalog of the suite with one container more. */
const withContainer = (shape: "key" | "document" | "file", name: string): Catalog => ({ ...CONTRACT_CATALOG, containers: [{ id: `ctr-${name.padEnd(10, "0")}`, shape, name, title: name, stored: `s-${name}` }] });

/** This function gives a case whose list has the full value of a record. */
const full = (one: Omit<OperationsCase, "listed"> & { readonly next: Readonly<Record<string, unknown>> }): OperationsCase => ({ ...one, listed: one.next });

/** The cases of the program, one for each shape. */
export const OPERATIONS_CASES: readonly OperationsCase[] = [
  full({ shape: "table", container: "people", needs: ["one-record"], catalog: CONTRACT_CATALOG, first: { s_name: "Ada", s_age: 36 }, fields: { s_age: 37 }, next: { s_name: "Ada", s_age: 37 } }),
  full({ shape: "key", container: "cache", needs: ["key-value", "key-scan"], catalog: withContainer("key", "cache"), first: { name: "Ada", age: 36 }, fields: { age: 37 }, next: { name: "Ada", age: 37 } }),
  full({ shape: "document", container: "letters", needs: ["document-value", "document-list"], catalog: withContainer("document", "letters"), first: { title: "Ada", more: { pages: 1 } }, fields: { more: { pages: 2 } }, next: { title: "Ada", more: { pages: 2 } } }),
  {
    shape: "file",
    container: "papers",
    needs: ["file-value", "file-list"],
    catalog: withContainer("file", "papers"),
    first: { type: "text/plain", bytes: Uint8Array.of(1) },
    fields: { bytes: Uint8Array.of(1, 2) },
    next: { type: "text/plain", bytes: Uint8Array.of(1, 2) },
    listed: { name: "a:1", type: "text/plain", size: 2 },
  },
];

const ids = (records: readonly DataRecord[]): string[] => records.map(({ id }) => id);

/** This function starts the program on an empty container. It leaves three records in the container. */
export async function runOperations(data: ContainerData, { first, fields, next, listed }: Pick<OperationsCase, "first" | "fields" | "next" | "listed">): Promise<void> {
  await data.write("a:1", first);
  assert.deepEqual((await data.get("a:1"))?.value, first, "the record after a write");
  assert.deepEqual((await data.patch("a:1", fields))?.value, next, "the answer of a patch");
  assert.deepEqual((await data.get("a:1"))?.value, next, "the record after a patch");
  assert.equal(await data.writeMany(["b:1", "a:2", "a:10"].map((id) => ({ id, value: first }))), 3, "the count of a bulk write");
  assert.deepEqual(ids(await data.list()), ["a:1", "a:10", "a:2", "b:1"], "the records in the order of their names");
  assert.deepEqual(ids(await data.list({ prefix: "a:", after: "a:1", limit: 1 })), ["a:10"], "the second page of a prefix");
  const value = (await data.list({ prefix: "a:1", limit: 1 }))[0]!.value as Readonly<Record<string, unknown>>;
  assert.deepEqual(Object.fromEntries(Object.keys(listed).map((name) => [name, value[name]])), listed, "the value of a record in a list");
  const streamed: DataRecord[] = [];
  for await (const record of data.stream({ prefix: "a:" })) streamed.push(record);
  assert.deepEqual(ids(streamed), ["a:1", "a:10", "a:2"], "the records of a stream");
  assert.deepEqual([await data.get("no"), await data.patch("no", fields)], [undefined, undefined], "a read and a patch of a missing record");
  assert.deepEqual([await data.delete("a:1"), await data.delete("a:1"), await data.get("a:1")], [true, false, undefined], "a delete, a second delete, and the record after them");
}
