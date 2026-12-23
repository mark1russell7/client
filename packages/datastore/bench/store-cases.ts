/**
 * The cases of the speed gate and of the capacity laws of an open datastore:
 * `<operation>-<store>-<rows>-<batch>-<callers>`. The catalog and the rows are made-up, and the rows have a seed.
 */

import { random, seedOf } from "@mark1russell7/rigor-generators";
import { REF_TYPE, type Catalog } from "../src/catalog/records.js";
import type { DatastoreWrite } from "../src/contract/index.js";

/** The stores of the bench. The memory adapter leaves each query to the core, and the SQLite adapter does it in the store. */
export const STORES = ["memory", "sqlite"] as const;
export type StoreName = (typeof STORES)[number];

/** The operations: a batch of `write`, a `query` with a link and totals, and a read of each row of a `collection`. */
export const OPERATIONS = ["write", "query", "collection"] as const;
export type Operation = (typeof OPERATIONS)[number];

/** The counts of rows of the gate. The last one is the size of the budget. */
export const GATE_ROWS = [100, 1_000, 10_000] as const;
export const BUDGET_ROWS = 10_000;

/** The loads of the laws. */
export const LAW_ROWS = [100, 300, 1_000, 3_000, 10_000] as const;
export const LAW_BATCH = [1, 10, 30, 100, 300] as const;
export const LAW_CALLERS = [1, 3, 10, 30, 100] as const;

/** The values of the variables that a law does not change. */
export const USUAL = { rows: 1_000, batch: 20, callers: 1 } as const;

/** The people that the tasks link to. */
export const PEOPLE = 20;

/** The kinds of a run: the cases of the gate, and the cases of the laws. */
export const KINDS = ["gate", "laws"] as const;
export type CaseKind = (typeof KINDS)[number];

/** One case of a run. */
export interface StoreCase {
  readonly operation: Operation;
  readonly store: StoreName;
  /** The count of rows in the store: the people and the tasks. The largest count is the most that the core reads. */
  readonly rows: number;
  /** The writes of one batch. */
  readonly batch: number;
  /** The calls that are open at one time. */
  readonly callers: number;
}

const idOf = (operation: Operation, store: StoreName, part: Partial<Record<keyof typeof USUAL, number>>): string => {
  const { rows, batch, callers } = { ...USUAL, ...part };
  return `${operation}-${store}-${rows}-${batch}-${callers}`;
};

/** The ids of the cases of each kind. The laws vary one variable at a time. */
export const CASES: Readonly<Record<CaseKind, readonly string[]>> = {
  gate: OPERATIONS.flatMap((operation) => STORES.flatMap((store) => GATE_ROWS.map((rows) => idOf(operation, store, { rows })))),
  laws: STORES.flatMap((store) => [
    ...LAW_ROWS.map((rows) => idOf("query", store, { rows })),
    ...LAW_CALLERS.filter((callers) => callers !== USUAL.callers).map((callers) => idOf("query", store, { callers })),
    ...LAW_BATCH.map((batch) => idOf("write", store, { batch })),
  ]),
};

/** This function reads the parts of a case from its id. */
export function parseCase(id: string): StoreCase {
  if (!CASES.gate.includes(id) && !CASES.laws.includes(id)) throw new RangeError(`no case ${id}`);
  const [operation, store, rows, batch, callers] = id.split("-");
  return { operation: operation as Operation, store: store as StoreName, rows: Number(rows), batch: Number(batch), callers: Number(callers) };
}

/** The catalog: tasks, each with a link to a person that must be there. */
export const BENCH_CATALOG: Catalog = {
  workspace: "bench",
  tables: [
    { id: "tbl-people0000", name: "people", title: "People", kind: "table", stored: "people" },
    { id: "tbl-tasks00000", name: "tasks", title: "Tasks", kind: "table", stored: "tasks" },
  ],
  columns: [
    { id: "col-name000000", table: "tbl-people0000", name: "name", stored: "name", type: "text", order: 0 },
    { id: "col-title00000", table: "tbl-tasks00000", name: "title", stored: "title", type: "text", order: 0 },
    { id: "col-hours00000", table: "tbl-tasks00000", name: "hours", stored: "hours", type: "number", order: 1 },
    { id: "col-owner00000", table: "tbl-tasks00000", name: "owner", stored: "owner", type: REF_TYPE, order: 2, link: "lnk-owner00000", side: "left", required: true },
  ],
  links: [{ id: "lnk-owner00000", cardinality: "one-to-many", left: { table: "tbl-people0000", name: "tasks" }, right: { table: "tbl-tasks00000" }, onDelete: "refuse" }],
};

/** The query of the bench: the hours and the count of the open tasks of each person, with the largest sum first. */
export const BENCH_QUERY = "SELECT p.name AS name, SUM(t.hours) AS hours, COUNT(*) AS tasks FROM tasks AS t JOIN people AS p ON t.owner = p._id WHERE t.hours > 20 GROUP BY p.name ORDER BY hours DESC, name LIMIT 10";

/** This function gives the writes of the people. */
export const peopleWrites = (): DatastoreWrite[] => Array.from({ length: PEOPLE }, (_, n) => ({ type: "set", table: "people", id: `person-${n}`, row: { id: `person-${n}`, values: { name: `Person ${n}` } } }));

/** This function gives a source of seeded writes. Each call gives a batch of `count` tasks, with ids from `idAt`. */
export function taskWrites(seed: string): (count: number, idAt: (n: number) => number) => DatastoreWrite[] {
  const r = random(seedOf(seed));
  return (count, idAt) =>
    Array.from({ length: count }, (_, n) => {
      const id = `task-${idAt(n)}`;
      return { type: "set", table: "tasks", id, row: { id, values: { title: `Task ${r.int(0, 1_000_000)}`, hours: r.int(0, 100), owner: `person-${r.int(0, PEOPLE - 1)}` } } };
    });
}
