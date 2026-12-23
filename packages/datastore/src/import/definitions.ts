/**
 * The definitions of a store that exists, as data. A reader of one product gives them, and the import and the drift check
 * read them. The form knows shapes only, so a table of SQL and a collection of documents have the same form.
 */

import { canonicalHash } from "@mark1russell7/rigor-generators";
import type { DeleteRule } from "../catalog/records.js";
import type { IndexRecord, ValueType } from "../catalog/shapes.js";

/** The place of a field in a container: its stored key, after the keys of the fields that hold it. A column has one key. */
export type FieldPath = readonly string[];

/** The word in `holds` for each type of a column that has no storage form of its own, for example `json`. */
export const OTHER_TYPES = "*";

/** The count of the documents that have each type of a value. A list gives the types of its items with the start `array of`. */
export type SeenTypes = Readonly<Record<string, number>>;

/** One field of a container of a store. */
export interface StoreField {
  readonly path: FieldPath;
  /** The type of the value. */
  readonly value: ValueType;
  /** For a table: the type of the column in a catalog. */
  readonly type?: string;
  /** For a table: the other types of a column that the store keeps in the same form. `OTHER_TYPES` is each type with no form of its own. */
  readonly holds?: readonly string[];
  /** The type in the words of the store, for example `VARCHAR(80)`. */
  readonly declared?: string;
  /** This field tells if the store refuses an empty value. It is absent when the store holds no such rule. */
  readonly required?: boolean;
  /** For a field that the reader inferred: the count of the documents that have it. */
  readonly seen?: number;
  /** For a field that the reader inferred: the types of its values. */
  readonly types?: SeenTypes;
}

/** One key of a container of a store: the fields whose values are in the container one time. */
export interface StoreKey {
  readonly name: string;
  readonly fields: readonly FieldPath[];
  readonly primary?: boolean;
}

/** One index of a container of a store. */
export interface StoreIndex {
  readonly name: string;
  readonly fields: readonly FieldPath[];
  readonly kind: IndexRecord["kind"];
}

/** One link of a table of a store: a column whose value is the key of a row of a table. */
export interface StoreLink {
  readonly field: string;
  /** The stored name of the table that the column points to. */
  readonly table: string;
  readonly onDelete: DeleteRule;
}

/** One container of a store. */
export interface StoreContainerDefinition {
  readonly shape: "table" | "document";
  readonly stored: string;
  /** This field is `true` when the store declares the fields. Then the reader inferred no field from the documents. */
  readonly declared: boolean;
  /** For inferred fields: the count of the documents that the reader read. */
  readonly documents?: number;
  /** For inferred fields: `true` when the reader read each document. */
  readonly complete?: boolean;
  readonly fields: readonly StoreField[];
  readonly keys: readonly StoreKey[];
  readonly indexes: readonly StoreIndex[];
  readonly links: readonly StoreLink[];
  /** The parts of the container that a catalog cannot hold, in words. */
  readonly notes?: readonly string[];
}

/** The definitions of one store. */
export interface StoreDefinitions {
  /** The kind of the store, for example `sqlite`. */
  readonly system: string;
  /** This field is `true` when the store declares each container. Else a container with no record can be absent. */
  readonly declared: boolean;
  readonly containers: readonly StoreContainerDefinition[];
  /** The parts of the store that a catalog cannot hold, in words. */
  readonly notes?: readonly string[];
}

/** This function gives one text for a path. Two different paths have two different texts. */
export const pathKey = (path: FieldPath): string => JSON.stringify(path);

/** This function gives one text for a list of fields. */
export const pathsKey = (paths: readonly FieldPath[]): string => JSON.stringify(paths);

/** This function gives the words of a path for a person. */
// path-check: the words of a field path for a person, not a procedure path.
export const pathWords = (path: FieldPath): string => path.join(".");

/**
 * This function gives a hash of the definitions that the store declares. A plan of a migration keeps it. An inferred field
 * is not a part of it, because a new document can change such a field and no person changed a definition. A collection that
 * has only its first key is not a part of it for the same reason: the first document makes it.
 */
export function definitionsHash({ system, containers }: StoreDefinitions): string {
  const bare = ({ declared: has, keys, indexes, links }: StoreContainerDefinition): boolean => !has && keys.every(({ primary }) => primary === true) && indexes.length === 0 && links.length === 0;
  const declared = containers.filter((one) => !bare(one)).map(({ shape, stored, declared: has, fields, keys, indexes, links }) => ({ shape, stored, declared: has, fields: has ? byText(fields) : [], keys: byText(keys), indexes: byText(indexes), links: byText(links) }));
  return canonicalHash({ system, containers: byText(declared) });
}

/** This function puts a list in an order that comes only from its items. */
function byText<T>(items: readonly T[]): T[] {
  return items
    .map((item) => ({ item, key: canonicalHash(item) }))
    .sort((a, b) => (a.key < b.key ? -1 : 1))
    .map(({ item }) => item);
}
