/**
 * The tests of `openDatastore` on the memory adapter: the rules of the rows, the limit of the core, the changes of the
 * catalog, and the choice between the store and the core.
 */

import { evaluateQuery } from "@mark1russell7/coeval/query";
import { err, ok } from "@mark1russell7/optional";
import { canonicalJson, seedOf } from "@mark1russell7/rigor-generators";
import { rejects } from "@mark1russell7/rigor-testkit";
import * as filters from "@procedures/client/query";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { CATALOG_PREFIX, catalogRows, checkCatalog, schemaAlgebra, undoChanges, type Catalog, type SchemaChange } from "../catalog/index.js";
import { MEMORY_CAPABILITIES, memoryAdapter } from "../memory/index.js";
import { CONTRACT_CATALOG, PEOPLE, row, TASKS } from "../testing/fixtures.js";
import { acceptsType, cellProblems, schemaOf } from "./schema.js";
import { adapterProblems, builtOn, CAPABILITIES, CAPABILITY_GROUPS, CAPABILITY_IDS, CORE_CAPABILITIES, CORE_ROWS, openDatastore, type CapabilityId, type CapabilityLine, type CapabilityList, type CatalogChanges, type DatastoreRow, type StoreAdapter } from "./index.js";

const says = (level: CapabilityLine["level"]): CapabilityLine => ({ level, how: "A test.", evidence: "contract" });
/** This function gives the level `none` to a line and to each line that is built on it. */
const without = (line: CapabilityId): Partial<CapabilityList> => Object.fromEntries(CAPABILITY_IDS.filter((id) => builtOn(id).includes(line)).map((id) => [id, says("none")]));
const withLines = (lines: Partial<CapabilityList>, more: Partial<StoreAdapter> = {}, adapter = memoryAdapter()): StoreAdapter => ({ ...adapter, capabilities: { ...adapter.capabilities, ...lines }, ...more });
const open = (adapter: StoreAdapter = memoryAdapter()) => openDatastore({ catalog: CONTRACT_CATALOG, adapter });
/** This function gives the code of the refusal of a call. */
const codeOf = async (call: () => Promise<unknown>): Promise<unknown> => ((await rejects(call, "the call")) as { code?: unknown }).code;

/** A language of one change for the tests: the next catalog, or a text that is a problem. */
const NEXT: CatalogChanges<Catalog | string, string> = {
  apply: (_catalog, [change]) => (typeof change === "string" ? err([change]) : ok(change!)),
  problemText: (problem) => `problem: ${problem}`,
};
const openWithChanges = (adapter: StoreAdapter, catalog = CONTRACT_CATALOG) => openDatastore({ catalog, adapter, changes: NEXT });

describe("the capability list", () => {
  it("has 81 capabilities, and the core can do 20 of them", () => {
    expect(CAPABILITY_IDS).toHaveLength(81);
    const groups = Object.values(CAPABILITIES).map(({ group }) => group);
    expect(CAPABILITY_GROUPS.map((group) => groups.filter((one) => one === group).length)).toEqual([9, 5, 4, 2, 2, 12, 6, 8, 10, 6, 3, 12, 2]);
    expect(CORE_CAPABILITIES).toHaveLength(20);
    expect(adapterProblems(memoryAdapter())).toEqual([]);
  });

  it.each<[string, object, string]>([
    ["an unknown level", { filter: { ...says("core"), level: "fast" } }, "its level is not one of store, core, none"],
    ["an unknown evidence", { filter: { ...says("core"), evidence: "hope" } }, "its evidence is not one of contract, product"],
    ["no words of how", { filter: { ...says("core"), how: " " } }, "its line has no words of how"],
    ["no line", { filter: undefined }, "the list has no line for it"],
    ["a method that is not there", { filter: says("store") }, "the adapter has no method run"],
  ])("finds %s", (_name, lines, problem) => {
    const adapter = withLines(lines);
    expect(adapterProblems(adapter)).toEqual([{ capability: "filter", problem }]);
    expect(() => open(adapter)).toThrow(expect.objectContaining({ name: "DatastoreRefusal", code: "BAD_ADAPTER", message: expect.stringContaining(`filter: ${problem}`) }));
  });

  it("finds a line with no line below it, and gives the lines that a line is built on", () => {
    const problem = (line: string) => `it needs the capability ${line}, and the level of ${line} is none`;
    expect(adapterProblems(withLines({ "key-value": says("none"), "commit": says("none") })).map((one) => [one.capability, one.problem])).toEqual([
      ...CAPABILITY_IDS.filter((id) => id.startsWith("define-") && id !== "define-relation").map((id) => [id, problem("commit")]),
      ...["key-scan", "key-expiry", "key-swap", "key-count", "key-feed"].map((id) => [id, problem("key-value")]),
    ]);
    expect(builtOn("define-key")).toEqual(["define-key", "commit", "one-container", "one-record", "unique"]);
    expect(builtOn("filter")).toEqual(["filter"]);
  });

  it("finds the level core on each capability that the core cannot do", () => {
    const bad = CAPABILITY_IDS.filter((id) => adapterProblems(withLines({ [id]: says("core") })).length > 0);
    expect(bad).toEqual(CAPABILITY_IDS.filter((id) => !CORE_CAPABILITIES.includes(id)));
  });
});

describe("openDatastore", () => {
  it("refuses a catalog that breaks a rule", () => {
    const catalog = { ...CONTRACT_CATALOG, links: [] };
    expect(() => openDatastore({ catalog, adapter: memoryAdapter() })).toThrow(expect.objectContaining({ code: "BAD_CATALOG" }));
  });

  it("finds a table by its id and its name, and refuses a different name", async () => {
    const store = open();
    const people = CONTRACT_CATALOG.tables[0]!;
    await store.collection(people.id).set("p1", PEOPLE[0]!);
    expect(await store.collection("people").getAll()).toEqual([PEOPLE[0]]);
    expect(() => store.collection(people.stored)).toThrow(expect.objectContaining({ code: "NO_TABLE" }));
    expect(await codeOf(() => store.write([{ type: "clear", table: "planets" }]))).toBe("NO_TABLE");
  });

  it("gives the problems of a refused row by id, and not its value", async () => {
    const store = open();
    const error = (await rejects(() => store.collection("people").set("p1", row("p1", { name: "Ada", age: "secret" })), "the write")) as unknown as { problems: unknown; message: string; retryable: boolean };
    const column = CONTRACT_CATALOG.columns.find(({ name }) => name === "age")!.id;
    expect(error.problems).toEqual([{ capability: "values", table: CONTRACT_CATALOG.tables[0]!.id, row: "p1", column, problem: "the value is not of the type number" }]);
    expect(error.message).not.toContain("secret");
    expect(error.retryable).toBe(false);
  });

  it.each<[string, unknown]>([
    ["with the id of a different row", PEOPLE[1]],
    ["with no cells", { id: "p1" }],
    ["with a list of cells", { id: "p1", values: [] }],
    ["with one more field", { ...PEOPLE[0], name: "Ada" }],
  ])("refuses a row %s, also when no program checks the values", async (_name, value) => {
    const store = open(withLines({ values: says("none") }));
    expect(await codeOf(() => store.collection("people").set("p1", value as DatastoreRow))).toBe("BAD_ROWS");
  });

  it("accepts a batch with a link before its row, and refuses it when a later write deletes the row", async () => {
    const store = open();
    const batch = [{ type: "set", table: "tasks", id: "t1", row: TASKS[0]! }, { type: "set", table: "people", id: "p1", row: PEOPLE[0]! }] as const;
    expect(await codeOf(() => store.write([...batch, { type: "delete", table: "people", id: "p1" }]))).toBe("BAD_ROWS");
    expect(await store.write(batch)).toEqual([true, true]);
    expect(await codeOf(() => store.collection("people").clear())).toBe("BAD_ROWS");
    expect(await store.write([{ type: "clear", table: "people" }, { type: "clear", table: "tasks" }])).toEqual([true, true]);
  });

  it("moves a unique value in one batch, and keeps a row that a clear and a set write again", async () => {
    const store = open();
    await store.collection("people").set("p1", PEOPLE[0]!);
    await store.collection("badges").set("b1", row("b1", { person: "p1" }));
    expect(await store.write([{ type: "delete", table: "badges", id: "b1" }, { type: "set", table: "badges", id: "b2", row: row("b2", { person: "p1" }) }])).toEqual([true, true]);
    expect(await store.write([{ type: "clear", table: "people" }, { type: "set", table: "people", id: "p1", row: PEOPLE[0]! }])).toEqual([true, true]);
    expect(await store.collection("badges").getIds!()).toEqual(["b2"]);
  });

  it("follows a delete through more than one link", async () => {
    const person = CONTRACT_CATALOG.tables[0]!.id;
    const note = CONTRACT_CATALOG.tables.find(({ name }) => name === "notes")!.id;
    const replies: Catalog = {
      ...CONTRACT_CATALOG,
      tables: [...CONTRACT_CATALOG.tables, { id: "tbl-replies000", name: "replies", title: "Replies", kind: "table", stored: "s-replies" }],
      columns: [...CONTRACT_CATALOG.columns, { id: "col-repliesnot", table: "tbl-replies000", name: "note", stored: "s_note", type: "ref", order: 0, link: "lnk-replies000", side: "left" }],
      links: [...CONTRACT_CATALOG.links, { id: "lnk-replies000", cardinality: "one-to-many", left: { table: note, name: "replies" }, right: { table: "tbl-replies000" }, onDelete: "cascade" }],
    };
    expect(checkCatalog(replies).problems).toEqual([]);
    const store = openDatastore({ catalog: replies, adapter: memoryAdapter() });
    await store.write([
      { type: "set", table: person, id: "p1", row: PEOPLE[0]! },
      { type: "set", table: "notes", id: "n1", row: row("n1", { person: "p1" }) },
      { type: "set", table: "replies", id: "r1", row: row("r1", { note: "n1" }) },
      { type: "set", table: "replies", id: "r2", row: row("r2", {}) },
    ]);
    // The batch had one write, so it gives one result. The writes of the delete rules are not in it.
    expect(await store.write([{ type: "delete", table: "people", id: "p1" }])).toEqual([true]);
    expect([await store.collection("notes").size(), await store.collection("replies").getIds!()]).toEqual([0, ["r2"]]);
  });

  it("has no table for a view or a dropped table, and no cell for a formula", async () => {
    const formula = { id: "col-formula000", table: CONTRACT_CATALOG.tables[0]!.id, name: "double", stored: "s_double", type: "formula", order: 7, result: "number", program: {} };
    const catalog: Catalog = {
      ...CONTRACT_CATALOG,
      tables: [...CONTRACT_CATALOG.tables, { id: "tbl-old0000000", name: "old", title: "Old", kind: "table", stored: "s-old", dropped: true }, { id: "tbl-view000000", name: "adults", title: "Adults", kind: "view", stored: "s-adults", query: { from: { table: CONTRACT_CATALOG.tables[0]!.id } } }],
      columns: [...CONTRACT_CATALOG.columns, formula],
    };
    expect(checkCatalog(catalog).problems).toEqual([]);
    const store = openDatastore({ catalog, adapter: memoryAdapter() });
    for (const name of ["old", "adults"]) expect(() => store.collection(name)).toThrow(expect.objectContaining({ code: "NO_TABLE" }));
    for (const cells of [{ double: 2 }, { born: "yesterday" }]) expect(await codeOf(() => store.collection("people").set("p1", row("p1", { name: "Ada", ...cells })))).toBe("BAD_ROWS");
  });

  it("writes with no check when no program holds the rules", async () => {
    const store = open(withLines({ ...without("values"), ...without("unique"), ...without("keys") }));
    expect(await store.write([{ type: "set", table: "tasks", id: "t1", row: row("t1", { owner: "nobody", points: "many" }) }])).toEqual([true]);
  });

  it("gives the optional reads of the collection of the store, and no others", async () => {
    const adapter = memoryAdapter();
    const page = { items: [PEOPLE[0]!] };
    const store = open({ ...adapter, collection: (stored) => Object.assign(Object.create(adapter.collection(stored)) as ReturnType<StoreAdapter["collection"]>, { getIds: undefined, query: async () => page }) });
    const people = store.collection("people");
    expect(people.getIds).toBeUndefined();
    expect(await people.query!({} as never)).toBe(page);
  });

  it("holds a unique value when two writes start at the same time", async () => {
    const store = open();
    await store.collection("people").set("p1", PEOPLE[0]!);
    const done = await Promise.allSettled(["b1", "b2"].map((id) => store.collection("badges").set(id, row(id, { person: "p1" }))));
    expect(done.map(({ status }) => status)).toEqual(["fulfilled", "rejected"]);
  });

  it("patches a row under its rules, with no lost change", async () => {
    const people = open().collection("people");
    expect(await people.patch!("p1", { values: { s_name: "Ada" } })).toBeUndefined();
    await people.set("p1", PEOPLE[0]!);
    await Promise.all([people.patch!("p1", { $set: { "values.s_age": 37 } }), people.patch!("p1", { $set: { "values.s_name": "Ada B" } })]);
    expect((await people.get("p1"))?.values).toMatchObject({ s_age: 37, s_name: "Ada B" });
    // The last patch has no `$set`, so it gives the row a field with a dot in its name.
    for (const fields of [{ $set: { "values.s_age": "old" } }, { id: "p2" }, { "values.s_age": 38 }]) expect(await codeOf(() => people.patch!("p1", fields))).toBe("BAD_ROWS");
  });

  it("refuses each call after its close, and closes the adapter one time", async () => {
    let closes = 0;
    const adapter = memoryAdapter();
    const store = open({ ...adapter, close: async () => void closes++ });
    const people = store.collection("people");
    await people.close();
    const closed = { name: "DatastoreClosedError", code: "DATASTORE_CLOSED", retryable: false };
    await expect(people.getAll()).rejects.toMatchObject({ ...closed, message: "The collection is closed", part: "collection", context: { system: "memory", table: CONTRACT_CATALOG.tables[0]!.id } });
    await store.close();
    await store.close();
    expect(closes).toBe(1);
    for (const call of [() => store.query({}), () => store.write([]), () => store.change([])]) await expect(call()).rejects.toMatchObject({ ...closed, message: "The datastore is closed", part: "datastore", context: { system: "memory" } });
    expect(() => store.collection("people")).toThrow(expect.objectContaining(closed));
  });
});

describe("the limit of the core", () => {
  /** An adapter whose tables of rows say that they are too large. The core must not read their rows. */
  const large = (): StoreAdapter => {
    const adapter = memoryAdapter();
    return {
      ...adapter,
      collection: (stored) => {
        const source = adapter.collection(stored);
        if (stored.startsWith(CATALOG_PREFIX)) return source;
        const reads = { get: source.get, getBatch: source.getBatch, find: source.find, has: source.has };
        const bound = Object.fromEntries(Object.entries(reads).map(([name, read]) => [name, (read as (...args: unknown[]) => unknown).bind(source)])) as typeof reads;
        return { ...bound, size: async () => CORE_ROWS + 1, getAll: async () => Promise.reject(new Error("the core read a large table")) };
      },
    };
  };

  it("stops a query before it reads the rows", async () => {
    const result = await open(large()).query({ format: "query/1", from: { table: "people" } });
    expect(result).toMatchObject({ ok: false, stopped: "rows" });
  });

  it("refuses a check of a unique value, and does a write that needs no check", async () => {
    const store = open(large());
    await store.collection("people").set("p1", PEOPLE[0]!);
    const error = await rejects(() => store.collection("badges").set("b1", row("b1", { person: "p1" })), "the write");
    expect(error).toMatchObject({ code: "TOO_MANY_ROWS", capability: "unique" });
  });

  const changeLarge = (changes: readonly SchemaChange[]) => openDatastore({ catalog: CONTRACT_CATALOG, adapter: large(), changes: schemaAlgebra("contract") }).change(changes);
  const NEW = { op: "add-column", id: "col-x000000000", table: "tbl-tasks00000", name: "note" } as const;
  const newLink = (cardinality: "one-to-one" | "one-to-many"): SchemaChange => ({ op: "add-link", id: "lnk-x000000000", cardinality, left: { table: "tbl-people0000", name: "x" }, right: { table: "tbl-tasks00000", column: { id: "col-x000000000", name: "note" } }, onDelete: "refuse" });

  it.each<[string, SchemaChange]>([
    ["an optional column", { ...NEW, type: "text" }],
    ["an optional column of the type number", { ...NEW, type: "number", required: false }],
    ["a link to one row", newLink("one-to-one")],
    ["a link to many rows", newLink("one-to-many")],
    ["a date that becomes a text", { op: "set-column", column: "col-peopborn00", type: "text" }],
    ["a number that becomes a type with no test", { op: "set-column", column: "col-peopage000", type: "json" }],
    ["a column that is not required now", { op: "set-column", column: "col-peopname00", required: false }],
  ])("does a change that no row can break: %s", async (_name, change) => {
    expect(await changeLarge([change])).toMatchObject({ ok: true });
  });

  it.each<[string, readonly SchemaChange[]]>([
    ["a required column", [{ ...NEW, type: "text", required: true }]],
    ["a column that becomes required", [{ op: "set-column", column: "col-tasktitle0", required: true }]],
    ["a text that becomes a number", [{ op: "set-column", column: "col-tasktitle0", type: "number" }]],
    ["a number that becomes a text", [{ op: "set-column", column: "col-peopage000", type: "text" }]],
    ["a link to one row in the place of many", [{ op: "set-link", link: "lnk-owned00000", cardinality: "one-to-one" }]],
    ["a column that comes back", [{ op: "restore", record: "col-peopold000", parts: [] }]],
  ])("refuses a change that a row can break: %s", async (_name, changes) => {
    expect(await rejects(() => changeLarge(changes), "the change")).toMatchObject({ code: "TOO_MANY_ROWS", capability: "values" });
  });
});

describe("a cell of a row", () => {
  it.each<[type: string, good: readonly unknown[], bad: readonly unknown[]]>([
    ["text", ["", "a", "2026-02-30"], [1, true, {}, []]],
    ["link", ["a"], [1]],
    ["number", [0, -1.5, 1e300], [Number.NaN, Number.POSITIVE_INFINITY, "5", true, 5n]],
    ["yes-no", [true, false], ["true", 1]],
    ["date", ["2026-02-28", "2024-02-29", "0001-01-01"], ["2026-02-29", "2026-2-1", "2026-13-01", "2026-02", "2026-02-28T00:00:00Z", "", 20260228]],
  ])("follows the rule of a query for the type %s", (type, good, bad) => {
    const catalog: Catalog = {
      workspace: "cells",
      tables: [{ id: "tbl-cells00000", name: "cells", title: "Cells", kind: "table", stored: "cells" }],
      columns: [{ id: "col-cell000000", table: "tbl-cells00000", name: "cell", stored: "cell", type, order: 0 }],
      links: [],
    };
    const table = schemaOf(catalog).byId.get("tbl-cells00000")!;
    const accepted = (cell: unknown): boolean => cellProblems(table, { cell }).length === 0;
    expect(good.filter((cell) => !accepted(cell))).toEqual([]);
    expect(bad.filter(accepted)).toEqual([]);
  });
});

describe("a change of the type of a column", () => {
  const TYPES = ["text", "link", "number", "yes-no", "date", "json", "formula"] as const;
  type CellType = (typeof TYPES)[number];
  const COLUMN = "col-cell000000";
  const day = fc.integer({ min: 0, max: 40_000 }).map((days) => new Date(days * 86_400_000).toISOString().slice(0, 10));
  const word = fc.oneof(fc.string(), day, fc.constantFrom("2026-02-30", "5", "true"));
  /** Cells that a row can hold in a column of each type. No row can hold a cell of a formula. */
  const CELLS: Record<CellType, fc.Arbitrary<unknown>> = {
    "text": word,
    "link": word,
    "number": fc.double({ noNaN: true, noDefaultInfinity: true }),
    "yes-no": fc.boolean(),
    "date": day,
    "json": fc.oneof(word, fc.integer(), fc.boolean(), fc.array(fc.integer(), { maxLength: 2 })),
    "formula": fc.constant(null),
  };
  const cases = fc.constantFrom(...TYPES).chain((from) => fc.record({ from: fc.constant(from), to: fc.constantFrom(...TYPES), cells: fc.array(fc.option(CELLS[from], { freq: 8 }), { minLength: 1, maxLength: 6 }) }));
  const program = { program: { tag: "lit", value: 1 } };
  const catalogOf = (type: CellType): Catalog => ({
    workspace: "types",
    tables: [{ id: "tbl-cells00000", name: "cells", title: "Cells", kind: "table", stored: "cells" }],
    columns: [{ id: COLUMN, table: "tbl-cells00000", name: "cell", stored: "cell", type, order: 0, ...(type === "formula" ? program : {}) }],
    links: [],
  });
  const badCells = (type: CellType, cells: readonly unknown[]): number => cells.filter((cell) => cellProblems(schemaOf(catalogOf(type)).byId.get("tbl-cells00000")!, { cell }).length > 0).length;

  it("reads the rows only when the new type does not accept each cell of the old type", async () => {
    const seen = new Set<string>();
    const broken = new Set<string>();
    await fc.assert(
      fc.asyncProperty(cases, async ({ from, to, cells }) => {
        expect(badCells(from, cells)).toBe(0);
        const base = memoryAdapter();
        let reads = 0;
        const adapter: StoreAdapter = { ...base, collection: (name) => (reads += name === "cells" ? 1 : 0, base.collection(name)) };
        const store = openDatastore({ catalog: catalogOf(from), adapter, changes: schemaAlgebra("types") });
        await base.write(cells.map((cell, index) => ({ type: "set", collection: "cells", id: `r${index}`, row: { id: `r${index}`, values: { cell } } })));
        const bad = badCells(to, cells);
        const result = await store.change([{ op: "set-column", column: COLUMN, type: to, ...(to === "formula" ? program : {}) }]);
        expect([from, to, result.ok, result.ok ? 0 : result.rows?.length]).toEqual([from, to, bad === 0, bad]);
        expect([from, to, reads > 0]).toEqual([from, to, !acceptsType(from, to)]);
        seen.add(`${from} ${to}`);
        if (bad > 0) broken.add(`${from} ${to}`);
      }),
      { seed: seedOf("datastore: the types of a column"), numRuns: 1_500 },
    );
    // The answer is exact: the walk has each pair, and each pair that reads the rows has rows that break the new type.
    const pairs = TYPES.flatMap((from) => TYPES.map((to) => ({ from, to })));
    expect(seen.size).toBe(pairs.length);
    expect([...broken].sort()).toEqual(pairs.filter(({ from, to }) => !acceptsType(from, to)).map(({ from, to }) => `${from} ${to}`).sort());
  });

  it("is stricter when the column becomes a link, and looser when a link becomes a text", () => {
    expect(["text", "link", "number", "json"].map((type) => acceptsType("ref", type))).toEqual([true, true, false, true]);
    expect(acceptsType("date", "text")).toBe(true);
    expect(acceptsType("text", "date")).toBe(false);
    expect(acceptsType("number", "text")).toBe(false);
  });

  it("finds a text that is no row of the other table, when whole records make a link of the column", async () => {
    const base = memoryAdapter();
    const store = openDatastore({ catalog: CONTRACT_CATALOG, adapter: base, changes: schemaAlgebra("contract") });
    await base.write([{ type: "set", collection: "s-tasks", id: "t1", row: row("t1", { title: "nobody" }) }]);
    const column = CONTRACT_CATALOG.columns.find(({ id }) => id === "col-tasktitle0")!;
    const link = { id: "lnk-x000000000", cardinality: "one-to-many", left: { table: "tbl-people0000", name: "x" }, right: { table: "tbl-tasks00000" }, onDelete: "refuse" } as const;
    const change: SchemaChange = { op: "set-records", columns: [{ ...column, type: "ref", link: link.id, side: "left" }], links: [link] };
    expect(await store.change([change])).toMatchObject({ ok: false, rows: [{ capability: "keys", column: column.id, row: "t1" }] });
  });
});

describe("query", () => {
  const people = fc.uniqueArray(
    fc.record({ id: fc.integer({ min: 0, max: 40 }).map((n) => `p${n}`), name: fc.constantFrom("Ada", "Ben", "Cleo"), age: fc.option(fc.integer({ min: 0, max: 5 })) }),
    { selector: ({ id }) => id, maxLength: 12 },
  );
  const wheres = fc.oneof(
    fc.constant(undefined),
    fc.record({ "people.age": fc.record({ $gte: fc.integer({ min: 0, max: 5 }) }) }),
    fc.record({ "people.name": fc.constantFrom("Ada", "Ben") }),
  );

  it("gives the rows of the query language, with the names of a person in the place of stored names", async () => {
    await fc.assert(
      fc.asyncProperty(people, wheres, fc.integer({ min: 0, max: 5 }), async (some, where, limit) => {
        const store = open();
        const rows: DatastoreRow[] = some.map(({ id, ...cells }) => row(id, cells));
        await store.collection("people").setBatch(rows.map((one) => [one.id, one]));
        const query = { format: "query/1", from: { table: "people" }, select: [{ column: "people._id", as: "id" }, { column: "people.age", as: "age" }], ...(where && { where }), order: [{ column: "people._id" }], limit };
        const fields = [{ name: "name", type: "text" }, { name: "age", type: "number" }];
        const expected = evaluateQuery(query, new Map([["people", { fields, rows: some.map(({ id, ...values }) => ({ id, values })) }]]), filters);
        const result = await store.query(query);
        expect(result.ok && result.rows).toEqual(expected.ok && expected.rows);
      }),
      { seed: seedOf("datastore: query"), numRuns: 60 },
    );
  });

  it("gives the problems of a bad document, and reads nothing", async () => {
    const store = open(withLines({}, { collection: () => { throw new Error("a read"); } }));
    expect(await store.query({ format: "query/1", from: { table: "planets" } })).toMatchObject({ ok: false });
    expect(await store.query("select")).toMatchObject({ ok: false });
  });

  it("gives a ref column to the store with its type and the name of its table, also after a rename", async () => {
    const plans: unknown[] = [];
    const run: StoreAdapter["run"] = async ({ tables }) => {
      plans.push(tables["tasks"]!.columns);
      return [];
    };
    const store = openWithChanges(withLines({ filter: says("store") }, { run }));
    const query = { format: "query/1", from: { table: "tasks" }, select: [{ column: "tasks.owner", as: "owner" }] };
    expect(await store.query(query)).toMatchObject({ ok: true, columns: [{ name: "owner", type: "ref" }] });
    await store.change([{ ...CONTRACT_CATALOG, tables: CONTRACT_CATALOG.tables.map((table) => (table.name === "people" ? { ...table, name: "persons" } : table)) }]);
    await store.query(query);
    const columns = (people: string) => ({ title: { stored: "s_title", type: "text" }, points: { stored: "s_points", type: "number" }, owner: { stored: "s_owner", type: "ref", table: people }, helper: { stored: "s_helper", type: "ref", table: people } });
    expect(plans).toEqual([columns("people"), columns("persons")]);
  });

  it("uses the store only when the store does each part", async () => {
    let runs = 0;
    const run: StoreAdapter["run"] = async () => {
      runs++;
      return [];
    };
    const totals = { format: "query/1", from: { table: "people" }, group: { totals: [{ as: "rows", fn: "count" }] } };
    const partly = open(withLines({ filter: says("store") }, { run }));
    expect(await partly.query(totals)).toMatchObject({ ok: true, rows: [{ rows: 0 }] });
    expect(runs).toBe(0);
    await partly.query({ format: "query/1", from: { table: "people" } });
    await open(withLines({ filter: says("store"), totals: says("store") }, { run })).query(totals);
    expect(runs).toBe(2);
  });
});

describe("change", () => {
  const renamed: Catalog = { ...CONTRACT_CATALOG, tables: CONTRACT_CATALOG.tables.map((table) => (table.name === "people" ? { ...table, name: "persons" } : table)) };

  it("writes the changed records of the catalog, and a collection lives through a rename", async () => {
    const adapter = memoryAdapter();
    const store = openWithChanges(adapter);
    const people = store.collection("people");
    await people.set("p1", PEOPLE[0]!);
    const count = Object.values(catalogRows(CONTRACT_CATALOG)).flat().length;
    expect(await store.change([CONTRACT_CATALOG])).toEqual({ ok: true, catalog: CONTRACT_CATALOG, records: count });
    expect(await store.change([renamed])).toEqual({ ok: true, catalog: renamed, records: 1 });
    expect(store.catalog).toBe(renamed);
    expect(await people.getAll()).toEqual([PEOPLE[0]]);
    expect(await store.query({ format: "query/1", from: { table: "persons" }, select: [{ column: "persons.name", as: "name" }] })).toMatchObject({ ok: true, rows: [{ name: "Ada" }] });
    for (const [name, rows] of Object.entries(catalogRows(renamed))) expect(await adapter.collection(name).size()).toBe(rows.length);
  });

  it.each<[string, Catalog | string, string]>([
    ["the problem of the language", "no such table", "problem: no such table"],
    ["a record that is gone", { ...CONTRACT_CATALOG, columns: CONTRACT_CATALOG.columns.filter(({ name }) => name !== "page") }, "A drop keeps the record"],
    ["a new stored name", { ...CONTRACT_CATALOG, tables: CONTRACT_CATALOG.tables.map((table) => ({ ...table, stored: `${table.stored}-2` })) }, "A stored name does not change"],
    ["two tables with one name", { ...CONTRACT_CATALOG, tables: CONTRACT_CATALOG.tables.map((table) => (table.name === "teams" ? { ...table, name: "people" } : table)) }, "people"],
  ])("gives %s, and changes nothing", async (_name, next, text) => {
    const adapter = memoryAdapter();
    const store = openWithChanges(adapter);
    const result = await store.change([next]);
    expect(result).toMatchObject({ ok: false });
    expect(JSON.stringify(result)).toContain(text);
    expect(store.catalog).toBe(CONTRACT_CATALOG);
    for (const name of Object.keys(catalogRows(CONTRACT_CATALOG))) expect(await adapter.collection(name).size()).toBe(0);
  });

  it("finds a catalog that another program changed", async () => {
    const adapter = memoryAdapter();
    const [first, second] = [openWithChanges(adapter), openWithChanges(adapter)];
    await first.change([CONTRACT_CATALOG]);
    await first.change([renamed]);
    expect(await codeOf(() => second.change([CONTRACT_CATALOG]))).toBe("VERSION_CONFLICT");
  });

  it("changes the store before it writes the catalog, and keeps the catalog when the store fails", async () => {
    const calls: string[] = [];
    const base = memoryAdapter();
    let broken = true;
    const adapter: StoreAdapter = {
      ...base,
      reshape: async ({ before, after }) => {
        calls.push(`reshape ${before.tables[0]!.name} ${after.tables[0]!.name}`);
        if (broken) throw new Error("the disk is full");
      },
      write: async (batch, options) => {
        calls.push("write");
        return base.write(batch, options);
      },
    };
    const store = openWithChanges(adapter);
    await expect(store.change([renamed])).rejects.toThrow("the disk is full");
    expect(store.catalog).toBe(CONTRACT_CATALOG);
    broken = false;
    await store.change([renamed]);
    expect(calls).toEqual(["reshape people persons", "reshape people persons", "write"]);
  });

  it("writes nothing for a catalog that the store has, and needs no versions", async () => {
    const batches: number[] = [];
    const base = memoryAdapter();
    const store = openWithChanges(withLines({ version: says("none") }, { write: async (batch, options) => (batches.push(batch.length), base.write(batch, options)) }, base));
    await store.change([CONTRACT_CATALOG]);
    expect(await store.change([CONTRACT_CATALOG])).toMatchObject({ ok: true, records: 0 });
    expect(await store.change([renamed])).toMatchObject({ ok: true, records: 1 });
    expect(batches).toHaveLength(2);
  });

  it("needs a language and a commit", async () => {
    expect(await codeOf(() => open().change([]))).toBe("NO_CHANGE_LANGUAGE");
    expect(await codeOf(() => openWithChanges(withLines(without("commit"))).change([renamed]))).toBe("NO_CAPABILITY");
  });

  it("starts from a fixture that is a good catalog", () => {
    expect(checkCatalog(renamed).problems).toEqual([]);
    expect(Object.keys(MEMORY_CAPABILITIES).sort()).toEqual([...CAPABILITY_IDS].sort());
  });
});

describe("change with the typed changes of a catalog", () => {
  const [PEOPLE_ID, TASKS_ID, NAME, TITLE, POINTS, OWNER] = ["tbl-people0000", "tbl-tasks00000", "col-peopname00", "col-tasktitle0", "col-taskpoints", "col-taskowner0"] as const;
  const names = (title: string): SchemaChange => ({ op: "add-view", id: "tbl-view000000", name: "names", title, query: { from: { table: PEOPLE_ID, as: "a" }, select: [{ column: `a.${NAME}`, as: "name" }] } });

  /** This function opens a store with the people and the tasks. `log` has each call that reads rows or writes. */
  const withRows = async (lines: Partial<CapabilityList> = {}, tasks: readonly DatastoreRow[] = TASKS) => {
    const base = memoryAdapter();
    const log: string[] = [];
    const adapter = withLines(lines, {
      collection: (name) => {
        const own = base.collection(name);
        return new Proxy(own, {
          get: (target, key) => {
            const value: unknown = Reflect.get(target, key, target);
            return typeof value !== "function" ? value : (...args: unknown[]) => (log.push(`${String(key)} ${name}`), (value as (...all: unknown[]) => unknown).apply(target, args));
          },
        });
      },
      write: (batch, options) => (log.push(...batch.map(({ collection }) => `write ${collection}`)), base.write(batch, options)),
    }, base);
    const store = openDatastore({ catalog: CONTRACT_CATALOG, adapter, changes: schemaAlgebra("contract") });
    await base.write([...PEOPLE.map((one) => ({ type: "set", collection: "s-people", id: one.id, row: one }) as const), ...tasks.map((one) => ({ type: "set", collection: "s-tasks", id: one.id, row: one }) as const)]);
    expect((await store.change([names("Names")])).ok).toBe(true);
    log.length = 0;
    return { store, log, base };
  };

  it("writes one record for a rename, reads and writes no row, and changes no stored query", async () => {
    const { store, log, base } = await withRows();
    const query = canonicalJson(store.catalog.tables.at(-1)!.query!);
    const rows = await base.collection("s-people").getAll();
    for (const change of [{ op: "rename-table", table: PEOPLE_ID, name: "persons" }, { op: "rename-column", column: NAME, name: "full name" }, { op: "rename-end", link: "lnk-owned00000", side: "left", name: "work" }] satisfies SchemaChange[]) {
      expect(await store.change([change])).toMatchObject({ ok: true, records: 1 });
    }
    expect(log.filter((call) => call.startsWith("write"))).toEqual(["write catalog-tables", "write catalog-columns", "write catalog-links"]);
    expect(log.filter((call) => !call.includes("catalog-"))).toEqual([]);
    expect(await base.collection("s-people").getAll()).toEqual(rows);
    expect(canonicalJson(store.catalog.tables.at(-1)!.query!)).toBe(query);
    expect(await store.query({ format: "query/1", from: { table: "persons" }, select: [{ column: "persons.full name", as: "name" }], limit: 1 })).toMatchObject({ ok: true, rows: [{ name: "Ada" }] });
  });

  it("refuses a drop with a reader, names the reader, and writes nothing", async () => {
    const { store, log } = await withRows();
    const before = store.catalog;
    expect(await store.change([{ op: "rename-table", table: PEOPLE_ID, name: "x" }, { op: "drop-column", column: NAME }])).toEqual({ ok: false, problems: [expect.stringContaining('the view "names"')] });
    expect([store.catalog, log]).toEqual([before, []]);
  });

  it("gives the cells back after a drop and its undo", async () => {
    const { store } = await withRows();
    const change: SchemaChange = { op: "drop-column", column: TITLE };
    const undo = undoChanges(store.catalog, [change]);
    await store.change([change]);
    expect(await store.query({ format: "query/1", from: { table: "tasks" }, select: [{ column: "tasks.title", as: "title" }] })).toMatchObject({ ok: false });
    expect(await store.change(undo.tag === "ok" ? undo.value : [])).toMatchObject({ ok: true, records: 1 });
    expect(await store.query({ format: "query/1", from: { table: "tasks" }, select: [{ column: "tasks.title", as: "title" }], limit: 1 })).toMatchObject({ ok: true, rows: [{ title: "Dig" }] });
  });

  it.each<[string, SchemaChange, string, readonly object[]]>([
    ["a new type", { op: "set-column", column: TITLE, type: "number" }, 'The column "title" of the table "tasks": the value is not of the type number (4 rows)', TASKS.map(({ id }) => ({ capability: "values", column: TITLE, row: id }))],
    ["a required column", { op: "set-column", column: POINTS, required: true }, 'The column "points" of the table "tasks": the value is missing, and the column is required (1 row)', [{ capability: "values", column: POINTS, row: "t4" }]],
    ["a new required column", { op: "add-column", id: "col-x000000000", table: TASKS_ID, name: "due", type: "date", required: true }, "(4 rows)", TASKS.map(({ id }) => ({ capability: "values", row: id }))],
    ["a link to one row", { op: "set-link", link: "lnk-owned00000", cardinality: "one-to-one" }, "a different row has the same value (2 rows)", [{ capability: "unique", column: OWNER, row: "t1" }, { capability: "unique", column: OWNER, row: "t2" }]],
  ])("refuses %s that the rows do not follow, and names the rows", async (_name, change, words, rows) => {
    const { store, log } = await withRows();
    const before = store.catalog;
    const result = await store.change([change]);
    expect(result).toMatchObject({ ok: false, problems: [expect.stringContaining(words)], rows });
    expect(store.catalog).toBe(before);
    expect(log.filter((call) => call.startsWith("write"))).toEqual([]);
  });

  it("refuses a link that comes back when its row is gone", async () => {
    const { store } = await withRows();
    const drop: SchemaChange = { op: "drop-link", link: "lnk-owned00000" };
    const undo = undoChanges(store.catalog, [drop]);
    await store.change([drop]);
    await store.collection("people").delete("p1");
    expect(await store.change(undo.tag === "ok" ? undo.value : [])).toMatchObject({ ok: false, rows: [{ capability: "keys", column: OWNER, row: "t1" }, { capability: "keys", column: OWNER, row: "t2" }] });
  });

  it("refuses a link from many to many that comes back with one pair two times", async () => {
    const { store, base } = await withRows();
    await store.collection("teams").set("m1", row("m1", { title: "Garden" }));
    const drop: SchemaChange = { op: "drop-link", link: "lnk-teams00000" };
    const undo = undoChanges(store.catalog, [drop]);
    await store.change([drop]);
    await base.write(["x1", "x2"].map((id) => ({ type: "set", collection: "s-members", id, row: row(id, { left: "p1", right: "m1" }) })));
    expect(await store.change(undo.tag === "ok" ? undo.value : [])).toMatchObject({ ok: false, problems: ['The table "members": a different row has the same value (2 rows)'], rows: [{ capability: "unique", row: "x1" }, { capability: "unique", row: "x2" }] });
  });

  it("finds a bad link also when a value is bad, and counts no problem of a column that the change does not touch", async () => {
    // The points of t1 are a text in the store, and the change does not touch them.
    const { store } = await withRows({}, [row("t1", { title: "Dig", points: "five", owner: "p1" }), row("t2", { title: "Rest", owner: "nobody" })]);
    const strict: SchemaChange = { op: "set-link", link: "lnk-owned00000", cardinality: "one-to-one" };
    expect(await store.change([strict, { op: "set-column", column: TITLE, type: "number" }])).toMatchObject({ ok: false, rows: [{ column: TITLE, row: "t1" }, { column: TITLE, row: "t2" }, { capability: "keys", column: OWNER, row: "t2" }] });
    expect(await store.change([{ op: "set-column", column: TITLE, required: true }])).toMatchObject({ ok: true });
  });

  it("reads the rows only for a stricter rule, and no rows when the store holds the rules", async () => {
    const { store, log } = await withRows();
    const rowReads = () => log.filter((call) => !call.includes("catalog-"));
    for (const change of [{ op: "set-column", column: NAME, required: false }, { op: "move-column", column: TITLE, order: 9 }, { op: "add-column", id: "col-x000000000", table: TASKS_ID, name: "note", type: "text" }, { op: "set-link", link: "lnk-owned00000", onDelete: "cascade" }, { op: "add-table", id: "tbl-x000000000", name: "x", title: "X" }] satisfies SchemaChange[]) {
      expect(await store.change([change])).toMatchObject({ ok: true });
    }
    expect(rowReads()).toEqual([]);
    expect(await store.change([{ op: "set-column", column: TITLE, required: true }])).toMatchObject({ ok: true });
    expect(rowReads()).toEqual(["size s-tasks", "getAll s-tasks"]);
    const other = await withRows({ "define-type": says("store"), "define-rule": says("store"), "define-key": says("store"), "define-link": says("store") });
    expect(await other.store.change([{ op: "set-column", column: TITLE, type: "number" }])).toMatchObject({ ok: true });
    expect(other.log.filter((call) => !call.includes("catalog-"))).toEqual([]);
  });
});
