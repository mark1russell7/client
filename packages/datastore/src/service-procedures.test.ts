/**
 * The procedures `datastore.catalog.fromGraphql` and `datastore.search`, and the conditions of `datastore.explain`. The service
 * is the fake of the tests. No word, vector or name of a call goes into the telemetry.
 */

import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { createRegistry, describeRegistry, invokePath, outputValue, type ProcedureRegistry } from "@procedures/client";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { fakeGraphql } from "../test/fake-graphql.js";
import { EMPTY } from "../test/imports.js";
import type { Catalog, SchemaChange } from "./catalog/index.js";
import { openDatastore, type Datastore, type StoreAdapter } from "./contract/index.js";
import { graphqlAdapter, graphqlSchemaOf, INTROSPECTION_QUERY } from "./graphql/index.js";
import { memoryAdapter } from "./memory/index.js";
import { createDatastoreModule } from "./module.js";
import { DATASTORE_ATTRIBUTES as A, DATASTORE_REFUSAL_EVENT } from "./telemetry.js";

const SECRET = "secret7f3a";
const SDL = `
  type Plant { id: ID! name: String! height: Int }
  type Query { plants(name: String, limit: Int, skip: Int): [Plant!]! plant(id: ID!): Plant }
  type Mutation { deletePlant(id: ID!): Boolean }`;
const PLANTS = [{ id: "p1", name: "Rose", height: 80 }, { id: "p2", name: "Fern", height: 40 }];
const service = fakeGraphql(SDL, {
  "Query.plants": ({ name, limit = 10, skip = 0 }) => PLANTS.filter((one) => name === undefined || one.name === name).slice(skip as number, (skip as number) + (limit as number)),
  "Query.plant": ({ id }) => PLANTS.find((one) => one.id === id),
});
const introspection = (await service.call({ query: INTROSPECTION_QUERY, variables: {}, operationName: "Introspection" })).data;

const call = async (registry: ProcedureRegistry, path: string, input: unknown): Promise<unknown> => outputValue(await invokePath(path.split("."), input, { registry }));
const plain = createRegistry(createDatastoreModule());

const NOTES: Catalog = {
  workspace: "test",
  tables: [{ id: "tbl-notes00000", name: "notes", title: "Notes", kind: "table", stored: "notes" }],
  columns: [
    { id: "col-text000000", table: "tbl-notes00000", name: "text", stored: "s_text", type: "text", order: 0 },
    { id: "col-place00000", table: "tbl-notes00000", name: "place", stored: "s_place", type: "vector", order: 1 },
  ],
  links: [],
  indexes: [
    { id: "idx-words00000", container: "tbl-notes00000", name: "words", fields: ["col-text000000"], kind: "text" },
    { id: "idx-near000000", container: "tbl-notes00000", name: "near", fields: ["col-place00000"], kind: "vector", model: { name: "small-1", dimensions: 2 } },
  ],
};

/** This function opens a store with two notes. */
async function notes(more: Partial<StoreAdapter> = {}): Promise<Datastore> {
  const adapter = memoryAdapter();
  const cells = [
    ["n1", `a rose and ${SECRET}`, [1, 0]],
    ["n2", "a fern", [0, 1]],
  ] as const;
  await adapter.write(cells.map(([id, text, place]) => ({ type: "set", collection: "notes", id, row: { id, values: { s_text: text, s_place: place } } })));
  return openDatastore({ catalog: NOTES, adapter: { ...adapter, ...more } });
}

const NO_SEARCH = Object.fromEntries((["search", "define-index"] as const).map((id) => [id, { level: "none", how: "The store has no search.", evidence: "product" }] as const));

const capture = captureTelemetry();
let unregister: () => void = () => undefined;
beforeAll(() => {
  unregister = capture.register();
});
afterEach(() => capture.reset());
afterAll(async () => {
  unregister();
  await capture.shutdown();
});

/** This function gives the span of the procedure. The open store has a span with the same name and no method. */
const spanOf = async (method: string) => (await capture.spans()).find(({ attributes }) => attributes[A.method] === method)?.attributes;

describe("datastore.catalog.fromGraphql", () => {
  const ask = (input: object) => call(plain, "datastore.catalog.fromGraphql", { catalog: EMPTY, name: "garden", introspection, ...input });

  it("gives the changes of a service. The changed catalog has its types, and a second import has no change", async () => {
    const answer = (await ask({ title: "The garden" })) as { readonly changes: readonly SchemaChange[] };
    expect(answer).toMatchObject({ ok: true, counts: { types: 1, operations: 3 } });
    expect(await spanOf("datastore.catalog.fromGraphql")).toEqual({ [A.method]: "datastore.catalog.fromGraphql", [A.outcome]: "ok", [A.changes]: 1 });
    const next = (await call(plain, "datastore.catalog.change", { catalog: EMPTY, changes: answer.changes })) as { readonly ok: boolean; readonly catalog: Catalog };
    expect(next.ok).toBe(true);
    expect(next.catalog.containers).toMatchObject([{ shape: "graphql", name: "garden", title: "The garden" }]);
    expect(next.catalog.fields?.filter(({ kind }) => kind !== "argument").map(({ kind, name }) => `${kind} ${name}`)).toEqual(["type Plant", "field id", "field name", "field height", "operation plants", "operation plant", "operation deletePlant"]);
    const id = next.catalog.containers?.[0]?.id;
    for (const more of [{}, { container: id, name: "other" }]) expect(await ask({ catalog: next.catalog, title: "The garden", ...more })).toMatchObject({ ok: true, changes: [] });

    const store = openDatastore({ catalog: next.catalog, adapter: graphqlAdapter({ schema: graphqlSchemaOf(introspection), call: service.call }) });
    const registry = createRegistry(createDatastoreModule({ storeOf: () => store }));
    const plan = await call(registry, "datastore.explain", { store: "garden", query: { format: "query/1", from: { table: "plant" }, where: { "plant.name": "Rose", "plant.height": { $gt: 50 } } } });
    expect(plan).toMatchObject({ ok: true, system: store.system, conditions: [{ table: "plant", column: "name", operator: "$eq", by: "store" }, { column: "height", operator: "$gt", by: "core", why: expect.any(String) }] });
  });

  it("gives an answer for a wrong introspection and for a container that is not there", async () => {
    expect(await ask({ introspection: { [SECRET]: 1 } })).toEqual({ ok: false, code: "BAD_INTROSPECTION", message: "The introspection of the service has a wrong form: no __schema" });
    expect(await spanOf("datastore.catalog.fromGraphql")).toEqual({ [A.method]: "datastore.catalog.fromGraphql", [A.outcome]: "problems", [A.problemCodes]: ["BAD_INTROSPECTION"] });
    expect(await ask({ container: "ctr-gone000000" })).toMatchObject({ ok: false, code: "NO_CONTAINER" });
    await expect(ask({ name: "" })).rejects.toBeDefined();
    // A fault that is not a wrong form is not an answer.
    const inner = Object.defineProperty({}, "types", {
      enumerable: true,
      get: () => {
        throw new Error("a fault of the reader");
      },
    });
    await expect(ask({ introspection: { __schema: inner } })).rejects.toThrow("a fault of the reader");
  });

  it("is pure, and a search reads rows only", () => {
    const effects = Object.fromEntries(describeRegistry(plain).procedures.map((one) => [one.path.join("."), one.effects]));
    expect(effects["datastore.catalog.fromGraphql"]).toMatchObject({ reads: [], writes: [] });
    expect(effects["datastore.search"]).toMatchObject({ reads: ["datastore"], writes: [], idempotent: true, destructive: false });
  });
});

describe("datastore.search", () => {
  const hostOf = (store: Datastore) => createRegistry(createDatastoreModule({ searchOf: (id) => (id === "notes" ? store : undefined), storeOf: () => store }));

  it("gives the best rows by words and by vector as JSON, with the count of the rows in the telemetry", async () => {
    const registry = hostOf(await notes());
    const answer = await call(registry, "datastore.search", { store: "notes", table: "notes", index: "words", words: `rose ${SECRET}` });
    expect(answer).toEqual({ ok: true, system: "memory", rows: [{ id: "n1", score: expect.any(Number), values: { text: `a rose and ${SECRET}`, place: [1, 0] } }] });
    expect(JSON.parse(JSON.stringify(answer))).toEqual(answer);
    expect(await spanOf("datastore.search")).toEqual({ [A.method]: "datastore.search", [A.outcome]: "ok", [A.system]: "memory", [A.rows]: 1 });
    expect(await call(registry, "datastore.search", { store: "notes", table: "notes", index: "near", vector: { model: "small-1", values: [0, 2] }, limit: 1 })).toMatchObject({ ok: true, rows: [{ id: "n2", score: expect.closeTo(1, 6) }] });
    const text = JSON.stringify([(await capture.spans()).map(({ name, attributes, events, status }) => ({ name, attributes, events, status })), (await capture.logRecords()).map(({ body, attributes }) => ({ body, attributes })), await capture.metricPoints()]);
    expect(text).not.toContain(SECRET);
  });

  it("gives the code and the words of each refusal, and one log record of the procedure", async () => {
    const registry = hostOf(await notes());
    const ask = (more: object) => call(registry, "datastore.search", { store: "notes", table: "notes", ...more });
    const vector = { model: "large-9", values: [0, 1] };
    expect(await ask({ index: "near", vector })).toEqual({ ok: false, code: "WRONG_MODEL", message: "A vector of a different model gives a wrong rank: the index has the model small-1, and the vector has the model large-9" });
    expect(await spanOf("datastore.search")).toEqual({ [A.method]: "datastore.search", [A.outcome]: "refused", [A.problemCodes]: ["WRONG_MODEL"] });
    expect((await capture.logRecords()).filter(({ attributes }) => attributes[A.method] !== undefined).map(({ eventName }) => eventName)).toEqual([DATASTORE_REFUSAL_EVENT]);
    expect(await ask({ index: "words", vector })).toMatchObject({ ok: false, code: "WRONG_INDEX" });
    expect(await ask({ index: "gone", words: "a" })).toMatchObject({ ok: false, code: "NO_TABLE" });
    const lacking = hostOf(await notes({ capabilities: { ...memoryAdapter().capabilities, ...NO_SEARCH } }));
    expect(await call(lacking, "datastore.search", { store: "notes", table: "notes", index: "words", words: "a" })).toMatchObject({ ok: false, code: "NO_CAPABILITY", capability: "search", message: expect.stringContaining("The store has no search.") });
  });

  it("gives NOT_FOUND when the host gives no search, also for a store that it gives for a plan", async () => {
    const store = await notes();
    const only = createRegistry(createDatastoreModule({ storeOf: () => store }));
    for (const registry of [plain, only]) expect(await call(registry, "datastore.search", { store: "notes", table: "notes", index: "words", words: "a" })).toEqual({ ok: false, code: "NOT_FOUND" });
    expect(await call(hostOf(store), "datastore.search", { store: "other", table: "notes", index: "words", words: "a" })).toEqual({ ok: false, code: "NOT_FOUND" });
  });

  it("fails for an error that is not a refusal, and refuses a wrong input before a read", async () => {
    const store = await notes();
    const broken = hostOf({ ...store, search: () => Promise.reject(new Error("the disk is full")) });
    const input = { store: "notes", table: "notes", index: "words" };
    await expect(call(broken, "datastore.search", { ...input, words: "a" })).rejects.toThrow("the disk is full");
    const registry = hostOf(store);
    for (const bad of [{}, { words: "a", vector: { model: "m", values: [1] } }, { words: "a", limit: 0 }, { words: "a", limit: 1001 }, { vector: { model: "m", values: [] } }]) await expect(call(registry, "datastore.search", { ...input, ...bad })).rejects.toBeDefined();
  });
});
