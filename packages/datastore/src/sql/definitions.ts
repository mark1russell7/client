/**
 * The statements that make a store follow a catalog, as data. The plan compares the tables of the catalog with the state of
 * the store, so a second plan after the statements is empty.
 *
 * - A dialect with the way `copy` keeps the text of each table in a table of the adapter. A new column at the end is an
 *   `ALTER TABLE`. Each other difference copies the table to a new table. Such a store compares names with no case, so the plan does it too.
 * - The other ways compare the types of the columns with the types that the store names. They need no table of the adapter.
 * - The name of an index, a key or a trigger changes with its text. Thus the plan compares the names only.
 * - A table whose namespace changes moves to the schema of the new one before each other step. Its indexes, keys and triggers go with it.
 * - The plan makes each new object before it drops an old one. A failure then leaves the old objects in place.
 * - In a dialect with `wholeTables`, the text of a new table has its indexes and each key whose table is there. The other keys of a new table
 *   are one statement, because a store with no rollback commits each statement.
 */

import { DatastoreRefusal } from "../contract/refusal.js";
import { firstName, kindOf, quotedName, tableName, type SqlDialect, type SqlKind, type SqlObject } from "./dialect.js";
import { featurePlan, readFeatureState, undoUnits } from "./features/plan.js";
import type { FeatureUnit } from "./features/units.js";
import { define, read, write, type SqlProgram, type SqlRecord, type SqlStatement } from "./program.js";
import { cellColumns, ID_COLUMN, type SqlIndex, type SqlSchema, type SqlTable } from "./tables.js";

/** The table of the adapter that keeps the SQL text of each table that it made. Only a dialect with the way `copy` has it. */
export const META_TABLE = "_datastore_tables";

/** The columns and the objects that are in a store. */
export interface SqlState {
  /** The names of the types of the columns by the name of the column, by table. */
  readonly tables: ReadonlyMap<string, ReadonlyMap<string, string>>;
  /** The names of the objects of the adapter by table. An object of the store with no table has the owner `""`. */
  readonly objects: ReadonlyMap<string, ReadonlySet<string>>;
  /** The schema of each table. Only a dialect with namespaces has it. */
  readonly places?: ReadonlyMap<string, string>;
  /** The text of each table that the adapter made, and its columns. */
  readonly known: ReadonlyMap<string, { readonly ddl: string; readonly columns: readonly string[] }>;
}

/** The statements of a change of the definitions. */
export interface DefinitionPlan {
  readonly steps: readonly SqlStatement[];
  /** True: a step copies a table, so the driver must turn its checks of the foreign keys off. */
  readonly copies: boolean;
  /** True: a step changes a table that is there. A view or a trigger can stop such a step, so the features go before it. */
  readonly changes: boolean;
}

/** The objects of the adapter: each name starts with one of these words. */
const OWN_NAME = /^(?:ix|ux|fk|feed):/;

/** This function gives the statement that makes the table of the adapter. */
export const metaTable = (dialect: SqlDialect): SqlStatement => define(`CREATE TABLE IF NOT EXISTS ${tableName(dialect, META_TABLE)} (stored TEXT PRIMARY KEY NOT NULL, ddl TEXT NOT NULL, columns TEXT NOT NULL)${dialect.tableOptions}`);

/** This function reads the state of a store. */
export function* readState(dialect: SqlDialect): SqlProgram<SqlState> {
  const tables = new Map<string, Map<string, string>>();
  const objects = new Map<string, Set<string>>();
  const places = new Map<string, string>();
  const { rows } = yield read(dialect.state);
  for (const { kind, owner, name, type } of rows) {
    const table = String(owner);
    if (String(kind) === "column") tables.set(table, (tables.get(table) ?? new Map<string, string>()).set(String(name), String(type).toLowerCase()));
    else if (String(kind) === "place") places.set(table, String(name));
    else if (table === "" || OWN_NAME.test(String(name))) objects.set(table, (objects.get(table) ?? new Set<string>()).add(String(name)));
  }
  let made: readonly SqlRecord[] = [];
  if (dialect.retype === "copy") ({ rows: made } = yield read(`SELECT stored, ddl, columns FROM ${tableName(dialect, META_TABLE)}`));
  return { tables, objects, places, known: new Map(made.map(({ stored, ddl, columns }) => [String(stored), { ddl: String(ddl), columns: JSON.parse(String(columns)) as string[] }])) };
}

/** This function gives a name in the form that a store with no case compares: only the letters from A to Z have two cases. */
export const foldedName = (name: string): string => name.replace(/[A-Z]+/g, (letters) => letters.toLowerCase());

/** This function gives a search of a name in the names of a store. In a dialect with the way `copy`, a name with other cases of its letters is the same name. */
function nameFinder({ retype }: SqlDialect, names: Iterable<string>): (name: string) => string | undefined {
  const form = retype === "copy" ? foldedName : (name: string) => name;
  const byForm = new Map([...names].map((name) => [form(name), name]));
  return (name) => byForm.get(form(name));
}

/** The name of a table or a column that a change makes before it drops the old one. */
const nextName = (name: string): string => `${name}:new`;

/** The parts of a plan that changes the columns of one table. */
interface TablePlan {
  readonly steps: readonly SqlStatement[];
  readonly copies?: boolean;
  /** True: the old indexes and keys of the table go before the steps. */
  readonly renews?: boolean;
}

/** This function gives the words of the columns of a table for the table of the adapter. The clauses are first, so a changed clause copies the table. */
const columnWords = (table: SqlTable): string[] => [...table.clauses, ...table.columns.map(({ stored, definition }) => `${stored} ${definition}`)];

/** This function gives the statement that keeps the text of a table. */
const remember = (dialect: SqlDialect, table: SqlTable): SqlStatement =>
  write(`INSERT INTO ${tableName(dialect, META_TABLE)} (stored, ddl, columns) VALUES (?, ?, ?) ON CONFLICT(stored) DO UPDATE SET ddl = excluded.ddl, columns = excluded.columns`, [table.stored, table.create, JSON.stringify(columnWords(table))]);

/** This function gives the statement that adds a column at the end of a table. */
const addColumn = (dialect: SqlDialect, table: SqlTable, name: string, definition: string): SqlStatement => define(`ALTER TABLE ${tableName(dialect, table.stored)} ADD COLUMN ${quotedName(dialect, name)} ${definition}`);

/** This function gives the steps that copy the rows of a table to a new table with the columns of the catalog. A table with no `_id` has no row: refer to `checkCopies`. */
function copySteps(dialect: SqlDialect, table: SqlTable, have: ReadonlyMap<string, string>): SqlStatement[] {
  const [own, temporary] = [tableName(dialect, table.stored), tableName(dialect, nextName(table.stored))];
  const columnIn = nameFinder(dialect, have.keys());
  const common = cellColumns(table).filter((name) => columnIn(name) !== undefined).map((name) => quotedName(dialect, name)).join(", ");
  return [
    define(`DROP TABLE IF EXISTS ${temporary}`),
    define(table.createAs(nextName(table.stored))),
    ...(columnIn(ID_COLUMN) === undefined ? [] : [define(`INSERT INTO ${temporary} (${common}) SELECT ${common} FROM ${own}`)]),
    define(`DROP TABLE ${own}`),
    define(`ALTER TABLE ${temporary} RENAME TO ${quotedName(dialect, table.stored)}`),
  ];
}

/**
 * This function refuses a table that has rows and no column of the id. A copy cannot keep such rows.
 *
 * @throws DatastoreRefusal with the code `FOREIGN_TABLE`
 */
export function* checkCopies(dialect: SqlDialect, schema: SqlSchema, { tables }: SqlState): SqlProgram<void> {
  const tableIn = nameFinder(dialect, tables.keys());
  for (const stored of schema.tables.keys()) {
    const name = tableIn(stored);
    if (name === undefined || nameFinder(dialect, tables.get(name)!.keys())(ID_COLUMN) !== undefined) continue;
    const { rows } = yield read(`SELECT 1 AS one FROM ${tableName(dialect, name)} LIMIT 1`);
    if (rows.length > 0) throw new DatastoreRefusal("FOREIGN_TABLE", `The table "${name}" of a different program has rows and no column "${ID_COLUMN}", so its rows cannot follow the catalog. Use a different stored name or a different store`);
  }
}

/** This function gives the steps of a table in a dialect that copies a table with a different column. `name` is its name in the store. */
function copyPlan(dialect: SqlDialect, table: SqlTable, name: string | undefined, { tables, known }: SqlState): TablePlan {
  const have = name === undefined ? undefined : tables.get(name);
  // A table whose name has other cases of its letters gets the name of the catalog, so it needs a copy.
  const before = name === table.stored ? known.get(name) : undefined;
  if (have === undefined) return { steps: [define(table.create), remember(dialect, table)] };
  if (before?.ddl === table.create) return { steps: [] };
  const columns = columnWords(table);
  if (before !== undefined && before.columns.length <= columns.length && before.columns.every((column, index) => column === columns[index])) {
    return { steps: [...table.columns.filter(({ stored }) => !have.has(stored)).map(({ stored, definition }) => addColumn(dialect, table, stored, definition)), remember(dialect, table)] };
  }
  return { steps: [...copySteps(dialect, table, have), remember(dialect, table)], copies: true, renews: true };
}

/** This function gives the SQL of a cell of a kind as a cell of a different kind. A kind that is not known is a text. */
function converted({ conversions }: SqlDialect, sql: string, from: SqlKind | undefined, to: SqlKind): string {
  if (to === "json") return conversions.toJson(sql, from ?? "text");
  return conversions.cast(from === "json" ? conversions.ofJson(sql) : sql, to);
}

/** This function gives the steps that change the type of one column. */
function retypeSteps(dialect: SqlDialect, table: SqlTable, stored: string, type: string, to: SqlKind): SqlStatement[] {
  const [own, column, second] = [tableName(dialect, table.stored), quotedName(dialect, stored), quotedName(dialect, nextName(stored))];
  const { definition } = dialect.types[to];
  const from = (Object.keys(dialect.types) as SqlKind[]).find((kind) => dialect.types[kind].name === type);
  const value = converted(dialect, column, from, to);
  if (dialect.retype === "in-place") return [define(`ALTER TABLE ${own} ALTER COLUMN ${column} TYPE ${definition} USING ${value}`)];
  return [
    addColumn(dialect, table, nextName(stored), definition),
    define(`UPDATE ${own} SET ${second} = ${value} WHERE ${column} IS NOT NULL`),
    define(`ALTER TABLE ${own} DROP COLUMN ${column}`),
    define(`ALTER TABLE ${own} RENAME COLUMN ${second} TO ${column}`),
  ];
}

/** This function gives the steps of a table in a dialect that changes the type of a column. */
function alterPlan(dialect: SqlDialect, table: SqlTable, { tables }: SqlState): TablePlan {
  const have = tables.get(table.stored);
  if (have === undefined) return { steps: [define(table.create)] };
  const steps: SqlStatement[] = [];
  let renews = false;
  for (const { stored, type, definition } of table.columns) {
    const kind = kindOf(type);
    const now = have.get(stored);
    const second = have.has(nextName(stored));
    if (now === undefined && second) {
      // A change stopped between the drop of the old column and the new name.
      steps.push(define(`ALTER TABLE ${tableName(dialect, table.stored)} RENAME COLUMN ${quotedName(dialect, nextName(stored))} TO ${quotedName(dialect, stored)}`));
      continue;
    }
    if (second) steps.push(define(`ALTER TABLE ${tableName(dialect, table.stored)} DROP COLUMN ${quotedName(dialect, nextName(stored))}`));
    if (now === undefined) steps.push(addColumn(dialect, table, stored, definition));
    else if (now !== dialect.types[kind].name) {
      renews = true;
      steps.push(...retypeSteps(dialect, table, stored, now, kind));
    }
  }
  return { steps, renews };
}

/** This function gives the statement that drops an object of a table. */
function dropObject(dialect: SqlDialect, stored: string, name: string): SqlStatement {
  const table = tableName(dialect, stored);
  if (name.startsWith("fk:")) return define(`ALTER TABLE ${table} DROP ${dialect.dropKey} ${quotedName(dialect, name)}`);
  if (name.startsWith("feed:")) return define(`DROP TRIGGER ${quotedName(dialect, name)} ON ${table}`);
  return define(dialect.dropIndex(table, name, stored));
}

/** This function gives the statements that move each table to the schema of its namespace. The rows stay in place. */
function moveSteps(dialect: SqlDialect, stored: readonly string[], { places }: SqlState): SqlStatement[] {
  return stored.flatMap((name) => {
    const [now, next] = [places?.get(name), dialect.schemas?.get(name) ?? dialect.schema];
    if (now === undefined || next === undefined || now === next) return [];
    return [define(`ALTER TABLE ${firstName({ quote: dialect.quote, schema: now }, name)} SET SCHEMA ${quotedName(dialect, next)}`)];
  });
}

/** This function gives the objects of a table, or of the store, that are not there yet. */
const missing = (wanted: readonly Pick<SqlObject, "name" | "sql">[], have: ReadonlySet<string> | undefined): SqlStatement[] => wanted.filter(({ name }) => have?.has(name) !== true).map(({ sql }) => define(sql));

/** The order of the drops: a key needs its index until the end. */
const DROP_ORDER = ["feed:", "fk:", "ux:", "ix:"];
const dropPlace = (name: string): number => DROP_ORDER.findIndex((prefix) => name.startsWith(prefix));

/** A plan in two parts. The statements of `moves` make the objects of the store and move the tables. Each other step names a table in its new schema, so it goes after them. */
interface PlacedPlan extends DefinitionPlan {
  readonly moves: readonly SqlStatement[];
}

/**
 * This function gives the text of a new table with its indexes and its keys. `ready` tells if a table is there before this one. A key to a
 * later table goes into `later`.
 */
function wholeTable(dialect: SqlDialect, table: SqlTable, ready: (stored: string) => boolean): { readonly plan: TablePlan; readonly have: ReadonlySet<string>; readonly later: readonly SqlStatement[] } {
  const isReady = ({ target }: SqlIndex): boolean => target === undefined || target === table.stored || ready(target);
  const parts = [...table.indexes, ...table.keys].filter(({ part }) => part !== undefined);
  const later = parts.filter((part) => !isReady(part)).map(({ part }) => `ADD ${part}`);
  return {
    plan: { steps: [define(table.createAs(table.stored, parts.filter(isReady).map(({ part }) => part!)))] },
    have: new Set(parts.map(({ name }) => name)),
    later: later.length === 0 ? [] : [define(`ALTER TABLE ${tableName(dialect, table.stored)} ${later.join(", ")}`)],
  };
}

/** This function gives the two parts of the statements that make a store follow the tables of a catalog. */
function placedPlan(dialect: SqlDialect, { tables }: SqlSchema, state: SqlState): PlacedPlan {
  const made = new Set(state.tables.keys());
  const tableIn = nameFinder(dialect, state.tables.keys());
  const plans = [...tables.values()].map((table) => {
    if (dialect.wholeTables === true && dialect.retype !== "copy" && !made.has(table.stored)) {
      const { plan, have, later } = wholeTable(dialect, table, (stored) => made.has(stored));
      made.add(table.stored);
      return { table, plan, first: [], have, later, last: [] };
    }
    const plan = dialect.retype === "copy" ? copyPlan(dialect, table, tableIn(table.stored), state) : alterPlan(dialect, table, state);
    const wanted = new Set([...table.indexes, ...table.keys, ...table.triggers].map(({ name }) => name));
    const have = [...(state.objects.get(table.stored) ?? [])].sort((a, b) => dropPlace(a) - dropPlace(b));
    const drops = (names: readonly string[]): SqlStatement[] => names.map((name) => dropObject(dialect, table.stored, name));
    // A copy drops the old table with its indexes. A new type can change the text of an index, so each one goes first.
    if (plan.renews === true) return { table, plan, first: plan.copies === true ? [] : drops(have), have: new Set<string>(), later: [], last: [] };
    return { table, plan, first: [], have: new Set(have), later: [], last: drops(have.filter((name) => !wanted.has(name))) };
  });
  return {
    copies: plans.some(({ plan }) => plan.copies === true),
    changes: plans.some(({ table, plan }) => plan.steps.length > 0 && tableIn(table.stored) !== undefined),
    moves: [...missing(dialect.objects, state.objects.get("")), ...moveSteps(dialect, [...tables.keys()], state)],
    steps: [
      ...plans.flatMap(({ first, plan }) => [...first, ...plan.steps]),
      ...plans.flatMap(({ table, have }) => missing(table.indexes, have)),
      // Each table is there now, so a key can point to it.
      ...plans.flatMap(({ table, have, later }) => [...later, ...missing([...table.keys, ...table.triggers], have)]),
      ...plans.flatMap(({ last }) => last),
    ],
  };
}

/** This function gives the statements that make a store follow the tables of a catalog. A store that follows them already gives no step. */
export function definitionPlan(dialect: SqlDialect, schema: SqlSchema, state: SqlState): DefinitionPlan {
  const { moves, steps, copies, changes } = placedPlan(dialect, schema, state);
  return { copies, changes, steps: [...moves, ...steps] };
}

/** The statements of a change with its features, and the state before it. */
export interface FollowPlan extends Omit<DefinitionPlan, "changes"> {
  readonly state: SqlState;
  readonly units: readonly FeatureUnit[];
}

/** This function reads a store, and gives the statements that make it follow the tables and the features of a catalog. */
export function* followPlan(dialect: SqlDialect, schema: SqlSchema): SqlProgram<FollowPlan> {
  const state = yield* readState(dialect);
  const features = yield* readFeatureState(dialect, schema, state.tables);
  const { moves, steps, copies, changes } = placedPlan(dialect, schema, state);
  const { first, last } = featurePlan(dialect, schema.features, features, changes);
  // The drop of a feature names its table in the new schema, so the table is there first.
  return { state, units: features.units, copies, steps: [...moves, ...first, ...steps, ...last] };
}

/** This function reads a store after a change that failed, and gives the statements that put the old definitions back. The store has no rollback. */
export function* undoPlan(dialect: SqlDialect, next: SqlSchema, before: SqlSchema, { state, units }: FollowPlan): SqlProgram<readonly SqlStatement[]> {
  const now = yield* readState(dialect);
  const features = yield* readFeatureState(dialect, before, now.tables);
  const { first, last } = featurePlan(dialect, before.features, features, true);
  return [...first, ...undoUnits(dialect, features.units, units), ...undoSteps(dialect, { next, before, first: state, now }), ...last];
}

/** The parts of a change that failed in a store with no rollback. */
export interface FailedChange {
  readonly next: SqlSchema;
  readonly before: SqlSchema;
  /** The state before the change. */
  readonly first: SqlState;
  /** The state after the step that failed. */
  readonly now: SqlState;
}

/**
 * This function gives the statements that put the old tables back after a change that failed. A table that the change made goes
 * again. A table that was there before the change stays, also when no catalog has it, because it can have rows.
 */
export function undoSteps(dialect: SqlDialect, { next, before, first, now }: FailedChange): readonly SqlStatement[] {
  const made = [...next.tables.keys()].filter((stored) => now.tables.has(stored) && !first.tables.has(stored));
  // Two new tables can point to each other, so each key goes before the first table.
  const keys = made.flatMap((stored) => [...(now.objects.get(stored) ?? [])].filter((name) => name.startsWith("fk:")).map((name) => dropObject(dialect, stored, name)));
  return [...definitionPlan(dialect, before, now).steps, ...keys, ...made.map((stored) => define(`DROP TABLE ${tableName(dialect, stored)}`))];
}
