/**
 * The checks of an SQL store behind faults of its connections. The store of the test has the faults, and the adapter `direct`
 * reads the same tables with no fault. The tests with an engine in memory and the tests with a real server use the same checks.
 * The last part has the checks of the stores of keys, files, documents and graphs, whose faults come at each call.
 */

import { faultPlan, faultPlanOf, type FaultPlan } from "@mark1russell7/rigor-chaos";
import { canonicalJson } from "@mark1russell7/rigor-generators";
import fc from "fast-check";
import { expect } from "vitest";
import { applyChanges, schemaAlgebra, type Catalog, type SchemaChange } from "../src/catalog/index.js";
import { openDatastore, StoreFault, type Datastore, type StoreAdapter } from "../src/contract/index.js";
import { CONTRACT_CATALOG, PEOPLE, TASKS } from "../src/testing/fixtures.js";
import { STORE_SECRET } from "./faulty-adapter.js";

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

/** This function gives a plan that stops about one call of five. Each call to the store is one connection of the plan. */
export function callPlan(seed: number): FaultPlan {
  const plan = faultPlan({ connections: 400, perConnection: 1, kinds: { cut: 1, reset: 1, delay: 8 }, within: { frame: 1 }, ranges: { delayMs: [1, 1], delayForMs: [1, 1] } }, seed);
  // A delay changes nothing here: the calls of a test come one after the other.
  return faultPlanOf(plan.faults.filter(({ kind }) => kind !== "delay"));
}

/** What occurred in some writes: the success answers, the faults that changed nothing, and the faults that lost only the answer. */
export interface Counts {
  done: number;
  none: number;
  kept: number;
}

/**
 * This function does one write, and compares the store with the state before it and with the state that the write must give. The
 * error of a fault tells the truth, and it has no text of the store.
 */
export async function checkWrite<S>(count: Counts, state: () => Promise<S>, wanted: (before: S) => S, call: () => Promise<unknown>): Promise<void> {
  const before = await state();
  const answer = await call().then(() => "ok" as const, (error: unknown) => error);
  const after = await state();
  if (answer === "ok") {
    count.done++;
    expect(after).toEqual(wanted(before));
    return;
  }
  expect(answer).toBeInstanceOf(StoreFault);
  const { changed, retryable, message } = answer as StoreFault;
  expect(message).not.toContain(STORE_SECRET);
  expect(retryable).toBe(changed === "nothing");
  if (changed === "nothing" || canonicalJson(after) === canonicalJson(before)) {
    count.none++;
    expect(after).toEqual(before);
  } else {
    count.kept++;
    expect(after).toEqual(wanted(before));
  }
}

/** This function reads through the faults, and gives the answer or the fault of a read. */
export async function checkRead<T, S = Datastore>(read: (store: S) => Promise<T>, faulty: S, clean: S): Promise<void> {
  const answer = await read(faulty).catch((error: unknown) => error);
  if (answer instanceof Error) expect(answer).toMatchObject({ name: "StoreFault", work: "read", changed: "nothing", retryable: true });
  else expect(answer).toEqual(await read(clean));
}
