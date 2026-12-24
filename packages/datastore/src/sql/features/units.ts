/** The features of a catalog as units. A unit is a feature that a statement of its own makes, with the clauses in that statement. */

import { isLive, type Catalog } from "../../catalog/records.js";
import { FEATURE_FORMS, recordsIn, type FeatureRecord } from "../../catalog/shapes.js";
import { storeFeature, type StoreFeature } from "../../contract/features.js";
import { DatastoreRefusal } from "../../contract/refusal.js";
import type { SqlDialect, SqlFeatures } from "../dialect.js";
import { mentions } from "./tokens.js";
import { checkTexts, clauseOf, isDivision, isValueList, makeText } from "./write.js";

/** One feature with the clauses of its statement. */
export interface FeatureUnit {
  /** The id of the record of the feature. */
  readonly id: string;
  readonly feature: StoreFeature;
  readonly clauses: readonly StoreFeature[];
}

/** The order of the kinds, when no text names a different feature. */
const ORDER = ["type", "sequence", "table", "partition", "routine", "generated", "check", "index", "view", "kept-view", "trigger"];

/** This function refuses a feature with its name and the reason. */
const refuse = (name: string, reason: string): never => {
  throw new DatastoreRefusal("BAD_CATALOG", `The store cannot keep the feature "${name}". ${reason}`);
};

/** This function gives the features of a dialect, or refuses the record. It also refuses a kind that the product does not have. */
function checked(dialect: SqlDialect, { name, kind, where, dialect: system }: FeatureRecord): SqlFeatures {
  const features = dialect.features ?? refuse(name, "The adapter keeps tables only.");
  const reason = features.without[`feature-${kind}`] ?? (where === undefined ? undefined : features.without["feature-partial-index"]);
  if (reason !== undefined) refuse(name, reason);
  if (system !== undefined && system !== dialect.system) refuse(name, `Its texts are for the store ${system}, and this store is ${dialect.system}. Write its texts for this store.`);
  return features;
}

/** This function tells if a feature is a line in the list of its table. */
const isLine = ({ kind }: Pick<FeatureRecord, "kind">): boolean => kind === "check" || kind === "generated";

/** This function gives the live features of a catalog. */
const liveFeatures = (catalog: Catalog): FeatureRecord[] => recordsIn(catalog, "features").filter(isLive);

/** This function gives the checks and the generated columns in the text of a table of a catalog. Only a dialect that copies its tables has them there. */
export function clausesOfTable(dialect: SqlDialect, catalog: Catalog, table: string): readonly string[] {
  if (dialect.retype !== "copy") return [];
  return liveFeatures(catalog)
    .filter((record) => record.container === table && isLine(record))
    // The columns come before the first rule of a table.
    .sort((a, b) => Number(a.kind === "check") - Number(b.kind === "check"))
    .map((record) => {
      const feature = storeFeature(record, undefined);
      checkTexts(checked(dialect, record), feature);
      return clauseOf(dialect, feature);
    });
}

/** This function tells if a text of a unit names a feature, or if the unit is a part of it. The values of a list are words of a person, so they name nothing. */
const needs = ({ feature, clauses }: FeatureUnit, stored: string): boolean =>
  !isValueList(feature) && (feature.owner === stored || [feature, ...clauses].some((one) => [one.text, one.where, one.options, one.type].some((text) => text !== undefined && mentions(text, stored))));

/** This function gives the units in an order where each one comes after the units that its texts name. A loop keeps the order of the kinds. */
export function inOrder(units: readonly FeatureUnit[]): readonly FeatureUnit[] {
  const seen = new Set<string>();
  const ordered: FeatureUnit[] = [];
  const byKind = [...units].sort((a, b) => ORDER.indexOf(a.feature.kind) - ORDER.indexOf(b.feature.kind));
  const visit = (unit: FeatureUnit): void => {
    if (seen.has(unit.id)) return;
    seen.add(unit.id);
    for (const other of byKind) if (other !== unit && !seen.has(other.id) && needs(unit, other.feature.stored)) visit(other);
    ordered.push(unit);
  };
  byKind.forEach(visit);
  return ordered;
}

/** This function gives some units and each unit that needs one of them, at each depth. */
export function withUsers(units: readonly FeatureUnit[], first: readonly FeatureUnit[]): ReadonlySet<string> {
  const found = new Map(first.map((unit) => [unit.id, unit]));
  // A new item of a map comes later in the same loop.
  for (const unit of found.values()) for (const other of units) if (!found.has(other.id) && needs(other, unit.feature.stored)) found.set(other.id, other);
  return new Set(found.keys());
}

/**
 * This function gives the units of the live features of a catalog, in the order that makes them.
 *
 * @throws DatastoreRefusal with the code `BAD_CATALOG` for a feature that the store cannot keep
 */
export function featureUnits(dialect: SqlDialect, catalog: Catalog): readonly FeatureUnit[] {
  const live = liveFeatures(catalog);
  const own = new Map(catalog.tables.map(({ id, stored }) => [id, stored]));
  const byId = new Map(live.map((record) => [record.id, record]));
  const units = new Map<string, FeatureUnit & { readonly clauses: StoreFeature[] }>();
  const lines: { readonly table: string; readonly feature: StoreFeature }[] = [];
  for (const record of live) {
    const { id, name, kind, container } = record;
    const holder = container === undefined ? undefined : byId.get(container);
    const feature = storeFeature(record, container === undefined ? undefined : (own.get(container) ?? holder?.stored));
    checkTexts(checked(dialect, record), feature);
    if (isLine(record) && holder !== undefined && holder.kind !== "table") refuse(name, "A check and a generated column are parts of a table.");
    if (isDivision(feature) && holder?.kind !== "table") refuse(name, "The partitions of a table are a part of its first statement. Only a table with its own text can have them.");
    if (holder !== undefined && (isLine(record) || isDivision(feature))) lines.push({ table: holder.id, feature });
    // The text of the table has the line already.
    else if (!isLine(record) || dialect.retype !== "copy") units.set(id, { id, feature, clauses: [] });
    if (FEATURE_FORMS[kind].owner === "needs" && feature.owner === undefined) refuse(name, "Its table is not in the catalog.");
  }
  for (const { table, feature } of lines) units.get(table)!.clauses.push(feature);
  for (const { feature, clauses } of units.values()) makeText(dialect, feature, clauses);
  return inOrder([...units.values()]);
}
