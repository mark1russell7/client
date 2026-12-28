/** The changes of a define form: the read of a list of changes, and the records that a change made. */

import { canonicalJson } from "@mark1russell7/rigor-generators";
import { isRecord } from "@mark1russell7/optional/read";
import type { SchemaChange } from "../catalog/change.js";
import { isLive, type Catalog, type TableRecord } from "../catalog/records.js";
import { recordsIn, type CatalogRecords, type CollectionName, type ContainerRecord } from "../catalog/shapes.js";

/**
 * This function gives the live records of a collection that a change made or changed.
 *
 * @param dropped - With `true`, the answer also has the records that the change dropped.
 */
export function changedRecords<K extends CollectionName>(before: Catalog, after: Catalog, collection: K, { dropped = false }: { readonly dropped?: boolean | undefined } = {}): readonly CatalogRecords[K][] {
  const known = new Map((recordsIn(before, collection) as readonly CatalogRecords[K][]).map((record) => [record.id, canonicalJson(record)] as const));
  return (recordsIn(after, collection) as readonly CatalogRecords[K][]).filter((record) => (dropped || isLive(record)) && known.get(record.id) !== canonicalJson(record));
}

/** This function gives the tables and the containers of each other shape by their ids, also the dropped ones. */
export const containersById = (catalog: Catalog): ReadonlyMap<string, TableRecord | ContainerRecord> => new Map([...catalog.tables, ...recordsIn(catalog, "containers")].map((one) => [one.id, one] as const));

/** This function gives a change with no stamp. A host puts its own stamp in a change, so a caller cannot tell who made it. */
export function withoutStamp(change: SchemaChange): SchemaChange {
  const { stamp: _stamp, ...rest } = change as SchemaChange & { readonly stamp?: unknown };
  return rest as SchemaChange;
}

/** The result of `readChanges`: the changes with no stamp, or the place of the first value that is not a change. */
export type ReadChanges = { readonly ok: true; readonly changes: readonly SchemaChange[] } | { readonly ok: false; readonly index: number; readonly problem: string };

/**
 * This function reads the changes of a call.
 *
 * @param isChange - The test of one value, for example `isChange` of `schemaAlgebra`. This entry does not load the schemas.
 */
export function readChanges(values: readonly unknown[], isChange: (value: unknown) => boolean): ReadChanges {
  const index = values.findIndex((value) => !isRecord(value) || !isChange(value));
  if (index >= 0) return { ok: false, index, problem: `The change ${index + 1} is not a change of a definition. Give its kind in the field op, and the fields of that kind.` };
  return { ok: true, changes: (values as readonly SchemaChange[]).map(withoutStamp) };
}
