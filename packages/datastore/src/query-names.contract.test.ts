/**
 * The contract between the stored form of a query in coeval and the reader of saved queries of the datastore.
 *
 * - The procedures `datastore.query.bind`, `datastore.query.name` and `datastore.query.expand` wrap the functions of coeval.
 * - `readsOfQuery` and the check C9 read the stored query of a view. They must find each id that coeval writes, and only ids.
 * - A saved query goes to ids and back with no change. After a rename of a table, a column and a link, it gives the same rows.
 * - `readsOfProgram` and the check C9 read the stored program of a formula. They must find exactly the places that coeval writes.
 *
 * A change of the stored form in coeval, or of the reader here, makes one of these tests fail.
 */

import { nameProgram, readsOfProgram, readsOfQuery, type QueryRead } from "@mark1russell7/coeval/query";
import { seedOf } from "@mark1russell7/rigor-generators";
import { createRegistry, describeRegistry, invokePath, outputValue } from "@procedures/client";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { schemaDocuments, WORKSPACE } from "../test/schema-documents.js";
import { checkCatalog, readersOf, schemaAlgebra, type Catalog, type SchemaChange } from "./catalog/index.js";
import { openDatastore, type Datastore, type DatastoreRow, type StoreRead } from "./contract/index.js";
import { memoryAdapter } from "./memory/index.js";
import { createDatastoreModule, datastoreModule } from "./module.js";
import { catalogOfSchemas } from "./move/index.js";
import { CONTRACT_CATALOG, PEOPLE, row, TASKS } from "./testing/fixtures.js";
import type { QueryNamesOutput } from "./types.js";

const PEOPLE_ID = "tbl-people0000";
const TITLE_ID = "col-tasktitle0";
const OWNED_ID = "lnk-owned00000";
const TEAMS_ID = "lnk-teams00000";

/** The teams, and the pairs of the link from many people to many teams. */
const TEAMS = [row("g1", { title: "Roots" }), row("g2", { title: "Leaves" })];
const MEMBERS = [row("m1", { left: "p1", right: "g1" }), row("m2", { left: "p2", right: "g1" }), row("m3", { left: "p1", right: "g2" })];

/** The saved queries of the contract: each part of `query/1` that holds a name, and a step along each kind of link. */
const SAVED: Readonly<Record<string, Readonly<Record<string, unknown>>>> = {
  "a step from the one side, with a filter, a computed column, an order and a select": {
    format: "query/1",
    from: { table: "people", as: "p" },
    joins: [{ of: "p", via: "owned", as: "t" }],
    compute: [{ as: "double", value: { op: "multiply", args: [{ column: "t.points" }, { value: 2 }] } }],
    where: { $or: [{ "t.points": { $gt: 2 } }, { "p.name": "Ada" }] },
    order: [{ column: "t.title", direction: "desc" }],
    select: [{ column: "p.name", as: "who" }, { column: "t.title", as: "task" }, { column: "double" }],
  },
  "a left step from the side with the ref column": {
    format: "query/1",
    from: { table: "tasks", as: "t" },
    joins: [{ of: "t", via: "helper", as: "h", kind: "left" }],
    order: [{ column: "t.title" }],
    select: [{ column: "t.title", as: "task" }, { column: "h.name", as: "helper" }],
  },
  "groups with totals, a computed total and a filter of the groups": {
    format: "query/1",
    from: { table: "tasks", as: "t" },
    joins: [{ of: "t", via: "owner", as: "o" }],
    group: { by: ["o.name"], totals: [{ as: "points", fn: "sum", column: "t.points" }, { as: "tasks", fn: "count" }], compute: [{ as: "more", value: { op: "add", args: [{ column: "points" }, { value: 1 }] } }], having: { tasks: { $gte: 1 } } },
    order: [{ column: "o.name" }],
  },
  "a step along a link from many rows to many rows, with the data of the pairs": {
    format: "query/1",
    from: { table: "people", as: "p" },
    joins: [{ of: "p", via: "teams", as: "g", pairs: "m" }],
    order: [{ column: "p.name" }, { column: "g.title" }],
    select: [{ column: "p.name", as: "who" }, { column: "g.title", as: "team" }, { column: "m._id", as: "pair" }],
  },
  "a plain join on a ref column, with no step": {
    format: "query/1",
    from: { table: "notes" },
    joins: [{ table: "people", on: [{ left: "notes.person", right: "people._id" }] }],
    select: [{ column: "notes.text", as: "text" }, { column: "people.name", as: "who" }],
  },
  "a union with a second query, which reads a different table": {
    format: "query/1",
    from: { table: "people" },
    select: [{ column: "people.name", as: "text" }],
    sets: [{ op: "union", query: { from: { table: "notes" }, where: { "notes.text": { $exists: true } }, select: [{ column: "notes.text", as: "text" }] } }],
  },
};

const CASES = Object.entries(SAVED);

const NAMES = { from: { table: "people" }, select: [{ column: "people.name", as: "name" }] };

/** The parts of the language that the reader of the datastore does not read. The stored form holds ids in each one. */
const UNREAD: Readonly<Record<string, readonly [parts: object, path: string]>> = {
  "a window": [{ windows: [{ as: "n", fn: "rank", order: [{ column: "people.age" }] }] }, "/windows"],
  "a named query": [{ with: [{ as: "all", query: NAMES }] }, "/with"],
  "a query in the place of the first table": [{ from: { table: "all", query: NAMES }, select: [{ column: "all.name" }] }, "/from/query"],
  "a query in a filter": [{ where: { "people.name": { $in: { query: NAMES } } } }, "/where/tbl-people0000.col-peopname00/$in/query"],
};

/** The three renames of the contract: a table, a column, and the end of a link. */
const RENAMES: readonly SchemaChange[] = [
  { op: "rename-table", table: PEOPLE_ID, name: "persons" },
  { op: "rename-column", column: TITLE_ID, name: "label" },
  { op: "rename-end", link: OWNED_ID, side: "left", name: "work" },
  { op: "rename-end", link: TEAMS_ID, side: "left", name: "groups" },
];

/** This function opens a store with the rows of the contract, and a host with the store `garden`. */
async function openGarden(): Promise<{ readonly store: Datastore<SchemaChange>; readonly call: (procedure: "bind" | "name" | "expand", input: object) => Promise<QueryNamesOutput> }> {
  const adapter = memoryAdapter();
  const store = openDatastore({ catalog: CONTRACT_CATALOG, adapter, changes: schemaAlgebra("contract") });
  const sets = (collection: string, rows: readonly DatastoreRow[]) => rows.map((one) => ({ type: "set", collection, id: one.id, row: one }) as const);
  await adapter.write([
    ...sets("s-people", PEOPLE),
    ...sets("s-tasks", TASKS),
    ...sets("s-teams", TEAMS),
    ...sets("s-members", MEMBERS),
    ...sets("s-notes", [row("n1", { text: "Seeds", person: "p2" }), row("n2", { text: "Rain", person: "p1" })]),
  ]);
  const registry = createRegistry(createDatastoreModule({ storeOf: (id) => (id === "garden" ? store : undefined) }));
  const call = async (procedure: string, input: object) => (await outputValue(await invokePath(["datastore", "query", procedure], input, { registry }))) as QueryNamesOutput;
  return { store, call };
}

/** This function gives the query of a good answer, and fails the test with the problems of a bad one. */
function queryOf(answer: QueryNamesOutput): Readonly<Record<string, unknown>> {
  expect(answer).toMatchObject({ ok: true });
  return (answer as { query: Readonly<Record<string, unknown>> }).query;
}

/** This function gives the rows of a saved query with names: the procedure expands its steps, and the reader of the store runs it. */
async function rowsOf(garden: Awaited<ReturnType<typeof openGarden>>, query: object): Promise<unknown> {
  const plain = queryOf(await garden.call("expand", { store: "garden", query }));
  const result = await garden.store.query(plain);
  expect(result).toMatchObject({ ok: true });
  return (result as { rows: unknown }).rows;
}

/** The collection of each record of a catalog, by its id. */
function kindsOf(catalog: Catalog): Map<string, QueryRead["kind"]> {
  return new Map((["tables", "columns", "links"] as const).flatMap((kind) => catalog[kind].map(({ id }): [string, QueryRead["kind"]] => [id, kind])));
}

/**
 * This function gives each id of a record that a document holds, with no knowledge of the form: a text that is an id, or that
 * ends with a dot and an id, as a value or as a key.
 */
function idsIn(document: unknown, kinds: ReadonlyMap<string, QueryRead["kind"]>): Set<string> {
  const found = new Set<string>();
  const look = (text: string): void => {
    for (const id of kinds.keys()) if (text === id || text.endsWith(`.${id}`)) found.add(id);
  };
  const walk = (value: unknown): void => {
    if (typeof value === "string") look(value);
    else if (Array.isArray(value)) value.forEach(walk);
    else if (typeof value === "object" && value !== null) {
      for (const [key, inner] of Object.entries(value)) {
        look(key);
        walk(inner);
      }
    }
  };
  walk(document);
  return found;
}

describe("the procedures datastore.query.*", () => {
  it("are in the module with no store, and read only the catalog", () => {
    const own = describeRegistry(createRegistry(datastoreModule)).procedures.filter(({ path }) => path[1] === "query");
    expect(own.map(({ path }) => path.join(".")).sort()).toEqual(["datastore.query.bind", "datastore.query.expand", "datastore.query.name"]);
    for (const { effects } of own) expect(effects).toMatchObject({ writes: [], idempotent: true, destructive: false });
  });

  it("read a catalog of the input with no host, and give the same answer as the catalog of the store", async () => {
    const garden = await openGarden();
    const query = SAVED["a plain join on a ref column, with no step"];
    const registry = createRegistry(datastoreModule);
    const pure = await outputValue(await invokePath(["datastore", "query", "bind"], { catalog: CONTRACT_CATALOG, query }, { registry }));
    expect(pure).toEqual(await garden.call("bind", { store: "garden", query }));
  });

  it("give NOT_FOUND for a store that the host does not give, and for a host with no stores", async () => {
    const garden = await openGarden();
    expect(await garden.call("bind", { store: "shed", query: {} })).toEqual({ ok: false, code: "NOT_FOUND" });
    const registry = createRegistry(datastoreModule);
    expect(await outputValue(await invokePath(["datastore", "query", "name"], { store: "garden", query: {} }, { registry }))).toEqual({ ok: false, code: "NOT_FOUND" });
  });

  it("refuse an input with both a store and a catalog, or with neither", async () => {
    const garden = await openGarden();
    await expect(garden.call("bind", { query: {} })).rejects.toBeDefined();
    await expect(garden.call("bind", { store: "garden", catalog: CONTRACT_CATALOG, query: {} })).rejects.toBeDefined();
  });

  it("give each problem of a bad query with its JSON Pointer, and no error", async () => {
    const garden = await openGarden();
    const answer = await garden.call("bind", { store: "garden", query: { format: "query/1", from: { table: "planets" } } });
    expect(answer).toMatchObject({ ok: false, problems: [{ path: "/from/table", problem: expect.any(String) }] });
    expect(await garden.call("name", { store: "garden", query: SAVED["a plain join on a ref column, with no step"] })).toMatchObject({ ok: false });
  });
});

describe("the contract of the stored form of coeval and the reader of the datastore", () => {
  it.each(CASES)("%s: bind and name give the same query", async (_case, query) => {
    const garden = await openGarden();
    const stored = queryOf(await garden.call("bind", { store: "garden", query }));
    expect(stored["bound"]).toBe(true);
    expect(queryOf(await garden.call("name", { store: "garden", query: stored }))).toEqual(query);
  });

  it.each(CASES)("%s: the reader finds each id of the stored form, and each read is a record of its kind", async (_case, query) => {
    const garden = await openGarden();
    const stored = queryOf(await garden.call("bind", { store: "garden", query }));
    const kinds = kindsOf(CONTRACT_CATALOG);
    const reads = [...readsOfQuery(stored)];
    for (const { kind, id } of reads) expect([id, kinds.get(id)]).toEqual([id, kind]);
    expect(new Set(reads.map(({ id }) => id))).toEqual(idsIn(stored, kinds));
    // The stored form holds no name of a table, a column or a link of the catalog where the reader looks for an id.
    expect(idsIn(query, kinds)).toEqual(new Set());
  });

  it.each(CASES)("%s: a view with the stored form passes the check C9, and it is a reader of each record that it reads", async (_case, query) => {
    const garden = await openGarden();
    const stored = queryOf(await garden.call("bind", { store: "garden", query }));
    expect(await garden.store.change([{ op: "add-view", id: "tbl-view000000", name: "saved", title: "Saved", query: stored }])).toMatchObject({ ok: true });
    expect(checkCatalog(garden.store.catalog).problems).toEqual([]);
    const reads = new Set([...readsOfQuery(stored)].map(({ id }) => id));
    expect(reads.size).toBeGreaterThan(0);
    for (const id of reads) expect(readersOf(garden.store.catalog, [id]).map(({ id: reader }) => reader)).toContain("tbl-view000000");
  });

  it.each(Object.entries(UNREAD))("a view with %s does not pass the check C9, because its reads are not complete", async (_case, [parts, path]) => {
    const garden = await openGarden();
    const stored = queryOf(await garden.call("bind", { store: "garden", query: { format: "query/1", ...NAMES, ...parts } }));
    const answer = await garden.store.change([{ op: "add-view", id: "tbl-view000000", name: "saved", title: "Saved", query: stored }]);
    expect(answer).toMatchObject({ ok: false });
    expect(JSON.stringify(answer)).toContain(`the part \\"${path}\\"`);
  });

  it("gives an inner query all the rows of its table, also the rows that the filter of the outer query drops", async () => {
    // This store gives only the rows that follow the conditions of a read.
    const select = async ({ where }: StoreRead) => PEOPLE.filter(({ values }) => where.every(({ column, value }) => values[column] === value));
    const store = openDatastore({ catalog: CONTRACT_CATALOG, adapter: { ...memoryAdapter(), select } });
    // Three people are active. The filter of the outer query keeps only one of them.
    const counts = { from: { table: "people" }, group: { by: ["people.active"], totals: [{ as: "n", fn: "count" }] }, select: [{ column: "people.active", as: "active" }, { column: "n" }] };
    const query = {
      format: "query/1",
      from: { table: "people" },
      joins: [{ table: "counts", query: counts, on: [{ left: "people.active", right: "counts.active" }] }],
      where: { "people.age": 24 },
      order: [{ column: "people.name" }],
      select: [{ column: "people.name", as: "who" }, { column: "counts.n", as: "n" }],
    };
    expect(await store.query(query)).toMatchObject({ ok: true, rows: [{ who: "Ben", n: 1 }, { who: "Dan", n: 3 }] });
  });

  it.each(CASES)("%s: after a rename of a table, a column and a link, the stored query gives the same rows", async (_case, query) => {
    const garden = await openGarden();
    const before = await rowsOf(garden, query);
    expect(before).not.toEqual([]);
    const stored = queryOf(await garden.call("bind", { store: "garden", query }));
    for (const change of RENAMES) expect(await garden.store.change([change])).toMatchObject({ ok: true });
    const named = queryOf(await garden.call("name", { store: "garden", query: stored }));
    expect(JSON.stringify(named)).not.toContain('"people"');
    expect(await rowsOf(garden, named)).toEqual(before);
  });

  it("gives the stored query the new names of the table, the column and the link after the renames", async () => {
    const garden = await openGarden();
    const stored = queryOf(await garden.call("bind", { store: "garden", query: SAVED["a step from the one side, with a filter, a computed column, an order and a select"] }));
    for (const change of RENAMES) await garden.store.change([change]);
    expect(queryOf(await garden.call("name", { store: "garden", query: stored }))).toMatchObject({
      from: { table: "persons", as: "p" },
      joins: [{ of: "p", via: "work", as: "t" }],
      order: [{ column: "t.label", direction: "desc" }],
    });
  });

  it("gives the rows of a saved query with names that the reader of the store gives, also with a step", async () => {
    const garden = await openGarden();
    expect(await rowsOf(garden, SAVED["a step along a link from many rows to many rows, with the data of the pairs"]!)).toEqual([
      { who: "Ada", team: "Leaves", pair: "m3" },
      { who: "Ada", team: "Roots", pair: "m1" },
      { who: "Ben", team: "Roots", pair: "m2" },
    ]);
  });
});

/** This function gives the path of each value that is not the same in two documents of one form. */
function changedPaths(before: unknown, after: unknown, path: readonly string[] = []): string[] {
  if (typeof before !== "object" || before === null) return Object.is(before, after) ? [] : [path.join("/")];
  return Object.entries(before).flatMap(([key, value]) => changedPaths(value, (after as Readonly<Record<string, unknown>>)[key], [...path, key]));
}

describe("the contract of the stored program of a formula of coeval and the reader of the datastore", () => {
  it("reads exactly the places that coeval changes, so a literal with the form of a read is not one", () => {
    let reads = 0;
    fc.assert(
      fc.property(schemaDocuments, (documents) => {
        const catalog = catalogOfSchemas(WORKSPACE, documents).catalog!;
        for (const { table, program } of catalog.columns) {
          if (program === undefined) continue;
          const named = nameProgram(program, table, catalog);
          expect(named).toMatchObject({ ok: true });
          const own = Array.from(readsOfProgram(program), ({ path }) => path.join("/"));
          reads += own.length;
          expect(changedPaths(program, (named as { program: unknown }).program).sort()).toEqual(own.sort());
        }
      }),
      { seed: seedOf("datastore: the reads of a formula"), numRuns: 200 },
    );
    expect(reads).toBeGreaterThan(0);
  });
});
