/**
 * The checks of an SQL store behind faults of its connections. The store of the test has the faults, and the adapter `direct`
 * reads the same tables with no fault. The tests with an engine in memory and the tests with a real server use the same checks.
 */

import { canonicalJson } from "@mark1russell7/rigor-generators";
import fc from "fast-check";
import { expect } from "vitest";
import { applyChanges, schemaAlgebra, type Catalog, type SchemaChange } from "../src/catalog/index.js";
import { openDatastore, StoreFault, type Datastore, type StoreAdapter } from "../src/contract/index.js";
import { CONTRACT_CATALOG, PEOPLE, TASKS } from "../src/testing/fixtures.js";

/** One batch of writes. A task and its owner are in one batch, so a half batch breaks a link. */
export interface FaultBatch {
  readonly person: (typeof PEOPLE)[number];
  readonly task: (typeof TASKS)[number] | null;
  readonly age: number;
}

/** Random lists of batches. */
export const FAULT_BATCHES: fc.Arbitrary<FaultBatch[]> = fc.array(fc.record({ person: fc.constantFrom(...PEOPLE), task: fc.option(fc.constantFrom(...TASKS.slice(0, 2))), age: fc.nat(99) }), { minLength: 1, maxLength: 10 });

/** This function gives the rows of the tables of the checks, in one text. */
const rowsOf = async (adapter: StoreAdapter): Promise<string> =>
  canonicalJson(await Promise.all(["s-people", "s-tasks"].map(async (name) => (await adapter.collection(name).getAll()).map(({ id, values }) => ({ id, values })).sort((a, b) => (a.id < b.id ? -1 : 1)))));

/** What occurred in some writes: the faults, and the faults that lost only the answer of a write. */
export interface FaultCount {
  faults: number;
  kept: number;
}

/**
 * This function writes batches through a store with faults. A batch with a success answer is in the store. Each other batch is
 * there as a whole or not at all, and its error tells the truth. A read gives the rows of the store or a fault.
 */
export async function checkFaultyWrites(store: Datastore, direct: StoreAdapter, batches: readonly FaultBatch[], count: FaultCount): Promise<void> {
  for (const { person, task, age } of batches) {
    const before = await rowsOf(direct);
    const next = { ...person, values: { ...person.values, s_age: age } };
    const own = task === null ? [] : [{ type: "set" as const, table: "tasks", id: `t-${person.id}`, row: { id: `t-${person.id}`, values: { ...task.values, s_owner: person.id, s_helper: null, s_points: age } } }];
    const answer = await store.write([{ type: "set", table: "people", id: person.id, row: next }, ...own]).then(() => "ok" as const, (error: unknown) => error);
    const after = await rowsOf(direct);
    const inStore = [
      (await direct.collection("s-people").get(person.id))?.values["s_age"] === age,
      ...own.map(async ({ id }) => (await direct.collection("s-tasks").get(id))?.values["s_points"] === age),
    ];
    const isWhole = (await Promise.all(inStore)).every(Boolean);
    if (answer === "ok") expect(isWhole).toBe(true);
    else {
      count.faults++;
      expect(answer).toBeInstanceOf(StoreFault);
      if ((answer as StoreFault).changed === "nothing" || !isWhole) expect(after).toBe(before);
      else if (after !== before) count.kept++;
    }
    const read = await store.collection("people").get(person.id).catch((error: unknown) => error);
    if (read instanceof Error) expect(read).toMatchObject({ name: "StoreFault", changed: "nothing", retryable: true });
    else expect(read).toEqual(await direct.collection("s-people").get(person.id));
  }
}

/** A change of the definitions with a new column, a new name and a new table. */
export const FAULT_CHANGES: readonly SchemaChange[] = [
  { op: "add-column", id: "col-peoplesize", table: "tbl-people0000", name: "size", type: "number" },
  { op: "rename-table", table: "tbl-tasks00000", name: "jobs" },
  { op: "add-table", id: "tbl-plants0000", name: "plants", title: "Plants" },
];

/** The language of the changes of the checks. */
export const FAULT_ALGEBRA = schemaAlgebra(CONTRACT_CATALOG.workspace);

/** The catalog after `FAULT_CHANGES`. */
export const CHANGED_CATALOG: Catalog = (() => {
  const next = applyChanges(CONTRACT_CATALOG, FAULT_CHANGES);
  if (next.tag === "err") throw new Error(JSON.stringify(next.error));
  return next.value;
})();

/**
 * This function does `FAULT_CHANGES` through a store with faults, and does the same change again after each fault. It gives the
 * number of the faults. At the end, a different program with the next catalog finds each record of the catalog and the old row.
 */
export async function checkFaultyChange(store: Datastore<SchemaChange>, directWith: (catalog: Catalog) => Promise<StoreAdapter>, most: number): Promise<number> {
  let faults = 0;
  for (;;) {
    const answer = await store.change(FAULT_CHANGES).catch((error: unknown) => error);
    if (!(answer instanceof Error)) {
      expect(answer).toMatchObject({ ok: true });
      break;
    }
    expect(answer).toMatchObject({ name: "StoreFault", work: expect.stringMatching(/read|definitions/), retryable: true });
    expect(store.catalog).toEqual(CONTRACT_CATALOG);
    expect(++faults).toBeLessThanOrEqual(most);
  }
  expect(store.catalog).toEqual(CHANGED_CATALOG);
  const adapter = await directWith(CHANGED_CATALOG);
  const after = openDatastore({ catalog: CHANGED_CATALOG, adapter, changes: FAULT_ALGEBRA });
  expect(await after.change([])).toMatchObject({ ok: true, records: 0 });
  expect(await after.collection("people").get("p1")).toEqual(PEOPLE[0]);
  await after.collection("plants").set("x", { id: "x", values: {} });
  await adapter.close();
  return faults;
}
