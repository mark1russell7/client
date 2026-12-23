/**
 * The rules that the core holds for the writes of a batch: the values, the unique values and the links. The rules read
 * the rows after the batch, so a batch can write a row and a link to it in any order.
 *
 * The check is correct only when no other program writes to the store at the same time. An adapter of a shared store
 * does the check in its commit, or its level is `none`.
 */

import type { DatastoreRow, StoreWrite } from "./adapter.js";
import type { RowProblem } from "./refusal.js";
import type { ColumnRecord } from "../catalog/records.js";
import { acceptsType, cellProblems, isEmpty, ruleProblems, type Schema, type TableView } from "./schema.js";

/** The reads of the rules. `all` refuses a collection that is too large for the core. */
export interface RowReads {
  readonly all: (collection: string, capability: "values" | "unique" | "keys") => Promise<readonly DatastoreRow[]>;
  readonly some: (collection: string, ids: readonly string[]) => Promise<ReadonlyMap<string, DatastoreRow>>;
}

/** The writes of a batch for one collection: the last row of each id, or `null` after a delete. */
interface Pending {
  cleared: boolean;
  readonly rows: Map<string, DatastoreRow | null>;
}

/** The rows of the store with the writes of a batch on them. */
class RowsAfter {
  private readonly pending = new Map<string, Pending>();
  private readonly loaded = new Map<string, Promise<readonly DatastoreRow[]>>();

  private readonly reads: RowReads;

  constructor(reads: RowReads, writes: readonly StoreWrite[]) {
    this.reads = reads;
    for (const write of writes) this.apply(write);
  }

  apply(write: StoreWrite): void {
    const own = this.own(write.collection);
    if (write.type === "clear") {
      own.cleared = true;
      own.rows.clear();
    } else own.rows.set(write.id, write.type === "set" ? write.row : null);
  }

  /** The rows that the batch sets in a collection. */
  set(collection: string): DatastoreRow[] {
    return [...this.own(collection).rows.values()].filter((row) => row !== null);
  }

  /** The ids that the batch removes from a collection. */
  async removed(collection: string): Promise<Set<string>> {
    const own = this.own(collection);
    const ids = new Set([...own.rows].flatMap(([id, row]) => (row === null ? [id] : [])));
    if (own.cleared) for (const { id } of await this.stored(collection, "keys")) if (!own.rows.has(id)) ids.add(id);
    return ids;
  }

  /** The rows of a collection after the batch. */
  async all(collection: string, capability: "unique" | "keys"): Promise<DatastoreRow[]> {
    const own = this.own(collection);
    const rows = new Map(own.cleared ? [] : (await this.stored(collection, capability)).map((row) => [row.id, row]));
    for (const [id, row] of own.rows) {
      if (row === null) rows.delete(id);
      else rows.set(id, row);
    }
    return [...rows.values()];
  }

  /** The ids with no row after the batch. */
  async missing(collection: string, ids: ReadonlySet<string>): Promise<Set<string>> {
    const own = this.own(collection);
    const open = [...ids].filter((id) => isEmpty(own.rows.get(id)));
    const ask = open.filter((id) => !own.cleared && !own.rows.has(id));
    const found = ask.length === 0 ? new Map<string, DatastoreRow>() : await this.reads.some(collection, ask);
    return new Set(open.filter((id) => !found.has(id)));
  }

  /** The writes of the batch for a collection. */
  private own(collection: string): Pending {
    const own = this.pending.get(collection) ?? { cleared: false, rows: new Map<string, DatastoreRow | null>() };
    this.pending.set(collection, own);
    return own;
  }

  /** The rows of a collection in the store. The rules read each collection one time. */
  private stored(collection: string, capability: "unique" | "keys"): Promise<readonly DatastoreRow[]> {
    const rows = this.loaded.get(collection) ?? this.reads.all(collection, capability);
    this.loaded.set(collection, rows);
    return rows;
  }
}

/** The rules that the core holds. The store holds the others, or no program does. */
export interface CoreRules {
  /** The types of the columns, and the values that a row must have. */
  readonly values: boolean;
  /** The rule records of the catalog. */
  readonly rules: boolean;
  readonly unique: boolean;
  readonly keys: boolean;
}

/** The result of the rules: the writes of the batch with the writes of the delete rules, or the problems. */
export type CheckedWrites = { readonly ok: true; readonly writes: readonly StoreWrite[] } | { readonly ok: false; readonly problems: readonly RowProblem[] };

/** This function follows the delete rule of each link that points to a removed row. It adds the writes of `cascade` and `clear`. */
async function followDeletes(schema: Schema, after: RowsAfter, tables: ReadonlySet<TableView>, more: StoreWrite[], problems: RowProblem[]): Promise<void> {
  const queue = await Promise.all([...tables].filter(({ record }) => schema.incoming.has(record.id)).map(async (table) => ({ table, ids: await after.removed(table.record.stored) })));
  const write = (one: StoreWrite): void => {
    after.apply(one);
    more.push(one);
  };
  for (let next = queue.shift(); next !== undefined; next = queue.shift()) {
    const { table, ids } = next;
    if (ids.size === 0) continue;
    for (const { from, ref } of schema.incoming.get(table.record.id)!) {
      const collection = from.record.stored;
      const cell = ref.column.stored;
      const deleted = new Set<string>();
      for (const row of await after.all(collection, "keys")) {
        if (!ids.has(row.values[cell] as string)) continue;
        if (ref.link.onDelete === "refuse") {
          problems.push({ capability: "keys", table: from.record.id, row: row.id, column: ref.column.id, problem: "this row points to a row that the write deletes" });
        } else if (ref.link.onDelete === "cascade" || from.record.kind === "join") {
          write({ type: "delete", collection, id: row.id });
          deleted.add(row.id);
        } else {
          write({ type: "set", collection, id: row.id, row: { id: row.id, values: Object.fromEntries(Object.entries(row.values).filter(([key]) => key !== cell)) } });
        }
      }
      if (schema.incoming.has(from.record.id)) queue.push({ table: from, ids: deleted });
    }
  }
}

/** This function finds each link of a written row to a row that is not there. */
async function linkProblems(schema: Schema, after: RowsAfter, table: TableView): Promise<RowProblem[]> {
  const rows = after.set(table.record.stored);
  const problems = table.refs.map(async ({ column, target }) => {
    const ids = new Set(rows.map((row) => row.values[column.stored]).filter((id) => typeof id === "string"));
    const missing = ids.size === 0 ? ids : await after.missing(schema.byId.get(target)!.record.stored, ids);
    return rows
      .filter((row) => missing.has(row.values[column.stored] as string))
      .map((row): RowProblem => ({ capability: "keys", table: table.record.id, row: row.id, column: column.id, problem: "the value is not the id of a row of the other table" }));
  });
  return (await Promise.all(problems)).flat();
}

/** This function finds each written row with a value that a different row has, in a column that holds each value one time. */
async function uniqueProblems(after: RowsAfter, table: TableView): Promise<RowProblem[]> {
  const written = new Set(after.set(table.record.stored).map(({ id }) => id));
  if (written.size === 0 || table.unique.length === 0) return [];
  const rows = await after.all(table.record.stored, "unique");
  return table.unique.flatMap((columns) => {
    const holders = new Map<string, string[]>();
    for (const row of rows) {
      const cells = columns.map(({ stored }) => row.values[stored]);
      if (cells.some(isEmpty)) continue;
      const key = JSON.stringify(cells);
      holders.set(key, [...(holders.get(key) ?? []), row.id]);
    }
    return [...holders.values()]
      .filter((ids) => ids.length > 1)
      .flatMap((ids) => ids.filter((id) => written.has(id)))
      .map((row): RowProblem => ({ capability: "unique", table: table.record.id, row, ...(columns.length === 1 ? { column: columns[0]!.id } : {}), problem: "a different row has the same value" }));
  });
}

/** This function holds the rules of the core for a batch. It writes nothing. */
export async function checkWrites(schema: Schema, rules: CoreRules, reads: RowReads, batch: readonly { readonly table: TableView; readonly write: StoreWrite }[]): Promise<CheckedWrites> {
  const problems: RowProblem[] = [];
  for (const { table, write } of batch) {
    if (write.type !== "set") continue;
    const { values } = write.row;
    const found = [...(rules.values ? cellProblems(table, values) : []), ...(rules.rules ? ruleProblems(table, values) : [])];
    for (const problem of found) problems.push({ capability: "values", table: table.record.id, row: write.id, ...problem });
  }
  if (problems.length > 0) return { ok: false, problems };
  const writes = batch.map(({ write }) => write);
  const more: StoreWrite[] = [];
  if (rules.keys || rules.unique) {
    const after = new RowsAfter(reads, writes);
    const tables = new Set(batch.map(({ table }) => table));
    if (rules.keys) {
      await followDeletes(schema, after, tables, more, problems);
      for (const table of tables) problems.push(...(await linkProblems(schema, after, table)));
    }
    if (rules.unique) for (const table of tables) problems.push(...(await uniqueProblems(after, table)));
  }
  return problems.length > 0 ? { ok: false, problems } : { ok: true, writes: [...writes, ...more] };
}

/**
 * This function gives the live columns of a table whose rule is stricter after a change of the catalog. Only these columns
 * can have a cell in the store that breaks the new rule.
 *
 * - A new column has no cells, so it is stricter only with the rule `required`. A unique value or a link needs a cell.
 * - A column of a new key is stricter, but not when the table had a key over some of the same columns.
 * - A column or a table that comes back is stricter, because no rule held its cells after the drop.
 * - A new type is stricter when it does not accept each cell of the old type.
 */
function stricterColumns(before: TableView | undefined, after: TableView): Set<string> {
  const known = (before?.unique ?? []).map((columns) => columns.map(({ id }) => id));
  const isNewKey = (columns: readonly ColumnRecord[]): boolean => !known.some((ids) => ids.every((id) => columns.some((column) => column.id === id)));
  const keyed = new Set(after.unique.filter(isNewKey).flatMap((columns) => columns.map(({ id }) => id)));
  const targetOf = (table: TableView, id: string): string | undefined => table.refs.find(({ column }) => column.id === id)?.target;
  const isStricter = (column: ColumnRecord): boolean => {
    const { id } = column;
    const was = before?.stored.get(column.stored);
    if (before === undefined || was?.dropped) return true;
    if (was === undefined) return column.required === true;
    const isNewLink = targetOf(after, id) !== undefined && targetOf(after, id) !== targetOf(before, id);
    return !acceptsType(was.type, column.type) || (column.required === true && was.required !== true) || keyed.has(id) || isNewLink;
  };
  return new Set(after.columns.filter(isStricter).map(({ id }) => id));
}

/**
 * This function finds each row in the store that breaks a rule of a new catalog. It reads only the tables with a stricter
 * rule. A rename, a move, a drop, an optional column or a wider type reads no row. A problem of a column with the same
 * rule does not count.
 *
 * @param known - The ids of the tables of the old catalog, also the dropped ones. A new table has no rows.
 */
export async function changedRowProblems(before: Schema, after: Schema, known: ReadonlySet<string>, rules: CoreRules, reads: RowReads): Promise<readonly RowProblem[]> {
  const problems: RowProblem[] = [];
  for (const table of after.byId.values()) {
    const { id, stored: collection } = table.record;
    if (!known.has(id)) continue;
    const old = before.byId.get(id);
    const stricter = stricterColumns(old, table);
    // The first check has the rules of the stricter columns. The others are new rules of the other columns and of the full row.
    const held = new Set((old?.rules ?? []).map(({ text }) => text));
    const more = rules.rules ? table.rules.filter(({ column, text }) => !held.has(text) && !(column !== undefined && stricter.has(column.id))) : [];
    if (stricter.size === 0 && more.length === 0) continue;
    const rows = await reads.all(collection, "values");
    for (const row of rows) for (const problem of ruleProblems(table, row.values, more)) problems.push({ capability: "values", table: id, row: row.id, ...problem });
    if (stricter.size === 0) continue;
    const batch = rows.map((row) => ({ table, write: { type: "set", collection, id: row.id, row } as const }));
    const links = table.refs.some(({ column }) => stricter.has(column.id));
    const keyed = table.unique.some((columns) => columns.some((column) => stricter.has(column.id)));
    // The values stop the other rules in one check, so the two parts are two checks. Only a ref column or a key has the other rules.
    for (const part of [{ values: rules.values, rules: rules.rules, unique: false, keys: false }, { values: false, rules: false, unique: rules.unique && keyed, keys: rules.keys && links }]) {
      const checked = await checkWrites(after, part, reads, batch);
      if (!checked.ok) problems.push(...checked.problems.filter(({ capability, column }) => (column === undefined ? capability === "unique" : stricter.has(column))));
    }
  }
  return problems;
}
