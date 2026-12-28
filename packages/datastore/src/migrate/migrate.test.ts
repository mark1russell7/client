/**
 * The plan and the run of a migration. The tests cut the run at each call to the store, and read the state from the store
 * itself. The fault plans come from rigor-chaos.
 */

import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { faultPlan, faultPlanOf, type Fault, type FaultPlan } from "@mark1russell7/rigor-chaos";
import { canonicalJson, seedOf } from "@mark1russell7/rigor-generators";
import { openDatabase } from "@mark1russell7/sqlite";
import fc from "fast-check";
import { afterAll, afterEach, describe, expect, it } from "vitest";
import { changeOf, steps } from "../../test/changes.js";
import { checkMigrationCuts } from "../../test/migration-cuts.js";
import { faultyAdapter, STORE_SECRET } from "../../test/faulty-adapter.js";
import { applyChanges, catalogRows, containersOf, fieldsOf, schemaAlgebra, type Catalog, type SchemaChange } from "../catalog/index.js";
import { CORE_ROWS, openDatastore, type Datastore, type StoreAdapter } from "../contract/index.js";
import { graphAdapter, sqliteGraph } from "../graph/index.js";
import { withDefinitions } from "../import/index.js";
import { sqliteReader } from "../import/sqlite.js";
import { memoryAdapter } from "../memory/index.js";
import { sqliteAdapter } from "../sqlite/index.js";
import { CONTRACT_CATALOG, PEOPLE, row, TASKS } from "../testing/fixtures.js";
import { GRAPH_CATALOG } from "../testing/graph-proofs.js";
import { DUCKDB_DIALECT } from "../duckdb/dialect.js";
import { MARIADB_DIALECT, MYSQL_DIALECT } from "../mysql/dialect.js";
import { POSTGRES_SYSTEM } from "../postgres/dialect.js";
import { planMigration, runMigration, STORE_LOCKS, type MigrationPlan, type MigrationRun, type StepState } from "./index.js";

const folder = mkdtempSync(join(tmpdir(), "datastore-migrate-"));
const cleanups: (() => unknown)[] = [];
afterEach(async () => {
  for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
});
afterAll(() => rmSync(folder, { recursive: true, force: true }));

const algebra = schemaAlgebra(CONTRACT_CATALOG.workspace);
const open = (adapter: StoreAdapter, catalog: Catalog = CONTRACT_CATALOG): Datastore<SchemaChange> => {
  cleanups.push(() => adapter.close());
  return openDatastore({ catalog, adapter, changes: algebra });
};
let files = 0;
const newFile = (): string => join(folder, `${files++}.db`);
const STORES: readonly (readonly [string, (catalog?: Catalog) => StoreAdapter])[] = [
  ["memory", () => memoryAdapter()],
  ["sqlite", (catalog = CONTRACT_CATALOG) => sqliteAdapter({ catalog })],
];

const id = (table: string, column: string): string => CONTRACT_CATALOG.columns.find((one) => one.table === `tbl-${table}` && one.name === column)!.id;
const NAME = id("people0000", "name");
const AGE = id("people0000", "age");
const [OWNED, HELPED] = ["owned", "helped"].map((name) => CONTRACT_CATALOG.links.find((link) => JSON.stringify(link).includes(`"${name}"`))!.id) as [string, string];
const dropAge: SchemaChange = { op: "drop-column", column: AGE };
const rename: SchemaChange = { op: "rename-table", table: "tbl-people0000", name: "persons" };
const addSize: SchemaChange = { op: "add-column", id: "col-peoplesize", table: "tbl-people0000", name: "size", type: "number" };
const addPlants: SchemaChange = { op: "add-table", id: "tbl-plants0000", name: "plants", title: "Plants" };
const keyOf = (...fields: string[]): SchemaChange => ({ op: "add-record", collection: "keys", record: { id: "key-people0000", container: "tbl-people0000", name: "one value", fields } });

/** This function writes the people and the tasks, and the records of the catalog. */
async function fill(store: Datastore<SchemaChange>): Promise<Datastore<SchemaChange>> {
  await store.change([]);
  await store.write([...PEOPLE.map((one) => ({ type: "set" as const, table: "people", id: one.id, row: one })), ...TASKS.map((one) => ({ type: "set" as const, table: "tasks", id: one.id, row: one }))]);
  return store;
}
/** This function gives the plan of changes, as a person gets it back from JSON. */
async function planOf(store: Datastore<SchemaChange>, ...changes: SchemaChange[]): Promise<MigrationPlan> {
  const answer = await planMigration(store, changes);
  if (!answer.ok) throw new Error(JSON.stringify(answer.problems));
  return JSON.parse(JSON.stringify(answer.plan)) as MigrationPlan;
}
/** The live containers and fields of a catalog, with their names. A dropped record is not in them. */
const shapeOf = (catalog: Catalog): unknown => containersOf(catalog).map((container) => [container.id, container.name, fieldsOf(catalog, container.id).map(({ id: field, name }) => [field, name])]).sort();

describe.each(STORES)("a plan for %s", (_name, make) => {
  it("shows the count of the values that go with a dropped field, and the way back", async () => {
    const store = await fill(open(make()));
    const plan = await planOf(store, dropAge);
    expect(plan.steps).toEqual([
      {
        change: dropAge,
        words: expect.stringContaining('"age"'),
        needs: [{ capability: "commit", level: "store" }, { capability: "define-drop", level: "core" }],
        touches: [],
        checked: true,
        // Three of the four people have an age.
        loses: [{ container: "tbl-people0000", name: "people", field: AGE, fieldName: "age", values: 3 }],
        locks: STORE_LOCKS[store.system]!["commit"] === undefined ? [] : [STORE_LOCKS[store.system]!["commit"]],
        back: { op: "restore", record: AGE, parts: [] },
      },
    ]);
  });

  it("counts the records of a dropped table and of the links that go with it", async () => {
    const store = await fill(open(make()));
    const plan = await planOf(store, { op: "drop-link", link: OWNED }, { op: "drop-link", link: HELPED }, { op: "drop-table", table: "tbl-tasks00000" });
    expect(plan.steps.map(({ loses }) => loses.map(({ name, fieldName, values }) => [name, fieldName, values]))).toEqual([[["tasks", "owner", 3]], [["tasks", "helper", 1]], [["tasks", undefined, 4]]]);
  });

  it("tells the rows that a key and a new type touch, and no row for a rename", async () => {
    const store = await fill(open(make()));
    const plan = await planOf(store, rename, addSize, keyOf(NAME), { op: "set-column", column: AGE, type: "text", required: false }).catch((error: unknown) => error);
    // A text does not accept the numbers of the store, so the last change has no plan.
    expect(plan).toBeInstanceOf(Error);
    const good = await planOf(store, rename, addSize, keyOf(NAME));
    expect(good.steps.map(({ touches }) => touches)).toEqual([[], [], [{ container: "tbl-people0000", name: "persons", rows: 4 }]]);
    expect(good.steps.every(({ loses }) => loses.length === 0)).toBe(true);
  });

  it("gives the problems of the changes and of the rows with the place of the step, and no plan", async () => {
    const store = await fill(open(make()));
    const problems = async (...changes: SchemaChange[]) => {
      const answer = await planMigration(store, changes);
      return answer.ok ? [] : answer.problems.map(({ step, code, capability }) => [step, code, capability]);
    };
    expect(await problems(rename, { op: "drop-table", table: "tbl-none000000" })).toEqual([[1, "NO_RECORD", undefined]]);
    // Two people have the age 24. The later drop of the key does not help, because each step is one commit.
    expect(await problems(rename, keyOf(AGE), { op: "drop-record", record: "key-people0000" })).toEqual([[1, "BAD_ROWS", undefined]]);
    expect(await problems({ op: "add-record", collection: "indexes", record: { id: "idx-people0000", container: "tbl-people0000", name: "by name", fields: [NAME], kind: "value" } })).toEqual([[0, "NO_CAPABILITY", "index"]]);
    const container = (shape: "document" | "graphql"): SchemaChange => ({ op: "add-record", collection: "containers", record: { id: "ctr-papers0000", shape, name: "papers", title: "Papers" } });
    // The memory adapter keeps documents, and the SQLite adapter does not. No store keeps data of a GraphQL schema.
    expect(await problems(container("document"))).toEqual(store.system === "memory" ? [] : [[0, "NO_CAPABILITY", "document-value"]]);
    expect(await problems(rename, container("graphql"))).toEqual([[1, "NO_CAPABILITY", "type-rows"]]);
  });

  it("does not know the count of a container whose shape has no data in a store", async () => {
    const api = applied(CONTRACT_CATALOG, { op: "add-record", collection: "containers", record: { id: "ctr-api0000000", shape: "graphql", name: "api", title: "API" } });
    const plan = await planOf(await fill(open(make(api), api)), { op: "drop-record", record: "ctr-api0000000" });
    expect(plan.steps.map(({ loses }) => loses)).toEqual([[{ container: "ctr-api0000000", name: "api", values: null }]]);
  });

  it("refuses a plan that was made on old definitions, and starts no step", async () => {
    const store = await fill(open(make()));
    const plan = await planOf(store, addPlants, dropAge);
    await store.change([rename]);
    const states: StepState[] = [];
    await expect(runMigration(store, plan, { onStep: (_step, state) => states.push(state) })).rejects.toMatchObject({ code: "OLD_DEFINITIONS", retryable: false });
    await expect(runMigration(store, plan)).rejects.toThrow("Make the plan again");
    expect(states).toEqual([]);
    expect(shapeOf(store.catalog)).toEqual(shapeOf(applied(CONTRACT_CATALOG, rename)));
    await expect(runMigration(store, { ...(await planOf(store, addPlants)), system: "other" })).rejects.toMatchObject({ code: "OLD_DEFINITIONS" });
  });

  it("refuses a plan when a different program changed the catalog in the store, or when the rows break it now", async () => {
    const store = await fill(open(make()));
    const plan = await planOf(store, keyOf(NAME));
    await store.collection("people").set("p5", row("p5", { name: "Ada" }));
    await expect(runMigration(store, plan)).rejects.toMatchObject({ code: "BAD_ROWS", message: expect.stringContaining("changed after the plan") });
    await store.collection("people").delete("p5");
    expect((await runMigration(store, plan)).outcome).toBe("done");
  });

  it("does each step, tells its state, and gives the changes that go back", async () => {
    const store = await fill(open(make()));
    const states: [number, StepState][] = [];
    const run = await runMigration(store, await planOf(store, addPlants, dropAge, rename), { onStep: (...one) => states.push(one) });
    expect(run).toMatchObject({ outcome: "done", steps: ["done", "done", "done"], rest: [] });
    expect(states).toEqual([[0, "done"], [1, "done"], [2, "done"]]);
    expect(await store.change(run.undo)).toMatchObject({ ok: true });
    expect(shapeOf(store.catalog)).toEqual(shapeOf(CONTRACT_CATALOG));
    // The values of the dropped field are there again.
    expect(await store.collection("people").get("p1")).toEqual(PEOPLE[0]);
  });

  it("stops before the next step on a signal, and goes back when the caller asks for it", async () => {
    for (const atStop of ["stay", "back"] as const) {
      const store = await fill(open(make()));
      const signal = { aborted: false };
      const run = await runMigration(store, await planOf(store, addPlants, dropAge, rename), { signal, atStop, onStep: (step) => void (signal.aborted = step === 1) });
      if (atStop === "stay") {
        expect(run).toMatchObject({ outcome: "stopped", steps: ["done", "done", "waiting"], rest: [rename], undo: [{ op: "restore" }, { op: "drop-table" }] });
        // A new plan of the rest ends the migration.
        expect((await runMigration(store, await planOf(store, ...run.rest))).outcome).toBe("done");
      } else {
        expect(run).toEqual({ outcome: "undone", steps: ["undone", "undone", "waiting"], rest: [addPlants, dropAge, rename], undo: [] });
        expect(shapeOf(store.catalog)).toEqual(shapeOf(CONTRACT_CATALOG));
      }
    }
  });
});

/** This function gives the catalog after changes. */
function applied(catalog: Catalog, ...changes: SchemaChange[]): Catalog {
  const next = applyChanges(catalog, changes);
  if (next.tag === "err") throw new Error(JSON.stringify(next.error));
  return next.value;
}

/** This function reads the records of the catalog that a store has. */
const recordsOf = async (adapter: StoreAdapter): Promise<string> =>
  canonicalJson(await Promise.all(Object.keys(catalogRows(CONTRACT_CATALOG)).map(async (name) => (await adapter.collection(name).getAll()).sort((a, b) => (a.id < b.id ? -1 : 1)))));
const recordsIn = (catalog: Catalog): string => canonicalJson(Object.values(catalogRows(catalog)).map((rows) => rows.map(({ id: record, cells }) => ({ id: record, values: cells })).sort((a, b) => (a.id < b.id ? -1 : 1))));

describe.each(STORES)("a run on %s with a cut", (_name, make) => {
  const CHANGES = [addPlants, keyOf(NAME), dropAge, rename];
  /** The catalog after 0, 1, 2 steps, and so on. */
  const catalogs = CHANGES.reduce((list, change) => [...list, applied(list.at(-1)!, change)], [CONTRACT_CATALOG]);

  /** This function checks that the state of a run is the state of the store. */
  const checkState = async (store: Datastore<SchemaChange>, raw: StoreAdapter, run: MigrationRun): Promise<void> => {
    const done = run.undo.length;
    expect(run.rest).toEqual(CHANGES.slice(done));
    expect(run.steps.slice(0, done).every((state, step) => state === "done" || (state === "unknown" && step === done - 1))).toBe(true);
    const isBack = run.steps.includes("undone");
    if (isBack) expect(shapeOf(store.catalog)).toEqual(shapeOf(catalogs[done]!));
    else expect(store.catalog).toEqual(catalogs[done]);
    // For an unknown step, the store has the catalog before the step or after it, and never a part.
    const unknown = run.steps.indexOf("unknown");
    const maybe = unknown < 0 ? [] : unknown < done ? [applied(store.catalog, run.undo[0]!)] : [applied(store.catalog, CHANGES[unknown]!)];
    expect([store.catalog, ...maybe].map(recordsIn)).toContain(await recordsOf(raw));
    expect(await raw.collection("s-people").getAll()).toHaveLength(PEOPLE.length);
    expect(JSON.stringify(run)).not.toContain(STORE_SECRET);
  };

  /** This function starts the run of a plan behind the faults of a plan of rigor-chaos. The faults start after the check of the plan. */
  const cutRun = async (faults: (start: number) => FaultPlan, atStop: "stay" | "back") => {
    const raw = make();
    const clean = await fill(open(raw));
    const plan = await planOf(clean, ...CHANGES);
    // The check of the plan reads the store. The count of its calls gives the first call of the first step.
    const probe = faultyAdapter(raw, faultPlanOf([]));
    await openDatastore({ catalog: CONTRACT_CATALOG, adapter: probe, changes: algebra }).change(CHANGES, { dryRun: true });
    const adapter = faultyAdapter(raw, faults(probe.calls.length));
    const store = openDatastore({ catalog: CONTRACT_CATALOG, adapter, changes: algebra });
    return { raw, store, adapter, start: probe.calls.length, run: await runMigration(store, plan, { atStop }) };
  };

  it("at each call leaves the store in a stated state, and a plan of the rest ends the migration", async () => {
    const clean = await cutRun(() => faultPlanOf([]), "stay");
    expect(clean.run.outcome).toBe("done");
    const seen = new Set<string>();
    for (let call = clean.start; call < clean.adapter.calls.length; call++) {
      for (const direction of ["up", "down"] as const) {
        const { raw, store, run } = await cutRun(() => faultPlanOf([{ connection: call, direction, at: { frame: 0 }, kind: "cut" }]), "stay");
        await checkState(store, raw, run);
        seen.add(run.steps.join());
        if (run.outcome === "done") continue;
        expect(run.failure).toMatchObject({ step: run.undo.length, code: "STORE_CUT", message: expect.stringMatching(/Try again|Do the same change again/), retryable: true });
        expect(await runMigration(store, await planOf(store, ...run.rest))).toMatchObject({ outcome: "done" });
        expect(await recordsOf(raw)).toBe(recordsIn(catalogs.at(-1)!));
      }
    }
    // The cuts reach each step.
    for (let step = 0; step < CHANGES.length; step++) expect([...seen].some((states) => ["failed", "unknown"].includes(states.split(",")[step]!))).toBe(true);
  }, 60_000);

  it("at each call goes back to the first definitions when the caller asks for it", async () => {
    const clean = await cutRun(() => faultPlanOf([]), "back");
    for (let call = clean.start; call < clean.adapter.calls.length; call++) {
      const { raw, store, run } = await cutRun(() => faultPlanOf([{ connection: call, direction: "up", at: { frame: 0 }, kind: "reset" }]), "back");
      expect(run.outcome).toBe("undone");
      expect(run.failure).toMatchObject({ code: "STORE_CUT" });
      await checkState(store, raw, run);
      expect((await raw.collection("s-people").get("p1"))?.values).toEqual(PEOPLE[0]!.values);
    }
  }, 60_000);

  it("keeps the state unknown when the store has the step, and each later call fails", async () => {
    const clean = await cutRun(() => faultPlanOf([]), "back");
    const commit = clean.adapter.calls.indexOf("write", clean.start);
    // The first commit loses its answer. Then the read of the records fails, and the second start fails before its commit.
    const { raw, store, run } = await cutRun(() => faultPlanOf([{ connection: commit, direction: "down", at: { frame: 0 }, kind: "cut" }, ...[1, 2].map((next): Fault => ({ connection: commit + next, direction: "up", at: { frame: 0 }, kind: "cut" }))]), "back");
    expect(run).toMatchObject({ outcome: "failed", steps: ["unknown", "waiting", "waiting", "waiting"], failure: { step: 0 }, backFailure: { step: 0, code: "STORE_CUT" }, rest: CHANGES, undo: [] });
    expect(await recordsOf(raw)).toBe(recordsIn(catalogs[1]!));
    // The rest ends the migration, because the first step finds its own records.
    const rest = await planMigration(store, run.rest);
    expect(rest.ok).toBe(true);
    expect(await runMigration(store, (rest as { plan: MigrationPlan }).plan)).toMatchObject({ outcome: "done" });
  });

  it("gives a stated state for each seeded plan with many faults, also in the way back", async () => {
    const outcomes = new Map<string, number>();
    await fc.assert(
      fc.asyncProperty(fc.nat(1_000_000), fc.constantFrom("stay" as const, "back" as const), async (seed, atStop) => {
        const { raw, store, run } = await cutRun((start) => {
          const plan = faultPlan({ connections: 160, perConnection: 1, kinds: { cut: 1, reset: 1, delay: 40 }, within: { frame: 1 }, ranges: { delayMs: [1, 1], delayForMs: [1, 1] } }, seed);
          return { ...plan, faults: (plan.faults as readonly Fault[]).filter(({ connection, kind }) => connection >= start && kind !== "delay") };
        }, atStop);
        const kind = `${run.outcome}${run.backFailure === undefined ? "" : ", no way back"}`;
        outcomes.set(kind, (outcomes.get(kind) ?? 0) + 1);
        await checkState(store, raw, run);
        if (run.backFailure !== undefined) expect(run.outcome).toBe("failed");
        // After the network is good again, the undo works. An unknown step comes to its end first.
        const again = openDatastore({ catalog: store.catalog, adapter: raw, changes: algebra });
        const isOpen = run.steps[run.undo.length] === "unknown";
        for (const change of [...(isOpen ? run.rest.slice(0, 1) : []), ...run.undo.slice(0, isOpen ? 0 : undefined)]) expect(await again.change([change])).toMatchObject({ ok: true });
        await store.close();
      }),
      { seed: seedOf("datastore: faults in migrations"), numRuns: 60 },
    );
    expect([...outcomes.keys()].sort()).toEqual(expect.arrayContaining(["done", "failed", "failed, no way back", "undone"]));
  }, 60_000);
});

describe("the cuts that the tests of the servers use", () => {
  it("reach each step on SQLite, and more than one cut goes at a time", async () => {
    let [open, most, all] = [0, 0, 0];
    const reached = await checkMigrationCuts(async () => {
      const adapter = sqliteAdapter({ catalog: CONTRACT_CATALOG });
      all++;
      most = Math.max(most, ++open);
      return { ...adapter, close: async () => void (open--, await adapter.close()) };
    });
    expect([...reached].sort()).toEqual([0, 1, 2, 3]);
    // Each of the calls of the migration has a cut before it and a cut after it, and the last pair has no cut.
    expect(all).toBeGreaterThanOrEqual(110);
    // The time of the job with the real servers depends on it.
    expect(most).toBe(4);
    expect(open).toBe(0);
  }, 60_000);

  it("start no new cut after one of them fails, and end only when each store is closed", async () => {
    let [open, all] = [0, 0];
    await expect(checkMigrationCuts(async () => {
      const adapter = sqliteAdapter({ catalog: CONTRACT_CATALOG });
      const isBad = ++all === 3;
      open++;
      return { ...adapter, ...(isBad ? { write: () => Promise.reject(new Error("the disk is full")) } : {}), close: async () => void (await adapter.close(), open--) };
    })).rejects.toThrow("the disk is full");
    expect(open).toBe(0);
    // A cut that runs ends its two stores. The 110 stores of a full run do not start.
    expect(all).toBeLessThanOrEqual(12);
  });
});

describe("a migration", () => {
  it("does the changes of its plan for random changes, and the way back gives the first containers and fields", async () => {
    let ran = 0;
    await fc.assert(
      fc.asyncProperty(steps, async (list) => {
        const store = await fill(openDatastore({ catalog: CONTRACT_CATALOG, adapter: memoryAdapter(), changes: algebra }));
        let next = CONTRACT_CATALOG;
        const changes: SchemaChange[] = [];
        for (const [n, step] of list.entries()) {
          const change = changeOf(next, step, n);
          const answer = await planMigration(store, [...changes, change]);
          if (!answer.ok) continue;
          changes.push(change);
          next = applied(next, change);
        }
        const run = await runMigration(store, await planOf(store, ...changes));
        expect([run.outcome, store.catalog]).toEqual(["done", next]);
        ran += changes.length;
        for (const change of run.undo) expect(await store.change([change])).toMatchObject({ ok: true });
        expect(shapeOf(store.catalog)).toEqual(shapeOf(CONTRACT_CATALOG));
        expect(await store.collection("people").getAll()).toEqual(PEOPLE);
      }),
      { seed: seedOf("datastore: random migrations"), numRuns: 60 },
    );
    expect(ran).toBeGreaterThan(60);
  }, 60_000);

  it("counts the keys and the files of a dropped container, page after page", async () => {
    const store = open(memoryAdapter());
    const container = (name: string, shape: "key" | "file"): SchemaChange => ({ op: "add-record", collection: "containers", record: { id: `ctr-${name.padEnd(10, "0")}`, shape, name, title: name } });
    await store.change([container("visits", "key"), container("photos", "file")]);
    for (let index = 0; index < 1001; index++) await store.keySpace("visits").set(`k${index}`, index);
    await store.bucket("photos").put("a.png", new Uint8Array(3), { type: "image/png" });
    const drops = ["ctr-visits0000", "ctr-photos0000"].map((record): SchemaChange => ({ op: "drop-record", record }));
    const plan = await planOf(store, ...drops, { op: "restore", record: "ctr-visits0000", parts: [] }, drops[0]!);
    expect(plan.steps.map(({ loses }) => loses.map(({ name, values }) => [name, values]))).toEqual([[["visits", 1001]], [["photos", 1]], [], [["visits", 1001]]]);
    // No call reads a dropped container, so its count is not known.
    await store.change([drops[0]!]);
    expect((await planOf(store, { op: "restore", record: "ctr-visits0000", parts: [] }, drops[0]!)).steps[1]!.loses).toEqual([{ container: "ctr-visits0000", name: "visits", values: null }]);
  });

  /** The catalog of the tests with one container of documents. */
  const papers: Catalog = { ...CONTRACT_CATALOG, containers: [{ id: "ctr-papers0000", shape: "document", name: "papers", title: "Papers", stored: "papers" }], fields: [{ id: "fld-title00000", container: "ctr-papers0000", kind: "field", name: "title", stored: "title", value: { type: "string" }, order: 0 }] };

  it("counts the documents of a dropped container, page after page, and the nodes and the edges of a dropped graph", async () => {
    const store = open(memoryAdapter(), papers);
    for (let index = 0; index < 1001; index++) await store.documents("papers").set(`d${index}`, { title: "Water" });
    expect((await planOf(store, { op: "drop-record", record: "ctr-papers0000" })).steps[0]!.loses).toEqual([{ container: "ctr-papers0000", name: "papers", values: 1001 }]);

    const adapter = await graphAdapter({ catalog: GRAPH_CATALOG, store: sqliteGraph() });
    cleanups.push(() => adapter.close());
    const graph = openDatastore({ catalog: GRAPH_CATALOG, adapter, changes: schemaAlgebra(GRAPH_CATALOG.workspace) });
    const family = graph.graph("family");
    for (const person of ["a", "b"]) await family.nodes("person").set(person, { s_name: person });
    await family.edges("knows").set("e", { from: { kind: "person", id: "a" }, to: { kind: "person", id: "b" }, value: { s_since: 2001 } });
    const [container] = containersOf(GRAPH_CATALOG).filter(({ name }) => name === "family");
    const drops = [...GRAPH_CATALOG.relations!.map(({ id: relation }) => relation), container!.id].map((record): SchemaChange => ({ op: "drop-record", record }));
    expect((await planOf(graph, ...drops)).steps.at(-1)!.loses).toEqual([{ container: container!.id, name: "family", values: 3 }]);
  });

  it("finds a form that no store of documents can hold at its own step, also when a later step takes it away", async () => {
    const store = open(memoryAdapter(), papers);
    const field: SchemaChange = { op: "add-record", collection: "fields", record: { id: "fld-tags000000", container: "ctr-papers0000", kind: "field", name: "tags", value: { type: "array", items: { type: "string" } } } };
    const key: SchemaChange = { op: "add-record", collection: "keys", record: { id: "key-papers0000", container: "ctr-papers0000", name: "one tag", fields: ["fld-tags000000"] } };
    const answer = await planMigration(store, [field, key, { op: "drop-record", record: "key-papers0000" }]);
    expect(answer).toEqual({ ok: false, problems: [{ step: 1, code: "BAD_CATALOG", message: expect.stringContaining("the key key-papers0000 has a field that is not one text") }] });
  });

  it("counts the values of a dropped field of the documents: in a nested field, in each item of a list, and page after page", async () => {
    const at = (name: string, value: object, more: object = {}) => ({ id: `fld-${name}`.padEnd(14, "0"), container: "ctr-papers0000", kind: "field" as const, name, stored: `s_${name}`, value, order: 0, ...more });
    const parent = at("parts", { type: "array", items: { type: "object" } });
    const deep: Catalog = { ...papers, fields: [at("title", { type: "string" }), at("tags", { type: "array", items: { type: "string" } }), parent, at("size", { type: "number" }, { parent: parent.id })] };
    const store = open(memoryAdapter(), deep);
    const documents = store.documents("papers");
    await documents.set("a", { s_title: "Water", s_tags: ["blue", "wet"], s_parts: [{ s_size: 1 }, {}, { s_size: 0 }] });
    await documents.set("b", { s_tags: [], s_parts: [] });
    for (let index = 0; index < 1001; index++) await documents.set(`c${index}`, { s_title: "" });
    const dropped = ["title", "tags", "size", "parts"].map((name): SchemaChange => ({ op: "drop-record", record: deep.fields!.find((field) => field.name === name)!.id }));
    const plan = await planOf(store, ...dropped);
    // An empty text is a value. A list is one value, and a field in the items of a list has a value for each item.
    expect(plan.steps.map(({ loses }) => loses.map(({ fieldName, values }) => [fieldName, values]))).toEqual([[["title", 1002]], [["tags", 2]], [["size", 2]], [["parts", 2]]]);
  });

  it("counts the values of a dropped field of the nodes, and the edges of a dropped kind", async () => {
    const adapter = await graphAdapter({ catalog: GRAPH_CATALOG, store: sqliteGraph() });
    cleanups.push(() => adapter.close());
    const store = openDatastore({ catalog: GRAPH_CATALOG, adapter, changes: schemaAlgebra(GRAPH_CATALOG.workspace) });
    const family = store.graph("family");
    await family.nodes("person").set("a", { s_name: "a", s_home: { s_town: "Bern" } });
    await family.nodes("person").set("b", { s_name: "b", s_age: 3 });
    for (const [edge, from, to] of [["e", "a", "b"], ["f", "b", "a"]] as const) await family.edges("knows").set(edge, { from: { kind: "person", id: from }, to: { kind: "person", id: to }, value: { s_since: 2001 } });
    const field = (name: string): string => GRAPH_CATALOG.fields!.find((one) => one.name === name)!.id;
    const parts = [...GRAPH_CATALOG.rules!, ...GRAPH_CATALOG.indexes!, ...GRAPH_CATALOG.keys!].map(({ id: record }): SchemaChange => ({ op: "drop-record", record }));
    const relation = GRAPH_CATALOG.relations!.find(({ name }) => name === "knows")!.id;
    const plan = await planOf(store, ...parts, ...[field("town"), field("since"), relation, field("knows")].map((record): SchemaChange => ({ op: "drop-record", record })));
    expect(plan.steps.slice(parts.length).map(({ loses }) => loses.map(({ fieldName, values }) => [fieldName, values]))).toEqual([[["town", 1]], [["since", 2]], [], expect.arrayContaining([["knows", 2]])]);
  });

  it("counts the files with a dropped word of their metadata", async () => {
    const files: Catalog = { ...CONTRACT_CATALOG, containers: [{ id: "ctr-scans00000", shape: "file", name: "scans", title: "Scans", stored: "scans" }], fields: [{ id: "fld-owner00000", container: "ctr-scans00000", kind: "field", name: "owner", stored: "s_owner", value: { type: "string" }, order: 0 }] };
    const store = open(memoryAdapter(), files);
    const scans = store.bucket("scans");
    await scans.put("a.txt", Uint8Array.of(1), { type: "text/plain", metadata: { s_owner: "Ada" } });
    await scans.put("b.txt", Uint8Array.of(1), { type: "text/plain", metadata: { owner: "Ada" } });
    await scans.put("c.txt", Uint8Array.of(1), { type: "text/plain" });
    expect((await planOf(store, { op: "drop-record", record: "fld-owner00000" })).steps[0]!.loses).toEqual([{ container: "ctr-scans00000", name: "scans", field: "fld-owner00000", fieldName: "owner", values: 1 }]);
  });

  it("does not know the count of a field when no call reads its container, and a field of the same plan has no value", async () => {
    const api = applied(papers, { op: "add-record", collection: "containers", record: { id: "ctr-api0000000", shape: "graphql", name: "api", title: "API" } }, { op: "add-record", collection: "fields", record: { id: "fld-query00000", container: "ctr-api0000000", kind: "type", name: "Query" } });
    const store = open(memoryAdapter(), api);
    const size: SchemaChange = { op: "add-record", collection: "fields", record: { id: "fld-size000000", container: "ctr-papers0000", kind: "field", name: "size", value: { type: "number" } } };
    const plan = await planOf(store, { op: "drop-record", record: "fld-query00000" }, size, { op: "drop-record", record: "fld-size000000" });
    expect(plan.steps.map(({ loses }) => loses.map(({ values }) => values))).toEqual([[null], [], [0]]);
    // A container that the catalog dropped before the plan keeps its data, and no call reads it.
    await store.documents("papers").set("a", { title: "Water" });
    await store.change([{ op: "drop-record", record: "ctr-papers0000" }]);
    const again = await planOf(store, { op: "restore", record: "ctr-papers0000", parts: ["fld-title00000"] }, { op: "drop-record", record: "fld-title00000" });
    expect(again.steps.map(({ loses }) => loses.map(({ values }) => values))).toEqual([[], [null]]);
  });

  it("has a line of locks for each SQL store, by the name that its adapter gives", () => {
    expect(Object.keys(STORE_LOCKS)).toEqual(expect.arrayContaining([POSTGRES_SYSTEM, MYSQL_DIALECT.system, MARIADB_DIALECT.system, DUCKDB_DIALECT.system]));
  });

  it.each([
    ["postgresql", { "define-type": "reads-and-writes", "define-key": "writes" }],
    ["mysql", { "define-type": "reads-and-writes", "define-key": "reads-and-writes" }],
    ["mariadb", { "define-type": "reads-and-writes", "define-key": "reads-and-writes" }],
    ["duckdb", { commit: "writes" }],
  ] as const)("has the locks of %s", async (system, stops) => {
    const store = await fill(open({ ...memoryAdapter(), system }));
    const plan = await planOf(store, dropAge, keyOf(NAME));
    expect(plan.steps.every(({ locks }) => locks !== null && locks.length > 0)).toBe(true);
    const table = STORE_LOCKS[system]!;
    expect(Object.fromEntries(Object.keys(stops).map((line) => [line, table[line as keyof typeof table]?.stops]))).toEqual(stops);
    for (const { how } of Object.values(table)) expect(how).toMatch(/\.$/);
  });

  it("gives the count of a field of a document, and zero for a container of the same plan", async () => {
    const store = open(memoryAdapter(), papers);
    const plan = await planOf(store, { op: "drop-record", record: "fld-title00000" }, { op: "drop-record", record: "ctr-papers0000" }, addPlants, { ...addSize, id: "col-plantssize", table: "tbl-plants0000" }, { op: "drop-column", column: "col-plantssize" }, { op: "drop-table", table: "tbl-plants0000" });
    expect(plan.steps.map(({ loses }) => loses.map(({ values }) => values))).toEqual([[0], [0], [], [], [0], [0]]);
  });

  it("has unknown locks for an unknown store, and the locks of the host in the place of the default", async () => {
    const store = await fill(open({ ...memoryAdapter(), system: "garden" }));
    expect((await planOf(store, rename)).steps[0]!.locks).toBeNull();
    const lock = { scope: "store", stops: "writes", how: "The garden closes its gate." } as const;
    const answer = await planMigration(store, [rename, addPlants], { locks: { "define-rename": lock } });
    expect(answer.ok && answer.plan.steps.map(({ locks }) => locks)).toEqual([[lock], []]);
  });

  it("tells the steps with no check of the rows, and the store finds the bad rows in the step", async () => {
    const adapter = sqliteAdapter({ catalog: CONTRACT_CATALOG });
    // A store that holds the types and the rules too reads no row in the core, so its tables can be large.
    const inStore = { level: "store", how: "The store does the check in its commit.", evidence: "contract" } as const;
    const store = await fill(open({ ...adapter, capabilities: { ...adapter.capabilities, "define-type": inStore, "define-rule": inStore } }));
    await store.write(Array.from({ length: CORE_ROWS }, (_, index) => ({ type: "set" as const, table: "people", id: `n${index}`, row: row(`n${index}`, { name: `n${index % 9_000}` }) })));
    const plan = await planOf(store, keyOf(NAME), rename);
    expect(plan.steps.map(({ checked, touches }) => [checked, touches.map(({ rows }) => rows)])).toEqual([[false, [CORE_ROWS + 4]], [true, []]]);
    expect(await runMigration(store, plan)).toMatchObject({ outcome: "failed", steps: ["failed", "waiting"], failure: { code: "BAD_ROWS" }, undo: [] });
    expect(store.catalog).toEqual(CONTRACT_CATALOG);
  }, 30_000);

  it("gives no plan when the core must read a table that is too large for it", async () => {
    const store = await fill(open(sqliteAdapter({ catalog: CONTRACT_CATALOG })));
    await store.write(Array.from({ length: CORE_ROWS }, (_, index) => ({ type: "set" as const, table: "people", id: `n${index}`, row: row(`n${index}`, { name: `n${index}` }) })));
    expect(await planMigration(store, [rename, { op: "set-column", column: AGE, type: "text", required: false }])).toMatchObject({ ok: false, problems: [{ step: 1, code: "TOO_MANY_ROWS" }] });
  }, 30_000);

  it("gives an unknown count for a column of a table that the catalog dropped before the plan", async () => {
    const store = await fill(open(memoryAdapter()));
    for (const change of [{ op: "drop-link", link: OWNED }, { op: "drop-link", link: HELPED }, { op: "drop-table", table: "tbl-tasks00000" }] as const) await store.change([change]);
    const TITLE = CONTRACT_CATALOG.columns.find(({ table, type }) => table === "tbl-tasks00000" && type !== "ref")!.id;
    const answer = await planMigration(store, [{ op: "restore", record: "tbl-tasks00000", parts: [TITLE] }, { op: "drop-column", column: TITLE }]);
    expect(answer.ok ? [] : answer.problems).toEqual([]);
    expect(answer).toMatchObject({ ok: true, plan: { steps: [{ loses: [] }, { loses: [{ field: TITLE, values: null }] }] } });
  });

  it("goes on after a restart of the program with the catalog of the result and a plan of the rest", async () => {
    const path = newFile();
    const first = sqliteAdapter({ catalog: CONTRACT_CATALOG, path });
    const plan = await planOf(await fill(openDatastore({ catalog: CONTRACT_CATALOG, adapter: first, changes: algebra })), addPlants, dropAge, rename);
    let writes = 0;
    const cut = openDatastore({ catalog: CONTRACT_CATALOG, adapter: { ...first, write: async (...input) => { if (writes++ === 1) throw Object.assign(new Error("socket hang up"), { code: "ECONNRESET" }); return first.write(...input); } }, changes: algebra });
    const run = await runMigration(cut, plan);
    expect(run).toMatchObject({ outcome: "failed", steps: ["done", "unknown", "waiting"], rest: [dropAge, rename] });
    await cut.close();
    const again = open(sqliteAdapter({ catalog: cut.catalog, path }), cut.catalog);
    expect(await runMigration(again, await planOf(again, ...run.rest))).toMatchObject({ outcome: "done" });
    expect(await again.collection("persons").size()).toBe(PEOPLE.length);
  });

  it("refuses a plan after a change of the SQLite file by a different program", async () => {
    const path = newFile();
    const adapter = withDefinitions(sqliteAdapter({ catalog: CONTRACT_CATALOG, path }), sqliteReader(path));
    const store = await fill(open(adapter));
    const plan = await planOf(store, addPlants);
    expect(plan.store).toEqual(expect.any(String));
    const other = openDatabase(path);
    other.exec(`CREATE TABLE "of a different program" (a TEXT)`);
    other.close();
    await expect(runMigration(store, plan)).rejects.toMatchObject({ code: "OLD_DEFINITIONS" });
    expect((await runMigration(store, await planOf(store, addPlants))).outcome).toBe("done");
  });

  it("finds a catalog that a different datastore changed: before the plan, before the run and in the run", async () => {
    const adapter = memoryAdapter();
    const store = await fill(open(adapter));
    const plan = await planOf(store, addPlants, rename);
    const other = openDatastore({ catalog: CONTRACT_CATALOG, adapter, changes: algebra });
    let steps = 0;
    const late = { get aborted() { return false; } };
    const run = runMigration(store, plan, { signal: late, onStep: () => void steps++ });
    expect((await run).outcome).toBe("done");
    expect(steps).toBe(2);
    // The second datastore still has the first catalog in its memory.
    const answer = await planMigration(other, [dropAge]);
    expect(answer).toMatchObject({ ok: false, problems: [{ step: 0, code: "OLD_DEFINITIONS" }] });
    const old = await planOf(await fill(open(memoryAdapter())), dropAge);
    await expect(runMigration(other, old)).rejects.toMatchObject({ code: "OLD_DEFINITIONS" });
  });

  it("stops in the run when a different caller changes the catalog between two steps", async () => {
    const store = await fill(open(memoryAdapter()));
    const plan = await planOf(store, addPlants, dropAge);
    let other: Promise<unknown> | undefined;
    const run = await runMigration(store, plan, { onStep: (step) => void (step === 0 && (other = store.change([rename]))) });
    await other;
    expect(run).toMatchObject({ outcome: "failed", steps: ["done", "failed"], failure: { step: 1, code: "OLD_DEFINITIONS", retryable: false }, rest: [dropAge] });
  });

  it("stops in the run when a different program changes the records of the catalog between two steps", async () => {
    const adapter = memoryAdapter();
    const plan = await planOf(await fill(open(adapter)), addPlants, dropAge);
    let writes = 0;
    // The other program has the catalog of the first step, and its change comes after the first commit.
    const between = async (): Promise<unknown> => openDatastore({ catalog: applied(CONTRACT_CATALOG, addPlants), adapter, changes: algebra }).change([rename]);
    const store = open({ ...adapter, write: async (...input) => { const done = await adapter.write(...input); if (writes++ === 0) await between(); return done; } });
    const run = await runMigration(store, plan);
    expect(run).toMatchObject({ outcome: "failed", steps: ["done", "failed"], failure: { step: 1, code: "OLD_DEFINITIONS", message: expect.stringContaining("A different program"), retryable: false }, rest: [dropAge] });
    // The change of the other program is still there.
    expect(await recordsOf(adapter)).toBe(recordsIn(applied(CONTRACT_CATALOG, addPlants, rename)));
  });

  it("tells that a step of the way back has an unknown state", async () => {
    const adapter = memoryAdapter();
    const plan = await planOf(await fill(open(adapter)), addPlants, dropAge, rename);
    let writes = 0;
    // The way back does its first commit, and the answer goes. The read after it fails too.
    const isCut = (): boolean => writes >= 3;
    const cut = (): never => { throw Object.assign(new Error(STORE_SECRET), { code: "ECONNRESET" }); };
    const store = open({
      ...adapter,
      write: async (...input) => { const done = await adapter.write(...input); writes++; return isCut() ? cut() : done; },
      collection: (name) => new Proxy(adapter.collection(name), { get: (own, key) => (...input: unknown[]) => (isCut() ? cut() : (Reflect.get(own, key) as (...all: unknown[]) => unknown).apply(own, input)) }),
    });
    const signal = { aborted: false };
    const run = await runMigration(store, plan, { signal, atStop: "back", onStep: (step) => void (signal.aborted = step === 1) });
    expect(run).toMatchObject({ outcome: "stopped", steps: ["done", "unknown", "waiting"], backFailure: { step: 1, code: "STORE_CUT" }, rest: [rename], undo: [{ op: "restore" }, { op: "drop-table" }] });
    // In the store, the step went back. The catalog of the program still has it.
    expect(await recordsOf(adapter)).not.toBe(recordsIn(store.catalog));
  });

  it("states a step that a row of a different writer breaks, and an error with no known reason", async () => {
    const store = await fill(open(memoryAdapter()));
    const plan = await planOf(store, addPlants, keyOf(NAME));
    let other: Promise<unknown> | undefined;
    const run = await runMigration(store, plan, { onStep: (step) => void (step === 0 && (other = store.collection("people").set("p9", row("p9", { name: "Ada" })))) });
    await other;
    expect(run).toMatchObject({ outcome: "failed", steps: ["done", "failed"], failure: { step: 1, code: "BAD_ROWS" } });

    const adapter = memoryAdapter();
    const second = await fill(open(adapter));
    const next = await planOf(second, rename);
    let writes = 0;
    const broken = open({ ...adapter, write: async (...input) => { if (writes++ >= 0) throw new Error(STORE_SECRET); return adapter.write(...input); } });
    const failed = await runMigration(broken, next);
    expect(failed).toMatchObject({ outcome: "failed", steps: ["unknown"], failure: { code: "STORE_FAILED", retryable: false }, rest: [rename], undo: [] });
    expect(JSON.stringify(failed)).not.toContain(STORE_SECRET);
  });

  it("gives an error of the program to the caller of the plan", async () => {
    const adapter = memoryAdapter();
    const store = await fill(open(adapter));
    const broken = open({ ...adapter, collection: (name) => new Proxy(adapter.collection(name), { get: (own, key) => (key === "find" ? () => Promise.reject(new TypeError("broken")) : (Reflect.get(own, key) as (...input: unknown[]) => unknown).bind(own)) }) });
    await expect(planMigration(broken, [dropAge])).rejects.toThrow("broken");
    // The dry run of the plan and of the run reads the rows for a new key.
    const blind = open({ ...adapter, collection: (name) => new Proxy(adapter.collection(name), { get: (own, key) => (...input: unknown[]) => (name === "s-people" && key !== "size" ? Promise.reject(new TypeError("broken")) : (Reflect.get(own, key) as (...all: unknown[]) => unknown).apply(own, input)) }) });
    await expect(planMigration(blind, [keyOf(NAME)])).rejects.toThrow("broken");
    await expect(runMigration(blind, await planOf(store, keyOf(NAME)))).rejects.toThrow("broken");
    expect(store.catalog).toEqual(CONTRACT_CATALOG);
  });
});
