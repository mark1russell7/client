/**
 * The records of the catalog of a datastore. The catalog tells which tables, columns and links a store has. The records of
 * each other shape are in the file `shapes.ts`.
 *
 * - The `id` of a record is its identity. Each reference in a record, a query or a formula is an id, and an id does not change.
 * - The `name` is for a person, and it can change. A rename writes one record.
 * - The `stored` name is the key in the store, and it does not change. Thus a rename writes no row.
 * - A drop sets `dropped`, and the record stays. Thus the catalog does not give its id or its stored name again.
 */

import type { CollectionName, ShapeRecords } from "./shapes.js";

/** The kinds of a table record: a table, a view, a view whose rows the store keeps, and the join table of a link. */
export const TABLE_KINDS = ["table", "view", "kept-view", "join"] as const;

/** The kind of a table record. */
export type TableKind = (typeof TABLE_KINDS)[number];

/** The sides of a link. In a link from one row to many rows, the left side has the one row. */
export const SIDES = ["left", "right"] as const;

/** A side of a link. */
export type Side = (typeof SIDES)[number];

/** The cardinalities of a link. */
export const CARDINALITIES = ["one-to-one", "one-to-many", "many-to-many"] as const;

/** The cardinalities of a link with one `ref` column. */
export const ONE_CARDINALITIES = ["one-to-one", "one-to-many"] as const;

/** The cardinality of a link. */
export type Cardinality = (typeof CARDINALITIES)[number];

/**
 * The delete rules of a link: what occurs when a person deletes a row that the link points to.
 *
 * - `refuse` keeps the row.
 * - `cascade` also deletes the rows that point to it.
 * - `clear` empties the cells that point to it. In a link from many to many, it removes the pairs.
 */
export const DELETE_RULES = ["refuse", "cascade", "clear"] as const;

/** A delete rule of a link. */
export type DeleteRule = (typeof DELETE_RULES)[number];

/** The type of a column whose cells hold the id of a row of a different table. */
export const REF_TYPE = "ref";

/** The type of a column that a program calculates. */
export const FORMULA_TYPE = "formula";

/** The type of a column whose cells hold files. A cell is a list of the names of media documents, and each document has one file. */
export const FILE_TYPE = "file";

/** The type of a column whose cells hold a vector: a list of numbers that a model made. */
export const VECTOR_TYPE = "vector";

/** The start of the names of the tables of the catalog. These names are reserved. */
export const CATALOG_PREFIX = "catalog-";

/** The form of the id of each collection: a prefix, and ten lowercase letters or digits. */
export const ID_PATTERNS: Readonly<Record<CollectionName, RegExp>> = {
  tables: /^tbl-[a-z0-9]{10}$/,
  columns: /^col-[a-z0-9]{10}$/,
  links: /^lnk-[a-z0-9]{10}$/,
  namespaces: /^nsp-[a-z0-9]{10}$/,
  containers: /^ctr-[a-z0-9]{10}$/,
  fields: /^fld-[a-z0-9]{10}$/,
  keys: /^key-[a-z0-9]{10}$/,
  indexes: /^idx-[a-z0-9]{10}$/,
  rules: /^rul-[a-z0-9]{10}$/,
  relations: /^rel-[a-z0-9]{10}$/,
  features: /^fea-[a-z0-9]{10}$/,
};

/** A person and a time, as an ISO 8601 text. */
export interface Stamp {
  readonly by: string;
  readonly at: string;
}

/** The fields that each record has. */
export interface CatalogRecord {
  /** The identity of the record. The catalog gives it one time. */
  readonly id: string;
  /** This field is `true` after a drop. A live record does not have it. */
  readonly dropped?: true;
  /** The person who made the record. */
  readonly by?: string;
  /** The time when the person made the record, as an ISO 8601 text. */
  readonly at?: string;
  /** The last change of the record. */
  readonly changed?: Stamp;
}

/** One record for each table, view and join table. */
export interface TableRecord extends CatalogRecord {
  /** The name that a person sees and writes in a query. */
  readonly name: string;
  /** The title on a page. */
  readonly title: string;
  readonly kind: TableKind;
  /** The name of the collection in the store. It does not change. */
  readonly stored: string;
  /** For a table and a join table: the id of its namespace. A table with no namespace is in the first level. The names of the tables are different in the full catalog. */
  readonly namespace?: string;
  /** For a join table: the id of the link that owns it. */
  readonly link?: string;
  /** For a view: its query, with ids in the place of names. */
  readonly query?: Readonly<Record<string, unknown>>;
}

/** One record for each column. */
export interface ColumnRecord extends CatalogRecord {
  /** The id of the table. */
  readonly table: string;
  /** The name that a person sees and writes in a query. */
  readonly name: string;
  /** The key of the cells in the store. It does not change. */
  readonly stored: string;
  /** The type of the cells. Only `REF_TYPE` and `FORMULA_TYPE` have a meaning for the checks of a catalog. */
  readonly type: string;
  /** The place of the column in its table. */
  readonly order: number;
  /** This field is `true` when a row cannot have an empty cell. */
  readonly required?: boolean;
  /** For a `ref` column: the id of its link. */
  readonly link?: string;
  /** For a `ref` column: the side that the column points to. */
  readonly side?: Side;
  /** For a formula: the type of its result. */
  readonly result?: string;
  /** For a formula: its program, with ids in the place of names. */
  readonly program?: Readonly<Record<string, unknown>>;
}

/** One side of a link. */
export interface LinkSide {
  /** The id of the table of this side. */
  readonly table: string;
  /**
   * The name that a row of this table gives to the other side. A table with the `ref` column of a link has no name here,
   * because the column has the name.
   */
  readonly name?: string;
}

/** One record for each link between two tables. */
export interface LinkRecord extends CatalogRecord {
  readonly cardinality: Cardinality;
  readonly left: LinkSide;
  readonly right: LinkSide;
  readonly onDelete: DeleteRule;
}

/** The collections of the shapes. Each one is optional. */
export type ShapeLists = { readonly [K in keyof ShapeRecords]?: readonly ShapeRecords[K][] };

/**
 * The catalog of one store: the collections of its records. A catalog of tables has the first three collections. A catalog
 * without one of the others has no record of it.
 */
export interface Catalog extends ShapeLists {
  /** The id of the workspace of the store. */
  readonly workspace: string;
  readonly tables: readonly TableRecord[];
  readonly columns: readonly ColumnRecord[];
  readonly links: readonly LinkRecord[];
}

/** This function tells if a record is live. A dropped record is not live. */
export function isLive(record: CatalogRecord): boolean {
  return record.dropped !== true;
}
