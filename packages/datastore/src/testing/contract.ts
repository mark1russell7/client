/**
 * The contract of a store adapter as one test suite. Each adapter uses the same suite, and the suite proves each line of
 * the capability list of the adapter.
 *
 * - A line with the level `store` or `core` has one case. The case uses the capability through `openDatastore`, and
 *   it fails when the result is wrong.
 * - A line with the level `none` has a case too: the datastore must refuse a call that needs the capability.
 * - A capability that the datastore has no call for has no proof. Its case fails for each level that is not `none`.
 *
 * A wrong line fails its own case only. The case of a different line reads the list with the bad lines as `none`.
 *
 * The suite imports no test framework. The caller gives `describe` and `it`, as for the suite of
 * `@procedures/collections/testing`:
 *
 * ```ts
 * import { describe, it } from "vitest";
 * import { describeAdapterContract } from "@procedures/datastore/testing";
 *
 * describeAdapterContract("my store", { create: (catalog) => myAdapter(catalog) }, { describe, it });
 * ```
 */

import { ok } from "@mark1russell7/optional";
import { rejects } from "@mark1russell7/rigor-testkit";
import type { CollectionStorage } from "@procedures/collections";
import { collectionStorageContract, type ContractCase, type ContractItem, type ContractStorage, type ContractTestApi, type ContractTestContext } from "@procedures/collections/testing";
import assert from "node:assert/strict";
import type { Catalog } from "../catalog/records.js";
import { catalogRows } from "../catalog/self.js";
import { adapterProblems, type DatastoreRow, type StoreAdapter } from "../contract/adapter.js";
import { CAPABILITIES, CAPABILITY_IDS, type CapabilityId, type CapabilityList } from "../contract/capabilities.js";
import { openDatastore, type CatalogChanges, type Datastore, type DatastoreWrite } from "../contract/datastore.js";
import { DatastoreRefusal } from "../contract/refusal.js";
import { CONTRACT_CATALOG, NEXT_CATALOG, PEOPLE, row, TASKS } from "./fixtures.js";

/** The options of the suite. */
export interface AdapterContractOptions {
  /** This function makes an adapter of a new, empty store for the catalog of the suite. The case closes it at its end. */
  create(catalog: Catalog): StoreAdapter | Promise<StoreAdapter>;
}

/** One case of the suite. The case of a line has the id of its capability. */
export interface AdapterContractCase extends ContractCase {
  readonly capability?: CapabilityId;
}

/** This function gives an adapter with a different capability list. Each method stays a method of the first adapter. */
function withCapabilities(adapter: StoreAdapter, capabilities: CapabilityList): StoreAdapter {
  const { versionOf, run, reshape, observe } = adapter;
  return {
    system: adapter.system,
    capabilities,
    collection: (stored) => adapter.collection(stored),
    write: (batch, options) => adapter.write(batch, options),
    ...(versionOf && { versionOf: versionOf.bind(adapter) }),
    ...(run && { run: run.bind(adapter) }),
    ...(reshape && { reshape: reshape.bind(adapter) }),
    ...(observe && { observe: observe.bind(adapter) }),
    close: () => adapter.close(),
  };
}

/** This function gives the list with some lines as `none`. A line that is not there becomes a line. */
function withNone(list: CapabilityList, ids: readonly string[]): CapabilityList {
  const lines = CAPABILITY_IDS.map((id) => [id, ids.includes(id) ? { level: "none", how: "The test turns this line off.", evidence: "contract" } : list[id]]);
  return Object.fromEntries(lines) as CapabilityList;
}

/** The query of the people with some more parts. */
const people = (parts: object): object => ({ format: "query/1", from: { table: "people" }, select: [{ column: "people._id", as: "id" }], ...parts });

/** This function gives the rows of a good query. */
async function rowsOf(store: Datastore, query: object): Promise<readonly unknown[]> {
  const result = await store.query(query);
  assert.ok(result.ok, `the query gave problems: ${JSON.stringify(result)}`);
  return result.rows;
}

/** This function checks that a call is refused, because it needs the capability. */
async function refused(call: () => Promise<unknown>, capability: CapabilityId): Promise<void> {
  const error = await rejects(call, `a call that needs ${capability}`);
  assert.ok(error instanceof DatastoreRefusal, `a call that needs ${capability} must reject with a DatastoreRefusal, not ${String(error)}`);
  assert.deepEqual([error.code, error.capability], ["NO_CAPABILITY", capability], "the code and the capability of the refusal");
}

/** This function checks that a write rejects and changes no row of the two tables. */
async function keepsRows(store: Datastore, what: string, batch: readonly DatastoreWrite[]): Promise<unknown> {
  const tables = ["people", "tasks", "notes", "badges", "teams", "members"].map((name) => store.collection(name));
  const before = await Promise.all(tables.map((table) => table.getAll()));
  const error = await rejects(() => store.write(batch), what);
  assert.deepEqual(await Promise.all(tables.map((table) => table.getAll())), before, `the rows after the refused write: ${what}`);
  return error;
}

const set = (table: string, value: DatastoreRow, expectedVersion?: string | null): DatastoreWrite => ({ type: "set", table, id: value.id, row: value, ...(expectedVersion === undefined ? {} : { expectedVersion }) });

/** This function writes rows one by one, so a store with no commit can do it. */
async function fill(store: Datastore, table: string, rows: readonly DatastoreRow[]): Promise<void> {
  for (const one of rows) await store.collection(table).set(one.id, one);
}

/** The proof of one line: the use of the capability, and the refusal of a call with the level `none`. */
interface Proof {
  readonly has: (store: Datastore, adapter: StoreAdapter) => Promise<void>;
  readonly lacks?: (store: Datastore) => Promise<void>;
}

/** The query of one read capability, and the rows that it must give. */
const readProof = (capability: CapabilityId, cases: readonly (readonly [query: object, rows: readonly unknown[]])[]): Proof => ({
  has: async (store) => {
    await fill(store, "people", PEOPLE);
    await fill(store, "tasks", TASKS);
    for (const [query, rows] of cases) assert.deepEqual(await rowsOf(store, query), rows, `the rows of the query ${JSON.stringify(query)}`);
  },
  lacks: (store) => refused(() => store.query(cases[0]![0]), capability),
});

const ids = (...list: readonly string[]): unknown[] => list.map((id) => ({ id }));
const OWNER = { table: "tasks", on: [{ left: "people._id", right: "tasks.owner" }] };
const PAIR = [{ column: "people.name", as: "name" }, { column: "tasks.title", as: "title" }];

/** The proof of each capability. A capability with no proof is not here. */
const PROOFS: Readonly<Partial<Record<CapabilityId, Proof>>> = {
  "filter": readProof("filter", [
    [people({ where: { "people.active": true, "people.age": { $gte: 24 } }, order: [{ column: "people.name", direction: "desc" }] }), ids("p4", "p1")],
    [people({ order: [{ column: "people.age" }, { column: "people._id", direction: "desc" }], limit: 3 }), ids("p3", "p4", "p2")],
    [people({ where: { $or: [{ "people.born": { $lt: "1995-01-01" } }, { "people.name": "Ben" }] }, order: [{ column: "people._id" }] }), ids("p1", "p2")],
    [people({ where: { "people.age": { $exists: false } } }), ids("p3")],
  ]),
  "totals": readProof("totals", [
    [
      { format: "query/1", from: { table: "people" }, group: { totals: [{ as: "rows", fn: "count" }, { as: "ages", fn: "count", column: "people.age" }, { as: "sum", fn: "sum", column: "people.age" }, { as: "oldest", fn: "max", column: "people.age" }] } },
      [{ rows: 4, ages: 3, sum: 84, oldest: 36 }],
    ],
    [{ format: "query/1", from: { table: "people" }, group: { by: ["people.active"], totals: [{ as: "rows", fn: "count" }], having: { rows: { $gt: 1 } } }, select: [{ column: "rows" }] }, [{ rows: 3 }]],
  ]),
  "link": {
    ...readProof("link", [[{ format: "query/1", from: { table: "people" }, joins: [OWNER], select: PAIR }, []]]),
    has: async (store) => {
      await fill(store, "people", PEOPLE);
      await fill(store, "tasks", TASKS);
      // A join has no order, so the test compares sorted rows.
      const sorted = async (joins: object[]) => (await rowsOf(store, { format: "query/1", from: { table: "people" }, joins, select: PAIR })).map((one) => JSON.stringify(one)).sort();
      const inner = [["Ada", "Dig"], ["Ada", "Water"], ["Dan", "Plant"]];
      const text = (pairs: readonly (readonly (string | null)[])[]) => pairs.map(([name, title]) => JSON.stringify({ name, title })).sort();
      assert.deepEqual(await sorted([OWNER]), text(inner), "the rows of an inner join");
      assert.deepEqual(await sorted([{ ...OWNER, kind: "left" }]), text([...inner, ["Ben", null], ["Cleo", null]]), "the rows of a left join");
      // The table of the first rows has the ref column here, and the pair goes from the ref to the id.
      const titles = async (from: string, on: object, joined: string) =>
        (await rowsOf(store, { format: "query/1", from: { table: from }, joins: [{ table: joined, on: [on] }], select: PAIR.slice(joined === "people" ? 0 : 1) })).map((one) => JSON.stringify(one)).sort();
      assert.deepEqual(await titles("tasks", { left: "tasks.owner", right: "people._id" }, "people"), text(inner), "the rows of a join through a ref column");
      await fill(store, "notes", [row("n1", { person: "p1" }), row("n2", { person: "p2" })]);
      assert.deepEqual(await titles("notes", { left: "notes.person", right: "tasks.owner" }, "tasks"), ["Dig", "Water"].map((title) => JSON.stringify({ title })), "the rows of a join of two ref columns of one table");
      const wrong = await store.query({ format: "query/1", from: { table: "tasks" }, joins: [{ table: "teams", on: [{ left: "tasks.owner", right: "teams._id" }] }] });
      assert.equal(wrong.ok, false, "a join of a ref column with the id of a different table must give a problem");
    },
  },
  "commit": {
    has: async (store) => {
      const done = await store.write([set("people", PEOPLE[0]!), set("people", PEOPLE[1]!), set("teams", row("g1", { title: "Garden" })), { type: "delete", table: "teams", id: "missing" }, { type: "delete", table: "people", id: "p2" }]);
      assert.deepEqual(done, [true, true, true, false, true], "the result of each write of a batch");
      assert.deepEqual(await store.collection("people").getAll(), [PEOPLE[0]], "the people after the batch");
      assert.deepEqual(await store.collection("teams").getAll(), [row("g1", { title: "Garden" })], "the teams after the batch");
      if (store.capabilities.version.level === "none") return;
      // The store finds the old version in the last write of the batch, after it can do the first writes.
      const batch = [set("teams", row("g2", {})), { type: "clear", table: "people" }, set("teams", row("g1", { title: "New" }), null)] as const;
      // A store that takes the old version fails the case of the line `version`, and not this case.
      const taken = await store.write(batch).then(() => true, () => false);
      if (taken) return;
      assert.deepEqual(await store.collection("people").getAll(), [PEOPLE[0]], "the people after a refused batch");
      assert.deepEqual(await store.collection("teams").getAll(), [row("g1", { title: "Garden" })], "the teams after a refused batch");
    },
    lacks: (store) => refused(() => store.write([set("people", PEOPLE[0]!), set("people", PEOPLE[1]!)]), "commit"),
  },
  "version": {
    has: async (store, adapter) => {
      const table = store.collection("people");
      const versionOf = (value: DatastoreRow): string => {
        const version = adapter.versionOf!(value);
        assert.ok(typeof version === "string", "versionOf() must give the version of a row");
        return version;
      };
      const [first, second] = [row("v1", { name: "One" }), row("v1", { name: "Two" })];
      await store.write([set("people", first, null)]);
      const old = versionOf((await table.get("v1"))!);
      await store.write([set("people", second, old)]);
      assert.deepEqual(await table.get("v1"), second, "the row after a write with the version of now");
      assert.notEqual(versionOf((await table.get("v1"))!), old, "the version after a write");
      for (const [what, write] of [
        ["a set with an old version", set("people", first, old)],
        ["a set that expects no row", set("people", first, null)],
        ["a set that expects a row", set("people", row("v2", { name: "Two" }), old)],
        ["a delete with an old version", { type: "delete", table: "people", id: "v1", expectedVersion: old }],
      ] as const) {
        const error = await keepsRows(store, what, [write]);
        assert.equal((error as { code?: unknown }).code, "VERSION_CONFLICT", `the code of the error of ${what}`);
      }
      const both = await Promise.allSettled([1, 2].map((age) => store.write([set("people", row("v1", { name: "Two", age }), versionOf(second))])));
      assert.deepEqual(both.map(({ status }) => status).sort(), ["fulfilled", "rejected"], "two writes at the same time with one version");
    },
    lacks: (store) => refused(() => store.write([set("people", PEOPLE[0]!, null)]), "version"),
  },
  "values": {
    has: async (store) => {
      await fill(store, "people", [...PEOPLE, row("p5", { name: "Eve", age: null, old: 7 })]);
      await fill(store, "documents", [row("d1", { body: { list: [1, null] } })]);
      const bad: readonly (readonly [string, object])[] = [
        ["a missing required value", { age: 3 }],
        ["a required value that is null", { name: null }],
        ["a number in a text", { name: 7 }],
        ["a text in a number", { name: "Bad", age: "7" }],
        ["a text in a yes-no", { name: "Bad", active: "true" }],
        ["a day that is not in the calendar", { name: "Bad", born: "2026-02-30" }],
        ["a number in a link", { name: "Bad", page: 1 }],
        ["a cell with no column", { name: "Bad", colour: "red" }],
      ];
      for (const [what, cells] of bad) await keepsRows(store, what, [set("people", row("bad", cells as Record<string, unknown>))]);
    },
  },
  "unique": {
    has: async (store) => {
      await fill(store, "people", PEOPLE);
      await fill(store, "teams", [row("g1", {}), row("g2", {})]);
      await fill(store, "badges", [row("b1", { person: "p1" }), row("b2", {}), row("b3", {})]);
      await fill(store, "members", [row("m1", { left: "p1", right: "g1" }), row("m2", { left: "p1", right: "g2" })]);
      await keepsRows(store, "a second row with the value of a link from one to one", [set("badges", row("b2", { person: "p1" }))]);
      await keepsRows(store, "a second pair of one join table", [set("members", row("m3", { left: "p1", right: "g1" }))]);
      await fill(store, "badges", [row("b1", { person: "p1", code: "x" }), row("b1", { person: "p2" }), row("b2", { person: "p1" })]);
    },
  },
  "keys": {
    has: async (store) => {
      await fill(store, "people", PEOPLE);
      await fill(store, "teams", [row("g1", {})]);
      await keepsRows(store, "a link to a missing row", [set("tasks", row("t1", { owner: "nobody" }))]);
      await fill(store, "tasks", [row("t1", { owner: "p1" }), row("t2", { title: "Water", helper: "p2" })]);
      await keepsRows(store, "a delete of a row with a link of the rule refuse", [{ type: "delete", table: "people", id: "p1" }]);
      // The two other delete rules write more than one row.
      if (store.capabilities.commit.level === "none") return;
      await fill(store, "notes", [row("n1", { person: "p2" }), row("n2", { person: "p3" })]);
      await fill(store, "members", [row("m1", { left: "p2", right: "g1" }), row("m2", { left: "p3", right: "g1" })]);
      assert.equal(await store.collection("people").delete("p2"), true, "the delete of a row with links");
      assert.deepEqual(await store.collection("notes").getAll(), [row("n2", { person: "p3" })], "the rows after a delete with the rule cascade");
      assert.deepEqual(await store.collection("tasks").get("t2"), row("t2", { title: "Water" }), "the row after a delete with the rule clear");
      assert.deepEqual(await store.collection("members").getAll(), [row("m2", { left: "p3", right: "g1" })], "the pairs after a delete with the rule clear");
    },
  },
  "feed": {
    has: async (store) => {
      const table = store.collection("people");
      const batches: unknown[] = [];
      const others: unknown[] = [];
      const listen = (source: CollectionStorage<DatastoreRow>, into: unknown[]) => source.observe!((changes) => into.push(changes));
      const stops = [listen(table, batches), listen(store.collection("teams"), others)];
      const first = PEOPLE[0]!;
      await table.set(first.id, first, { origin: "test" });
      await table.delete("missing");
      await table.delete(first.id);
      stops.forEach((stop) => stop());
      await table.set(first.id, first);
      assert.deepEqual(batches, [[{ type: "set", id: "p1", value: first, origin: "test" }], [{ type: "delete", id: "p1" }]], "the changes of a table");
      assert.deepEqual(others, [], "the changes of a different table");
    },
    lacks: async (store) => assert.equal(store.collection("people").observe, undefined, "a collection has no observe() without the feed"),
  },
};

/** The language of the changes of the suite: the one change is the next catalog. */
const TO_CATALOG: CatalogChanges<Catalog, never> = { apply: (_catalog, [next]) => ok(next!), problemText: String };

/** This function makes a datastore for a case, and closes it at the end. */
async function withStore(options: AdapterContractOptions, listOf: (adapter: StoreAdapter) => CapabilityList, body: (store: Datastore<Catalog>, adapter: StoreAdapter) => Promise<void>): Promise<void> {
  const adapter = await options.create(CONTRACT_CATALOG);
  try {
    await body(openDatastore({ catalog: CONTRACT_CATALOG, adapter: withCapabilities(adapter, listOf(adapter)), changes: TO_CATALOG }), adapter);
  } finally {
    await adapter.close();
  }
}

/** The lines that `adapterProblems` finds, but not the line of the case. */
const otherProblems = (adapter: StoreAdapter, own?: CapabilityId): string[] => adapterProblems(adapter).flatMap(({ capability }) => (capability === own ? [] : [capability]));

/** This function makes the case of one line. */
function lineCase(options: AdapterContractOptions, capability: CapabilityId): AdapterContractCase {
  return {
    name: `${capability}: ${CAPABILITIES[capability].title}`,
    capability,
    run: () =>
      withStore(
        options,
        (adapter) => withNone(adapter.capabilities, otherProblems(adapter, capability)),
        async (store, adapter) => {
          const { level } = store.capabilities[capability];
          const proof = PROOFS[capability];
          if (level === "none") return proof?.lacks?.(store);
          assert.ok(proof !== undefined, `the list says ${capability}: ${level}, and the datastore has no call that uses it. Name the level none`);
          await proof.has(store, adapter);
        },
      ),
  };
}

/** This function makes the case of a change of the catalog: the store follows it, and it keeps the records. */
function changeCase(options: AdapterContractOptions): AdapterContractCase {
  return {
    name: "a change of the catalog: the store takes rows of a new column and a new table, and keeps the rows before it",
    run: (context) =>
      withStore(
        options,
        (adapter) => withNone(adapter.capabilities, otherProblems(adapter)),
        async (store, adapter) => {
          if (store.capabilities.commit.level === "none") return context?.skip?.("The store has no commit of many rows");
          const people = store.collection("people");
          await people.set("p1", PEOPLE[0]!);
          const result = await store.change([NEXT_CATALOG]);
          assert.ok(result.ok, `the change gave problems: ${JSON.stringify(result)}`);
          const colour = row("p2", { name: "Ben", colour: "red" });
          await people.set("p2", colour);
          await store.collection("plants").set("f1", row("f1", { title: "Fern" }));
          assert.deepEqual([await people.get("p1"), await people.get("p2")], [PEOPLE[0], colour], "the rows of the changed table");
          assert.deepEqual(await store.collection("plants").getAll(), [row("f1", { title: "Fern" })], "the rows of the new table");
          const stored = Object.keys(catalogRows(NEXT_CATALOG)).map(async (name) => [name, (await adapter.collection(name).getAll()).sort((a, b) => (a.id < b.id ? -1 : 1))]);
          const records = Object.entries(catalogRows(NEXT_CATALOG)).map(([name, rows]) => [name, rows.map(({ id, cells }) => ({ id, values: cells })).sort((a, b) => (a.id < b.id ? -1 : 1))]);
          assert.deepEqual(await Promise.all(stored), records, "the records of the catalog in the store");
        },
      ),
  };
}

/**
 * This function gives the collection of the table `documents` as a storage of the items of the collection suite. Each
 * item is the cell `body` of its row.
 */
function itemStorage(table: CollectionStorage<DatastoreRow>, end: () => Promise<void>): ContractStorage {
  const rowOf = (id: string, body: unknown): DatastoreRow => row(id, { body });
  const itemOf = ({ values }: DatastoreRow): ContractItem => values["s_body"] as ContractItem;
  const { getEntries, getIds, getChangesSince, observe, getMetadata } = table;
  return {
    get: async (id) => {
      const found = await table.get(id);
      return found && itemOf(found);
    },
    getAll: async () => (await table.getAll()).map(itemOf),
    getBatch: async (list) => new Map([...(await table.getBatch(list))].map(([id, value]) => [id, itemOf(value)])),
    find: async (predicate) => (await table.find((value) => predicate(itemOf(value)))).map(itemOf),
    has: (id) => table.has(id),
    size: () => table.size(),
    ...(getEntries && { getEntries: async () => (await getEntries()).map(([id, value]): [string, ContractItem] => [id, itemOf(value)]) }),
    ...(getIds && { getIds }),
    ...(getChangesSince && {
      getChangesSince: async (since?: string) => {
        const changes = await getChangesSince(since);
        return { ...changes, changed: changes.changed.map(([id, value]): [string, ContractItem] => [id, itemOf(value)]) };
      },
    }),
    ...(observe && { observe: (observer) => observe((changes) => observer(changes.map((change) => (change.type === "set" ? { ...change, value: itemOf(change.value) } : change)))) }),
    ...(getMetadata && { getMetadata }),
    set: (id, value, options) => table.set(id, rowOf(id, value), options),
    delete: (id, options) => table.delete(id, options),
    clear: (options) => table.clear(options),
    setBatch: (items, options) => table.setBatch(items.map(([id, value]) => [id, rowOf(id, value)]), options),
    deleteBatch: (list, options) => table.deleteBatch(list, options),
    close: async () => {
      await table.close();
      await end();
    },
  };
}

/** This function makes the cases of `@procedures/collections/testing` for a collection of the datastore. */
function collectionCases(options: AdapterContractOptions): AdapterContractCase[] {
  const create = async (): Promise<ContractStorage> => {
    const adapter = await options.create(CONTRACT_CATALOG);
    // The suite tests a storage without versions here. The case of the line `version` tests the versions.
    const store = openDatastore({ catalog: CONTRACT_CATALOG, adapter: withCapabilities(adapter, withNone(adapter.capabilities, [...otherProblems(adapter), "version"])) });
    return itemStorage(store.collection("documents"), () => store.close());
  };
  return collectionStorageContract({ create }).map(({ name, run }) => ({
    name: `collection: ${name}`,
    run: async (context?: ContractTestContext) => {
      const adapter = await options.create(CONTRACT_CATALOG);
      const single = adapter.capabilities.commit?.level === "none";
      await adapter.close();
      if (single) return context?.skip?.("The store has no commit of many rows");
      await run(context);
    },
  }));
}

/** This function gives the cases of the contract for an adapter. These are the form of its list, one case for each line, a change of the catalog, and the cases of a collection. */
export function adapterContract(options: AdapterContractOptions): AdapterContractCase[] {
  return [
    {
      name: "the capability list has one good line for each capability",
      run: async () => {
        const adapter = await options.create(CONTRACT_CATALOG);
        try {
          const own = adapterProblems(adapter).filter(({ capability }) => !(CAPABILITY_IDS as readonly string[]).includes(capability) || adapter.capabilities[capability as CapabilityId] === undefined);
          assert.deepEqual(own, [], "the problems of the list");
        } finally {
          await adapter.close();
        }
      },
    },
    ...CAPABILITY_IDS.map((capability) => lineCase(options, capability)),
    changeCase(options),
    ...collectionCases(options),
  ];
}

/** This function declares the suite in a test framework: one `describe` with one `it` for each case. */
export function describeAdapterContract(name: string, options: AdapterContractOptions, api: ContractTestApi): void {
  api.describe(`${name} follows the contract of a store adapter`, () => {
    for (const one of adapterContract(options)) api.it(one.name, (context) => one.run(context));
  });
}
