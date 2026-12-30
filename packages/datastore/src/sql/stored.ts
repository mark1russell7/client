/**
 * The content of a store of SQL: the tables that the adapter made, and the tables and the views of a different program. It also reads
 * the catalog that a datastore wrote in the store. Each function is a program, so an adapter gives only its statement of the names.
 *
 * - The adapter keeps the name of each table that it makes in `META_TABLE`, and each feature in the table of the features. Each
 *   other table or view is foreign. Thus only a dialect with the way `copy` can use this module.
 * - The check of a foreign name compares the names with no case, as such a store does.
 */

import { catalogOfRows } from "../catalog/algebra.js";
import { CATALOG_PREFIX, type Catalog } from "../catalog/records.js";
import type { CatalogRow, StoredCatalogRows } from "../catalog/self.js";
import { DatastoreRefusal, isDatastoreRefusal } from "../contract/refusal.js";
import { DATASTORE_ATTRIBUTES, datastoreTelemetry } from "../telemetry.js";
import { checkCopies, foldedName, followPlan, META_TABLE, metaTable, type FollowPlan } from "./definitions.js";
import { tableName, type SqlDialect } from "./dialect.js";
import { FEATURES_TABLE, readUnits } from "./features/plan.js";
import { read, type SqlProgram } from "./program.js";
import { decodeRow, sqlSchema, type SqlSchema } from "./tables.js";

/** The rule for a table or a view of a different program: `use` makes it follow the catalog, and `refuse` changes nothing. */
export type ForeignRule = "use" | "refuse";

/** What an adapter gives for the reads of this module. */
export interface StoredForm {
  readonly dialect: SqlDialect;
  /** The statement that gives each table and view in the order of the names, as rows with `name` and `columns`. The columns have a comma between them. */
  readonly names: string;
  /** The columns of the tables that only this adapter makes for its own records, by the name of the table. */
  readonly own: Readonly<Record<string, string>>;
}

/** The names of the tables and the views of a store. */
export interface StoredParts {
  /** The names of the tables and the features that the adapter made, with the tables of its own records. */
  readonly made: ReadonlySet<string>;
  /** The names of the other tables and views, in the order of the names. */
  readonly foreign: readonly string[];
}

/** This function gives the columns of each table that the adapter makes for its own records. A table with one of these names and other columns is foreign. */
const ownColumns = ({ own }: StoredForm): Readonly<Record<string, string>> => ({ [META_TABLE]: "stored,ddl,columns", [FEATURES_TABLE]: "id,unit", ...own });

/** This function reads the names of the tables and the views of a store. It writes nothing. */
export function* storedParts(form: StoredForm): SqlProgram<StoredParts> {
  const { rows } = yield read(form.names);
  const own = ownColumns(form);
  const names = rows.map(({ name }) => String(name));
  const made = new Set(rows.filter(({ name, columns }) => own[String(name)] === columns).map(({ name }) => String(name)));
  if (made.has(META_TABLE)) for (const { stored } of (yield read(`SELECT stored FROM ${tableName(form.dialect, META_TABLE)}`)).rows) made.add(String(stored));
  for (const { feature, clauses } of yield* readUnits(form.dialect, new Map([...made].map((name) => [name, true])))) for (const { stored } of [feature, ...clauses]) made.add(stored);
  return { made, foreign: names.filter((name) => !made.has(name)) };
}

/**
 * This function refuses a store that has a foreign table or view with the name of a table that the adapter makes. With the rule
 * `use`, it reads nothing.
 *
 * @throws DatastoreRefusal with the code `FOREIGN_TABLE`
 */
function* checkForeign(form: StoredForm, rule: ForeignRule, { tables }: SqlSchema): SqlProgram<void> {
  if (rule === "use") return;
  const foreign = new Set((yield* storedParts(form)).foreign.map(foldedName));
  const taken = [...Object.keys(ownColumns(form)), ...tables.keys()].find((name) => foreign.has(foldedName(name)));
  if (taken !== undefined) throw new DatastoreRefusal("FOREIGN_TABLE", `The store has a table or a view "${taken}" of a different program, and the adapter makes a table with this name. Use a different stored name or a different store`);
}

/**
 * This function gives the plan of `followPlan` after the check of the foreign tables.
 *
 * @throws DatastoreRefusal with the code `FOREIGN_TABLE`, also with the rule `use` for a table that has rows with no id
 */
export function* checkedPlan(form: StoredForm, rule: ForeignRule, schema: SqlSchema): SqlProgram<FollowPlan> {
  yield* checkForeign(form, rule, schema);
  const plan = yield* followPlan(form.dialect, schema);
  yield* checkCopies(form.dialect, schema, plan.state);
  return plan;
}

/** The refusal of an open for reads only of a store that needs a change. */
const oldStore = (part: string): DatastoreRefusal => new DatastoreRefusal("OLD_DEFINITIONS", `The store does not have ${part}, and an open for reads only makes no table. Open it one time for writes`);

/** This function refuses a store for reads only that does not have the table of the adapter with this name. */
export function* checkMade(form: StoredForm, table: string, part: string): SqlProgram<void> {
  if (!(yield* storedParts(form)).made.has(table)) throw oldStore(part);
}

/** This function refuses a store for reads only that does not follow the catalog. The tables of the catalog itself can be of an older version. */
function* checkFollows(form: StoredForm, schema: SqlSchema): SqlProgram<void> {
  const part = "the tables of the catalog";
  const tables = new Map([...schema.tables].filter(([stored]) => !stored.startsWith(CATALOG_PREFIX)));
  if (tables.size + schema.features.length === 0) return;
  yield* checkMade(form, META_TABLE, part);
  if ((yield* followPlan(form.dialect, { ...schema, tables })).steps.length > 0) throw oldStore(part);
}

/** This function prepares a store for its first plan. An open for reads only makes no table, so the store must follow the catalog already. */
export function* openStored(form: StoredForm, rule: ForeignRule, schema: SqlSchema, isReadOnly: boolean): SqlProgram<void> {
  if (isReadOnly) return yield* checkFollows(form, schema);
  yield* checkForeign(form, rule, schema);
  yield metaTable(form.dialect);
}

/** What a store holds. */
export interface StoredCatalog {
  /** The catalog that a datastore wrote in the store. A store with no record of a catalog has none. */
  readonly catalog: Catalog | undefined;
  /** The names of the tables and the views that the adapter did not make. */
  readonly foreign: readonly string[];
}

/**
 * This function reads the catalog that a datastore wrote in a store, and the names of the foreign tables. A store of an older version
 * has fewer tables of the catalog, and the function reads the tables that are there. Do it in one read transaction.
 *
 * @throws DatastoreRefusal with the code `BAD_CATALOG` when the records break a rule of a catalog
 */
export function* storedCatalog(form: StoredForm, workspace: string): SqlProgram<StoredCatalog> {
  const { dialect } = form;
  const { made, foreign } = yield* storedParts(form);
  const found: Record<string, CatalogRow[]> = {};
  for (const table of sqlSchema(dialect, { workspace, tables: [], columns: [], links: [] }).tables.values()) {
    if (!made.has(table.stored)) continue;
    const { rows } = yield read(`SELECT * FROM ${tableName(dialect, table.stored)} ORDER BY ${dialect.place.column}`);
    found[table.stored] = rows.map((row) => decodeRow(table, row)).map(({ id, values }) => ({ id, cells: values as CatalogRow["cells"] }));
  }
  if (Object.values(found).every(({ length }) => length === 0)) return { catalog: undefined, foreign };
  const catalog = catalogOfRows(workspace, found as StoredCatalogRows);
  if (catalog.tag === "err") throw new DatastoreRefusal("BAD_CATALOG", `The catalog in the store has a problem. ${catalog.error[0]!.message}`);
  return { catalog: catalog.value, foreign };
}

/** This function does the read of a stored catalog with its telemetry: the operation `stored-catalog`, with the count of the tables. */
export const tracedCatalog = ({ dialect: { system } }: StoredForm, work: () => StoredCatalog): Promise<StoredCatalog> =>
  datastoreTelemetry(system, isDatastoreRefusal).operation("stored-catalog", async () => work(), ({ catalog }) => ({ outcome: "ok", spanAttributes: { [DATASTORE_ATTRIBUTES.tables]: catalog?.tables.length ?? 0 } }));
