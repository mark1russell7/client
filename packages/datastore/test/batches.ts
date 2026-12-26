/**
 * The property of the writes of the SQL layer: a random batch has the same outcome, the same rows and the same end of the feed on SQLite
 * and on a different SQL store. When the core holds the links of the store, the property also reads the memory store.
 * A batch can write a link before its row, delete a row before its links, and break a rule. The seeds come from `rigor-generators`. The tests of the layer and the tests with a server use it.
 */

import { seedOf } from "@mark1russell7/rigor-generators";
import fc from "fast-check";
import { expect } from "vitest";
import { openDatastore, type DatastoreRow, type DatastoreWrite, type StoreAdapter, type StoreChange } from "../src/contract/index.js";
import { memoryAdapter } from "../src/memory/index.js";
import { sqliteAdapter } from "../src/sqlite/index.js";
import { CONTRACT_CATALOG, row } from "../src/testing/fixtures.js";

const TABLES = ["people", "teams", "tasks", "notes", "badges", "members"] as const;

/** The cells of a row of each table. A link is one of three rows, or no row. */
function rowOf(table: (typeof TABLES)[number], id: string, [first, second]: readonly [number, number]): DatastoreRow {
  const link = (prefix: string, n: number): object => (n === 3 ? {} : { [prefix]: n });
  const person = (name: string, n: number): object => Object.fromEntries(Object.keys(link(name, n)).map((key) => [key, `p${n}`]));
  if (table === "people") return row(id, { name: `Person ${first}`, age: second });
  if (table === "teams") return row(id, { title: `Team ${first}` });
  if (table === "tasks") return row(id, { title: "Task", ...person("owner", first), ...person("helper", second) });
  if (table === "notes") return row(id, { text: `Note ${second}`, ...person("person", first) });
  if (table === "badges") return row(id, { code: `${second}`, ...person("person", first) });
  return row(id, { left: `p${first % 3}`, right: `g${second % 3}` });
}

const PREFIX: Readonly<Record<(typeof TABLES)[number], string>> = { people: "p", teams: "g", tasks: "t", notes: "n", badges: "b", members: "m" };
const cells = fc.tuple(fc.nat(3), fc.nat(3));
const writes: fc.Arbitrary<DatastoreWrite> = fc.oneof(
  { weight: 6, arbitrary: fc.tuple(fc.constantFrom(...TABLES), fc.nat(2), cells).map(([table, n, picks]): DatastoreWrite => ({ type: "set", table, id: `${PREFIX[table]}${n}`, row: rowOf(table, `${PREFIX[table]}${n}`, picks) })) },
  { weight: 3, arbitrary: fc.tuple(fc.constantFrom(...TABLES), fc.nat(2)).map(([table, n]): DatastoreWrite => ({ type: "delete", table, id: `${PREFIX[table]}${n}` })) },
  { weight: 1, arbitrary: fc.constantFrom(...TABLES).map((table): DatastoreWrite => ({ type: "clear", table })) },
);
/** Each case starts with the people and the teams, so most links have their row. */
const START: DatastoreWrite[] = [0, 1, 2].flatMap((n): DatastoreWrite[] => [
  { type: "set", table: "people", id: `p${n}`, row: rowOf("people", `p${n}`, [n, n]) },
  { type: "set", table: "teams", id: `g${n}`, row: rowOf("teams", `g${n}`, [n, n]) },
]);

/** This function gives the rows that a row points to. */
const linksOf = ({ values }: DatastoreRow): string[] => ["s_owner", "s_helper", "s_person", "s_left", "s_right"].flatMap((name) => (typeof values[name] === "string" ? [values[name]] : []));

/** This function tells if a write removes the row with an id. */
const removes = (one: DatastoreWrite, id: string): boolean => one.type !== "set" && id.startsWith(PREFIX[one.table as keyof typeof PREFIX]) && (one.type === "clear" || one.id === id);

/**
 * This function tells if a batch can be good at the commit only: it has a link to a row that is not there at that write, or it
 * removes a row and makes it again. A store that checks each write refuses some of these batches.
 */
function needsCommit(batch: readonly DatastoreWrite[], before: ReadonlySet<string>): boolean {
  const live = new Set(before);
  const removed = new Set<string>();
  for (const one of batch) if (one.type === "set") live.add(one.id);
  for (const [index, one] of batch.entries()) {
    if (one.type === "set") {
      if (removed.has(one.id) || linksOf(one.row).some((id) => !live.has(id) || batch.slice(0, index).some((earlier) => removes(earlier, id)))) return true;
      continue;
    }
    for (const id of [...live, ...before]) if (removes(one, id)) removed.add(id);
  }
  return false;
}

/**
 * This function tells if a write of a batch comes after the delete of its own row, or of a row that it points to. The core reads the
 * rows after the batch, so it does not see this order.
 */
const comesAfterDelete = (batch: readonly DatastoreWrite[]): boolean =>
  batch.some((one, index) => one.type === "set" && batch.slice(0, index).some((earlier) => [one.id, ...linksOf(one.row)].some((id) => removes(earlier, id))));

/** This function gives the outcome of the sets of a batch. When a delete comes later, the delete rule of a different one can remove its row first. */
const outcomeOf = (batch: readonly DatastoreWrite[], outcome: unknown): unknown => (Array.isArray(outcome) ? outcome.filter((_, index) => batch[index]?.type === "set") : outcome);

/** The rows of each table by their id, in the order of `TABLES`. */
type Copy = readonly ReadonlyMap<string, DatastoreRow>[];

/** This function gives the copy of a listener after some changes. */
function afterChanges(before: Copy, told: readonly StoreChange[]): Copy {
  const copy = before.map((rows) => new Map(rows));
  for (const change of told) {
    const rows = copy[TABLES.findIndex((table) => `s-${table}` === change.collection)]!;
    if (change.type === "clear") rows.clear();
    else if (change.type === "delete") rows.delete(change.id);
    else rows.set(change.id, change.value);
  }
  return copy;
}

/** The writes that remove each row. */
const EMPTY: DatastoreWrite[] = ["tasks", "notes", "badges", "members", "people", "teams"].map((table) => ({ type: "clear", table }));

/** The options of `checkBatches`. */
export interface BatchOptions {
  /** The store of the test. It has the catalog of the contract tests, and no row. The caller closes it. */
  readonly adapter: StoreAdapter;
  /**
   * - `commit`: the store checks the links at the commit, so each answer is equal to the answer of SQLite.
   * - `write`: the store checks the links at each write, so it refuses some batches.
   * - `core`: the core holds the links, and it reads the rows after the batch. Each answer is equal to the answer of the memory
   *   store. SQLite sees the order of the writes, and the core does not. Thus the two can differ after a write that follows a delete of its
   *   row or of its link, and SQLite can refuse a value that a later write makes free. SQLite must then take the rows of the store.
   */
  readonly checkedAt: "commit" | "write" | "core";
  readonly runs: number;
}

/** This function compares a store with SQLite for random batches, and also with the memory store when the core holds the links. */
export async function checkBatches({ adapter, checkedAt, runs }: BatchOptions): Promise<void> {
  const stores = [sqliteAdapter({ catalog: CONTRACT_CATALOG }), adapter, ...(checkedAt === "core" ? [memoryAdapter()] : [])].map((one) => {
    const told: StoreChange[] = [];
    // A store with no feed gives no changes, and the test compares the rows only.
    const stop = one.observe?.((changes) => told.push(...changes));
    return { store: openDatastore({ catalog: CONTRACT_CATALOG, adapter: one }), told, stop };
  });
  /** This function does a batch on each store, and gives the outcomes, the rows and the changes. */
  const answers = (batch: readonly DatastoreWrite[]) =>
    Promise.all(
      stores.map(async ({ store, told }) => {
        told.length = 0;
        const outcome = await store.write(batch).catch((error: unknown) => (error as { code?: string }).code ?? String(error));
        const rows = await Promise.all(TABLES.map((table) => store.collection(table).getAll()));
        return { outcome, rows, told: [...told] };
      }),
    );
  try {
    await fc.assert(
      fc.asyncProperty(fc.array(fc.array(writes, { minLength: 1, maxLength: 7 }), { minLength: 1, maxLength: 5 }), async (batches) => {
        await answers(EMPTY);
        let before: Copy = TABLES.map(() => new Map());
        for (const batch of [START, ...batches]) {
          const isHard = checkedAt === "write" && needsCommit(batch, new Set(before.flatMap((rows) => [...rows.keys()])));
          const [first, second, third] = await answers(batch);
          if (third !== undefined) expect({ outcome: second!.outcome, rows: second!.rows }).toEqual({ outcome: third.outcome, rows: third.rows });
          if (checkedAt === "core" && (comesAfterDelete(batch) || (first!.outcome === "BAD_ROWS" && second!.outcome !== "BAD_ROWS"))) {
            const sets = second!.rows.flatMap((rows, index) => rows.map((one): DatastoreWrite => ({ type: "set", table: TABLES[index]!, id: one.id, row: one })));
            const refusal = await stores[0]!.store.write([...EMPTY, ...sets]).then(() => undefined, String);
            expect(refusal, "the rows of the store break no rule of SQLite").toBeUndefined();
            // SQLite has the rows of the store now, so the next batch starts from the same rows on each store.
            const taken: Copy = second!.rows.map((rows) => new Map(rows.map((one) => [one.id, one])));
            if (adapter.observe !== undefined) expect(afterChanges(before, second!.told), "the feed of the store").toEqual(taken);
            before = taken;
            continue;
          }
          // The two stores are different after such a refusal, so the case ends.
          if (isHard && second!.outcome === "BAD_ROWS" && first!.outcome !== "BAD_ROWS") return;
          if (checkedAt === "commit") expect({ outcome: second!.outcome, rows: second!.rows }).toEqual({ outcome: first!.outcome, rows: first!.rows });
          const after: Copy = first!.rows.map((rows) => new Map(rows.map((one) => [one.id, one])));
          expect({ outcome: outcomeOf(batch, second!.outcome), rows: second!.rows.map((rows) => new Map(rows.map((one) => [one.id, one]))) }).toEqual({ outcome: outcomeOf(batch, first!.outcome), rows: after });
          // The order of the changes can differ, but a listener gets the rows of the store in each one.
          expect(afterChanges(before, first!.told), "the feed of SQLite").toEqual(after);
          if (adapter.observe !== undefined) expect(afterChanges(before, second!.told), "the feed of the store").toEqual(after);
          before = after;
        }
      }),
      { seed: seedOf("datastore: the SQL dialects do a batch in the same way"), numRuns: runs },
    );
  } finally {
    for (const { stop } of stores) stop?.();
    for (const { store } of stores.filter((_, index) => index !== 1)) await store.close();
  }
}
