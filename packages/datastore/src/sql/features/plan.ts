/**
 * The statements that make a store follow the features of a catalog. One table of the adapter keeps each unit that the adapter
 * made. The plan compares the units with it, because a store writes the text of a definition in its own way.
 *
 * - A feature with rows of its own stays in the store when the catalog drops it: a table, a partition, a sequence and a type.
 * - Each other feature goes and comes again when its text changes, with the features whose text names it.
 * - A feature that is in the store already with the same parts gets only its row in the table of the adapter.
 */

import { canonicalJson } from "@mark1russell7/rigor-generators";
import type { StoreFeature } from "../../contract/features.js";
import { DatastoreRefusal } from "../../contract/refusal.js";
import { quotedName, tableName, type SqlDialect } from "../dialect.js";
import { define, read, write, type SqlProgram, type SqlStatement } from "../program.js";
import type { SqlSchema } from "../tables.js";
import { inOrder, withUsers, type FeatureUnit } from "./units.js";
import { alterSequence, dropText, growType, makeText } from "./write.js";

/** The table of the adapter that keeps the features that it made. */
export const FEATURES_TABLE = "_datastore_features";

/** The kinds that have rows or a count of their own, and the types of such rows. */
const WITH_ROWS: readonly StoreFeature["kind"][] = ["table", "partition", "sequence", "type"];
const hasRows = ({ feature: { kind } }: FeatureUnit): boolean => WITH_ROWS.includes(kind);

/** The statements of the features around the statements of the tables. */
export interface FeaturePlan {
  /** The statements before a change of the tables. */
  readonly first: readonly SqlStatement[];
  /** The statements after it. */
  readonly last: readonly SqlStatement[];
}

/** The features of a store, as a plan reads them. */
export interface FeatureState {
  /** The units that the adapter made. */
  readonly units: readonly FeatureUnit[];
  /** The features that are in the store. */
  readonly found: readonly StoreFeature[];
}

const nameOf = (dialect: SqlDialect): string => tableName(dialect, FEATURES_TABLE);
const [ID, UNIT] = ["id", "unit"];

/** This function gives the statement that makes the table of the adapter. */
const tableOfFeatures = (dialect: SqlDialect): SqlStatement => define(`CREATE TABLE IF NOT EXISTS ${nameOf(dialect)} (${quotedName(dialect, ID)} ${dialect.idDefinition}, ${quotedName(dialect, UNIT)} ${dialect.types.text.definition} NOT NULL)${dialect.tableOptions}`);

const forget = (dialect: SqlDialect, { id }: FeatureUnit): SqlStatement => write(`DELETE FROM ${nameOf(dialect)} WHERE ${quotedName(dialect, ID)} = ${dialect.mark(1)}`, [id]);
const remember = (dialect: SqlDialect, unit: FeatureUnit): SqlStatement[] => [
  forget(dialect, unit),
  write(`INSERT INTO ${nameOf(dialect)} (${quotedName(dialect, ID)}, ${quotedName(dialect, UNIT)}) VALUES (${dialect.mark(1)}, ${dialect.mark(2)})`, [unit.id, canonicalJson(unit)]),
];

/** This function reads the units that the adapter made. A store with no table for them has none. */
export function* readUnits(dialect: SqlDialect, tables: ReadonlyMap<string, unknown>): SqlProgram<readonly FeatureUnit[]> {
  if (!tables.has(FEATURES_TABLE)) return [];
  const { rows } = yield read(`SELECT ${quotedName(dialect, UNIT)} FROM ${nameOf(dialect)}`);
  return rows.map((row) => JSON.parse(String(row[UNIT])) as FeatureUnit);
}

const isSame = (a: unknown, b: unknown): boolean => canonicalJson(a) === canonicalJson(b);

/** This function tells if the store has a unit with the same words. */
const isExact = ({ feature, clauses }: FeatureUnit, found: readonly StoreFeature[]): boolean => [feature, ...clauses].every((one) => found.some((other) => isSame(one, other)));

/** This function tells if a new unit is in the store already. It refuses a different definition with the same name. */
function isThere(unit: FeatureUnit, found: readonly StoreFeature[]): boolean {
  const { feature } = unit;
  const placeOf = (one: StoreFeature): string => JSON.stringify([one.kind, one.stored, one.kind === "index" ? "" : (one.owner ?? ""), one.arguments ?? ""]);
  const same = found.find((one) => placeOf(one) === placeOf(feature));
  if (same === undefined) return false;
  if (isExact(unit, found)) return true;
  throw new DatastoreRefusal("BAD_CATALOG", `The store has a different definition with the name "${feature.stored}". Read the features of the store, and use its definition or a new name`);
}

/** This function gives the statement of the text of a feature. */
const made = (dialect: SqlDialect, text: string): SqlStatement => dialect.features!.make(text);

/** This function gives the statements for a unit with rows whose text changed. */
function changed(dialect: SqlDialect, before: FeatureUnit, after: FeatureUnit): SqlStatement[] {
  const { feature } = after;
  if (feature.kind === "sequence") return [made(dialect, alterSequence(dialect, feature)), ...remember(dialect, after)];
  if (feature.kind === "type") return [...growType(dialect, before.feature, feature).map((text) => made(dialect, text)), ...remember(dialect, after)];
  const lines = (unit: FeatureUnit): readonly StoreFeature[] => unit.clauses.filter(({ kind }) => kind !== "partition");
  const others = (unit: FeatureUnit): unknown => [unit.feature, unit.clauses.filter(({ kind }) => kind === "partition")];
  if (dialect.retype === "copy" || !isSame(others(before), others(after))) throw new DatastoreRefusal("BAD_CATALOG", `The table "${feature.stored}" has a text of the store, and its text does not change in place. Make a new table, and move the rows to it`);
  const only = (list: readonly StoreFeature[], other: readonly StoreFeature[]): readonly StoreFeature[] => list.filter((one) => !other.some((two) => isSame(one, two)));
  const [old, next] = [lines(before), lines(after)];
  return [...only(old, next).map((one) => made(dialect, dropText(dialect, one))), ...only(next, old).map((one) => made(dialect, makeText(dialect, one))), ...remember(dialect, after)];
}

/** This function gives the statements that make a store follow the units of a catalog. `isChanged` tells that a table changes too. */
export function featurePlan(dialect: SqlDialect, wanted: readonly FeatureUnit[], { units, found }: FeatureState, isChanged = false): FeaturePlan {
  const known = new Map(units.map((unit) => [unit.id, unit]));
  // The words of the store are in the catalog after an import, and they are not the words that made the feature. Such a unit needs no change.
  const there = wanted.filter((unit) => (known.has(unit.id) ? !isSame(known.get(unit.id), unit) && isExact(unit, found) : isThere(unit, found)));
  const [before, after] = [new Map([...units, ...there].map((unit) => [unit.id, unit])), new Map(wanted.map((unit) => [unit.id, unit]))];
  const isKept = (unit: FeatureUnit): boolean => isSame(unit, after.get(unit.id) ?? null);
  const old = inOrder([...before.values()]);
  const loose = withUsers(old, old.filter((unit) => !hasRows(unit) && (isChanged || !isKept(unit))));
  const drops = old.filter((unit) => loose.has(unit.id) && !hasRows(unit)).reverse();
  const gone = new Set(drops.map(({ id }) => id));
  const makes = wanted.flatMap((unit) => {
    const own = gone.has(unit.id) ? undefined : before.get(unit.id);
    if (own === undefined) return [made(dialect, makeText(dialect, unit.feature, unit.clauses)), ...remember(dialect, unit)];
    if (!isSame(own, unit)) return changed(dialect, own, unit);
    return there.includes(unit) ? remember(dialect, unit) : [];
  });
  const place = dialect.features?.place ?? [];
  return {
    first: drops.length === 0 ? [] : [...place, ...drops.flatMap((unit) => [made(dialect, dropText(dialect, unit.feature)), forget(dialect, unit)])],
    last: makes.length === 0 ? [] : [...place, tableOfFeatures(dialect), ...makes],
  };
}

/** This function reads the features of the store, in the place of their texts. The place in the list of a table is only for a table with its own text. */
export function* readFeatures({ features }: SqlDialect, owned: ReadonlySet<string>): SqlProgram<readonly StoreFeature[]> {
  for (const statement of features!.place) yield statement;
  const found = yield* features!.read(owned);
  return found.map(({ position, ...feature }) => (position === undefined || owned.has(feature.owner ?? "") ? feature : { ...feature, position }));
}

/** This function reads the state of the features for a plan. It reads the store only when the table of the adapter does not have a unit as it is. */
export function* readFeatureState(dialect: SqlDialect, { tables, features }: SqlSchema, have: ReadonlyMap<string, unknown>): SqlProgram<FeatureState> {
  const units = yield* readUnits(dialect, have);
  const isNew = features.some((next) => !units.some((unit) => isSame(unit, next)));
  return { units, found: isNew ? yield* readFeatures(dialect, new Set(tables.keys())) : [] };
}

/** This function gives the statements that drop the tables and the sequences that a failed change made. Such a store has no rollback. */
export const undoUnits = (dialect: SqlDialect, now: readonly FeatureUnit[], first: readonly FeatureUnit[]): SqlStatement[] =>
  [...inOrder(now)].reverse().filter((unit) => hasRows(unit) && !first.some(({ id }) => id === unit.id)).flatMap((unit) => [made(dialect, dropText(dialect, unit.feature)), forget(dialect, unit)]);
