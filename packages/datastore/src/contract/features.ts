/** The features of an SQL store in the form of the store, and the records of a catalog for them. */

import { canonicalHash } from "@mark1russell7/rigor-generators";
import { CATALOG_PREFIX, isLive, type Catalog } from "../catalog/records.js";
import { FEATURE_KINDS, FEATURE_PARTS, featurePlace, FEATURES_WITH_ROWS, recordsIn, type FeatureKind, type FeatureParts, type FeatureRecord } from "../catalog/shapes.js";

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
 * A table of the catalog is not a feature, also when the catalog dropped it, because the store keeps its rows. A feature
 * is not in the result when the catalog dropped its table, or when its table is of the adapter.
 */
export function featureRecords(catalog: Catalog, dialect: string, found: readonly StoreFeature[]): readonly FeatureRecord[] {
  const known = new Map(recordsIn(catalog, "features").map((record) => [JSON.stringify([featurePlace(record), record.stored]), record]));
  const tables = new Map(catalog.tables.map((table) => [table.stored, table]));
  /** The ids of the tables, the views and the partitions by stored name. */
  const owners = new Map(catalog.tables.filter(isLive).map(({ stored, id }) => [stored, id]));
  const records: FeatureRecord[] = [];
  const add = ({ owner, ...feature }: StoreFeature): void => {
    if (feature.kind === "table" && tables.has(feature.stored)) return;
    const container = owner === undefined ? undefined : owners.get(owner);
    const own = { ...feature, ...(container === undefined ? {} : { container }) };
    const old = known.get(JSON.stringify([featurePlace(own), own.stored]));
    if (old?.dropped === true) return;
    const id = old?.id ?? `fea-${canonicalHash([own.kind, owner ?? "", own.arguments ?? "", own.stored]).slice(0, 10)}`;
    records.push({ id, name: old?.name ?? own.stored, ...own, ...(own.text === undefined ? {} : { dialect }) });
    // The record of the way that a table divides its rows has the stored name of the table. The table stays the owner.
    if (FEATURES_WITH_ROWS.includes(own.kind) && !(own.kind === "partition" && owners.has(own.stored))) owners.set(own.stored, id);
  };
  const byKind = (a: { kind: FeatureKind }, b: { kind: FeatureKind }): number => FEATURE_KINDS.indexOf(a.kind) - FEATURE_KINDS.indexOf(b.kind);
  let left = [...found].sort(byKind);
  // An index can be a part of a kept view, and a partition can be a part of a partition. So each turn takes one more depth.
  for (let before = Infinity; left.length < before; ) {
    before = left.length;
    left = left.filter((feature) => {
      if (feature.owner !== undefined && !owners.has(feature.owner)) return true;
      add(feature);
      return false;
    });
  }
  const orderOf = ({ container = "", stored, arguments: types = "" }: FeatureRecord): string => JSON.stringify([stored, container, types]);
  // The kinds compare as numbers, because the text "10" comes before the text "2".
  return records.map((record) => [orderOf(record), record] as const).sort(([a, one], [b, two]) => byKind(one, two) || (a < b ? -1 : 1)).map(([, record]) => record);
}

/** This function tells if a stored name is a name of the adapter. No feature has such a name. */
export const isAdapterName = (stored: string): boolean => stored.startsWith(CATALOG_PREFIX) || stored.startsWith("_datastore") || /^(?:ix|ux|fk|feed|tell):/.test(stored);
