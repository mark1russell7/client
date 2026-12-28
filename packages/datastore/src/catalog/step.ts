/** The parts that the typed changes share: the problem of a change, the result of one step, and the edit of one record. */

import { err, type Result } from "@mark1russell7/optional";
import type { CatalogProblem } from "./check.js";
import type { Reader } from "./readers.js";
import { CATALOG_PREFIX, isLive, type Catalog, type CatalogRecord, type Stamp } from "./records.js";
import type { ShapeUser } from "./shape-refs.js";
import { COLLECTION_NAMES, recordsIn, type CatalogRecords, type CollectionName } from "./shapes.js";

/** The codes of the problems of a change. */
export const CHANGE_PROBLEM_CODES = ["BAD_CHANGE", "BAD_CATALOG", "NO_RECORD", "PART_OF_LINK", "HAS_LINKS", "HAS_READERS", "IN_USE", "RESERVED_NAME", "KEPT_FIELD", "BROKEN_RULE"] as const;

/**
 * The code of a refused change.
 *
 * - `BAD_CHANGE`: the change has a wrong form, or its fields do not agree.
 * - `BAD_CATALOG`: a stored catalog has a wrong form, or it is of a different workspace.
 * - `NO_RECORD`: no record with the id can have this change.
 * - `PART_OF_LINK`: the record is a part of a link. The link has the change.
 * - `HAS_LINKS`: the table has live links. Drop them first.
 * - `HAS_READERS`: a view or a formula reads the record. The field `readers` names each one.
 * - `IN_USE`: a live record names the record, for example a key names its fields. The field `users` names each one.
 * - `RESERVED_NAME`: the name of a table or of a container starts with `CATALOG_PREFIX`.
 * - `KEPT_FIELD`: the change gives a record a new value for a field that does not change.
 * - `BROKEN_RULE`: the catalog after the change breaks one of the rules in `CATALOG_RULES`.
 */
export type ChangeProblemCode = (typeof CHANGE_PROBLEM_CODES)[number];

/** One problem of a change. */
export interface ChangeProblem {
  readonly code: ChangeProblemCode;
  /** The problem in words, with the fix. It can hold a name of a person's data. */
  readonly message: string;
  /** The place of the change in the list of changes. */
  readonly change?: number;
  /** The id of the record with the problem. */
  readonly record?: string;
  /** The views and the formulas that read the record, for `HAS_READERS`. */
  readonly readers?: readonly Reader[];
  /** The live records that name the record, for `IN_USE`. */
  readonly users?: readonly ShapeUser[];
  /** The problem of the catalog after the change, for `BROKEN_RULE`. */
  readonly problem?: CatalogProblem;
}

/** A catalog after one change, before the rules check it. */
export type Step = Result<Catalog, ChangeProblem>;

/** A refused change, as the error of a result. */
export interface Refused {
  readonly tag: "err";
  readonly error: ChangeProblem;
}

/** This function refuses a change. */
export const refuse = (code: ChangeProblemCode, message: string, more: Pick<ChangeProblem, "record" | "readers" | "users"> = {}): Refused => err({ code, message, ...more });

/** This function refuses a change of a record that is not live. */
export const noRecord = (what: string, record: string): Refused => refuse("NO_RECORD", `No live ${what} has the id "${record}".`, { record });

/** This function tells if a name is reserved for the tables of the catalog. */
export const isReserved = (name: string): boolean => name.toLowerCase().startsWith(CATALOG_PREFIX);

/** This function refuses a reserved name. */
export const reserved = (record: string): Refused => refuse("RESERVED_NAME", `A name that starts with "${CATALOG_PREFIX}" is reserved for the catalog. Use a different name.`, { record });

/** This function gives a record with no field of the value `undefined`. */
export const compact = <T extends object>(record: T): T => Object.fromEntries(Object.entries(record).filter(([, value]) => value !== undefined)) as T;

/** This function gives a new record with the stamp of its change. */
export const made = <T extends CatalogRecord>(record: T, stamp: Stamp | undefined): T => compact({ ...record, by: stamp?.by, at: stamp?.at });

/** This function gives a changed record with the stamp of its change. */
export const edited = <T extends CatalogRecord>(record: T, stamp: Stamp | undefined): T => compact(stamp === undefined ? record : { ...record, changed: stamp });

/** This function gives the live record with an id. */
export const liveOf = <T extends CatalogRecord>(records: readonly T[], id: string): T | undefined => records.find((record) => record.id === id && isLive(record));

/** This function gives the records with one changed record. */
export const withOne = <T extends CatalogRecord>(records: readonly T[], next: T): T[] => records.map((record) => (record.id === next.id ? next : record));

/** This function gives the stored name of a new record: its first name, or its id when a record had that stored name before. */
export const storedName = (records: readonly { readonly stored: string }[], name: string, id: string): string => (records.some(({ stored }) => stored.toLowerCase() === name.toLowerCase()) ? id : name);

/** This function gives a catalog with a new list of one collection. */
export const withRecords = <K extends CollectionName>(catalog: Catalog, collection: K, records: readonly CatalogRecords[K][]): Catalog => ({ ...catalog, [collection]: records });

/** This function gives the collection that has a record with an id, or nothing. */
export const collectionOf = (catalog: Catalog, id: string): CollectionName | undefined => COLLECTION_NAMES.find((collection) => recordsIn(catalog, collection).some((record) => record.id === id));

/** The records with a place in a store: the tables and the containers with no namespace have their names in one place. */
export const storedInNamespace = (catalog: Catalog, namespace: string | undefined): { readonly stored: string }[] => [...catalog.tables.filter((table) => namespace === undefined || table.namespace === namespace), ...recordsIn(catalog, "containers").filter((container) => container.namespace === namespace)];

/**
 * This function gives the ids of the parts of a record that `take` accepts, at each depth. A link has a join table and
 * columns, and a table has columns. A container has fields, and a field has nested fields. Each container has keys, indexes and rules. A table has its features.
 */
export function partsOf(catalog: Catalog, root: string, take: (record: CatalogRecord, collection: CollectionName) => boolean): string[] {
  const owners = new Set([root]);
  const found: string[] = [];
  const own = <K extends CollectionName>(collection: K, isPart: (record: CatalogRecords[K]) => boolean): boolean => {
    const parts = recordsIn(catalog, collection).filter((record) => !owners.has(record.id) && isPart(record) && take(record, collection));
    for (const { id } of parts) {
      owners.add(id);
      found.push(id);
    }
    return parts.length > 0;
  };
  own("tables", ({ link }) => link === root);
  own("columns", ({ link, table }) => link === root || owners.has(table));
  // Each turn takes one more depth of the nested fields.
  while (own("fields", ({ container, parent }) => owners.has(container) || (parent !== undefined && owners.has(parent))));
  for (const collection of ["keys", "indexes", "rules"] as const) own(collection, ({ container }) => owners.has(container));
  // A feature can be a part of a feature, for example an index of a kept view.
  while (own("features", ({ container }) => container !== undefined && owners.has(container)));
  return found;
}
