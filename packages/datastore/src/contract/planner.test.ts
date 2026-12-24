/**
 * The gates of the planner. The property test hides random capabilities of the memory adapter. The rows stay the same, or
 * the query is refused with the name of the capability, and the plan tells who does each step. The other tests hold the
 * limit of the core.
 */

import { evaluateQuery, type QueryDocument } from "@mark1russell7/coeval/query";
import { seedOf } from "@mark1russell7/rigor-generators";
import * as filters from "@procedures/client/query";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { Catalog, ColumnRecord } from "../catalog/index.js";
import { memoryAdapter } from "../memory/index.js";
import { CONTRACT_CATALOG, row } from "../testing/fixtures.js";
import type { DatastoreRow, StoreAdapter, StorePlan } from "./adapter.js";
import { builtOn, CAPABILITY_IDS, CORE_ROWS, type CapabilityId, type CapabilityLevel, type CapabilityList } from "./capabilities.js";
import { openDatastore } from "./datastore.js";
import { explainQuery } from "./explain.js";
import { finishInCore, planQuery, prepareQuery, type PlanStep } from "./planner.js";
import { DatastoreRefusal } from "./refusal.js";
import { schemaOf } from "./schema.js";

/** The levels that a property gives to some capabilities. */
type Levels = Partial<Record<CapabilityId, CapabilityLevel>>;

/** The capability of each part of a query that a plan can refuse. A computed column is never refused. */
const NEEDS = { joins: "link", where: "filter", group: "totals", distinct: "totals", sets: "sets", order: "filter", limit: "filter" } as const;

/** The parts of a query that are steps between `from` and `select`, in the order of the evaluator. */
const PARTS = ["joins", "compute", "where", "group", "distinct", "sets", "order", "limit"] as const;

/** A store that keeps its rows in memory. It does a query with the evaluator, and it keeps each call. */
interface TestStore {
  readonly adapter: StoreAdapter;
  readonly calls: StorePlan[];
  /** The count of the reads of the rows that are not a part of a query of the store. */
  readonly reads: () => number;
}

/** This function gives a memory adapter with different levels. With the level `store`, its method `run` does the queries. */
function testStore(levels: Levels): TestStore {
  const memory = memoryAdapter();
  const calls: StorePlan[] = [];
  let reads = 0;
  const lines = Object.entries(levels).map(([id, level]) => [id, { level, how: `The test says ${id}: ${level}.`, evidence: "contract" }]);
  const capabilities = { ...memory.capabilities, ...Object.fromEntries(lines) } as CapabilityList;
  const run = async (plan: StorePlan) => {
    calls.push(plan);
    const data = await Promise.all(
      Object.entries(plan.tables).map(async ([name, { collection, columns }]) => {
        const names = Object.entries(columns);
        const rows = await memory.collection(collection).getAll();
        const fields = names.map(([column, { type, table }]) => ({ name: column, type, table }));
        return [name, { fields, rows: rows.map(({ id, values }) => ({ id, values: Object.fromEntries(names.map(([column, { stored }]) => [column, values[stored]])) })) }] as const;
      }),
    );
    const result = evaluateQuery(plan.query, new Map(data), filters, { rows: Number.MAX_SAFE_INTEGER });
    if (!result.ok) throw new Error(result.problems.map(({ problem }) => problem).join(" "));
    return result.rows;
  };
  const adapter: StoreAdapter = {
    ...memory,
    capabilities,
    collection: (stored) => {
      const source = memory.collection(stored);
      return {
        ...source,
        size: () => source.size(),
        getAll: () => {
          reads++;
          return source.getAll();
        },
      } as ReturnType<StoreAdapter["collection"]>;
    },
    run,
  };
  return { adapter, calls, reads: () => reads };
}

/** This function writes rows with no rule of the core, because a large table takes a long time there. */
const fill = (adapter: StoreAdapter, collection: string, rows: readonly DatastoreRow[]) => adapter.write(rows.map((one) => ({ type: "set", collection, id: one.id, row: one })));

const optionalOf = <T>(arbitrary: fc.Arbitrary<T>): fc.Arbitrary<T | undefined> => fc.option(arbitrary, { nil: undefined });

const names = fc.constantFrom("Ada", "Ben", "Cleo", "Dan");
const smallNumbers = optionalOf(fc.integer({ min: 0, max: 6 }));

/** Some people and their tasks. Some cells are empty. */
const rows = fc.record({
  people: fc.array(fc.record({ name: names, age: smallNumbers, active: optionalOf(fc.boolean()) }), { maxLength: 6 }),
  tasks: fc.array(fc.record({ title: names, points: smallNumbers, owner: optionalOf(fc.nat({ max: 5 })) }), { maxLength: 6 }),
});

/** A choice that is true one time in ten, so most queries have only the parts that a store gets. */
const rarely = fc.nat({ max: 9 }).map((one) => one === 0);

const direction = fc.constantFrom("asc" as const, "desc" as const);

/** The choices of the parts of a query over the people, with a join to the tasks or not. */
const queries: fc.Arbitrary<QueryDocument> = fc
  .record({
    join: optionalOf(fc.oneof({ weight: 4, arbitrary: fc.constantFrom("inner" as const, "left" as const) }, { weight: 1, arbitrary: fc.constantFrom("right" as const, "full" as const) })),
    compute: fc.boolean(),
    where: optionalOf(fc.nat({ max: 3 })),
    group: optionalOf(fc.record({ by: fc.boolean(), having: fc.boolean(), compute: fc.boolean() })),
    order: optionalOf(direction),
    limit: optionalOf(fc.integer({ min: 1, max: 4 })),
    select: fc.boolean(),
    median: rarely,
    distinct: rarely,
    sets: optionalOf(fc.record({ op: fc.constantFrom("union" as const, "union-all" as const, "intersect" as const, "except" as const), where: optionalOf(fc.nat({ max: 1 })) })),
    hasSets: rarely,
  })
  .map(({ join, compute, where, group, order, limit, select, median, distinct, sets, hasSets }): QueryDocument => {
    const number = join === undefined ? "people.age" : "tasks.points";
    const wheres = [
      { "people.age": { $gte: 2 } },
      { "people.active": true },
      { $or: [{ "people.name": "Ada" }, { [compute ? "twice" : "people.age"]: { $gt: 4 } }] },
      { "people.age": { $exists: false } },
    ];
    const columns = group === undefined ? ["people.name", ...(join === undefined ? [] : ["tasks.title"]), ...(compute ? ["twice"] : [])] : [...(group.by ? ["people.active"] : []), "n"];
    // With one of these parts, the order reads a column of the result. Each query of the sets gives the same columns.
    const ownRows = distinct || hasSets;
    const named = columns.map((column, index) => ({ column, as: `r${index}` }));
    const member = {
      from: { table: "people" },
      ...(join !== undefined && { joins: [{ table: "tasks", kind: join, on: [{ left: "people._id", right: "tasks.owner" }] }] }),
      ...(compute && { compute: [{ as: "twice", value: { op: "add" as const, args: [{ column: "people.age" }, { value: 1 }] } }] }),
      ...(sets?.where !== undefined && { where: wheres[sets.where]! }),
      ...(group !== undefined && { group: { ...(group.by && { by: ["people.active"] }), totals: [{ as: "n", fn: "count" as const }] } }),
      select: named,
    };
    return {
      format: "query/1",
      from: { table: "people" },
      ...(join !== undefined && { joins: [{ table: "tasks", kind: join, on: [{ left: "people._id", right: "tasks.owner" }] }] }),
      ...(compute && { compute: [{ as: "twice", value: { op: "multiply", args: [{ column: "people.age" }, { value: 2 }] } }] }),
      ...(where !== undefined && { where: wheres[where]! }),
      ...(group !== undefined && {
        group: {
          ...(group.by && { by: ["people.active"] }),
          totals: [{ as: "n", fn: "count" }, { as: "sum", fn: median ? "median" : "sum", column: number }],
          ...(group.compute && { compute: [{ as: "mean", value: { op: "divide", args: [{ column: "sum" }, { column: "n" }] } }] }),
          ...(group.having && { having: { n: { $gt: 1 } } }),
        },
      }),
      ...(order !== undefined && { order: ownRows ? [{ column: columns.at(-1)!, direction: order }] : group === undefined ? [{ column: number, direction: order }] : [{ column: "sum", direction: order }] }),
      ...(limit !== undefined && { limit }),
      ...((select || ownRows) && { select: named }),
      ...(distinct && { distinct }),
      ...(hasSets && { sets: [{ op: sets?.op ?? "union", query: member }] }),
    };
  });

/** The capabilities that the test uses, or has a level for. */
const USED: readonly CapabilityId[] = ["filter", "totals", "link", "full-join", "sets", "commit", "version", "values", "unique", "keys", "feed"];

/** A level for each capability that a query can need, and the capabilities that the test hides. */
const levels = fc.record({
  filter: fc.constantFrom<CapabilityLevel>("store", "core", "none"),
  totals: fc.constantFrom<CapabilityLevel>("store", "core", "none"),
  link: fc.constantFrom<CapabilityLevel>("store", "core", "none"),
  "full-join": fc.constantFrom<CapabilityLevel>("core", "core", "none"),
  sets: fc.constantFrom<CapabilityLevel>("core", "core", "none"),
  // A list hides the lines that are built on a hidden line too.
  hidden: fc.subarray(CAPABILITY_IDS.filter((id) => !USED.some((used) => builtOn(used).includes(id)))).map((ids) => CAPABILITY_IDS.filter((id) => builtOn(id).some((one) => ids.includes(one)))),
});

describe("the planner", () => {
  it("gives a plan with no conditions for a store with no list of its conditions", () => {
    const plan = explainQuery({ format: "query/1", from: { table: "people" }, where: { "people.name": "Ada" } }, CONTRACT_CATALOG, memoryAdapter().capabilities);
    expect(plan.ok).toBe(true);
    expect(plan).not.toHaveProperty("conditions");
  });

  it("gives the same rows, or refuses with the name of the capability, and tells who does each step", async () => {
    const outcomes = { split: 0, store: 0, core: 0, whole: 0, refused: 0 };
    await fc.assert(
      fc.asyncProperty(rows, queries, levels, async ({ people, tasks }, query, { hidden, ...own }) => {
        const all: Levels = { ...own, ...Object.fromEntries(hidden.map((id) => [id, "none"])) };
        const store = testStore(all);
        const plain = memoryAdapter();
        for (const adapter of [store.adapter, plain]) {
          await fill(adapter, "s-people", people.map((cells, index) => row(`p${index}`, cells)));
          await fill(adapter, "s-tasks", tasks.map(({ owner, ...cells }, index) => row(`t${index}`, { ...cells, ...(owner === undefined ? {} : { owner: `p${owner}` }) })));
        }
        const planned = openDatastore({ catalog: CONTRACT_CATALOG, adapter: store.adapter });
        const oracle = await openDatastore({ catalog: CONTRACT_CATALOG, adapter: plain }).query(query);
        expect(oracle.ok).toBe(true);

        const parts = PARTS.filter((part) => query[part] !== undefined);
        const keepsRight = query.joins?.some(({ kind }) => kind === "right" || kind === "full") === true;
        const needs = [...parts.flatMap((part) => (part === "compute" ? [] : part === "joins" && keepsRight ? (["full-join"] as const) : [NEEDS[part]])), ...(query.sets ?? []).flatMap((set) => (set.query.where === undefined ? [] : (["filter"] as const)))];
        const missing = needs.find((need) => all[need] === "none");
        if (missing !== undefined) {
          outcomes.refused++;
          const refusal = expect.objectContaining({ code: "NO_CAPABILITY", capability: missing, message: `The store cannot do this: ${missing}. The test says ${missing}: none.` });
          await expect(planned.query(query)).rejects.toBeInstanceOf(DatastoreRefusal);
          await expect(planned.query(query)).rejects.toEqual(refusal);
          await expect(planned.explain(query)).rejects.toEqual(refusal);
          expect([store.calls.length, store.reads()]).toEqual([0, 0]);
          return;
        }

        const explained = await planned.explain(query);
        expect([store.calls.length, store.reads()]).toEqual([0, 0]);
        expect(await planned.query(query)).toEqual(oracle);
        if (!explained.ok) throw new Error("the plan has problems");

        const call = store.calls[0];
        const steps: readonly PlanStep[] = explained.steps;
        expect(steps.map(({ step }) => step)).toEqual(["from", ...parts, "select"]);
        // A store does not get a query with a part of a newer version of the language.
        if (keepsRight || query.distinct === true || query.sets !== undefined || query.group?.totals?.some(({ fn }) => fn === "median") === true) {
          outcomes.whole++;
          expect(call).toBeUndefined();
          expect(new Set(steps.map(({ by }) => by))).toEqual(new Set(["core"]));
          return;
        }
        const mine = steps.filter(({ by }) => by === "store").map(({ step }) => step);
        // The store gets exactly the parts that the plan gives to it.
        expect(mine.filter((step) => step !== "from" && step !== "select")).toEqual(PARTS.filter((part) => call?.query[part] !== undefined));
        expect(mine.includes("from")).toBe(call !== undefined);
        // The store does the first steps only, and each one has the level `store`.
        const middle = steps.slice(1, -1);
        const firstOfCore = middle.findIndex(({ by }) => by === "core");
        for (const [index, { by, capability }] of middle.entries()) {
          expect(by).toBe(firstOfCore < 0 || index < firstOfCore ? "store" : "core");
          if (by === "store") expect(all[capability!]).toBe("store");
        }
        if (firstOfCore >= 0) expect(all[middle[firstOfCore]!.capability!]).not.toBe("store");
        expect(mine.includes("select")).toBe(call !== undefined && firstOfCore < 0);
        outcomes[call === undefined ? "core" : firstOfCore < 0 ? "store" : "split"]++;
      }),
      { seed: seedOf("datastore: the planner"), numRuns: 600 },
    );
    // The runs reach each kind of plan.
    for (const count of Object.values(outcomes)) expect(count).toBeGreaterThan(20);
  });

  it("fails with words when its query for the store breaks a rule, and gives the problems of a bad query of the core", () => {
    const prepared = prepareQuery({ format: "query/1", from: { table: "people" }, where: { "people.age": 1 }, group: { totals: [{ as: "n", fn: "count" }] } }, schemaOf(CONTRACT_CATALOG));
    if (!prepared.ok) throw new Error("the query has problems");
    const capabilities = testStore({ filter: "store", totals: "core" }).adapter.capabilities;
    expect(() => planQuery({ ...prepared, fields: new Map() }, capabilities)).toThrow("The planner made a bad query for the store: there is no table");
    const work = { query: { format: "query/1", from: { table: "none" } }, fields: [], result: [] } as const;
    expect(finishInCore([], work, [])).toMatchObject({ ok: false, problems: expect.any(Array) });
  });

  const many = Array.from({ length: CORE_ROWS + 1 }, (_, index) => row(`p${index}`, { name: "Ada", age: index % 100 }));
  const countByAge = (age: object): object => ({ format: "query/1", from: { table: "people" }, where: { "people.age": age }, group: { totals: [{ as: "n", fn: "count" }] } });

  it("lets the store filter a table above the limit of the core, and the core counts the rest", async () => {
    const store = testStore({ filter: "store", totals: "core" });
    await fill(store.adapter, "s-people", many);
    const result = await openDatastore({ catalog: CONTRACT_CATALOG, adapter: store.adapter }).query(countByAge({ $lt: 2 }));
    expect(result).toMatchObject({ ok: true, rows: [{ n: 201 }] });
    expect([store.calls[0]?.maxRows, store.reads()]).toEqual([CORE_ROWS, 0]);
  });

  it("stops when the store gives more rows than the core takes", async () => {
    const store = testStore({ filter: "store", totals: "core" });
    await fill(store.adapter, "s-people", many);
    const result = await openDatastore({ catalog: CONTRACT_CATALOG, adapter: store.adapter }).query(countByAge({ $gte: 0 }));
    expect(result).toEqual({ ok: false, problems: [{ path: "", problem: "the core reads 10000 rows at most, and the store gives more rows for the steps of the core" }], stopped: "rows" });
  });

  it("sends a full query with no maxRows to a store that does each step", async () => {
    const store = testStore({ filter: "store", totals: "store" });
    await openDatastore({ catalog: CONTRACT_CATALOG, adapter: store.adapter }).query(countByAge({ $lt: 2 }));
    expect(store.calls.map(({ query, maxRows }) => [query, maxRows])).toEqual([[countByAge({ $lt: 2 }), undefined]]);
  });

  it("gives each step to the core when the core reads more columns than a select can have", async () => {
    const extra = Array.from({ length: 101 }, (_, index): ColumnRecord => ({ id: `col-wide${String(index).padStart(6, "0")}`, table: "tbl-people0000", name: `c${index}x`, stored: `s_c${index}x`, type: "text", order: index + 10 }));
    const catalog: Catalog = { ...CONTRACT_CATALOG, columns: [...CONTRACT_CATALOG.columns, ...extra] };
    const store = testStore({ link: "store", filter: "core" });
    await fill(store.adapter, "s-people", [row("p1", { name: "Ada", c7x: "seven" })]);
    await fill(store.adapter, "s-tasks", [row("t1", { title: "Dig", owner: "p1" })]);
    const planned = openDatastore({ catalog, adapter: store.adapter });
    const join = { format: "query/1", from: { table: "people" }, joins: [{ table: "tasks", on: [{ left: "people._id", right: "tasks.owner" }] }], where: { "people.name": "Ada" } };
    expect(await planned.query(join)).toMatchObject({ ok: true, rows: [{ "people.c7x": "seven", "tasks.title": "Dig" }] });
    expect(await planned.explain(join)).toMatchObject({ steps: [{ step: "from", by: "core" }, { step: "joins", by: "core" }, { step: "where", by: "core" }, { step: "select", by: "core" }] });
    expect(store.calls).toEqual([]);
    // With a select, the core reads only its columns, so the store does the join.
    await planned.query({ ...join, select: [{ column: "tasks.title" }] });
    expect(store.calls.map(({ query }) => query.select)).toEqual([[{ column: "people.name", as: "c0" }, { column: "tasks.title", as: "c1" }]]);
  });
});
