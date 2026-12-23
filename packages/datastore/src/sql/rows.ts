/**
 * The statements of the rows, as programs: the reads of a table, and the writes of a batch with their changes.
 *
 * The changes of a batch have the rows that a delete rule changes. The program finds them before the delete: it follows the foreign
 * keys that point to the row. A store has no feature for this that each product has, so one program does it for each dialect.
 */

import { canonicalHash } from "@mark1russell7/rigor-generators";
import * as filters from "@procedures/client/query";
import type { DatastoreRow, StoreChange, StoreWrite } from "../contract/adapter.js";
import { DatastoreRefusal } from "../contract/refusal.js";
import { kindOf, quotedName, tableName, type SqlDialect } from "./dialect.js";
import { read, write, type SqlCell, type SqlProgram, type SqlStatement } from "./program.js";
import { cellColumns, decodeRow, encodeRow, ID_COLUMN, REST_COLUMN, type SqlReference, type SqlSchema, type SqlTable } from "./tables.js";

/** This function gives the version of a row: a hash of its cells. */
export const versionOf = (row: DatastoreRow): string => canonicalHash(row);

/** This function gives the marks of a list of parameters. The first one has the number `first`. */
const marks = ({ mark }: SqlDialect, count: number, first = 1): string => Array.from({ length: count }, (_, index) => mark(first + index)).join(", ");

/** This function gives the parts of a list with at most `size` items each. */
function partsOf<T>(list: readonly T[], size: number): T[][] {
  return Array.from({ length: Math.ceil(list.length / size) }, (_, index) => list.slice(index * size, (index + 1) * size));
}

/** This function gives the SQL of the cells of a table. A JSON cell comes as its text. */
function selection(dialect: SqlDialect, table: SqlTable): string {
  const json = new Set([REST_COLUMN, ...table.columns.filter(({ type }) => kindOf(type) === "json").map(({ stored }) => stored)]);
  return cellColumns(table)
    .map((name) => {
      const quoted = quotedName(dialect, name);
      const cell = json.has(name) ? dialect.conversions.jsonText(quoted) : quoted;
      return cell === quoted ? quoted : `${cell} AS ${quoted}`;
    })
    .join(", ");
}

/** This function gives the condition that the id is one of a list of ids. */
const inIds = (dialect: SqlDialect, column: string, count: number): string => `${quotedName(dialect, column)} IN (${marks(dialect, count)})`;

/** This function gives the rows of some ids by their id. With `locked`, the rows stay as they are until the commit. */
export function* rowsById(dialect: SqlDialect, table: SqlTable, ids: readonly string[], locked = false): SqlProgram<Map<string, DatastoreRow>> {
  const found = new Map<string, DatastoreRow>();
  for (const part of partsOf([...new Set(ids)], dialect.parameters)) {
    const { rows } = yield read(`SELECT ${selection(dialect, table)} FROM ${tableName(dialect, table.stored)} WHERE ${inIds(dialect, ID_COLUMN, part.length)}${locked ? dialect.lock : ""}`, part);
    for (const row of rows) {
      const one = decodeRow(table, row);
      found.set(one.id, one);
    }
  }
  return found;
}

/** This function gives each row of a table in the order of their first writes. */
export function* allRows(dialect: SqlDialect, table: SqlTable): SqlProgram<DatastoreRow[]> {
  const { rows } = yield read(`SELECT ${selection(dialect, table)} FROM ${tableName(dialect, table.stored)} ORDER BY ${dialect.place.column}`);
  return rows.map((row) => decodeRow(table, row));
}

/** This function gives the id of each row of a table in the order of their first writes. */
export function* allIds(dialect: SqlDialect, table: SqlTable): SqlProgram<string[]> {
  const { rows } = yield read(`SELECT ${quotedName(dialect, ID_COLUMN)} FROM ${tableName(dialect, table.stored)} ORDER BY ${dialect.place.column}`);
  return rows.map((row) => String(row[ID_COLUMN]));
}

/** This function gives the count of the rows of a table. */
export function* countRows(dialect: SqlDialect, table: SqlTable): SqlProgram<number> {
  const { rows } = yield read(`SELECT COUNT(*) AS n FROM ${tableName(dialect, table.stored)}`);
  return Number(rows[0]!["n"]);
}

/** This function gives the statement of a full set of a row in one step. It makes a new row, or it changes each cell of the row. */
function upsertStatement(dialect: SqlDialect, table: SqlTable, row: DatastoreRow): SqlStatement {
  const names = cellColumns(table).map((name) => quotedName(dialect, name));
  const sets = names.slice(1).map((name) => `${name} = excluded.${name}`);
  return write(`INSERT INTO ${tableName(dialect, table.stored)} (${names.join(", ")}) VALUES (${marks(dialect, names.length)}) ON CONFLICT(${quotedName(dialect, ID_COLUMN)}) DO UPDATE SET ${sets.join(", ")}`, encodeRow(table, row));
}

/** This function gives the statement that makes a row with only its id. A row that is there stays as it is. */
function placeStatement(dialect: SqlDialect, table: SqlTable, id: string): SqlStatement {
  const key = quotedName(dialect, ID_COLUMN);
  return write(`INSERT INTO ${tableName(dialect, table.stored)} (${key}) VALUES (${dialect.mark(1)}) ON DUPLICATE KEY UPDATE ${key} = ${key}`, [id]);
}

/** This function gives the statement that writes each cell of a row that is there. */
function updateStatement(dialect: SqlDialect, table: SqlTable, row: DatastoreRow): SqlStatement {
  const names = cellColumns(table).slice(1);
  const [id, ...cells] = encodeRow(table, row);
  return write(`UPDATE ${tableName(dialect, table.stored)} SET ${names.map((name, index) => `${quotedName(dialect, name)} = ${dialect.mark(index + 1)}`).join(", ")} WHERE ${quotedName(dialect, ID_COLUMN)} = ${dialect.mark(names.length + 1)}`, [...cells, id!]);
}

/** This function gives the statement of a delete or a clear. */
const deleteStatement = (dialect: SqlDialect, table: SqlTable, change: RemoveWrite): SqlStatement =>
  change.type === "clear" ? write(`DELETE FROM ${tableName(dialect, table.stored)}`) : write(`DELETE FROM ${tableName(dialect, table.stored)} WHERE ${quotedName(dialect, ID_COLUMN)} = ${dialect.mark(1)}`, [change.id]);

/**
 * This function gives the statements that remove the links of a table to its own rows. Some stores check a key at each write.
 * They refuse a clear of a table with such links, because they remove one row after the other.
 */
const unlinkStatements = (dialect: SqlDialect, { incoming }: SqlSchema, { stored }: SqlTable): SqlStatement[] =>
  (incoming.get(stored) ?? []).filter(({ from }) => from === stored).map(({ column }) => write(`UPDATE ${tableName(dialect, stored)} SET ${quotedName(dialect, column)} = NULL`));

/** A write that sets a row, and a write that removes rows. */
type SetWrite = Extract<StoreWrite, { type: "set" }>;
type RemoveWrite = Exclude<StoreWrite, { type: "set" }>;

/** The rows that the delete rules change with one delete: the rows that go, and the rows that lose a link. */
interface Effects {
  readonly gone: ReadonlyMap<string, ReadonlySet<string>>;
  readonly changed: ReadonlyMap<string, ReadonlySet<string>>;
}

/** This function finds the rows that the delete rules change. It follows each key from the rows that go, until no row is new. */
function* effectsOf(dialect: SqlDialect, { tables, incoming }: SqlSchema, change: RemoveWrite): SqlProgram<Effects> {
  const gone = new Map<string, Set<string>>();
  const changed = new Map<string, Set<string>>();
  /** This function adds ids to a table, and gives the new ones. */
  const add = (to: Map<string, Set<string>>, stored: string, ids: readonly string[]): string[] => {
    const known = to.get(stored) ?? new Set<string>();
    to.set(stored, known);
    const fresh = ids.filter((id) => !known.has(id));
    fresh.forEach((id) => known.add(id));
    return fresh;
  };
  const rules = (stored: string): SqlReference[] => (incoming.get(stored) ?? []).filter(({ action }) => action !== "NO ACTION");
  if (rules(change.collection).length === 0) return { gone, changed };
  const first = change.type === "delete" ? [change.id] : yield* allIds(dialect, tables.get(change.collection)!);
  const work: [stored: string, ids: string[]][] = [[change.collection, add(gone, change.collection, first)]];
  for (let next = work.pop(); next !== undefined; next = work.pop()) {
    const [stored, ids] = next;
    for (const { from, column, action } of rules(stored)) {
      const found: string[] = [];
      for (const part of partsOf(ids, dialect.parameters)) {
        const { rows } = yield read(`SELECT ${quotedName(dialect, ID_COLUMN)} FROM ${tableName(dialect, from)} WHERE ${inIds(dialect, column, part.length)} ORDER BY ${dialect.place.column}${dialect.lock}`, part);
        found.push(...rows.map((row) => String(row[ID_COLUMN])));
      }
      const fresh = add(action === "CASCADE" ? gone : changed, from, found);
      if (action === "CASCADE" && fresh.length > 0) work.push([from, fresh]);
    }
  }
  return { gone, changed };
}

/** This function gives the changes of the rows that the delete rules changed, after the write. */
function* changesOfEffects(dialect: SqlDialect, { tables }: SqlSchema, change: RemoveWrite, { gone, changed }: Effects, tag: { readonly origin?: string }): SqlProgram<StoreChange[]> {
  const result: StoreChange[] = [];
  for (const [collection, ids] of gone) {
    for (const id of ids) if (collection !== change.collection || (change.type === "delete" && change.id !== id)) result.push({ type: "delete", collection, id, ...tag });
  }
  for (const [collection, ids] of changed) {
    const rows = yield* rowsById(dialect, tables.get(collection)!, [...ids].filter((id) => gone.get(collection)?.has(id) !== true));
    for (const [id, value] of rows) result.push({ type: "set", collection, id, value, ...tag });
  }
  return result;
}

/** The options of `writeRows`. */
export interface WriteOptions {
  readonly origin?: string | undefined;
  /** True: a listener needs the changes. Without it, the program reads no row for them. */
  readonly told: boolean;
}

/** The result of a batch. */
export interface WriteResult {
  /** For each write, `true` when it changed the store. */
  readonly done: boolean[];
  /** The changes in the order of the writes. The changes of a delete rule come after its write. */
  readonly changes: StoreChange[];
}

/** This function checks the expected versions of a batch. Each one is for the row before the batch. */
function* checkVersions(dialect: SqlDialect, schema: SqlSchema, batch: readonly StoreWrite[]): SqlProgram<void> {
  const conflicts: filters.VersionConflict[] = [];
  for (const one of batch) {
    if (one.type === "clear" || one.expectedVersion === undefined) continue;
    const table = schema.tables.get(one.collection);
    const found = table === undefined ? undefined : (yield* rowsById(dialect, table, [one.id], true)).get(one.id);
    conflicts.push(...filters.versionConflicts([[one.id, one.expectedVersion]], () => (found === undefined ? { found: false } : { found: true, value: found }), versionOf));
  }
  if (conflicts.length > 0) throw new filters.VersionConflictError(conflicts);
}

/**
 * This function tells if a later set of a batch makes a removed row again, or links to it. Such a delete or clear cannot come after
 * the other writes: it removes the row of the set.
 */
function isNeededLater({ tables }: SqlSchema, batch: readonly StoreWrite[], index: number, one: RemoveWrite): boolean {
  const isRemoved = (id: unknown): boolean => (one.type === "clear" ? id !== undefined && id !== null : id === one.id);
  return batch.slice(index + 1).some((later) => {
    if (later.type !== "set") return false;
    if (later.collection === one.collection && isRemoved(later.id)) return true;
    return tables.get(later.collection)?.references.some(({ target, column }) => target === one.collection && isRemoved(later.row.values[column])) === true;
  });
}

/** This function tells if a key stopped a write, and a later write of the batch can remove the link. */
const isStoppedByLink = ({ references, faultOf }: SqlDialect, error: unknown): boolean => references.checkedAt === "write" && faultOf(error) === "link";

/** This function gives the sets of a batch whose row no earlier write of the batch removes. */
const setsOfBatch = (batch: readonly StoreWrite[]): SetWrite[] =>
  batch.filter((one, index): one is SetWrite => one.type === "set" && !batch.slice(0, index).some((before) => before.collection === one.collection && (before.type === "clear" || (before.type === "delete" && before.id === one.id))));

/** This function gives the sets of a batch from an index to the next write that is not a set. */
function runOfSets(batch: readonly StoreWrite[], from: number): SetWrite[] {
  const run: SetWrite[] = [];
  for (const one of batch.slice(from)) {
    if (one.type !== "set") break;
    run.push(one);
  }
  return run;
}

/**
 * This function does the writes of a batch in their order. The driver gives it one transaction.
 *
 * A store that checks a key at each write gets some help. First, the program makes the rows of the sets, so a link can point to a
 * later row. Then a delete that a link stops gets a new try after the other writes. Two kinds of batches stay
 * refused. In the first, a row links to a missing row that a later write removes. In the second, a later write makes a deleted
 * and linked row again.
 *
 * @throws VersionConflictError when a row does not have its expected version
 * @throws DatastoreRefusal with the code `NO_TABLE` for a table that the catalog does not have
 */
export function* writeRows(dialect: SqlDialect, schema: SqlSchema, batch: readonly StoreWrite[], { origin, told }: WriteOptions): SqlProgram<WriteResult> {
  const tag = origin === undefined ? {} : { origin };
  const done = batch.map(() => false);
  const changes: StoreChange[] = [];
  const tableOf = (stored: string): SqlTable => {
    const table = schema.tables.get(stored);
    if (table === undefined) throw new DatastoreRefusal("NO_TABLE", `The store has no table ${stored}`);
    return table;
  };
  /** This function makes the rows of some sets. */
  function* place(sets: readonly SetWrite[]): SqlProgram<void> {
    for (const one of sets) yield placeStatement(dialect, tableOf(one.collection), one.id);
  }
  /** This function does a set. In a store that makes the row first, a set after a delete makes the rows again, because the delete can remove them. */
  function* set(index: number, one: SetWrite): SqlProgram<void> {
    const table = tableOf(one.collection);
    if (dialect.upsert === "conflict") yield upsertStatement(dialect, table, one.row);
    else {
      if (index > 0 && batch[index - 1]!.type !== "set") yield* place(runOfSets(batch, index));
      yield updateStatement(dialect, table, one.row);
    }
    done[index] = true;
    if (told) changes.push({ type: "set", collection: one.collection, id: one.id, value: decodeRow(table, storedOf(table, one.row)), ...tag });
  }
  /** This function does a delete or a clear. The changes of its delete rules come after it. */
  function* remove(index: number, one: RemoveWrite): SqlProgram<void> {
    const table = tableOf(one.collection);
    const effects = told ? yield* effectsOf(dialect, schema, one) : undefined;
    if (one.type === "clear" && dialect.references.checkedAt === "write") yield* unlinkStatements(dialect, schema, table);
    done[index] = (yield deleteStatement(dialect, table, one)).changes > 0;
    if (effects === undefined || !done[index]) return;
    changes.push(one.type === "clear" ? { type: "clear", collection: one.collection, ...tag } : { type: "delete", collection: one.collection, id: one.id, ...tag });
    changes.push(...(yield* changesOfEffects(dialect, schema, one, effects, tag)));
  }
  yield* checkVersions(dialect, schema, batch);
  if (dialect.upsert === "row-first") yield* place(setsOfBatch(batch));
  let late: (readonly [index: number, write: RemoveWrite])[] = [];
  for (const [index, one] of batch.entries()) {
    if (one.type === "set") yield* set(index, one);
    else {
      try {
        yield* remove(index, one);
      } catch (error) {
        if (!isStoppedByLink(dialect, error) || isNeededLater(schema, batch, index, one)) throw error;
        late.push([index, one]);
      }
    }
  }
  while (late.length > 0) {
    const stopped: typeof late = [];
    let last: unknown;
    for (const [index, one] of late) {
      try {
        yield* remove(index, one);
      } catch (error) {
        if (!isStoppedByLink(dialect, error)) throw error;
        last = error;
        stopped.push([index, one]);
      }
    }
    if (stopped.length === late.length) throw last;
    late = stopped;
  }
  return { done, changes };
}

/** This function gives the cells of a row as the store gives them back, by the name of their column. */
function storedOf(table: SqlTable, row: DatastoreRow): Record<string, SqlCell> {
  const cells = encodeRow(table, row);
  return Object.fromEntries(cellColumns(table).map((name, index) => [name, cells[index]!]));
}
