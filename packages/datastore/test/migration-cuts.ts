/** A migration with a cut at each call to the store. The contract tests of the servers use it, because each store commits its definitions in its own way. */

import { canonicalJson } from "@mark1russell7/rigor-generators";
import { faultPlanOf } from "@mark1russell7/rigor-chaos";
import { expect } from "vitest";
import { applyChanges, catalogRows, schemaAlgebra, type Catalog, type SchemaChange } from "../src/catalog/index.js";
import { openDatastore, type Datastore, type StoreAdapter } from "../src/contract/index.js";
import { planMigration, runMigration, type MigrationPlan } from "../src/migrate/index.js";
import { CONTRACT_CATALOG, PEOPLE } from "../src/testing/fixtures.js";
import { faultyAdapter } from "./faulty-adapter.js";

const PEOPLE_TABLE = "tbl-people0000";
const columnOf = (name: string): string => CONTRACT_CATALOG.columns.find((one) => one.table === PEOPLE_TABLE && one.name === name)!.id;

/** A new table, a key that reads each row, a new column, and a drop of a column with data. */
const CHANGES: readonly SchemaChange[] = [
  { op: "add-table", id: "tbl-plants0000", name: "plants", title: "Plants" },
  { op: "add-record", collection: "keys", record: { id: "key-people0000", container: PEOPLE_TABLE, name: "one name", fields: [columnOf("name")] } },
  { op: "add-column", id: "col-peoplesize", table: PEOPLE_TABLE, name: "size", type: "number" },
  { op: "drop-column", column: columnOf("age") },
];

/** The catalog after 0, 1, 2 steps, and so on. */
const CATALOGS = CHANGES.reduce<Catalog[]>((list, change) => {
  const next = applyChanges(list.at(-1)!, [change]);
  if (next.tag === "err") throw new Error(JSON.stringify(next.error));
  return [...list, next.value];
}, [CONTRACT_CATALOG]);

const algebra = schemaAlgebra(CONTRACT_CATALOG.workspace);
const byId = (a: { readonly id: string }, b: { readonly id: string }): number => (a.id < b.id ? -1 : 1);
const recordsIn = (catalog: Catalog): string => canonicalJson(Object.values(catalogRows(catalog)).map((rows) => rows.map(({ id, cells }) => ({ id, values: cells })).sort(byId)));
const recordsOf = async (adapter: StoreAdapter): Promise<string> => canonicalJson(await Promise.all(Object.keys(catalogRows(CONTRACT_CATALOG)).map(async (name) => [...(await adapter.collection(name).getAll())].sort(byId))));

async function planOf(store: Datastore<SchemaChange>, changes: readonly SchemaChange[]): Promise<MigrationPlan> {
  const answer = await planMigration(store, changes);
  if (!answer.ok) throw new Error(JSON.stringify(answer.problems));
  return answer.plan;
}

/** The number of cuts that go side by side. Each one waits for its server most of the time, and it has a store of its own. */
const CUTS_TOGETHER = 4;

/**
 * This function cuts a run at each call to the store, before the call and after it. Each cut gets a new store. The state of the
 * run is the state of the store, and a plan of the rest ends the migration. It gives the steps that a cut reached.
 */
export async function checkMigrationCuts(openStore: () => Promise<StoreAdapter>): Promise<ReadonlySet<number>> {
  const reached = new Set<number>();
  let calls = Number.POSITIVE_INFINITY;
  let next = 0;
  const work = async (): Promise<void> => {
    for (let cut = next++; cut <= calls; cut = next++) await checkCut(cut);
  };
  const checkCut = async (cut: number): Promise<void> => {
    for (const direction of ["up", "down"] as const) {
      const raw = await openStore();
      try {
        const first = openDatastore({ catalog: CONTRACT_CATALOG, adapter: raw, changes: algebra });
        await first.change([]);
        await first.write(PEOPLE.map((one) => ({ type: "set", table: "people", id: one.id, row: one })));
        const plan = await planOf(first, CHANGES);
        expect(plan.steps.map(({ loses }) => loses.map(({ values }) => values))).toEqual([[], [], [], [3]]);
        // The check of a plan reads the store. The count of its calls gives the first call of the first step.
        const probe = faultyAdapter(raw, faultPlanOf([]));
        await openDatastore({ catalog: CONTRACT_CATALOG, adapter: probe, changes: algebra }).change(CHANGES, { dryRun: true });
        const adapter = faultyAdapter(raw, faultPlanOf([{ connection: probe.calls.length + cut, direction, at: { frame: 0 }, kind: "cut" }]));
        const store = openDatastore({ catalog: CONTRACT_CATALOG, adapter, changes: algebra });
        const run = await runMigration(store, plan);
        const done = run.undo.length;
        expect(run.rest).toEqual(CHANGES.slice(done));
        // For an unknown step, the store has the catalog before the step or after it, and never a part.
        expect(CATALOGS.slice(done, run.steps[done] === "unknown" ? done + 2 : done + 1).map(recordsIn)).toContain(await recordsOf(raw));
        if (run.failure !== undefined) {
          reached.add(run.failure.step);
          expect(await runMigration(store, await planOf(store, run.rest))).toMatchObject({ outcome: "done" });
        } else calls = Math.min(calls, adapter.calls.length - probe.calls.length - 1);
        expect(await recordsOf(raw)).toBe(recordsIn(CATALOGS.at(-1)!));
        expect((await raw.collection("s-people").getAll()).map(({ id }) => id).sort()).toEqual(PEOPLE.map(({ id }) => id).sort());
      } catch (error) {
        // The other cuts start no new store after a failure.
        calls = -1;
        throw error;
      } finally {
        await raw.close();
      }
    }
  };
  // The cuts that run end before the test does, also after a failure, so none of them works on a server that the cleanup empties.
  const ends = await Promise.allSettled(Array.from({ length: CUTS_TOGETHER }, work));
  for (const end of ends) if (end.status === "rejected") throw end.reason;
  return reached;
}
