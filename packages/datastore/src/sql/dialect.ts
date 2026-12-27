/**
 * The record of a dialect of SQL. It has each difference between two products as data. The data are the types, the quotes,
 * the limits, the upsert form and the statements of a change of a definition. The layer reads the record, and it names no product.
 *
 * An adapter of a product is one record and one driver. A new product needs no change of the layer.
 */

import { FORMULA_TYPE, REF_TYPE } from "../catalog/records.js";
import type { StoreFeature } from "../contract/features.js";
import type { FeatureLine } from "../contract/definition-lines.js";
import type { SqlMarks } from "./features/tokens.js";
import { define, type SqlCell, type SqlProgram, type SqlStatement } from "./program.js";

/** The kind of a stored cell. An `id` is the id of a row or a link to one. */
export type SqlKind = "id" | "text" | "number" | "yes-no" | "json";

/** The kinds of the types of a column. A type that is not here is JSON. */
const KINDS: ReadonlyMap<string, SqlKind> = new Map<string, SqlKind>([["text", "text"], ["link", "text"], ["date", "text"], [REF_TYPE, "id"], ["number", "number"], ["yes-no", "yes-no"]]);

/** This function gives the kind of the stored cell of a type of a column. */
export const kindOf = (type: string): SqlKind => (type === FORMULA_TYPE ? "json" : (KINDS.get(type) ?? "json"));

/** The type of a kind of a cell in a product. */
export interface SqlType {
  /** The text in a definition of a column. */
  readonly definition: string;
  /** The name of the type in the answer of the statement `state`. A dialect that copies its tables does not have it. */
  readonly name?: string;
}

/** An object of the store that has a name: an index, a foreign key, a trigger, a function, a schema or a sequence. */
export interface SqlObject {
  readonly kind: "index" | "key" | "trigger" | "function" | "schema" | "sequence";
  readonly name: string;
  /** The statement that makes the object. */
  readonly sql: string;
}

/**
 * The fault of an error of a product.
 *
 * - `link`: a foreign key is broken. `unique`: a unique index has a value two times.
 * - `value`: the store has no form for a value. `range`: the arithmetic of a query left the range of a number.
 * - `retry`: a different transaction caused the error, and a new try can pass.
 */
export type SqlFault = "link" | "unique" | "value" | "range" | "retry";

/** The statements before a piece of work, after it, and after its failure. */
export interface SqlFrame {
  readonly begin: readonly SqlStatement[];
  readonly end: readonly SqlStatement[];
  readonly fail: readonly SqlStatement[];
}

/** This function gives the frame of a transaction that starts with one statement, commits at its end and rolls back after a failure. */
export const frameFrom = (begin: string): SqlFrame => ({ begin: [define(begin)], end: [define("COMMIT")], fail: [define("ROLLBACK")] });

/** The parts of an expression of a query. Each function gets SQL text and gives SQL text. */
export interface SqlExpressions {
  /** The condition that is always true, and the condition that is always false. */
  readonly yes: string;
  readonly no: string;
  /** The equality where no value is equal to no value. The result is true or false, and not `NULL`. */
  readonly same: (left: string, right: string) => string;
  /** A parameter of a query, with its type. The first argument is the mark. */
  readonly typed: (mark: string, kind: "text" | "number" | "yes-no") => string;
  /** A number as a double. */
  readonly real: (sql: string) => string;
  /** The result of an arithmetic: a finite number that is not -0, or `NULL`. */
  readonly finite: (sql: string) => string;
  /** The divisor of a division. A product where a division by zero is an error makes the zero `NULL`. */
  readonly divisor: (sql: string) => string;
  readonly concat: (parts: readonly string[]) => string;
  /** The two directions of an order. A cell with no value is first in the direction `asc`, and last in the direction `desc`. */
  readonly asc: string;
  readonly desc: string;
  /** The count of a limit. It is a mark, or the number itself. */
  readonly limit: "mark" | "text";
}

/** The change of a cell from one kind to a different kind, as SQL text. */
export interface SqlConversions {
  /** The JSON text of a cell that is JSON. The adapter reads this text. */
  readonly jsonText: (sql: string) => string;
  /** The JSON value of a cell of a kind. */
  readonly toJson: (sql: string, from: SqlKind) => string;
  /** The text of a JSON value with no quotes. */
  readonly ofJson: (sql: string) => string;
  /** A text as a cell of a kind. */
  readonly cast: (sql: string, to: SqlKind) => string;
}

/** The features of a product: how the adapter reads them, and the differences of their statements. */
export interface SqlFeatures {
  /** The marks that change how a text is read. */
  readonly marks: SqlMarks;
  /** The reason for each kind of a feature that the product does not have. */
  readonly without: Readonly<Partial<Record<FeatureLine, string>>>;
  /** The word of `ALTER TABLE … DROP` for a check. */
  readonly dropCheck: "CHECK" | "CONSTRAINT";
  /** True: a trigger has its name in its table, and a drop names the table. */
  readonly triggerOfTable: boolean;
  /** The statements before the features are read or made. They give the texts their schema, for one transaction. */
  readonly place: readonly SqlStatement[];
  /** This function gives the statement of the text of a feature, in the way that the driver takes one definition. */
  readonly make: (text: string) => SqlStatement;
  /** This function reads each feature of the store. `owned` has the stored names of the tables of the catalog. */
  readonly read: (owned: ReadonlySet<string>) => SqlProgram<readonly StoreFeature[]>;
}

/** The sessions of a product for a text of a person. */
export interface SqlNative {
  /** The words of the capability line: how the store holds a text to reads. */
  readonly how: string;
  /** The session that the store holds to reads. */
  readonly reads: SqlFrame;
  /** This function gives the statements of a read. The last one gives the rows, and `most` is the most rows that it gives. */
  readonly read: (text: string, values: readonly SqlCell[], most: number) => readonly SqlStatement[];
  /** This function tells if the store refused a write in a session of reads. */
  readonly isWrite: (error: unknown) => boolean;
}

/** The namespaces of a catalog, as the stored names of its records. */
export interface SqlPlaces {
  /** Each namespace, also a dropped one: its tables can still be there. */
  readonly all: readonly string[];
  /** Each namespace that is not dropped. */
  readonly live: readonly string[];
  /** The namespace of each table that is in one. */
  readonly tables: ReadonlyMap<string, string>;
}

/** The record of a dialect. */
export interface SqlDialect {
  /** The kind of the store, as `db.system.name` of the semantic conventions. */
  readonly system: string;
  /** The character around a name. Two of them in a name are one. */
  readonly quote: '"' | "`";
  /** The schema of each table. A dialect with no schema does not have it. */
  readonly schema?: string;
  /** The schema of each table that is not in `schema`, by the stored name of the table. */
  readonly schemas?: ReadonlyMap<string, string>;
  /**
   * This function gives the dialect with a schema for each namespace of a catalog. The `state` of a dialect with this function has a
   * row of the kind `place` for each table. In that row, the `owner` is the table, and the `name` is its schema. The table can be in a schema that
   * the catalog does not have. A dialect with no such function has no namespaces.
   */
  readonly placed?: (places: SqlPlaces) => SqlDialect;
  /** The mark of the parameter with a number. The first one is 1. */
  readonly mark: (index: number) => string;
  readonly types: Readonly<Record<SqlKind, SqlType>>;
  /** The definition of the column of the ids. */
  readonly idDefinition: string;
  /** The SQL of the place of a row in the order of the first writes. With `definition`, it is a column of the adapter. */
  readonly place: { readonly column: string; readonly definition?: string };
  /** The text after the columns of a new table. */
  readonly tableOptions: string;
  /**
   * True: the text of a new table also has its indexes and its keys. A store that commits each definition then has one commit
   * for the table and not one for each object. The text of an index in a table is not standard SQL, so a dialect must ask for it.
   * A dialect with the way `copy` does not use it, because it keeps the text of each table in a table of its own.
   */
  readonly wholeTables?: boolean;
  /** The most bytes of a name. With it, the names of the indexes and the keys are hashes, and a long stored name is refused. */
  readonly nameBytes?: number;
  /** The most parameters that the adapter puts in one read. */
  readonly parameters: number;
  readonly references: {
    /**
     * A key is a part of the definition of its column, or a constraint of the table. `none`: the tables have no key and no index, and
     * the core holds the links and the unique values. The capability list must tell it.
     */
    readonly form: "inline" | "constraint" | "none";
    /** The text after the action, for example for a check at the commit. */
    readonly suffix: string;
    /** `commit`: the store checks the keys at the end of the transaction. `write`: it checks them at each write. */
    readonly checkedAt: "commit" | "write";
  };
  /** The part of a unique index for a column. */
  readonly uniquePart: (sql: string, kind: SqlKind) => string;
  /** `conflict`: `ON CONFLICT … DO UPDATE`. `row-first`: a row with only its id, and then an update of its cells. */
  readonly upsert: "conflict" | "row-first";
  /**
   * The way to change the type of a column. `copy`: the adapter copies the table to a new table. `in-place`: the store changes the
   * column. `new-column`: the adapter fills a second column, and gives it the name of the first one.
   */
  readonly retype: "copy" | "in-place" | "new-column";
  /** The text that drops an index. `stored` is the stored name of the table, and `table` is its name in SQL. */
  readonly dropIndex: (table: string, index: string, stored?: string) => string;
  /** The words of `ALTER TABLE … DROP` for a foreign key. */
  readonly dropKey: "CONSTRAINT" | "FOREIGN KEY";
  /** True: a change of the definitions that fails changes nothing. */
  readonly rollsBack: boolean;
  /** The statement that gives the columns and the objects of the store, as rows with `kind`, `owner`, `name` and `type`. */
  readonly state: string;
  /** The objects that the store must have before the first table. */
  readonly objects: readonly SqlObject[];
  /** The triggers of a table. */
  readonly triggers: (table: string, stored: string) => readonly SqlObject[];
  readonly expressions: SqlExpressions;
  readonly conversions: SqlConversions;
  /** The text at the end of a read that locks its rows until the commit. */
  readonly lock: string;
  /** The transaction of a batch. */
  readonly writes: SqlFrame;
  /** The frame of a change of the definitions. Its lock keeps a second program out. */
  readonly definitions: SqlFrame;
  /** The features of the product. A dialect with no such record keeps tables only. */
  readonly features?: SqlFeatures;
  /** The sessions for a text of a person. A dialect with no such record takes no text. */
  readonly native?: SqlNative;
  /** The fault of an error of the driver, or nothing. */
  readonly faultOf: (error: unknown) => SqlFault | undefined;
}

/** This function gives a name in the quotes of a dialect. */
export const quotedName = ({ quote }: Pick<SqlDialect, "quote">, name: string): string => `${quote}${name.replaceAll(quote, () => quote + quote)}${quote}`;

/** This function gives the name of a table in the first schema. A name that is a hash of its text uses it, so a move of a table to a different schema changes no name. */
export const firstName = (dialect: Pick<SqlDialect, "quote" | "schema">, stored: string): string => `${dialect.schema === undefined ? "" : `${quotedName(dialect, dialect.schema)}.`}${quotedName(dialect, stored)}`;

/** This function gives the name of a table with its schema. */
export const tableName = ({ quote, schema, schemas }: Pick<SqlDialect, "quote" | "schema" | "schemas">, stored: string): string => {
  const place = schemas?.get(stored) ?? schema;
  return firstName({ quote, ...(place !== undefined && { schema: place }) }, stored);
};

/** This function gives a text of SQL in single quotes. The text of a caller goes into a parameter, and not here. */
export const literal = (text: string): string => `'${text.replaceAll("'", "''")}'`;
