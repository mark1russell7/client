/** The features of an SQL store in the form of the store, and the records of a catalog for them. */

import { canonicalHash } from "@mark1russell7/rigor-generators";
import { CATALOG_PREFIX, isLive, type Catalog } from "../catalog/records.js";
import { FEATURE_KINDS, FEATURE_PARTS, featurePlace, recordsIn, type FeatureParts, type FeatureRecord } from "../catalog/shapes.js";

/** One feature as a store has it. It has the stored name of its table, and no id and no name of a person. */
export interface StoreFeature extends FeatureParts, Pick<FeatureRecord, "kind" | "stored" | "text"> {
  /** The stored name of the table or the view that the feature is a part of. */
  readonly owner?: string;
}

/** This function gives the form of a store for a record. `owner` is the stored name of its table. */
export function storeFeature(record: FeatureRecord, owner: string | undefined): StoreFeature {
  const parts = Object.fromEntries(FEATURE_PARTS.filter((part) => record[part] !== undefined).map((part) => [part, record[part]]));
  return { kind: record.kind, stored: record.stored, ...(owner === undefined ? {} : { owner }), ...(record.text === undefined ? {} : { text: record.text }), ...parts };
}

/**
 * This function gives the records of the features that a store has. A feature that the catalog has already keeps its id and its
 * name. The id of a new one is a hash of its place, so a second read gives the same records. The records are in the order of their
 * kinds and names, because a store gives them in the order of their makes.
 *
 * A table of the catalog is not a feature, also when the catalog dropped it, because the store keeps its rows.
 */
export function featureRecords(catalog: Catalog, dialect: string, found: readonly StoreFeature[]): readonly FeatureRecord[] {
  const known = new Map(recordsIn(catalog, "features").map((record) => [JSON.stringify([featurePlace(record), record.stored]), record]));
  const tables = new Map(catalog.tables.map((table) => [table.stored, table]));
  /** The ids of the tables and the views by stored name. The kinds with rows are first in the list, so an owner is there before its parts. */
  const owners = new Map(catalog.tables.filter(isLive).map(({ stored, id }) => [stored, id]));
  const records: FeatureRecord[] = [];
  // An index can be a part of a kept view, and a partition can be a part of a partition.
  for (const { owner, ...feature } of [...found].sort((a, b) => FEATURE_KINDS.indexOf(a.kind) - FEATURE_KINDS.indexOf(b.kind))) {
    if (feature.kind === "table" && tables.has(feature.stored)) continue;
    const container = owner === undefined ? undefined : owners.get(owner);
    // The table of the feature is dropped in the catalog, or it is a table of the adapter.
    if (owner !== undefined && container === undefined) continue;
    const { position, ...rest } = feature;
    const own = { ...rest, ...(container === undefined ? {} : { container }), ...(position === undefined || tables.has(owner!) ? {} : { position }) };
    const old = known.get(JSON.stringify([featurePlace(own), own.stored]));
    if (old?.dropped === true) continue;
    const id = old?.id ?? `fea-${canonicalHash([own.kind, owner ?? "", own.arguments ?? "", own.stored]).slice(0, 10)}`;
    records.push({ id, name: old?.name ?? own.stored, ...own, ...(own.text === undefined ? {} : { dialect }) });
    if (own.kind === "table" || own.kind === "view" || own.kind === "kept-view") owners.set(own.stored, id);
  }
  const orderOf = ({ kind, container = "", stored, arguments: types = "" }: FeatureRecord): string => JSON.stringify([FEATURE_KINDS.indexOf(kind), stored, container, types]);
  return records.map((record) => [orderOf(record), record] as const).sort(([a], [b]) => (a < b ? -1 : 1)).map(([, record]) => record);
}

/** This function tells if a stored name is a name of the adapter. No feature has such a name. */
export const isAdapterName = (stored: string): boolean => stored.startsWith(CATALOG_PREFIX) || stored.startsWith("_datastore") || /^(?:ix|ux|fk|feed|tell):/.test(stored);
